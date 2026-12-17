use super::*;
use soroban_sdk::{
    contract, contractimpl,
    testutils::{Address as _, Ledger as _},
    token::{Client as TokenClient, StellarAssetClient},
    Address, BytesN, Env,
};

const NOW: u64 = 1_700_000_000;
const AMOUNT: i128 = 100_000; // 0.01 units at 7 decimals
const FEE_BPS: u32 = 100; // 1%

struct Fixture {
    env: Env,
    contract_id: Address,
    token: Address,
    buyer: Address,
    seller: Address,
    arbiter: Address,
    fee_recipient: Address,
    stranger: Address,
}

fn setup() -> Fixture {
    let env = Env::default();
    env.mock_all_auths_allowing_non_root_auth();
    env.ledger().with_mut(|li| li.timestamp = NOW);

    let admin = Address::generate(&env);
    let sac = env.register_stellar_asset_contract_v2(admin);
    let token = sac.address();

    let buyer = Address::generate(&env);
    let seller = Address::generate(&env);
    let arbiter = Address::generate(&env);
    let fee_recipient = Address::generate(&env);
    let stranger = Address::generate(&env);

    StellarAssetClient::new(&env, &token).mint(&buyer, &10_000_000);
    // The stranger is a potential open-link funder too.
    StellarAssetClient::new(&env, &token).mint(&stranger, &10_000_000);

    let contract_id = env.register(CaparraEscrow, ());

    Fixture {
        env,
        contract_id,
        token,
        buyer,
        seller,
        arbiter,
        fee_recipient,
        stranger,
    }
}

impl Fixture {
    fn client(&self) -> CaparraEscrowClient<'_> {
        CaparraEscrowClient::new(&self.env, &self.contract_id)
    }
    fn balance(&self, who: &Address) -> i128 {
        TokenClient::new(&self.env, &self.token).balance(who)
    }
    fn create(&self, amount: i128, fee_bps: u32) -> u64 {
        self.client().create(
            &self.seller,
            &self.seller,
            &self.arbiter,
            &self.token,
            &amount,
            &(NOW + 3_600),
            &600u64,
            &fee_bps,
            &self.fee_recipient,
            &BytesN::from_array(&self.env, &[7u8; 32]),
        )
    }
    fn create_default(&self) -> u64 {
        self.create(AMOUNT, FEE_BPS)
    }
    fn funded(&self) -> u64 {
        let id = self.create_default();
        self.client().fund(&id, &self.buyer);
        id
    }
    fn shipped(&self) -> u64 {
        let id = self.funded();
        self.client().mark_shipped(&id, &self.seller);
        id
    }
    fn set_time(&self, t: u64) {
        self.env.ledger().with_mut(|li| li.timestamp = t);
    }
}

#[test]
fn happy_path_create_fund_ship_confirm_release() {
    let f = setup();
    let buyer_before = f.balance(&f.buyer);
    let id = f.create_default();
    assert_eq!(f.client().escrow_count(), 1);
    let created = f.client().get_escrow(&id);
    assert_eq!(created.state, State::Created);
    assert_eq!(created.buyer, None); // open link: no buyer named at creation

    f.client().fund(&id, &f.buyer);
    assert_eq!(f.client().get_escrow(&id).buyer, Some(f.buyer.clone()));
    assert_eq!(f.balance(&f.buyer), buyer_before - AMOUNT);
    assert_eq!(f.client().get_escrow(&id).state, State::Funded);

    f.client().mark_shipped(&id, &f.seller);
    let escrow = f.client().get_escrow(&id);
    assert_eq!(escrow.state, State::Shipped);
    assert_eq!(escrow.confirm_deadline, NOW + 600);

    f.client().confirm_release(&id, &f.buyer);
    assert_eq!(f.client().get_escrow(&id).state, State::Released);
    // 1% fee: seller 99_000, fee recipient 1_000.
    assert_eq!(f.balance(&f.seller), 99_000);
    assert_eq!(f.balance(&f.fee_recipient), 1_000);
}

#[test]
fn fee_math_floors_and_sums_exactly() {
    let f = setup();
    // 100_003 at 250 bps: fee = floor(100003 * 250 / 10000) = 2_500.
    let id = f.create(100_003, 250);
    f.client().fund(&id, &f.buyer);
    f.client().mark_shipped(&id, &f.seller);
    f.client().confirm_release(&id, &f.buyer);
    assert_eq!(f.balance(&f.fee_recipient), 2_500);
    assert_eq!(f.balance(&f.seller), 97_503);
    assert_eq!(f.balance(&f.seller) + f.balance(&f.fee_recipient), 100_003);
}

