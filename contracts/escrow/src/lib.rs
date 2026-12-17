//! Caparra escrow: a social-commerce escrow link on Stellar (Soroban).
//!
//! One deployed contract holds many escrows, one per sale link. Funding is
//! open: the seller creates the link naming no buyer, and whoever funds it
//! (anyone except the seller and the arbiter) becomes the buyer. The buyer
//! funds the escrow in a single settlement asset (a Stellar Asset Contract
//! address, e.g. the USDC SAC or the native XLM SAC). Any-asset payment is
//! converted *before* funding via a classic path payment (see
//! `scripts/evidence/run.mjs`), so the contract only ever custodies the
//! settlement asset and its accounting stays exact.
//!
//! State machine:
//!   Created --fund--> Funded --mark_shipped--> Shipped
//!   Shipped --confirm_release / auto_release--> Released
//!   Funded|Shipped --dispute--> Disputed --resolve--> Resolved
//!   Disputed --expire_dispute (30 days, arbiter silent)--> Resolved (50/50)
//!   Funded --refund_expired (ship deadline passed, never shipped)--> Refunded
//!   Created --cancel--> Cancelled
//!
//! Deadlines are bounded so funds can never be locked by construction:
//! the ship deadline is at most 90 days out and the confirm window at
//! most 90 days. A dispute must be opened inside its window (from
//! `Funded`, at or before the ship deadline; from `Shipped`, before the
//! confirm deadline), so a late dispute cannot block the expiry refund
//! or the auto-release the counterparty has already earned. Funding
//! verifies the contract balance rose by exactly `amount`, so a token
//! that transfers less than asked (fee-on-transfer, no-op, or otherwise
//! non-SAC behaviour) cannot create an under-collateralised escrow
//! against the pooled custody balance.
//!
//! Every transition emits a typed contract event. Every actor-gated call
//! checks the caller against the stored role *and* calls `require_auth`, so
//! a mismatched caller gets `Error::Unauthorized` and an unsigned call fails
//! host auth. `auto_release` and `refund_expired` are permissionless
//! triggers: anyone may call them, funds only ever go to the stored
//! seller/buyer, which keeps liveness if a party disappears.

#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, token, Address, BytesN, Env,
};

/// Basis-point denominator (10_000 bps = 100%).
const BPS_DENOMINATOR: i128 = 10_000;
/// Confirm window sanity cap: 90 days, in seconds.
const MAX_CONFIRM_WINDOW_SECS: u64 = 90 * 24 * 60 * 60;
/// Ship deadline sanity cap: at most 90 days after creation. Without it a
/// seller could set a deadline centuries out and a funded buyer who never
/// receives shipment could only exit through the arbiter.
const MAX_SHIP_WINDOW_SECS: u64 = 90 * 24 * 60 * 60;
/// How long the arbiter has to resolve a dispute before anyone may trigger
/// the bounded fallback split. Without this a vanished or refusing arbiter
/// would freeze disputed funds forever: every other state has a deadline
/// exit, so Disputed must have one too.
const DISPUTE_WINDOW_SECS: u64 = 30 * 24 * 60 * 60;
/// Fallback split when the dispute window expires unresolved: half to the
/// seller (floored), the remainder to the buyer, no platform fee. Neutral
/// by construction: neither side profits from arbiter silence, and both
/// sides know the bound before funding.
const DISPUTE_EXPIRY_SELLER_BPS: u32 = 5_000;
/// Persistent-entry TTL extension: ~60 days of ledgers (5s ledgers), so an
/// entry survives a full dispute window untouched. Entries untouched past
/// the TTL archive and can be restored permissionlessly; no funds move.
const TTL_EXTEND_TO: u32 = 1_036_800;
const TTL_THRESHOLD: u32 = 100_000;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    /// Caller is not the party allowed to perform this transition.
    Unauthorized = 1,
    /// Escrow id does not exist.
    NotFound = 2,
    /// Transition is not allowed from the escrow's current state.
    InvalidState = 3,
    /// Amount must be positive.
    InvalidAmount = 4,
    /// Fee bps above 10_000.
    InvalidFee = 5,
    /// Ship deadline is not in the future or is more than 90 days out, or
    /// the confirm window is zero or more than 90 days.
    InvalidDeadline = 6,
    /// Parties must be distinct (seller != arbiter; the seller or arbiter
    /// may not fund their own escrow and become its buyer).
    InvalidParties = 7,
    /// A deadline for this transition has not yet been reached.
    DeadlineNotReached = 8,
    /// Ship deadline has passed.
    ShipDeadlinePassed = 9,
    /// Resolve split bps above 10_000.
    InvalidSplit = 10,
    /// Checked arithmetic overflowed.
    Overflow = 11,
    /// Creator must be the seller (the seller creates their own sale link).
    InvalidCreator = 12,
    /// Funding transfer did not credit the contract with exactly `amount`
    /// (non-SAC token behaviour: fee-on-transfer, short-pay, or no-op).
    TransferMismatch = 13,
    /// Dispute opened after the confirm window closed; the seller has
    /// already earned auto-release.
    DisputeWindowClosed = 14,
}

