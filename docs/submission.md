# Caparra

**Trust should be programmable.**

## One liner

Caparra is programmable trust infrastructure for online commerce, powered by Stellar: escrow, proof of commerce, dispute resolution, AI evidence review, outcome based reputation, and one core that connects links, APIs, Telegram, the CLI and AI agents.

## The six pillars

1. **Escrow.** A Soroban contract holds the money until delivery. Nobody pays or ships first.
2. **Proof of Commerce.** Every step is a Stellar transaction, verifiable at `#/verify`.
3. **Dispute Resolution.** Either side disputes, funds freeze, a named arbiter splits money already held and can never take it. A silent arbiter times out by contract.
4. **AI Intelligence.** Builds the timeline, detects missing documents, flags conflicting dates, tracking numbers and amounts, explains why human review is needed and writes a neutral dispute summary. It never releases, refunds or declares guilt. It runs locally and deterministically, so every finding shows its basis.
5. **Reputation.** Built only from verified outcomes: completed, refunded, disputed, resolved. No stars, no reviews, no invented score. Testnet profiles come from chain and are never merged with practice deals.
6. **Connect.** Links, typed API client, Telegram, CLI and an MCP server share one core. Agents read and prepare; humans sign.

## Demo in one click

On the homepage, click **Run both scenarios**. Scenario one: Emma buys a $500 laptop from an Instagram seller, funds 500 USDC, the seller ships with a DHL receipt, she confirms and funds release. Scenario two: a second laptop deal where the buyer says it never arrived. The AI review flags a receipt dated before funding, two different tracking numbers, a 520 USD claim against 500 held, and missing proof of delivery, then hands a neutral summary to the human arbiter. The Reputation page updates from both outcomes.

## Fields to fill at submission time

* Repo URL: https://github.com/HeIsRav3n/caparra (private until flipped public at submission for judging).
* Demo video URL: optional for Full Orbit, add only after the final build recording is uploaded and checked.
* Live demo URL: https://caparra.onrender.com (Render static site, first deploy verified 2026-12-17 EST: HTTP 200, title and assets served). Local route also works: run npm start from the repo root.

## Problem

She will not pay before delivery. You will not ship before payment.

That standoff sits inside sales agreed in chat threads and comment sections every day. Instagram and WhatsApp sellers, TikTok shops and Facebook Marketplace listings all face the same shape. The shop is a phone. The payment is a leap of faith.

The risk is measured. In the United States, people reported losing 2.1 billion dollars to scams that started on social media in 2025. Shopping scams were the most reported kind, and more than 40 percent of victims said the loss began when they ordered something seen in an ad. That total covers every scam type, and investment scams took the largest share of the money, so we cite it as proof of channel risk, not as a shopping loss figure. Source: FTC Consumer Sentinel Network, Data Spotlight, April 2026.

Juniper Research forecast that fraudulent ecommerce transactions for physical goods would reach 10 billion dollars globally in 2025. That is a forecast for all ecommerce, not social commerce alone, and we label it that way wherever we cite it. Source: Juniper Research, January 2025.

Nigeria is one measured market that shows the pattern in detail. GSMA surveyed small firms already selling online across six African markets and found that 56 percent of the Nigerian firms relied only on social media to sell. Visa found that 83 percent of surveyed Nigerian consumers had bought directly through social media, that 51 percent had faced a financial scam in the prior year, and that 57 percent of those scammed said it happened on social media. DHL surveyed online shoppers in 29 countries and found 86 percent of its Nigerian respondents had bought through Facebook and 64 percent through Instagram, against a global Facebook figure of 63 percent. Nigeria is evidence for a worldwide pattern. It is not the boundary of the product.

So buyers prepay a stranger with no recourse, or demand pay on delivery and push the risk onto the seller. That fix leaks too. Jumia disclosed that failed deliveries were 25 percent of its gross cash on delivery orders in 2025.

Full sources, survey populations and a list of figures we refused to print sit in docs/validation.md.

## The category already exists. The open link is the wedge.

Escrow for social selling already exists, and we name the services that prove it. EscrowPay serves Nigeria inside WhatsApp in naira only, with identity checks. OPay Shield Pay serves Nigeria inside the OPay app. TrustLink offers an escrow link with Mobile Money payouts in Ghana. Handover holds funds through TradeSafe in South Africa. Confam Safe Pay and the Commitment app serve Nigeria.

Each one works inside one country, one currency, one app or one identity system. Caparra is built for the sale that crosses those lines, or where neither side wants to join anything first. We do not claim to be first. We do not claim the category is empty. Demand is proven in market after market. What is missing is an open link.