#[test]
fn zero_fee_pays_seller_in_full() {
    let f = setup();
    let id = f.create(AMOUNT, 0);
    f.client().fund(&id, &f.buyer);
    f.client().mark_shipped(&id, &f.seller);
    f.client().confirm_release(&id, &f.buyer);
    assert_eq!(f.balance(&f.seller), AMOUNT);
    assert_eq!(f.balance(&f.fee_recipient), 0);
}

#[test]
fn dispute_resolve_mostly_to_seller() {
    let f = setup();
    let id = f.shipped();
    f.client().dispute(&id, &f.buyer);
    assert_eq!(f.client().get_escrow(&id).state, State::Disputed);
    let buyer_before = f.balance(&f.buyer);
    f.client().resolve(&id, &f.arbiter, &7_000u32);
    assert_eq!(f.client().get_escrow(&id).state, State::Resolved);
    assert_eq!(f.balance(&f.seller), 70_000);
    assert_eq!(f.balance(&f.buyer), buyer_before + 30_000);
    assert_eq!(f.balance(&f.fee_recipient), 0); // no fee on disputes
}

#[test]
fn dispute_resolve_fully_to_buyer() {
    let f = setup();
    let id = f.funded(); // dispute before shipment is allowed
    f.client().dispute(&id, &f.seller);
    let buyer_before = f.balance(&f.buyer);
    f.client().resolve(&id, &f.arbiter, &0u32);
    assert_eq!(f.balance(&f.seller), 0);
    assert_eq!(f.balance(&f.buyer), buyer_before + AMOUNT);
}

#[test]
fn dispute_freezes_auto_release() {
    let f = setup();
    let id = f.shipped();
    f.client().dispute(&id, &f.buyer);
    f.set_time(NOW + 10_000); // well past confirm deadline
    assert_eq!(
        f.client().try_auto_release(&id),
        Err(Ok(Error::InvalidState))
    );
}

#[test]
fn auto_release_after_confirm_window() {
    let f = setup();
    let id = f.shipped();
    // Too early.
    f.set_time(NOW + 599);
    assert_eq!(
        f.client().try_auto_release(&id),
        Err(Ok(Error::DeadlineNotReached))
    );
    // At the deadline anyone (here: a stranger's trigger, no auth needed)
    // can release; seller still gets paid minus fee.
    f.set_time(NOW + 600);
    f.client().auto_release(&id);
    assert_eq!(f.client().get_escrow(&id).state, State::Released);
    assert_eq!(f.balance(&f.seller), 99_000);
}

#[test]
fn expiry_refund_when_never_shipped() {
    let f = setup();
    let id = f.funded();
    // Too early to refund.
    assert_eq!(
        f.client().try_refund_expired(&id),
        Err(Ok(Error::DeadlineNotReached))
    );
    f.set_time(NOW + 3_601); // past ship deadline
                             // Seller can no longer mark shipped.
    assert_eq!(
        f.client().try_mark_shipped(&id, &f.seller),
        Err(Ok(Error::ShipDeadlinePassed))
    );
    let buyer_before = f.balance(&f.buyer);
    f.client().refund_expired(&id);
    assert_eq!(f.client().get_escrow(&id).state, State::Refunded);
    assert_eq!(f.balance(&f.buyer), buyer_before + AMOUNT);
    // Double refund rejected.
    assert_eq!(
        f.client().try_refund_expired(&id),
        Err(Ok(Error::InvalidState))
    );
}

#[test]
fn cancel_before_funding_then_fund_rejected() {
    let f = setup();
    let id = f.create_default();
    f.client().cancel(&id, &f.seller);
    assert_eq!(f.client().get_escrow(&id).state, State::Cancelled);
    assert_eq!(
        f.client().try_fund(&id, &f.buyer),
        Err(Ok(Error::InvalidState))
    );
}

#[test]
fn cancel_after_funding_rejected() {
    let f = setup();
    let id = f.funded();
    // Seller cannot cancel once funded; the buyer never could (seller-only).
    assert_eq!(
        f.client().try_cancel(&id, &f.seller),
        Err(Ok(Error::InvalidState))
    );
    assert_eq!(
        f.client().try_cancel(&id, &f.buyer),
        Err(Ok(Error::Unauthorized))
    );
}