#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum State {
    Created = 0,
    Funded = 1,
    Shipped = 2,
    Released = 3,
    Disputed = 4,
    Resolved = 5,
    Refunded = 6,
    Cancelled = 7,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Escrow {
    /// `None` until funded; set by `fund` to whoever funds the open link.
    pub buyer: Option<Address>,
    pub seller: Address,
    pub arbiter: Address,
    /// Settlement asset: a Stellar Asset Contract (SAC) address.
    pub token: Address,
    /// Amount in the token's smallest unit (7 decimals for classic assets).
    pub amount: i128,
    pub state: State,
    /// Unix seconds; seller must mark shipped at or before this time.
    pub ship_deadline: u64,
    /// Seconds the buyer has to confirm/dispute after shipment.
    pub confirm_window_secs: u64,
    /// Set on shipment: ship time + confirm window. 0 before shipment.
    pub confirm_deadline: u64,
    /// Set on dispute: dispute time + DISPUTE_WINDOW_SECS. 0 before dispute.
    pub dispute_deadline: u64,
    /// Platform fee in basis points, taken from the seller payout on release.
    pub fee_bps: u32,
    pub fee_recipient: Address,
    /// Hash/reference of the item listing (e.g. SHA-256 of the listing text).
    pub item_ref: BytesN<32>,
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Counter,
    Escrow(u64),
}