The comparison table in the README checks each incumbent against public pages and launch coverage from December 2026. Cells we could not confirm from a public source are marked unverified instead of guessed.

## Solution

A seller shares one link for a sale agreed in chat. Anyone with the link can fund it, in the asset they hold. The money waits in a Stellar escrow contract while the seller ships. The buyer confirms delivery and the funds release. If a deal goes wrong, either side opens a dispute and a named arbiter decides the split. The arbiter never holds the money. A seller who has never owned a wallet can claim through the link and get paid.

No shared app. No shared bank. No shared country. No shared currency. The link carries the trust.

Six layers surround every deal: the pillars above. In the product, Link is guided creation with QR and share intents. Escrow is the contract loop in labelled simulation and on testnet. Deal Passport is the portable per deal record with verified chain facts separated from submitted claims. Resolve is the neutral dispute record with locally fingerprinted evidence. Signal is explainable checks with stated sources and no score on any person. Caparra Connect adds a typed client and developer playground in the repository, reading real testnet state and building write intents the authorised account signs. The hosted API is planned and labelled planned. Two themes ship, obsidian dark and warm ivory light, with a toggle that remembers the choice, and the landing hero carries a lazy 3D glass escrow core with still fallbacks for reduced motion.

## How it works

1. The seller creates a sale link with the item, price, settlement asset, deadlines, fee and arbiter. No buyer is named at creation.
2. Anyone with the link can fund the escrow. The buyer is set at fund time, to the account that actually funds. The seller and the arbiter are barred from funding their own escrow, and a second funding is rejected.
3. A buyer holding a different asset converts at funding time with a path payment strict receive, so the escrow receives the exact settlement amount and the buyer sees the exact cost in their own asset before signing.
4. The seller sees funded status and ships. Shipping starts the confirm window.
5. The buyer confirms delivery and the contract pays the seller minus the disclosed fee. The demo contract runs at 1 percent, set per sale at creation and visible before anyone funds.
6. If the buyer goes silent, anyone can trigger auto release once the confirm window passes with no dispute. The seller is not held hostage by silence.
7. If the seller never ships, the buyer reclaims the full amount after the ship deadline. Refunds are whole. The fee applies on release only.
8. Either side can dispute from funded or shipped state, inside its window. Funds freeze. The arbiter chooses the split in basis points within 30 days, the contract pays it out exactly, and no fee is taken on a dispute decision. If the arbiter stays silent past 30 days, anyone can trigger the disclosed half and half fallback with no fee, so silence cannot freeze the money forever. The arbiter cannot take the money and cannot act outside a dispute.
9. A seller with no wallet can be paid through the link. Sponsored account creation with no XLM needed up front is proven in the evidence run, and the release pays that account. The web claim step reads the payout back. The production securing flow is planned and stated in the caveats.

Every transition emits an event and rejects callers without the required role. Terminal states reject all further transitions. Amounts use checked arithmetic. Deadlines compare against ledger time.

## Why Stellar

Stellar is load bearing here, not decoration.

* Fees under a cent make small tickets viable. Escrow on a chain with dollar level fees cannot serve a twenty dollar sale.
* Soroban holds the escrow state machine and the funds, with deadlines enforced by the contract rather than by a company holding a balance.
* Path payments let the buyer pay with an asset they already hold while the escrow settles in the asset the seller chose.
* Sponsored reserves let a seller with no wallet and no XLM receive an account through a claim link, so onboarding needs no seed phrase and no prior crypto balance.
* Classic Stellar primitives compose with the contract instead of being replaced by it. That composition is the product.

## Proof

Contract on Stellar testnet: CBTLGGKIBIBDKZN4ADCEM6GGQMLP65QDN2EL2S42FN4OJ4RDGQZPSYSZ

The proof table in docs/proof.md is the source of record for transaction hashes, all 48 proof transactions by escrow (34 original evidence plus 14 fresh proof). The README links headline transactions on the explorer, from scripted runs that exercised eight escrows on testnet (0 to 7) with 48 proof transactions, every one confirmed successful. The paths covered there are open funding by a buyer named nowhere at creation, confirm and release with the seller paid minus fee, a dispute resolved by the arbiter with a 70 and 30 split, a full refund when the seller never shipped, auto release after the buyer went silent, payment in another asset with exact settlement received, a sponsored account for a seller with no wallet, and that seller shipping and being paid.

Any judge can rerun the evidence against the deployed contract from the repo root:

```bash
npm run evidence
```