#[test]
fn unauthorized_callers_rejected() {
    let f = setup();
    let id = f.create_default();
    // Funding is open, but the seller and arbiter may not fund their own
    // escrow (a stranger may: see open_funding_by_unnamed_third_party).
    assert_eq!(
        f.client().try_fund(&id, &f.seller),
        Err(Ok(Error::InvalidParties))
    );
    assert_eq!(
        f.client().try_fund(&id, &f.arbiter),
        Err(Ok(Error::InvalidParties))
    );
    f.client().fund(&id, &f.buyer);
    // Only the seller can mark shipped.
    assert_eq!(
        f.client().try_mark_shipped(&id, &f.buyer),
        Err(Ok(Error::Unauthorized))
    );
    f.client().mark_shipped(&id, &f.seller);
    // Only the buyer can confirm.
    assert_eq!(
        f.client().try_confirm_release(&id, &f.seller),
        Err(Ok(Error::Unauthorized))
    );
    // A stranger cannot dispute; the arbiter cannot dispute either.
    assert_eq!(
        f.client().try_dispute(&id, &f.stranger),
        Err(Ok(Error::Unauthorized))
    );
    assert_eq!(
        f.client().try_dispute(&id, &f.arbiter),
        Err(Ok(Error::Unauthorized))
    );
    f.client().dispute(&id, &f.buyer);
    // Only the arbiter can resolve.
    assert_eq!(
        f.client().try_resolve(&id, &f.buyer, &5_000u32),
        Err(Ok(Error::Unauthorized))
    );
    assert_eq!(
        f.client().try_resolve(&id, &f.stranger, &5_000u32),
        Err(Ok(Error::Unauthorized))
    );
}

#[test]
fn double_transitions_rejected() {
    let f = setup();
    let id = f.funded();
    assert_eq!(
        f.client().try_fund(&id, &f.buyer),
        Err(Ok(Error::InvalidState))
    );
    // Confirm before shipment.
    assert_eq!(
        f.client().try_confirm_release(&id, &f.buyer),
        Err(Ok(Error::InvalidState))
    );
    f.client().mark_shipped(&id, &f.seller);
    assert_eq!(
        f.client().try_mark_shipped(&id, &f.seller),
        Err(Ok(Error::InvalidState))
    );
    f.client().confirm_release(&id, &f.buyer);
    assert_eq!(
        f.client().try_confirm_release(&id, &f.buyer),
        Err(Ok(Error::InvalidState))
    );
    assert_eq!(
        f.client().try_dispute(&id, &f.buyer),
        Err(Ok(Error::InvalidState))
    );
    assert_eq!(
        f.client().try_auto_release(&id),
        Err(Ok(Error::InvalidState))
    );
}

#[test]
fn create_validation() {
    let f = setup();
    let item = BytesN::from_array(&f.env, &[1u8; 32]);
    let mk = |creator: &Address,
              seller: &Address,
              arbiter: &Address,
              amount: i128,
              ship_deadline: u64,
              window: u64,
              fee: u32| {
        f.client().try_create(
            creator,
            seller,
            arbiter,
            &f.token,
            &amount,
            &ship_deadline,
            &window,
            &fee,
            &f.fee_recipient,
            &item,
        )
    };
    // Only the seller creates their own link: a stranger, and even a would-be
    // buyer, cannot create one naming someone else as seller.
    assert_eq!(
        mk(
            &f.stranger,
            &f.seller,
            &f.arbiter,
            AMOUNT,
            NOW + 60,
            60,
            100
        ),
        Err(Ok(Error::InvalidCreator))
    );
    assert_eq!(
        mk(&f.buyer, &f.seller, &f.arbiter, AMOUNT, NOW + 60, 60, 100),
        Err(Ok(Error::InvalidCreator))
    );
    // Arbiter must be independent of the seller.
    assert_eq!(
        mk(&f.seller, &f.seller, &f.seller, AMOUNT, NOW + 60, 60, 100),
        Err(Ok(Error::InvalidParties))
    );
    // Amount / fee / deadlines.
    assert_eq!(
        mk(&f.seller, &f.seller, &f.arbiter, 0, NOW + 60, 60, 100),
        Err(Ok(Error::InvalidAmount))
    );
    assert_eq!(
        mk(&f.seller, &f.seller, &f.arbiter, -5, NOW + 60, 60, 100),
        Err(Ok(Error::InvalidAmount))
    );
    assert_eq!(
        mk(
            &f.seller,
            &f.seller,
            &f.arbiter,
            AMOUNT,
            NOW + 60,
            60,
            10_001
        ),
        Err(Ok(Error::InvalidFee))
    );
    assert_eq!(
        mk(&f.seller, &f.seller, &f.arbiter, AMOUNT, NOW, 60, 100),
        Err(Ok(Error::InvalidDeadline))
    );
    assert_eq!(
        mk(&f.seller, &f.seller, &f.arbiter, AMOUNT, NOW + 60, 0, 100),
        Err(Ok(Error::InvalidDeadline))
    );
}

