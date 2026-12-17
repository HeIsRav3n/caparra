# Caparra escrow contract

Soroban escrow for social-commerce sale links with **open funding**: the
seller creates a link naming no buyer, anyone with the link can fund it and
thereby becomes the buyer, the seller ships, the buyer confirms, funds
release. A dispute freezes the money
for an arbiter split; a seller who never ships is refunded automatically
after the ship deadline; a buyer who never confirms is bypassed by
auto-release after the confirm window.

One deployed contract holds many escrows (one per sale link, addressed by a
`u64` id). Deployed on Stellar **testnet**; see
[`DEPLOYMENT.md`](DEPLOYMENT.md) for the contract id and tx hashes, and
`scripts/evidence/last-run.txt` for a full labelled evidence run.

## State machine

```text
Created --fund--> Funded --mark_shipped--> Shipped
Shipped --confirm_release (buyer) / auto_release (anyone, after window)--> Released
Funded|Shipped --dispute (buyer or seller)--> Disputed --resolve (arbiter)--> Resolved
Funded --refund_expired (anyone, ship deadline passed, never shipped)--> Refunded
Created --cancel (seller)--> Cancelled
```

| Function | Caller | Notes |
|---|---|---|
| `create(creator, seller, arbiter, token, amount, ship_deadline, confirm_window_secs, fee_bps, fee_recipient, item_ref)` | seller (`creator` must equal `seller`) | No funds move and no buyer is named (`buyer` starts as `None`). Seller ≠ arbiter, amount > 0, fee ≤ 10,000 bps, ship deadline in the future and at most 90 days out, confirm window 1 second to 90 days, and neither `token` nor `fee_recipient` may be the escrow contract itself. `item_ref` is a 32-byte listing hash. |
| `fund(id, buyer)` | anyone except seller/arbiter | Open funding: the funder becomes the buyer (`buyer` is set to `Some(buyer)`; seller/arbiter funding their own escrow is `Error::InvalidParties`). Transfers `amount` of the settlement token (a SAC address) buyer → contract and verifies the contract balance rose by exactly `amount` (`Error::TransferMismatch` otherwise, reverting the whole tx), so a short-paying or no-op token cannot under-collateralise the pooled custody. Rejected after the ship deadline, and a second fund attempt is `Error::InvalidState`. |
| `mark_shipped(id, seller)` | seller | Before/at ship deadline; sets `confirm_deadline = now + confirm_window`. |
| `confirm_release(id, buyer)` | buyer | Seller gets `amount - fee`, fee recipient gets `fee = floor(amount * fee_bps / 10,000)`. |
| `auto_release(id)` | anyone | After `confirm_deadline`, same payout as confirm. Permissionless so a vanished buyer cannot trap the seller. |
| `dispute(id, caller)` | buyer or seller | From `Funded` (at/before the ship deadline) or `Shipped` (before the confirm deadline); freezes auto-release. A later dispute is `Error::ShipDeadlinePassed` / `Error::DisputeWindowClosed`, so it cannot block an earned refund or auto-release. |
| `resolve(id, arbiter, seller_bps)` | arbiter | `seller_bps` to seller, remainder refunded to buyer. No platform fee on disputes, so the split sums exactly. The arbiter has 30 days from the dispute opening. |
| `expire_dispute(id)` | anyone | Bounded-dispute fallback: at/after the 30-day dispute deadline with no arbiter decision, pays the disclosed 50/50 split (seller floored, remainder to buyer, no fee). Permissionless so a vanished arbiter cannot freeze funds. |
| `refund_expired(id)` | anyone | `Funded` and ship deadline passed: full refund to buyer. |
| `cancel(id, caller)` | seller | Only before funding (there is no buyer yet). |
| `get_escrow(id)` / `escrow_count()` | anyone | Read terms/state for link pages. |

Auth: every actor-gated call checks the caller against the stored role and
calls `require_auth`, so a wrong caller gets `Error::Unauthorized` and an
unsigned call fails host auth. Seller, arbiter and fee recipient are fixed
at creation and the buyer is fixed at funding, which is what makes the
permissionless triggers safe. Every transition emits a
typed contract event (`Created`, `Funded`, `Shipped`, `Released` with an
`automatic` flag, `Disputed`, `Resolved`, `DisputeExpired`, `Refunded`, `Cancelled`), each with
the escrow id as a topic. Arithmetic is checked (`bps_of` splits whole
10,000s and remainder so fee/split math cannot overflow i128); user-input
paths return a typed `Error` instead of panicking. Escrow entries are
persistent storage with TTL extension (entry and instance) on every write,
extending to roughly 30 days of ledgers. An escrow untouched past its TTL
archives; archival moves no funds and anyone can restore the entry with a
`RestoreFootprint` operation, after which transitions work as before.

## Design choices worth knowing

- **Open funding is the wedge.** `create` names no buyer, so a seller can
  post one sale link anywhere (a story, a group chat, a bio) without knowing
  who will buy. The first eligible funder becomes the buyer; funding is
  acceptance of the exact terms in the link. The seller and arbiter are
  barred from funding their own escrow (`Error::InvalidParties`), so a
  seller cannot wash-trade their own link or an arbiter cannot become a
  party to a dispute they would judge. Evidence step A proves it: the
  funder is a fresh account named nowhere at creation.

- **Settlement asset only inside the contract.** The escrow custodies one
  asset (a Stellar Asset Contract address, e.g. USDC SAC in production,
  native XLM SAC in most evidence steps). "Buyer pays in any asset" is
  converted *before* funding with a classic `PathPaymentStrictReceive`, so
  the buyer receives the exact escrow amount in the settlement asset and
  then funds. This keeps contract accounting exact and composes the classic
  DEX with Soroban instead of reimplementing swaps. Evidence step E runs it
  end to end (PAY → SETL → escrow → seller paid in SETL).