Fresh friendbot accounts, no secret keys, no environment variables. Expect a few minutes while testnet confirms each step. The full labelled output of the saved run sits in scripts/evidence/last-run.txt.

Connect client tests: 15 unit tests passing, plus a live testnet read integration test covering escrows 0 to 4, unsupported asset flagging, link reader refusal, expiry refund and auto release states, and transaction verification. All 48 proof hashes, plus contract upload and deploy (50 total), were rechecked on Horizon on 2026-12-22 and every one reports successful. Journeys, responsive widths, bundle sizes, and blocked items are recorded in docs/verification-2.0.md. Feature status for every major feature sits in docs/limitations.md.

Contract unit tests: 36 passing. They cover the happy path, open funding by a buyer named nowhere at creation, seller and arbiter barred from funding their own escrow, fee math including a 100 percent fee and a 10^30 amount, dispute splits and dispute window closure, auto release timing, expiry refund, unauthorized and unsigned callers, double transitions, deadline caps, fake token funding rejected by the exact balance check, and pooled custody exactness. Run them with npm run test:contract. Rust and the wasm target are required, and exact versions and install commands sit in contracts/README.md.

To run the app from the repo root:

```bash
npm start
```

That installs the web dependencies and starts the app. Open the printed local address. The judge demo runs with zero setup. Walk the buyer, seller and arbiter roles in one browser, fund a sale, mark it shipped, confirm delivery and watch the timeline. Testnet is the default judge path. Simulation is secondary labelled practice. Testnet mode runs the same loop as real calls to the deployed contract, each step with an explorer hash in the timeline. Testnet links carry the contract escrow id, so a link opened on a fresh device reads the sale state from chain and can fund it there.

## Rubric mapping

### Working product, 30 points

Evidence a judge can check:

* A deployed Soroban contract on Stellar testnet, address above, openable on the explorer.
* Eight evidence escrows (0 to 7) and 48 confirmed proof transactions, including fresh escrow 6 no-wallet seller and escrow 7 Circle testnet USDC settlement from 2026-12-22, every hash in docs/proof.md and on the in-app Proof page one click from the hero.
* One command reruns that evidence with fresh accounts and no secrets: npm run evidence.
* One command starts the app with a zero setup judge demo: npm start.
* The web testnet screens call the deployed contract directly for create, fund, ship, confirm, dispute and resolve.
* The Developer Hub playground runs the typed Connect client against testnet: escrow id in, passport JSON out, warnings first, example write intent built locally and never submitted.
* Deal Passport, Resolve evidence fingerprints, AI Intelligence evidence review, outcome based Reputation, Signal checks, theme toggle, and the 3D hero are in the product, with simulation and testnet labelled throughout.
* A testnet link opened on a fresh device reads sale state from chain and can fund there, so open funding is shown across devices, not only inside one browser.
* 36 contract unit tests pass.

### Innovation, 25 points

The innovation is openness composed from Stellar primitives, not a new escrow concept. Escrow for social selling exists in single country, single currency and single app forms, and escrow infrastructure exists on Stellar. Caparra combines open funding with the buyer set at fund time, path payment conversion into the settlement asset, a no wallet seller start through sponsored reserves, a bounded arbiter who can split funds inside a dispute but can never take them, a 30 day dispute expiry fallback so silence cannot freeze funds, a Deal Passport built from verifiable chain facts, AI evidence review that flags conflicts and missing documents but is structurally unable to decide, reputation computed only from verified outcomes, explainable Signal checks with no score, and a typed Connect client with an agent policy model that can never bypass contract authorisation. The README comparison table shows, service by service, which of those properties each incumbent lacks, with unverified cells marked as unverified. Competitor notes, including Trustless Work, Fliepe, and Relyvora, sit in docs/competitors.md.

### Market fit, 25 points

The pain is stated with numbers and named sufferers, and every figure carries its source, population and label in docs/validation.md. Reported losses are labelled reported. Forecasts are labelled forecasts. Survey figures name who was surveyed. The incumbent list proves buyers and sellers already pay for trust, at published fees from 1.5 percent to 4.05 percent of the deal in the Nigerian market we measured in most detail. The demo contract fee is 1 percent, disclosed before funding, charged on release only. We claim no adoption, no willingness to pay and no waiting users. Distribution is unproven, and we say so.

### Code quality, 20 points