#[test]
fn resolve_split_validation_and_not_found() {
    let f = setup();
    let id = f.shipped();
    f.client().dispute(&id, &f.seller);
    assert_eq!(
        f.client().try_resolve(&id, &f.arbiter, &10_001u32),
        Err(Ok(Error::InvalidSplit))
    );
    assert_eq!(f.client().try_get_escrow(&999u64), Err(Ok(Error::NotFound)));
    assert_eq!(
        f.client().try_fund(&999u64, &f.buyer),
        Err(Ok(Error::NotFound))
    );
}

#[test]
fn fund_after_ship_deadline_rejected() {
    let f = setup();
    let id = f.create_default();
    f.set_time(NOW + 3_601);
    assert_eq!(
        f.client().try_fund(&id, &f.buyer),
        Err(Ok(Error::ShipDeadlinePassed))
    );
}

#[test]
fn multiple_escrows_are_independent() {
    let f = setup();
    let a = f.funded();
    let b = f.funded();
    assert_ne!(a, b);
    assert_eq!(f.client().escrow_count(), 2);
    f.client().mark_shipped(&a, &f.seller);
    f.client().confirm_release(&a, &f.buyer);
    // b untouched, still funded and disputable.
    assert_eq!(f.client().get_escrow(&b).state, State::Funded);
    f.client().dispute(&b, &f.buyer);
    f.client().resolve(&b, &f.arbiter, &10_000u32);
    assert_eq!(f.balance(&f.seller), 99_000 + AMOUNT);
}

#[test]
fn open_funding_by_unnamed_third_party() {
    let f = setup();
    // The seller creates the link naming no buyer; the stranger appears
    // nowhere in the creation terms.
    let id = f.create_default();
    assert_eq!(f.client().get_escrow(&id).buyer, None);
    let stranger_before = f.balance(&f.stranger);
    f.client().fund(&id, &f.stranger);
    let escrow = f.client().get_escrow(&id);
    assert_eq!(escrow.state, State::Funded);
    assert_eq!(escrow.buyer, Some(f.stranger.clone()));
    assert_eq!(f.balance(&f.stranger), stranger_before - AMOUNT);
    // The funder is now the buyer for the rest of the flow.
    f.client().mark_shipped(&id, &f.seller);
    assert_eq!(
        f.client().try_confirm_release(&id, &f.buyer),
        Err(Ok(Error::Unauthorized))
    );
    f.client().confirm_release(&id, &f.stranger);
    assert_eq!(f.client().get_escrow(&id).state, State::Released);
    assert_eq!(f.balance(&f.seller), 99_000);
}

#[test]
fn seller_and_arbiter_cannot_fund_own_escrow() {
    let f = setup();
    let id = f.create_default();
    assert_eq!(
        f.client().try_fund(&id, &f.seller),
        Err(Ok(Error::InvalidParties))
    );
    assert_eq!(
        f.client().try_fund(&id, &f.arbiter),
        Err(Ok(Error::InvalidParties))
    );
    // Rejected attempts leave the link open and buyerless.
    let escrow = f.client().get_escrow(&id);
    assert_eq!(escrow.state, State::Created);
    assert_eq!(escrow.buyer, None);
}

#[test]
fn second_fund_attempt_rejected() {
    let f = setup();
    let id = f.create_default();
    f.client().fund(&id, &f.buyer);
    // Neither the same buyer nor a new third party can fund it again.
    assert_eq!(
        f.client().try_fund(&id, &f.buyer),
        Err(Ok(Error::InvalidState))
    );
    assert_eq!(
        f.client().try_fund(&id, &f.stranger),
        Err(Ok(Error::InvalidState))
    );
    assert_eq!(f.client().get_escrow(&id).buyer, Some(f.buyer.clone()));
}

// ---- Quality-pass additions: deadline bounds, dispute windows, custody
// exactness, auth enforcement, terminal lockout, amount extremes. ----

