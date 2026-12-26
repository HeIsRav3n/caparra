# Caparra

**Trust should be programmable.**

Caparra is programmable trust infrastructure for online commerce, powered
by Stellar. It is the protection layer between buyers and sellers who do
not know each other.

| Pillar | What it does |
|---|---|
| Escrow | A Soroban contract holds the money until delivery. Nobody pays or ships first. |
| Proof of Commerce | Every step is a Stellar transaction anyone can verify (`#/verify`). |
| Dispute Resolution | Either side disputes. A named arbiter splits funds already held, and can never take them. |
| AI Intelligence | Builds the timeline, finds missing documents, flags conflicting dates, tracking numbers and amounts, and writes a neutral summary. Humans decide. AI never releases, refunds or declares guilt. |
| Reputation | Built only from verified outcomes on chain. No stars, no reviews. |
| Connect | Links, API, Telegram, CLI and MCP all share one core. Buyers sign in Freighter or any SEP-7 mobile wallet by QR; Caparra publishes a SEP-1 `stellar.toml`. |

**Demo:** on the homepage, click "Run both scenarios". You get a $500 laptop
bought from an Instagram seller that completes, and a second laptop deal
where the buyer disputes delivery and the AI review flags the conflicts.
Security evidence: [docs/security-report.md](docs/security-report.md).

**Live:** https://caparra.onrender.com
**Run in 10 minutes:** `npm start` from the repo root, then open the
printed local address. Overview loads the real testnet deals first.
Simulation is secondary, labelled practice money, never summed with
testnet amounts.
**Proof:** contract `CBTLGGKIBIBDKZN4ADCEM6GGQMLP65QDN2EL2S42FN4OJ4RDGQZPSYSZ`,
8 evidence escrows (0 to 7), 48 confirmed proof transactions, 36 contract tests, release and 1 percent fee by hash. The 2026-12-22 fresh proof is escrow 6, a no-wallet seller paid in XLM, and escrow 7 settling in Circle testnet USDC. All 48 proof hashes plus contract upload and deploy (50 total) were rechecked successful on Horizon on 2026-12-22. Full table: [docs/proof.md](docs/proof.md). In the app, one click from the hero: Proof page. Public verification: `#/verify?c=6` with QR, Proof of Commerce timeline and evidence hash checker. Master specification audit: [docs/master-spec-audit-2026-12-24.md](docs/master-spec-audit-2026-12-24.md). Threat model: [THREAT_MODEL.md](THREAT_MODEL.md).

| Closed escrow today | Caparra |
|---|---|
| Roughly 1.5 to 4.05 percent in published escrow fees in the markets we measured, with flat fee and capped exceptions, each locked to one country, currency or app | 1 percent demo fee on release only, open link, testnet labelled. A demo parameter on testnet, before arbiter, cash out and compliance costs; no user has paid it yet |

Honest bounds: testnet only, no real money yet, USDC proven by script on testnet but not in the web picker, MCP local
and prepare only, hosted API planned, unaudited, no users yet. Full
status truth: [docs/limitations.md](docs/limitations.md). Agent and MCP
detail: [docs/mcp-and-agents.md](docs/mcp-and-agents.md). Connect:
[docs/connect-api.md](docs/connect-api.md).

Caparra is the Italian word
for the earnest deposit: money set aside to bind a deal until it
completes, here in a link anyone can fund. A seller shares one link for
a sale agreed in chat. Anyone with the link can fund it, in the asset
they hold. The money waits in a Stellar escrow contract while the seller
ships. The buyer confirms delivery and the funds release. If a deal goes
wrong, either side opens a dispute and a named arbiter decides the
split. The arbiter never holds the money. A seller who has never owned
a wallet can claim through the link and get paid.

Escrow for social selling already exists, and this README names the
services that prove it. Each one works inside one country, one
currency, one app or one identity system. Caparra is built for the sale
that crosses those lines, or where neither side wants to join anything
first. Built for Stellar Hacks: Full Orbit.

![Caparra landing on a phone](docs/9.0-landing-light-390.png)
![Caparra overview on a phone](docs/9.0-overview-light-390.png)

## Proof first