* One complete thin loop instead of ambitious unfinished features. The sale states are created, funded, shipped, released, disputed, refunded, expired and cancelled, and DESIGN.md documents each transition, the fee model and the trust model.
* Role checks on every transition, checked arithmetic, deadlines against ledger time, events on every transition.
* 36 contract tests covering failure paths next to the happy path, including unauthorized callers and double transitions. docs/security-report.md maps each attack to the test that blocks it.
* 14 unit tests for AI Intelligence and Reputation (npm run test:intel in web), including a test that the dispute summary takes no side.
* 15 Connect unit tests plus live integration reads. Final verification found and fixed the own wallet XDR guard rejecting every signed transaction, which is recorded plainly in docs/verification-2.0.md.
* A feature status table in docs/limitations.md labels every major feature implemented and tested, implemented untested, partial, planned, or blocked, so no claim outruns the code.
* An evidence script any judge can rerun, plus the saved output of the last run.
* A validation document that lists figures we refused to print, and a caveats section that states limits plainly.
* Deliberate scope cuts are documented in DESIGN.md: no marketplace, no custody of buyer keys, no fiat ramp, no star ratings or reviews, no partial payments.

## Honest caveats

* Testnet only, unaudited, no fuzzing yet. Nothing here has touched real money.
* AI Intelligence is deterministic rule based analysis in the browser, not a language model. It reads text and file fingerprints, not the contents of images.
* Testnet is the default judge path and Overview loads real deals first. Simulation is secondary labelled practice and never summed with testnet.
* The web UI settles in testnet XLM, and the buyer can pay in DEMO, a testnet stand in asset seeded fresh for the sale, converted by a path payment strict receive into the exact settlement amount in the screens. Buyers can also fund and confirm from their own testnet wallet by signing the transaction XDR. Listing words ride in the share link, checked against the on chain hash, with tampering flagged.
* The path payment evidence uses self seeded test assets because testnet has no guaranteed stablecoin liquidity. The mechanism is the production one. Liquidity and slippage are unproven.
* Demo role keys live in browser storage so a judge needs no wallet. They only sign the calls the contract authorises for that role. Custody is the contract, never the keys. Production keys belong in smart accounts, not a web page.
* The seller and arbiter demo keys still live on the creating device, so those role actions run there. Funding works from the device that opens the link.
* The claim link is a bearer credential until the seller secures the account. Whoever holds the link holds the key. The interface says so and prompts her to secure it after claim.
* Any asset means any Stellar asset with a path payment route to the settlement asset. It does not mean any currency in the world, and cash out to local money still needs an anchor or exchange.
* No country lock in the design is not a claim that Caparra is licensed or legally available everywhere. Real money use needs legal review market by market.
* The arbiter is a bounded trust assumption, not a judge of evidence. The chain guarantees neither side can take the money alone and the arbiter cannot take it at all. It cannot verify what was inside the parcel.
* No users, no traction and no willingness to pay evidence yet. Incumbent entry proves someone believes in the market. It does not prove our adoption.
* Connect is a client library and playground in the repository. There is no hosted API, no API keys, and no webhook delivery yet. Webhook verification and idempotency are tested local reference code.
* The demo arbiter key is generated on the seller device and disclosed in the arbiter view. The demo proves contract bounds, not arbiter independence.
* Dispute resolution in the web UI is all or nothing. Partial splits live in the contract and evidence. Resolve statements and evidence are local to one device.
* npm audit reports 0 vulnerabilities in web, ecosystem and mcp as of 2026-12-24. Lockfiles are committed.

## What is next

1. Keep the hosted demo current at https://caparra.onrender.com, confirm the playground live read on a normal network, and rerun the dependency audit where the registry endpoint is reachable.
2. Replace the DEMO stand in asset with canonical stablecoin liquidity and anchor cash out, so any asset payment works with real assets in production.
3. Replace demo browser keys with smart accounts and passkey signing, so production keys never live in a web page.
4. Add anchor based cash out so a seller can settle to local money, and test real stablecoin liquidity and slippage on mainnet sized tickets.
5. Run legal review market by market before any real money launch, starting where social selling and scam exposure are already measured.
6. Put the claim flow through a security review, since a bearer link is the weakest point in the design, and add signer rotation prompts that a first time seller can actually follow.
7. Pilot with a small group of social sellers in more than one country and measure completion rate, dispute rate and time to release before claiming product market fit.

## Submission facts

* Event: Stellar Hacks Full Orbit.
* Deadline: 29 December 2026, 20:00 UTC.
* Network: Stellar testnet.
* Contract: CBTLGGKIBIBDKZN4ADCEM6GGQMLP65QDN2EL2S42FN4OJ4RDGQZPSYSZ
* Repo URL: https://github.com/HeIsRav3n/caparra (private until flipped public at submission for judging).
* Live demo URL: https://caparra.onrender.com
* Demo video URL: optional, add after final recording is checked.