#[test]
fn ship_deadline_and_confirm_window_are_capped() {
    let f = setup();
    let item = BytesN::from_array(&f.env, &[2u8; 32]);
    let mk = |ship_deadline: u64, window: u64| {
        f.client().try_create(
            &f.seller,
            &f.seller,
            &f.arbiter,
            &f.token,
            &AMOUNT,
            &ship_deadline,
            &window,
            &FEE_BPS,
            &f.fee_recipient,
            &item,
        )
    };
    let ninety_days = 90 * 24 * 60 * 60;
    // Exactly at both caps is allowed.
    assert!(mk(NOW + ninety_days, ninety_days).is_ok());
    // One second past either cap is not: a far-future ship deadline would
    // lock a funded buyer out of the expiry refund.
    assert_eq!(
        mk(NOW + ninety_days + 1, 600),
        Err(Ok(Error::InvalidDeadline))
    );
    assert_eq!(
        mk(NOW + 3_600, ninety_days + 1),
        Err(Ok(Error::InvalidDeadline))
    );
    assert_eq!(mk(u64::MAX, 600), Err(Ok(Error::InvalidDeadline)));
    // Failed creates do not consume ids.
    assert_eq!(f.client().escrow_count(), 1);
}

#[test]
fn contract_cannot_be_its_own_token_or_fee_recipient() {
    let f = setup();
    let item = BytesN::from_array(&f.env, &[3u8; 32]);
    let mk = |token: &Address, fee_recipient: &Address| {
        f.client().try_create(
            &f.seller,
            &f.seller,
            &f.arbiter,
            token,
            &AMOUNT,
            &(NOW + 3_600),
            &600u64,
            &FEE_BPS,
            fee_recipient,
            &item,
        )
    };
    assert_eq!(
        mk(&f.contract_id, &f.fee_recipient),
        Err(Ok(Error::InvalidParties))
    );
    assert_eq!(mk(&f.token, &f.contract_id), Err(Ok(Error::InvalidParties)));
    assert_eq!(f.client().escrow_count(), 0);
}

/// A token whose transfer is a no-op: the classic fake-token funding.
#[contract]
pub struct NoOpToken;

#[contractimpl]
impl NoOpToken {
    pub fn transfer(_env: Env, _from: Address, _to: Address, _amount: i128) {}
    pub fn balance(_env: Env, _id: Address) -> i128 {
        0
    }
}

#[test]
fn fake_token_funding_is_rejected_by_balance_check() {
    let f = setup();
    let fake = f.env.register(NoOpToken, ());
    let id = f.client().create(
        &f.seller,
        &f.seller,
        &f.arbiter,
        &fake,
        &AMOUNT,
        &(NOW + 3_600),
        &600u64,
        &FEE_BPS,
        &f.fee_recipient,
        &BytesN::from_array(&f.env, &[4u8; 32]),
    );
    assert_eq!(
        f.client().try_fund(&id, &f.buyer),
        Err(Ok(Error::TransferMismatch))
    );
    // The revert leaves the link open and buyerless.
    let escrow = f.client().get_escrow(&id);
    assert_eq!(escrow.state, State::Created);
    assert_eq!(escrow.buyer, None);
}

#[test]
fn dispute_after_ship_deadline_cannot_block_refund() {
    let f = setup();
    let id = f.funded();
    f.set_time(NOW + 3_601); // ship deadline passed, never shipped
                             // Neither side may dispute now: the seller must not freeze the refund,
                             // and the buyer's remedy is the full expiry refund.
    assert_eq!(
        f.client().try_dispute(&id, &f.seller),
        Err(Ok(Error::ShipDeadlinePassed))
    );
    assert_eq!(
        f.client().try_dispute(&id, &f.buyer),
        Err(Ok(Error::ShipDeadlinePassed))
    );
    let buyer_before = f.balance(&f.buyer);
    f.client().refund_expired(&id);
    assert_eq!(f.balance(&f.buyer), buyer_before + AMOUNT);
}

#[test]
fn dispute_window_closes_at_confirm_deadline() {
    let f = setup();
    // One second before the deadline a dispute still freezes release.
    let a = f.shipped();
    f.set_time(NOW + 599);
    f.client().dispute(&a, &f.buyer);
    assert_eq!(f.client().get_escrow(&a).state, State::Disputed);

    // At the deadline the window is closed and auto-release has been earned.
    f.set_time(NOW);
    let b = f.shipped();
    f.set_time(NOW + 600);
    assert_eq!(
        f.client().try_dispute(&b, &f.buyer),
        Err(Ok(Error::DisputeWindowClosed))
    );
    assert_eq!(
        f.client().try_dispute(&b, &f.seller),
        Err(Ok(Error::DisputeWindowClosed))
    );
    f.client().auto_release(&b);
    assert_eq!(f.client().get_escrow(&b).state, State::Released);
}