- **No-wallet seller = sponsored account + link-held key.** Soroban cannot
  create classic claimable balances, so claim onboarding is: generate a
  keypair for the seller, the platform sponsors the account reserve
  (`beginSponsoringFutureReserves` → `createAccount` with 0 XLM →
  `endSponsoringFutureReserves`), the claim link carries the key until the
  seller claims it. Evidence step F creates such a seller, who then creates
  their own sale link, ships, and is paid through the escrow. Honest limit: whoever holds the link holds the key
  until claimed/rotated, and the seller still needs a small XLM float (or
  fee-bump sponsorship) for transaction fees.
- **Arbiter trust is explicit.** The arbiter can split a disputed escrow
  arbitrarily between buyer and seller, but cannot take funds, cannot act
  without a dispute, and cannot touch undisputed escrows. In production the
  arbiter is the platform (or a multisig/smart-account delegation); the
  contract enforces the bounds, not the fairness.
- **Deadlines are ledger timestamps** (seconds) and bounded: the ship
  deadline is at most 90 days after creation and the confirm window at most
  90 days, so no escrow can lock funds behind a far-future deadline.
  Boundary rules: ship/fund/dispute-from-`Funded` allowed at
  `now == ship_deadline`; refund requires `now > ship_deadline`;
  auto-release allowed at `now == confirm_deadline`; dispute-from-`Shipped`
  requires `now < confirm_deadline`. Confirming after the confirm deadline
  (before anyone triggers auto-release) pays out identically and stays
  allowed.

## Toolchain (exact versions used)

| Tool | Version | Install |
|---|---|---|
| Rust | 1.100.1 stable, minimal profile | `curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs \| sh -s -- -y --profile minimal --default-toolchain stable` |
| Wasm target | `wasm32v1-none` | `rustup target add wasm32v1-none` |
| Stellar CLI | 30.0.1 | Prebuilt tarball: `https://github.com/stellar/stellar-cli/releases/download/v30.0.1/stellar-cli-30.0.1-x86_64-unknown-linux-gnu.tar.gz` (extract with `tar --no-same-owner -xzf`), or the official install script / `cargo install --locked stellar-cli@30.0.1` |
| soroban-sdk | `=30.0.0` (pinned in `escrow/Cargo.toml`) | via Cargo |
| Node / @stellar/stellar-sdk | Node 24 / `^17.5.0` | `cd scripts/evidence && npm install` |

soroban-sdk 30 requires building with `stellar contract build` from
stellar-cli v30+ (plain `cargo build --target wasm32v1-none` is rejected by
the SDK); the release profile in `escrow/Cargo.toml` sets
`overflow-checks = true` as the CLI requires.

## Build, test, deploy, evidence

```bash
# Unit tests (36 tests: happy path, open funding by an unnamed third party,
# seller/arbiter cannot fund, second fund rejected, fee math incl. 100% fee,
# one-unit and 10^30 amounts, dispute both directions and dispute-window
# closure, expiry refund, auto-release, unauthorized and unsigned callers,
# double transitions, create validation incl. deadline caps, fake-token
# funding rejected by the balance check, pooled-custody exactness,
# multi-escrow independence)
cd contracts/escrow && cargo test

# Build optimized wasm -> target/wasm32v1-none/release/caparra_escrow.wasm
stellar contract build --manifest-path Cargo.toml

# Deploy to testnet (fresh friendbot deployer, writes contracts/deployment.json)
cd ../../scripts/evidence && npm install && node deploy.mjs

# Full evidence run against the deployed contract (fresh accounts each run,
# ~2-3 minutes, prints labelled tx hashes + explorer links)
node scripts/evidence/run.mjs        # from the repo root
```

In an environment where the Stellar CLI can reach the RPC, the equivalent
CLI deploy is:

```bash
stellar keys generate deployer --network testnet --fund
stellar contract deploy \
  --wasm contracts/escrow/target/wasm32v1-none/release/caparra_escrow.wasm \
  --source-account deployer --network testnet
```

## Honest limitations

- Testnet only; no mainnet deployment, no audit. Do not custody real funds
  with this code as-is.
- The evidence path payment uses platform-issued PAY/SETL test assets with a
  market-maker offer we seed ourselves, because testnet has no guaranteed
  canonical-USDC DEX liquidity. The mechanism (strict-receive path payment,
  exact settlement amount, then fund) is the production one; production
  liquidity/slippage is not proven here.
- No partial shipments, no milestone splits, no delivery-proof oracle:
  `mark_shipped` is the seller's attestation, and the dispute/arbiter path
  is the remedy. That mirrors how informal social-commerce escrow works
  today, with the money movement made trustless.
- Claim-link key custody (above) and arbiter fairness (above) are trust
  assumptions the contract bounds but does not eliminate. A disputed escrow
  waits on the arbiter for at most 30 days: after that anyone can trigger
  `expire_dispute` and the disclosed 50/50 fallback split pays out, so a
  vanished arbiter delays but cannot freeze funds. The fee terms are seller-chosen and buyer-accepted at
  funding, including a 100% fee or a fee recipient equal to the seller or
  arbiter; the contract guarantees the split sums exactly, not that the
  terms are fair. The settlement token must still be the real SAC the
  buyer believes it is: the balance check proves the exact amount arrived,
  not that the asset has value.