> **Mainnet:** an owner-only proof is scripted, not a launch. [scripts/evidence/mainnet-proof.mjs](scripts/evidence/mainnet-proof.mjs) deploys the identical wasm (sha256 checked against testnet) and runs one 1 XLM deal between the team's own accounts, recorded in `contracts/deployment.mainnet.json`. The contract is not independently audited, so Caparra is not open for public mainnet use. The same script ran end to end as a testnet rehearsal (`REHEARSE=1`) on 2026-12-26.

Contract on Stellar testnet:
`CBTLGGKIBIBDKZN4ADCEM6GGQMLP65QDN2EL2S42FN4OJ4RDGQZPSYSZ`
([explorer](https://stellar.expert/explorer/testnet/contract/CBTLGGKIBIBDKZN4ADCEM6GGQMLP65QDN2EL2S42FN4OJ4RDGQZPSYSZ))

Scripted runs exercised eight escrows on testnet (0 to 7) with 48 proof
transactions (34 in the original evidence run, escrows 0 to 5, plus 14 in
the 2026-12-22 fresh proof, escrows 6 and 7), every one confirmed successful, with the state after each step and the
exact payout balance deltas asserted by the runner, not just printed. The full labelled output is saved in
[scripts/evidence/last-run.txt](scripts/evidence/last-run.txt) and any
judge can rerun it. Headline hashes, each openable on the explorer:

| Path | Transaction |
|---|---|
| Open funding: buyer named nowhere at creation funds the link | [041ec6f8](https://stellar.expert/explorer/testnet/tx/041ec6f82f7c5d42308e5b95c706f5d8517e12429aba65bfc17e9dde2e9d7f63) |
| Confirm and release, seller paid minus fee | [8c7b9775](https://stellar.expert/explorer/testnet/tx/8c7b9775e0c3db6200f9561ea5766fe1d3c9ba23eb649150ae685bf973c02835) |
| Dispute resolved by arbiter, 70 and 30 split | [77caa5d3](https://stellar.expert/explorer/testnet/tx/77caa5d3254074383c876e3e961429929df387a4957758c3b646a37bcfa20249) |
| Never shipped, buyer refunded in full | [6b376e18](https://stellar.expert/explorer/testnet/tx/6b376e18cf6368ef8a9efb05adc17eb99691c78e4129af67d7aff920bbd06e21) |
| Buyer silent, auto release after window | [c3934689](https://stellar.expert/explorer/testnet/tx/c3934689eb77fbc8a0e3138b47d542cd7985d9addaba25fbc8626c332958134c) |
| Buyer pays in another asset, exact settlement received | [d80db6c9](https://stellar.expert/explorer/testnet/tx/d80db6c9a992899ddb3861ef80091d474a13ac03e2a8abfdbb87e40e775959d8) |
| Seller with no wallet gets a sponsored account | [7c64068c](https://stellar.expert/explorer/testnet/tx/7c64068cc902c3f98bac23e8f21b47e7af6410c87ea7a5e95a8153be5e28e872) |
| That seller ships and is paid | [e50c1ff6](https://stellar.expert/explorer/testnet/tx/e50c1ff6d0aecd3b33042c45c66bd2d0c05b7a6d42ca87012d75248f12663222) |
| Fresh no-wallet seller paid, escrow 6, 2026-12-22 | [e9002bdc](https://stellar.expert/explorer/testnet/tx/e9002bdc477c2f922655d86437857768d7e15796fdd3db0ad43646aa7a78c3c4) |
| Circle testnet USDC release, escrow 7, 2026-12-22 | [9893ecdf](https://stellar.expert/explorer/testnet/tx/9893ecdfa51d6d6de2c1357d333a104d527f802efd01616228f02b808e9c5851) |

Every one of the 48 proof transactions (34 original evidence plus 14 fresh
proof) is listed by escrow in [docs/proof.md](docs/proof.md).

Connect client tests: 15 unit tests passing, plus a live testnet
read integration test that reads escrows 0 to 4, flags the escrow
settling outside the asset registry, proves the product link reader
refuses it, and verifies the release hash on Horizon. All 48 proof
hashes, plus contract upload and deploy, were rechecked on Horizon on
2026-12-22 and every one reports successful (50 of 50). The full verification record, journeys,
responsive widths, bundle sizes, and blocked items sit in
[docs/verification-2.0.md](docs/verification-2.0.md).

Contract unit tests: 36 passing, covering the happy path, open funding
by a buyer named nowhere at creation, seller and arbiter barred from
funding their own escrow, fee math including a 100 percent fee and a
10^30 amount, dispute splits and dispute window closure, auto release
timing, expiry refund, unauthorized and unsigned callers, double
transitions, deadline caps, fake token funding rejected by the exact
balance check, and pooled custody exactness.

## How to run

One command from the repo root:

```bash
npm start
```

That installs the web dependencies and starts the app. Open the printed
local address. The judge demo runs with zero setup: walk the buyer,
seller and arbiter roles in one browser, fund a sale, mark it shipped,
confirm delivery, and watch the timeline. Testnet is the default judge path and loads real deals first. Simulation is secondary labelled practice. Testnet mode runs the same loop as real
calls to the deployed contract: create, open funding by whoever opens
the link, ship, confirm, dispute and resolve, each with an explorer
hash in the timeline. Testnet links carry the contract escrow id, so
a link opened on a fresh device reads the sale state from chain and
can fund it there.

To rerun the on chain evidence against the deployed contract:

```bash
npm run evidence
```

Fresh friendbot accounts, no secret keys, no environment variables.
Expect a few minutes while testnet confirms each step.

To run the contract tests (needs Rust and the wasm target; exact
versions and install commands are in contracts/README.md):

```bash
npm run test:contract
```

To run the Connect client tests, and the live testnet read
integration test:

```bash
npm run test:connect
CAPARRA_CONNECT_INTEGRATION=1 npm run test:connect
```

## The problem, with receipts

Social selling is worldwide, and so is the fraud inside it. In the
United States, people reported losing 2.1 billion dollars to scams
that started on social media in 2025, and shopping scams were the
most reported kind, with more than 40 percent of victims saying it
began when they ordered something seen in an ad [FTC 2026]. That
total covers every scam type, and investment scams took the largest
share of the money, so it is proof of the channel risk, not a
shopping loss figure. Juniper Research forecast that fraudulent
ecommerce transactions for physical goods would reach 10 billion
dollars globally in 2025 [Juniper 2025]. That is a forecast for all
ecommerce, not social commerce alone, and it is labelled that way
wherever we cite it.

Nigeria is one measured market that shows the pattern in detail.
GSMA surveyed small firms already selling online across six African
markets and found that 56 percent of the Nigerian firms relied only
on social media to sell [GSMA 2023]. Visa found that 83 percent of
surveyed Nigerian consumers had bought directly through social
media, that 51 percent had faced a financial scam in the prior year,
and that 57 percent of those scammed said it happened on social
media [Visa 2026]. DHL surveyed online shoppers in 29 countries and
found 86 percent of its Nigerian respondents had bought through
Facebook and 64 percent through Instagram, against a global Facebook
figure of 63 percent [DHL 2026]. So buyers must either prepay a
stranger by transfer with no recourse, or demand pay on delivery and
push the risk onto the seller. That fix leaks too. Jumia disclosed
that failed deliveries were 25 percent of its gross cash on delivery
orders in 2025 [Jumia 2026].

Escrow services now charge for the middle ground, country by
country. EscrowPay takes 2.3 percent from the buyer and 1.75 percent
from the seller inside WhatsApp in naira only [EscrowPay 2026], and
OPay began rolling out Shield Pay escrow to invited users in
November 2026 [OPay coverage 2026]. TrustLink offers an escrow link
with Mobile Money payouts in Ghana. Handover holds funds through
TradeSafe in South Africa. Confam Safe Pay and the Commitment app
serve Nigeria. Demand is proven in market after market. What is
missing is an open link. Caparra lets a buyer anywhere fund one
link in the asset they hold, lets a seller with no wallet claim after
delivery, and gives an arbiter a bounded role when a deal goes
wrong. Nobody has to join the same app, bank or country first.

Full validation, source table and a list of figures we refused to
print: [docs/validation.md](docs/validation.md).

## How Caparra compares

Checked against public pages and launch coverage in December 2026.
Cells marked unverified could not be confirmed from a public source,
so we say so instead of guessing. Full notes and links sit in
[docs/validation.md](docs/validation.md).

| Service | Open link anyone can fund | Any asset | Seller needs no wallet or account | Country and currency lock | Fee |
|---|---|---|---|---|---|
| EscrowPay (Nigeria) | No. WhatsApp deal, both sides verify identity first | No. Naira bank transfer | No wallet, but a NIN identity check before the first deal | Nigeria, naira only | Buyer 2.3 percent and seller 1.75 percent, each capped at 10,000 naira |
| OPay Shield Pay (Nigeria) | No. Request inside the OPay app, invite rollout from November 2026 | No. OPay account balance | No. Seller needs an OPay account | Nigeria, OPay accounts on both sides | No fee published at launch |
| TrustLink (Ghana) | Link yes. Whether anyone with the link can fund is unverified | No. Mobile Money | Unverified. Seller dashboard and Mobile Money payout are shown | Ghana, Mobile Money | Ghana fee unverified. A Kenya service of the same name publishes 2.5 percent |
| Handover (South Africa) | Link yes, but both sides sign in with an email code | No. Local payment into escrow | No wallet, but email sign in is required | South Africa. Funds held by TradeSafe | Buyer protection fee of 3 percent, with a minimum and maximum |
| Confam Safe Pay (Nigeria) | Unverified. Account based Safe Pay deal | No. Naira, partner bank holds funds | No. Confam account, with account levels | Nigeria, naira | 2.5 percent of the deal, never more than 25,000 naira |
| Commitment app (Nigeria) | No. Deal created in the app, second party invited | No. Naira wallet through Flutterwave | No. App account required | Nigeria, naira | 110 to 250 naira by deal size, plus 1.4 percent capped at 2,000 naira on card funding |
| Caparra | Yes. Anyone with the link can fund, buyer set at fund time | Path payment conversion proven with stand in assets and into Circle testnet USDC by script. XLM settlement tested in the web app | No wallet or account to start. Sponsored account proven in evidence, production claim flow planned | None in the design. Settlement asset is chosen per sale, product support stated in the registry | 1 percent in the demo contract, set by fee_bps at creation, release only |

Two honest notes on that table. Handover describes courier delivery
in its terms, and its site says courier delivery is not switched on
yet, with sales collected in person today. The Kenya TrustLink fee
comes from a Kenyan service of the same name, and we could not verify
it is the same company as the Ghana one, so the Ghana fee stays
unverified.

## How it works

1. The seller creates a sale link: item, price, settlement asset,
   deadlines, fee, arbiter. No buyer is named at creation.
2. Anyone with the link can fund the escrow, and the buyer is set at
   fund time. A buyer holding a different asset converts at funding
   time with a path payment, so the escrow receives the exact
   settlement amount.
3. The seller sees funded status and ships. Shipping starts the
   confirm window.
4. The buyer confirms delivery and the contract pays the seller minus
   the disclosed fee. If the buyer goes silent, anyone can trigger
   auto release once the window passes.
5. If the seller never ships, the buyer reclaims the full amount
   after the ship deadline. Refunds are whole; the fee only applies
   on release.
6. Either side can dispute inside its window. Funds freeze, the
   arbiter chooses the split within 30 days, the contract pays it
   out exactly with no fee. If the arbiter stays silent past 30
   days, anyone can trigger the disclosed half and half fallback, so
   silence cannot freeze the money forever. The arbiter cannot take
   the money and cannot act outside a dispute.
7. A seller with no wallet can be paid through the link. Sponsored
   account creation with no XLM needed up front is proven in the
   evidence run. The web claim step reads the payout back, and the
   production securing flow is planned, stated plainly below.

Design detail, state machine, fee model and trust model:
[DESIGN.md](DESIGN.md). Contract design and build notes:
[contracts/README.md](contracts/README.md). Deployment record:
[contracts/DEPLOYMENT.md](contracts/DEPLOYMENT.md).

## Why Stellar

Fees under a cent make small tickets viable. Soroban holds the state
machine and the funds with deadlines enforced by code. Path payments
let the buyer pay in the asset they hold while the seller settles in
the asset she chose. Sponsored reserves onboard a seller with no
wallet and no XLM. Classic Stellar primitives compose with the
contract instead of being replaced by it. That composition is the
product.

## Honest caveats

- Testnet only, unaudited. Nothing here has touched real money.
- The web testnet screens call the deployed contract directly for
  create, fund, ship, confirm, dispute and resolve. Demo role keys
  live in browser storage so a judge needs no wallet; they only sign
  the calls the contract authorises for that role. Custody is the
  contract, never the keys. Production keys belong in smart
  accounts, not a web page.
- Testnet links carry the contract escrow id and read sale state
  from chain on any device. The seller and arbiter demo keys still
  live on the creating device, so those role actions run there;
  funding works from the device that opens the link.
- The web UI settles in testnet XLM, and the buyer can pay in DEMO,
  a testnet stand in asset seeded fresh for the sale, converted by a
  path payment strict receive into the exact settlement amount in
  the screens. A buyer with their own testnet wallet can also fund
  and confirm by signing the transaction in Freighter or any Stellar
  wallet; the zero setup demo account path stays the default.
- Listing words and an optional photo link ride in the share link so
  a fresh device shows the real sale. They are display only, checked
  against the hash stored on chain, and a mismatch is flagged.
  Amount, parties and state always come from the contract.
- The path payment flows use self seeded test assets because
  testnet has no guaranteed stablecoin liquidity. The mechanism is
  the production one; liquidity and slippage are unproven.
- The claim link is a bearer credential until the seller secures the
  account. Whoever holds the link holds the key. The interface says
  so and prompts her to secure it after claim.
- Open funding is live in the redeployed contract: the evidence
  run funds and confirms from an account named nowhere at creation,
  and the screens fund the same way.
- Any asset means any Stellar asset with a path payment route to the
  settlement asset. It does not mean any currency in the world, and
  cash out to local money still needs an anchor or exchange.
- No country lock in the design is not a claim that Caparra is
  licensed or legally available everywhere. Real money use needs
  legal review market by market.
- The arbiter is a bounded trust assumption, not a judge of evidence.
  The chain guarantees neither side can take the money alone and the
  arbiter cannot take it at all. It cannot verify what was inside
  the parcel.
- Demo keys live in the browser in testnet mode. Fine for judging,
  never for real money.
- The demo arbiter key is generated on the seller device, disclosed
  in the arbiter view. The demo proves the contract bounds on an
  arbiter, not arbiter independence. Production needs the arbiter
  signing from their own device or account.
- Dispute resolution in the web UI is all or nothing. Partial splits
  live in the contract and the evidence run. Resolve statements and
  evidence fingerprints are local to one device in this build.
- Connect is a client library and playground in the repository, with
  webhook signature checking and idempotency as tested local
  reference code. There is no hosted API, no API keys, and no
  webhook delivery yet. The specification and status labels sit in
  docs/connect-api.md and docs/limitations.md.
- Dependency vulnerability status is unverified: the registry audit
  endpoint returns 403 policy denied in the build environment.
  Lockfiles are committed and versions are current generation.

## Layout

- `web/` React and Vite frontend, mobile first, judge demo built in.
- `web/src/connect/` typed Connect client, write intents, webhook and
  idempotency reference code, agent policy, tests.
- `contracts/escrow/` Soroban escrow contract in Rust with tests.
- `scripts/evidence/` rerunnable testnet evidence and deployment.
- `docs/validation.md` stage one validation with sources.
- `docs/architecture.md` system map and trust boundaries.
- `docs/connect-api.md` Connect client and planned API specification.
- `docs/deployment.md` hosting instructions and required headers.
- `docs/limitations.md` feature status table, limitations, risks.
- `docs/verification-2.0.md` final verification record.
- `DESIGN.md` technical design and trust model.

## Ecosystem: CLI, MCP, Telegram, Watchtower

One trust layer, every platform. The CLI, MCP server, Telegram bot
logic, Telegram Mini App (`#/telegram`) and Watchtower all call one
shared core (`ecosystem/src/core.mjs`): real testnet reads and
prepare-only drafts with explicit human confirmation. No interface
signs, releases, refunds or resolves. Hosted API, auth and bot
registration are planned, not built. Guides and honest status:
[docs/ecosystem](docs/ecosystem/README.md).