#[test]
fn boundary_timestamps_are_exact() {
    let f = setup();
    let id = f.create_default();
    // Funding and shipping are both allowed at exactly the ship deadline.
    f.set_time(NOW + 3_600);
    f.client().fund(&id, &f.buyer);
    // Refund is not yet available at the deadline itself.
    assert_eq!(
        f.client().try_refund_expired(&id),
        Err(Ok(Error::DeadlineNotReached))
    );
    f.client().mark_shipped(&id, &f.seller);
    assert_eq!(
        f.client().get_escrow(&id).confirm_deadline,
        NOW + 3_600 + 600
    );
    // Confirming after the confirm deadline (before anyone triggers
    // auto-release) pays out identically and stays allowed.
    f.set_time(NOW + 3_600 + 601);
    f.client().confirm_release(&id, &f.buyer);
    assert_eq!(f.balance(&f.seller), 99_000);
}

#[test]
fn full_fee_and_one_unit_amounts_sum_exactly() {
    let f = setup();
    // 100% fee: seller gets 0, fee recipient gets everything, no dust.
    let a = f.create(AMOUNT, 10_000);
    f.client().fund(&a, &f.buyer);
    f.client().mark_shipped(&a, &f.seller);
    f.client().confirm_release(&a, &f.buyer);
    assert_eq!(f.balance(&f.seller), 0);
    assert_eq!(f.balance(&f.fee_recipient), AMOUNT);
    assert_eq!(f.balance(&f.contract_id), 0);

    // One unit, dispute split 99.99% to seller floors to 0; buyer keeps 1.
    let b = f.create(1, FEE_BPS);
    f.client().fund(&b, &f.buyer);
    f.client().dispute(&b, &f.buyer);
    let buyer_before = f.balance(&f.buyer);
    f.client().resolve(&b, &f.arbiter, &9_999u32);
    assert_eq!(f.balance(&f.seller), 0);
    assert_eq!(f.balance(&f.buyer), buyer_before + 1);
    assert_eq!(f.balance(&f.contract_id), 0);
}

#[test]
fn large_amount_fee_math_is_exact() {
    let f = setup();
    // 10^30 units at 333 bps. Direct amount * bps still fits i128 here, so
    // the expected fee is computed independently of the contract's split
    // arithmetic.
    let amount: i128 = 1_000_000_000_000_000_000_000_000_000_000;
    StellarAssetClient::new(&f.env, &f.token).mint(&f.buyer, &amount);
    let id = f.create(amount, 333);
    f.client().fund(&id, &f.buyer);
    f.client().mark_shipped(&id, &f.seller);
    f.client().confirm_release(&id, &f.buyer);
    let expected_fee = amount * 333 / 10_000;
    assert_eq!(f.balance(&f.fee_recipient), expected_fee);
    assert_eq!(f.balance(&f.seller), amount - expected_fee);
    assert_eq!(f.balance(&f.contract_id), 0);
}

#[test]
fn gated_calls_fail_without_auth() {
    let f = setup();
    let id = f.shipped();
    // Remove every mocked authorization: require_auth must now fail host
    // auth for each actor-gated call, whoever the named caller is.
    f.env.mock_auths(&[]);
    let item = BytesN::from_array(&f.env, &[5u8; 32]);
    assert!(f
        .client()
        .try_create(
            &f.seller,
            &f.seller,
            &f.arbiter,
            &f.token,
            &AMOUNT,
            &(NOW + 3_600),
            &600u64,
            &FEE_BPS,
            &f.fee_recipient,
            &item,
        )
        .is_err());
    assert!(f.client().try_fund(&id, &f.buyer).is_err());
    assert!(f.client().try_mark_shipped(&id, &f.seller).is_err());
    assert!(f.client().try_confirm_release(&id, &f.buyer).is_err());
    assert!(f.client().try_dispute(&id, &f.buyer).is_err());
    assert!(f.client().try_resolve(&id, &f.arbiter, &5_000u32).is_err());
    assert!(f.client().try_cancel(&id, &f.seller).is_err());
    // Permissionless triggers need no auth at all: after the confirm
    // window, auto-release still pays the stored seller.
    f.set_time(NOW + 600);
    f.client().auto_release(&id);
    assert_eq!(f.balance(&f.seller), 99_000);
}

