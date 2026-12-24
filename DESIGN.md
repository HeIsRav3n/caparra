# Caparra design

Caparra is the open escrow link: any country, any asset, no app, no
wallet, release proven by hash. It serves social commerce everywhere:
Instagram, WhatsApp and TikTok sellers, Facebook Marketplace listings,
and any sale agreed in chat between strangers, in any country. A
seller shares one link for the sale, anyone with the link can fund it,
the money sits in a Stellar escrow contract, the seller ships, the
buyer confirms delivery, and the funds release. If something goes
wrong, either side opens a dispute and a named arbiter decides the
split.

Escrow for social selling already exists in single country, single
currency and single app forms. The design wedge here is openness: no
shared app, bank, country or currency is required before the sale can
be protected, and the seller can start with no wallet at all.

Caparra, the Italian earnest deposit, is the chosen working brand
while alternative names keep being checked separately, so it stays
one token that can be swapped in a single pass. Tagline: the deposit
that seals the deal, held by code until it lands.

## Why Stellar is load bearing

- Fees under a cent make small tickets viable. Escrow on a chain with
  dollar level fees cannot serve a twenty dollar sale.
- Soroban holds the escrow state machine and the funds, with deadlines
  enforced by the contract rather than by a company holding a balance.
- Path payments let the buyer pay with an asset they already hold while
  the escrow settles in the asset the seller chose.
- Sponsored reserves let a seller with no wallet and no XLM receive an
  account through a claim link, so onboarding needs no seed phrase and
  no prior crypto balance.
- Classic Stellar primitives compose with the contract instead of being
  replaced by it. That composition is the product.

## Actors

- Buyer: whoever funds the link. The buyer is not named at creation
  and is set at fund time. Confirms delivery, can dispute.
- Seller: creates the sale link, marks shipped, receives release, can
  dispute. May start with no wallet at all.
- Arbiter: named at creation, only acts inside a dispute, decides the
  split between seller payout and buyer refund. The arbiter never holds
  funds and cannot move money outside a dispute.
- Platform: takes a disclosed fee in basis points on release only.
  Refunds are whole. The fee recipient is fixed at creation and visible
  to both sides before funding.

## State machine

States: Created, Funded, Shipped, Released, Disputed, Resolved, Refunded,
Cancelled.

- create: the seller sets the sale terms, arbiter, settlement asset,
  amount, ship deadline, confirm window and fee. No buyer is named.
  State Created. No funds move. The ship deadline is at most 90 days out
  and the confirm window at most 90 days, so funds cannot be locked
  behind a far-future deadline.
- fund: anyone with the link transfers the full amount into the
  contract, and that funder becomes the buyer of record for confirm,
  dispute and refund rights. State Funded. Funding is all or nothing;
  partial funding does not exist, and a second funding is rejected. The
  contract verifies its balance rose by exactly the escrow amount, so a
  short-paying token cannot under-collateralise the pooled custody.
- mark shipped: seller only, before the ship deadline. Starts the
  confirm window. State Shipped.
- confirm release: buyer only, from Shipped. Pays seller minus fee.
  State Released.
- auto release: anyone may trigger once the confirm window passes with
  no dispute. Same payout as confirm. This protects the seller from a
  buyer who receives goods and goes silent.
- dispute: buyer or seller, from Funded at or before the ship deadline
  or from Shipped before the confirm deadline. Freezes auto release
  and expiry refund. State Disputed. A dispute opened after its window
  is rejected, so it cannot block a refund or auto release the other
  side has already earned.
- resolve: arbiter only, from Disputed. Splits the held amount by basis
  points between seller and buyer; no platform fee is taken on a disputed
  escrow, so the split sums exactly to the held amount. Terminal.
- refund expired: if the ship deadline passes while still Funded, the
  buyer reclaims the full amount. State Refunded. This protects the
  buyer from a seller who never ships.
- cancel: the seller before funding. State Cancelled. Once funded, the
  sale can only end by release, refund or dispute resolution.