// ---- Events (one per transition) ----

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Created {
    #[topic]
    pub id: u64,
    pub seller: Address,
    pub amount: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Funded {
    #[topic]
    pub id: u64,
    /// The funder, now recorded as the escrow's buyer.
    pub buyer: Address,
    pub amount: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Shipped {
    #[topic]
    pub id: u64,
    pub confirm_deadline: u64,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Released {
    #[topic]
    pub id: u64,
    pub seller_amount: i128,
    pub fee_amount: i128,
    /// True when released by the confirm-window timeout, not the buyer.
    pub automatic: bool,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Disputed {
    #[topic]
    pub id: u64,
    pub caller: Address,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Resolved {
    #[topic]
    pub id: u64,
    pub seller_amount: i128,
    pub buyer_amount: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct DisputeExpired {
    #[topic]
    pub id: u64,
    pub seller_amount: i128,
    pub buyer_amount: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Refunded {
    #[topic]
    pub id: u64,
    pub amount: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Cancelled {
    #[topic]
    pub id: u64,
    pub caller: Address,
}

#[contract]
pub struct CaparraEscrow;

#[contractimpl]
impl CaparraEscrow {
    /// Create an escrow (a sale link) in `Created` state. No funds move and
    /// no buyer is named: funding is open, and whoever funds becomes the
    /// buyer. `creator` must equal `seller` and must authorize the call, so
    /// nobody can spam links in someone else's name. Funding is the buyer's
    /// acceptance of these exact terms.
    #[allow(clippy::too_many_arguments)]
    pub fn create(
        env: Env,
        creator: Address,
        seller: Address,
        arbiter: Address,
        token: Address,
        amount: i128,
        ship_deadline: u64,
        confirm_window_secs: u64,
        fee_bps: u32,
        fee_recipient: Address,
        item_ref: BytesN<32>,
    ) -> Result<u64, Error> {
        creator.require_auth();
        if creator != seller {
            return Err(Error::InvalidCreator);
        }
        if arbiter == seller {
            return Err(Error::InvalidParties);
        }
        // The escrow contract cannot be its own settlement token (transfer
        // would call back into this contract) or its own fee recipient
        // (the fee would strand in the pooled custody balance).
        let self_address = env.current_contract_address();
        if token == self_address || fee_recipient == self_address {
            return Err(Error::InvalidParties);
        }
        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }
        if fee_bps as i128 > BPS_DENOMINATOR {
            return Err(Error::InvalidFee);
        }
        let now = env.ledger().timestamp();
        let max_ship_deadline = now
            .checked_add(MAX_SHIP_WINDOW_SECS)
            .ok_or(Error::Overflow)?;
        if ship_deadline <= now
            || ship_deadline > max_ship_deadline
            || confirm_window_secs == 0
            || confirm_window_secs > MAX_CONFIRM_WINDOW_SECS
        {
            return Err(Error::InvalidDeadline);
        }

        let id: u64 = env
            .storage()
            .instance()
            .get(&DataKey::Counter)
            .unwrap_or(0u64);
        let next = id.checked_add(1).ok_or(Error::Overflow)?;

        let escrow = Escrow {
            buyer: None,
            seller: seller.clone(),
            arbiter,
            token,
            amount,
            state: State::Created,
            ship_deadline,
            confirm_window_secs,
            confirm_deadline: 0,
            dispute_deadline: 0,
            fee_bps,
            fee_recipient,
            item_ref,
        };
        env.storage()
            .persistent()
            .set(&DataKey::Escrow(id), &escrow);
        env.storage()
            .persistent()
            .extend_ttl(&DataKey::Escrow(id), TTL_THRESHOLD, TTL_EXTEND_TO);
        env.storage().instance().set(&DataKey::Counter, &next);
        env.storage()
            .instance()
            .extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);

        Created { id, seller, amount }.publish(&env);
        Ok(id)
    }

    /// Open funding: anyone except the seller and the arbiter may fund the
    /// link, and the funder becomes the buyer. Transfers `amount` of the
    /// settlement token from the buyer into this contract. Must happen by
    /// the ship deadline; a second fund attempt is `InvalidState`.
    pub fn fund(env: Env, id: u64, buyer: Address) -> Result<(), Error> {
        buyer.require_auth();
        let mut escrow = Self::load(&env, id)?;
        if buyer == escrow.seller || buyer == escrow.arbiter {
            return Err(Error::InvalidParties);
        }
        if escrow.state != State::Created {
            return Err(Error::InvalidState);
        }
        if env.ledger().timestamp() > escrow.ship_deadline {
            return Err(Error::ShipDeadlinePassed);
        }
        // Effects before interaction; a failed transfer reverts the tx anyway.
        escrow.buyer = Some(buyer.clone());
        escrow.state = State::Funded;
        Self::save(&env, id, &escrow);
        // Custody is pooled across escrows, so verify the exact amount
        // arrived: a token that short-pays would otherwise let this escrow
        // pay out against other escrows' funds. A mismatch reverts the
        // whole transaction, including the state change above.
        let client = token::Client::new(&env, &escrow.token);
        let contract = env.current_contract_address();
        let balance_before = client.balance(&contract);
        client.transfer(&buyer, &contract, &escrow.amount);
        let balance_after = client.balance(&contract);
        let received = balance_after
            .checked_sub(balance_before)
            .ok_or(Error::Overflow)?;
        if received != escrow.amount {
            return Err(Error::TransferMismatch);
        }
        Funded {
            id,
            buyer,
            amount: escrow.amount,
        }
        .publish(&env);
        Ok(())
    }

    /// Seller marks the item shipped, starting the buyer's confirm window.
    pub fn mark_shipped(env: Env, id: u64, seller: Address) -> Result<(), Error> {
        seller.require_auth();
        let mut escrow = Self::load(&env, id)?;
        if seller != escrow.seller {
            return Err(Error::Unauthorized);
        }
        if escrow.state != State::Funded {
            return Err(Error::InvalidState);
        }
        let now = env.ledger().timestamp();
        if now > escrow.ship_deadline {
            return Err(Error::ShipDeadlinePassed);
        }
        escrow.confirm_deadline = now
            .checked_add(escrow.confirm_window_secs)
            .ok_or(Error::Overflow)?;
        escrow.state = State::Shipped;
        Self::save(&env, id, &escrow);
        Shipped {
            id,
            confirm_deadline: escrow.confirm_deadline,
        }
        .publish(&env);
        Ok(())
    }

    /// Buyer confirms delivery: seller is paid `amount - fee`, the fee goes
    /// to `fee_recipient`.
    pub fn confirm_release(env: Env, id: u64, buyer: Address) -> Result<(), Error> {
        buyer.require_auth();
        let escrow = Self::load(&env, id)?;
        if escrow.buyer.as_ref() != Some(&buyer) {
            return Err(Error::Unauthorized);
        }
        if escrow.state != State::Shipped {
            return Err(Error::InvalidState);
        }
        Self::release(&env, id, escrow, false)
    }

    /// Permissionless: after the confirm window passes with no dispute, the
    /// seller is paid automatically. Anyone may trigger; payout addresses
    /// are fixed in the escrow.
    pub fn auto_release(env: Env, id: u64) -> Result<(), Error> {
        let escrow = Self::load(&env, id)?;
        if escrow.state != State::Shipped {
            return Err(Error::InvalidState);
        }
        if env.ledger().timestamp() < escrow.confirm_deadline {
            return Err(Error::DeadlineNotReached);
        }
        Self::release(&env, id, escrow, true)
    }

    /// Buyer or seller opens a dispute from `Funded` or `Shipped`. This
    /// freezes auto-release until the arbiter resolves. The dispute must
    /// be opened inside its window: from `Funded` at or before the ship
    /// deadline (after it, the buyer's remedy is the expiry refund, and a
    /// seller dispute must not block it), and from `Shipped` before the
    /// confirm deadline (after it, the seller has earned auto-release).
    pub fn dispute(env: Env, id: u64, caller: Address) -> Result<(), Error> {
        caller.require_auth();
        let mut escrow = Self::load(&env, id)?;
        if caller != escrow.seller && escrow.buyer.as_ref() != Some(&caller) {
            return Err(Error::Unauthorized);
        }
        let now = env.ledger().timestamp();
        match escrow.state {
            State::Funded => {
                if now > escrow.ship_deadline {
                    return Err(Error::ShipDeadlinePassed);
                }
            }
            State::Shipped => {
                if now >= escrow.confirm_deadline {
                    return Err(Error::DisputeWindowClosed);
                }
            }
            _ => return Err(Error::InvalidState),
        }
        escrow.dispute_deadline = now
            .checked_add(DISPUTE_WINDOW_SECS)
            .ok_or(Error::Overflow)?;
        escrow.state = State::Disputed;
        Self::save(&env, id, &escrow);
        Disputed { id, caller }.publish(&env);
        Ok(())
    }

    /// Arbiter resolves a dispute: `seller_bps` of the amount to the seller,
    /// the remainder refunded to the buyer. No platform fee is taken on a
    /// disputed escrow, so the split sums exactly to `amount`.
    pub fn resolve(env: Env, id: u64, arbiter: Address, seller_bps: u32) -> Result<(), Error> {
        arbiter.require_auth();
        let mut escrow = Self::load(&env, id)?;
        if arbiter != escrow.arbiter {
            return Err(Error::Unauthorized);
        }
        if escrow.state != State::Disputed {
            return Err(Error::InvalidState);
        }
        if seller_bps as i128 > BPS_DENOMINATOR {
            return Err(Error::InvalidSplit);
        }
        // A disputed escrow was funded, so the buyer is set.
        let buyer = escrow.buyer.clone().ok_or(Error::InvalidState)?;
        let seller_amount = Self::bps_of(escrow.amount, seller_bps)?;
        let buyer_amount = escrow
            .amount
            .checked_sub(seller_amount)
            .ok_or(Error::Overflow)?;
        escrow.state = State::Resolved;
        Self::save(&env, id, &escrow);
        let client = token::Client::new(&env, &escrow.token);
        let contract = env.current_contract_address();
        if seller_amount > 0 {
            client.transfer(&contract, &escrow.seller, &seller_amount);
        }
        if buyer_amount > 0 {
            client.transfer(&contract, &buyer, &buyer_amount);
        }
        Resolved {
            id,
            seller_amount,
            buyer_amount,
        }
        .publish(&env);
        Ok(())
    }

    /// Permissionless bounded-dispute fallback: if the arbiter has not
    /// resolved within DISPUTE_WINDOW_SECS of the dispute opening, anyone
    /// may trigger the disclosed 50/50 split (seller floored, remainder to
    /// buyer, no fee). Payout addresses are fixed in the escrow, so the
    /// trigger caller gains nothing. Before the deadline this is
    /// `DeadlineNotReached`; the arbiter's window is exclusive until then.
    pub fn expire_dispute(env: Env, id: u64) -> Result<(), Error> {
        let mut escrow = Self::load(&env, id)?;
        if escrow.state != State::Disputed {
            return Err(Error::InvalidState);
        }
        if env.ledger().timestamp() < escrow.dispute_deadline {
            return Err(Error::DeadlineNotReached);
        }
        let buyer = escrow.buyer.clone().ok_or(Error::InvalidState)?;
        let seller_amount = Self::bps_of(escrow.amount, DISPUTE_EXPIRY_SELLER_BPS)?;
        let buyer_amount = escrow
            .amount
            .checked_sub(seller_amount)
            .ok_or(Error::Overflow)?;
        escrow.state = State::Resolved;
        Self::save(&env, id, &escrow);
        let client = token::Client::new(&env, &escrow.token);
        let contract = env.current_contract_address();
        if seller_amount > 0 {
            client.transfer(&contract, &escrow.seller, &seller_amount);
        }
        if buyer_amount > 0 {
            client.transfer(&contract, &buyer, &buyer_amount);
        }
        DisputeExpired {
            id,
            seller_amount,
            buyer_amount,
        }
        .publish(&env);
        Ok(())
    }

    /// Permissionless: if the seller never shipped by the ship deadline, the
    /// buyer reclaims the full amount. Anyone may trigger; the refund only
    /// ever goes to the stored buyer.
    pub fn refund_expired(env: Env, id: u64) -> Result<(), Error> {
        let mut escrow = Self::load(&env, id)?;
        if escrow.state != State::Funded {
            return Err(Error::InvalidState);
        }
        if env.ledger().timestamp() <= escrow.ship_deadline {
            return Err(Error::DeadlineNotReached);
        }
        // A funded escrow has a buyer by construction.
        let buyer = escrow.buyer.clone().ok_or(Error::InvalidState)?;
        escrow.state = State::Refunded;
        Self::save(&env, id, &escrow);
        token::Client::new(&env, &escrow.token).transfer(
            &env.current_contract_address(),
            &buyer,
            &escrow.amount,
        );
        Refunded {
            id,
            amount: escrow.amount,
        }
        .publish(&env);
        Ok(())
    }

    /// Seller cancels their own unfunded escrow (there is no buyer yet).
    /// Funded escrows cannot be cancelled; they exit via release, dispute,
    /// or expiry refund.
    pub fn cancel(env: Env, id: u64, caller: Address) -> Result<(), Error> {
        caller.require_auth();
        let mut escrow = Self::load(&env, id)?;
        if caller != escrow.seller {
            return Err(Error::Unauthorized);
        }
        if escrow.state != State::Created {
            return Err(Error::InvalidState);
        }
        escrow.state = State::Cancelled;
        Self::save(&env, id, &escrow);
        Cancelled { id, caller }.publish(&env);
        Ok(())
    }

    /// Read one escrow (for links/UIs to render terms and state).
    pub fn get_escrow(env: Env, id: u64) -> Result<Escrow, Error> {
        Self::load(&env, id)
    }

    /// Number of escrows ever created on this contract.
    pub fn escrow_count(env: Env) -> u64 {
        env.storage()
            .instance()
            .get(&DataKey::Counter)
            .unwrap_or(0u64)
    }

    // ---- internals ----

    fn release(env: &Env, id: u64, mut escrow: Escrow, automatic: bool) -> Result<(), Error> {
        let fee_amount = Self::bps_of(escrow.amount, escrow.fee_bps)?;
        let seller_amount = escrow
            .amount
            .checked_sub(fee_amount)
            .ok_or(Error::Overflow)?;
        escrow.state = State::Released;
        Self::save(env, id, &escrow);
        let client = token::Client::new(env, &escrow.token);
        let contract = env.current_contract_address();
        if seller_amount > 0 {
            client.transfer(&contract, &escrow.seller, &seller_amount);
        }
        if fee_amount > 0 {
            client.transfer(&contract, &escrow.fee_recipient, &fee_amount);
        }
        Released {
            id,
            seller_amount,
            fee_amount,
            automatic,
        }
        .publish(env);
        Ok(())
    }

    /// `floor(amount * bps / 10_000)` computed without overflowing i128 for
    /// any valid amount: split into whole 10_000s and remainder first.
    fn bps_of(amount: i128, bps: u32) -> Result<i128, Error> {
        let bps = bps as i128;
        let whole = amount / BPS_DENOMINATOR;
        let remainder = amount % BPS_DENOMINATOR;
        let a = whole.checked_mul(bps).ok_or(Error::Overflow)?;
        let b = remainder.checked_mul(bps).ok_or(Error::Overflow)? / BPS_DENOMINATOR;
        a.checked_add(b).ok_or(Error::Overflow)
    }

    fn load(env: &Env, id: u64) -> Result<Escrow, Error> {
        env.storage()
            .persistent()
            .get(&DataKey::Escrow(id))
            .ok_or(Error::NotFound)
    }

    fn save(env: &Env, id: u64, escrow: &Escrow) {
        env.storage().persistent().set(&DataKey::Escrow(id), escrow);
        env.storage()
            .persistent()
            .extend_ttl(&DataKey::Escrow(id), TTL_THRESHOLD, TTL_EXTEND_TO);
        // Keep the instance (which holds the escrow counter) alive on every
        // transition too, not only on create: an archived instance would
        // make every escrow unreachable until restored. Entries untouched
        // past the TTL can still be restored permissionlessly with a
        // RestoreFootprint operation; no funds move on archival.
        env.storage()
            .instance()
            .extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);
    }
}

#[cfg(test)]
mod test;