#[test]
fn insufficient_balance_fund_reverts_cleanly() {
    let f = setup();
    let poor = Address::generate(&f.env); // never minted anything
    let id = f.create_default();
    assert!(f.client().try_fund(&id, &poor).is_err());
    let escrow = f.client().get_escrow(&id);
    assert_eq!(escrow.state, State::Created);
    assert_eq!(escrow.buyer, None);
    // The link is still fundable by someone with the balance.
    f.client().fund(&id, &f.buyer);
    assert_eq!(f.client().get_escrow(&id).state, State::Funded);
}

#[test]
fn pooled_custody_tracks_live_escrows_exactly() {
    let f = setup();
    let a = f.funded();
    let b = f.funded();
    assert_eq!(f.balance(&f.contract_id), 2 * AMOUNT);
    f.client().mark_shipped(&a, &f.seller);
    f.client().confirm_release(&a, &f.buyer);
    // Exactly b's amount remains; a's payout took nothing of b's.
    assert_eq!(f.balance(&f.contract_id), AMOUNT);
    f.client().dispute(&b, &f.seller);
    f.client().resolve(&b, &f.arbiter, &10_000u32);
    assert_eq!(f.balance(&f.contract_id), 0);
    // Double resolve and every other transition on a terminal escrow fail.
    assert_eq!(
        f.client().try_resolve(&b, &f.arbiter, &5_000u32),
        Err(Ok(Error::InvalidState))
    );
    assert_eq!(
        f.client().try_refund_expired(&b),
        Err(Ok(Error::InvalidState))
    );
    assert_eq!(
        f.client().try_cancel(&b, &f.seller),
        Err(Ok(Error::InvalidState))
    );
}

#[test]
fn unknown_id_is_not_found_on_every_call() {
    let f = setup();
    let missing = 999u64;
    assert_eq!(
        f.client().try_mark_shipped(&missing, &f.seller),
        Err(Ok(Error::NotFound))
    );
    assert_eq!(
        f.client().try_confirm_release(&missing, &f.buyer),
        Err(Ok(Error::NotFound))
    );
    assert_eq!(
        f.client().try_auto_release(&missing),
        Err(Ok(Error::NotFound))
    );
    assert_eq!(
        f.client().try_dispute(&missing, &f.buyer),
        Err(Ok(Error::NotFound))
    );
    assert_eq!(
        f.client().try_resolve(&missing, &f.arbiter, &5_000u32),
        Err(Ok(Error::NotFound))
    );
    assert_eq!(
        f.client().try_refund_expired(&missing),
        Err(Ok(Error::NotFound))
    );
    assert_eq!(
        f.client().try_cancel(&missing, &f.seller),
        Err(Ok(Error::NotFound))
    );
}

// ---- Caparra 2.0 security-audit additions: bounded disputes, arbiter
// escalation bounds, wrong-token isolation, excessive amounts. ----

#[test]
fn dispute_expiry_bounds_a_silent_arbiter() {
    let f = setup();
    // Odd amount proves the fallback split floors to the seller and the
    // remainder (including the odd unit) goes to the buyer, summing exactly.
    let id = f.create(100_001, FEE_BPS);
    f.client().fund(&id, &f.buyer);
    f.client().dispute(&id, &f.buyer);
    let escrow = f.client().get_escrow(&id);
    assert_eq!(escrow.dispute_deadline, NOW + 30 * 24 * 60 * 60);
    // Before the deadline the fallback is closed and the arbiter window is
    // exclusive: a stranger cannot force the split early.
    f.set_time(NOW + 30 * 24 * 60 * 60 - 1);
    assert_eq!(
        f.client().try_expire_dispute(&id),
        Err(Ok(Error::DeadlineNotReached))
    );
    // At the deadline anyone may trigger; payout addresses are fixed.
    f.set_time(NOW + 30 * 24 * 60 * 60);
    let buyer_before = f.balance(&f.buyer);
    f.client().expire_dispute(&id);
    assert_eq!(f.client().get_escrow(&id).state, State::Resolved);
    assert_eq!(f.balance(&f.seller), 50_000);
    assert_eq!(f.balance(&f.buyer), buyer_before + 50_001);
    assert_eq!(f.balance(&f.fee_recipient), 0); // no fee on dispute paths
    assert_eq!(f.balance(&f.contract_id), 0);
    // Terminal: no double expiry, no late arbiter resolve, no refund.
    assert_eq!(
        f.client().try_expire_dispute(&id),
        Err(Ok(Error::InvalidState))
    );
    assert_eq!(
        f.client().try_resolve(&id, &f.arbiter, &10_000u32),
        Err(Ok(Error::InvalidState))
    );
    assert_eq!(
        f.client().try_refund_expired(&id),
        Err(Ok(Error::InvalidState))
    );
}