Every transition emits an event and rejects callers without the required
role. Terminal states reject all further transitions. Amounts use checked
arithmetic. Deadlines compare against ledger time.

## Open funding

The link is open by design. Creation records the seller and the sale
terms only. The buyer is set at fund time, to the account that
actually funds the escrow, and every later buyer right (confirm,
dispute, expiry refund) belongs to that account. This matches how
social sales really happen: a seller posts or sends one link without
knowing which follower, group member or cross border buyer will pay,
and the first full funding settles the question. It also means the
link itself is the invitation, so a seller who wants a private sale
shares it privately, and the terms, amount, fee and arbiter are all
visible before anyone funds.

Open funding is implemented in the deployed contract and the web
screens: buyer is an option set by fund, seller and arbiter are
barred from funding their own escrow, and a second funding is
rejected. Contract identifiers and transaction hashes live in the
README proof section and the deployment record, not restated here.

## Any asset payment

The escrow settles in one asset chosen at creation, normally a stablecoin
or XLM. A buyer holding something else converts at funding time with a
path payment strict receive, so the escrow always receives the exact
settlement amount and the buyer sees the exact cost in their own asset
before signing. Conversion happens before funds enter the contract, which
keeps the contract single asset and auditable. The evidence script
demonstrates the path payment leg on testnet and states its limits.

## No wallet seller claim

Soroban contracts cannot create classic claimable balances, so the claim
flow uses sponsored reserves instead. The seller receives a claim link.
Opening it generates a keypair in the browser and a relayer submits a
sponsored account creation, so the seller needs no XLM and no prior
wallet. The release then pays that account. The link carries the secret
in the URL fragment, which never reaches a server. Honest limit: whoever
holds the link holds the account, so the link is a bearer credential
until the seller moves funds or rotates the signer. The interface says
this plainly and prompts the seller to secure the account after claim.

## Arbiter and dispute design

The arbiter is a bounded role, not a custodian. Funds sit in the contract
from funding to terminal state. The arbiter can only act after a dispute
opens and can only choose a split of the held amount between the two
parties. In production the arbiter is a named service or community figure
both sides accept at creation; the contract does not pretend to judge
evidence. What the chain guarantees is that neither side can take the
money unilaterally and the arbiter cannot take it at all. The dispute is
bounded: the arbiter has 30 days to decide, and if that window expires
unresolved anyone can trigger the disclosed 50/50 fallback split, so no
dispute can freeze funds forever.

## Fee model

A basis point fee on release, disclosed before funding, taken from the
seller payout. The demo contract runs at 1 percent (100 basis points),
set per sale through the fee_bps creation parameter. No fee on refund, no fee on a dispute
decision or the dispute expiry fallback, no listing fee, no subscription. The model only earns when a sale
completes, which aligns the platform with completed trades rather than
locked funds. The exact rate is a business decision; the contract treats
it as a creation parameter bounded at 10000 basis points and disclosed
in the terms before funding, and the product surfaces pin the standard
100 basis points and refuse links carrying anything else.

## What we deliberately do not build

- No marketplace, listings, search or discovery. The sale is agreed in
  chat; Caparra only carries the trust.
- No custody of keys for buyers. Signing stays in the browser or wallet.
- No fiat ramp. Cash out through anchors is a named next step, not a
  demo dependency. Any asset means any Stellar asset with a path
  payment route to the settlement asset, not any currency in the
  world.
- No claim of legal availability everywhere. The design has no
  country or currency lock, and real money use still needs legal
  review market by market.
- Reputation is built only from verified deal outcomes (completed,
  refunded, disputed, resolved). No stars, no reviews, no invented score.
- No partial payments, instalments or multi item carts. One link, one
  sale, one amount.

## Trust model, stated plainly

The contract removes the need to trust the other party with money before
delivery. It does not remove the need to trust the arbiter inside a
dispute, and it cannot verify that a parcel contained what was promised.
Deadlines bound both sides: the seller must ship in time or the buyer
refunds in full; the buyer must confirm or dispute in time or the seller
is paid. Those two bounds are the whole mechanism, and they are enforced
by code rather than by a support ticket.