#[test]
fn expire_dispute_rejected_outside_disputed_state() {
    let f = setup();
    let id = f.shipped();
    assert_eq!(
        f.client().try_expire_dispute(&id),
        Err(Ok(Error::InvalidState))
    );
    assert_eq!(
        f.client().try_expire_dispute(&999u64),
        Err(Ok(Error::NotFound))
    );
    // Arbiter resolving inside the window still wins over the fallback.
    f.client().dispute(&id, &f.seller);
    f.client().resolve(&id, &f.arbiter, &10_000u32);
    f.set_time(NOW + 31 * 24 * 60 * 60);
    assert_eq!(
        f.client().try_expire_dispute(&id),
        Err(Ok(Error::InvalidState))
    );
    assert_eq!(f.balance(&f.seller), AMOUNT);
}

#[test]
fn arbiter_cannot_escalate_beyond_resolving_a_dispute() {
    let f = setup();
    let id = f.funded();
    // The arbiter is not a party: no shipping, confirming, disputing,
    // cancelling or resolving an undisputed escrow.
    assert_eq!(
        f.client().try_mark_shipped(&id, &f.arbiter),
        Err(Ok(Error::Unauthorized))
    );
    assert_eq!(
        f.client().try_confirm_release(&id, &f.arbiter),
        Err(Ok(Error::Unauthorized))
    );
    assert_eq!(
        f.client().try_dispute(&id, &f.arbiter),
        Err(Ok(Error::Unauthorized))
    );
    assert_eq!(
        f.client().try_cancel(&id, &f.arbiter),
        Err(Ok(Error::Unauthorized))
    );
    assert_eq!(
        f.client().try_resolve(&id, &f.arbiter, &10_000u32),
        Err(Ok(Error::InvalidState))
    );
    // Nor can the fee recipient act in any role.
    assert_eq!(
        f.client().try_dispute(&id, &f.fee_recipient),
        Err(Ok(Error::Unauthorized))
    );
    assert_eq!(f.client().get_escrow(&id).state, State::Funded);
    assert_eq!(f.balance(&f.contract_id), AMOUNT);
}

#[test]
fn escrows_in_different_tokens_are_isolated() {
    let f = setup();
    // A second, unrelated SAC: an escrow settling in it cannot pay out of
    // the first token's pooled balance and vice versa.
    let admin2 = Address::generate(&f.env);
    let token2 = f.env.register_stellar_asset_contract_v2(admin2).address();
    StellarAssetClient::new(&f.env, &token2).mint(&f.buyer, &10_000_000);
    let a = f.funded();
    let b = f.client().create(
        &f.seller,
        &f.seller,
        &f.arbiter,
        &token2,
        &AMOUNT,
        &(NOW + 3_600),
        &600u64,
        &FEE_BPS,
        &f.fee_recipient,
        &BytesN::from_array(&f.env, &[9u8; 32]),
    );
    f.client().fund(&b, &f.buyer);
    assert_eq!(f.balance(&f.contract_id), AMOUNT);
    assert_eq!(
        TokenClient::new(&f.env, &token2).balance(&f.contract_id),
        AMOUNT
    );
    f.client().mark_shipped(&a, &f.seller);
    f.client().confirm_release(&a, &f.buyer);
    assert_eq!(f.balance(&f.contract_id), 0);
    assert_eq!(
        TokenClient::new(&f.env, &token2).balance(&f.contract_id),
        AMOUNT
    );
}

#[test]
fn excessive_amount_cannot_create_an_unfunded_claim() {
    let f = setup();
    // i128::MAX is a valid create (no funds move) but funding it without
    // the balance reverts cleanly and leaves the link open and buyerless;
    // no payout path can be reached against other escrows' custody.
    let id = f.create(i128::MAX, FEE_BPS);
    assert!(f.client().try_fund(&id, &f.buyer).is_err());
    let escrow = f.client().get_escrow(&id);
    assert_eq!(escrow.state, State::Created);
    assert_eq!(escrow.buyer, None);
    assert_eq!(f.balance(&f.contract_id), 0);
}
