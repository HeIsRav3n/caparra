# Caparra final checklist

Checked against the hackathon build standard: the seven stages plus the presentation standard. Each item is marked pass, partial or fail, with a pointer to the evidence and the honest gap stated plainly. Nothing in this file upgrades a claim beyond what the repo proves today.

Event facts for reference: Stellar Hacks Full Orbit, deadline 29 December 2026 at 20:00 UTC, rubric Working product 30, Innovation 25, Market fit 25, Code quality 20. Contract on Stellar testnet: CBTLGGKIBIBDKZN4ADCEM6GGQMLP65QDN2EL2S42FN4OJ4RDGQZPSYSZ

## Stage 1. Problem discovery. Pass.

Evidence: docs/validation.md. The pain is stated with numbers and named sufferers. FTC reported losses for scams that started on social media, the Juniper forecast labelled as a forecast, GSMA, Visa and DHL survey figures with populations named, Jumia failed delivery disclosure, and published incumbent fees. A do not claim list records figures that failed checking and were refused.

Honest gaps: no willingness to pay evidence, no adoption evidence and no distribution proof. Nigeria is the market measured in most detail, so the global pattern rests on the FTC row, the Juniper row and the DHL row plus incumbent entry in several countries. Illustrative cities are illustration, not measurement.

## Stage 2. Creative concept. Partial.

Evidence: one sentence concept that demos itself. An open escrow link anyone can fund, with the buyer set at fund time. Caparra names the earnest deposit that seals a deal, and the tagline states the mechanism: held by code until it lands. DESIGN.md and the README open with the same wedge.

Honest gaps: the Caparra rename has landed across README, DESIGN.md, docs/validation.md, package names, contract crate and the app screens, with zero matches for the old working name outside git history. Alternative names keep being checked separately, so the brand stays one swappable token. A trademark search and domain choice remain open before any commercial launch.

## Stage 3. Experimental originality. Partial.

Evidence: the originality claim is composition, not a new category. Open funding, any asset payment through path payments, a no wallet seller claim through sponsored reserves and a bounded arbiter are combined in one link. The README comparison table checks EscrowPay, OPay Shield Pay, TrustLink, Handover, Confam Safe Pay and the Commitment app against those properties, with unverified cells marked unverified.

Honest gaps: escrow for social selling already exists and incumbents are live and charging. Originality is validated against public incumbent pages, not against users. No seller or buyer has tested whether the open link matters more than the closed services they already know.

## Stage 4. Technical research. Pass.

Evidence: DESIGN.md explains why Stellar is load bearing. Fees under a cent for small tickets, Soroban for the state machine and deadlines, path payments for buyer asset choice, sponsored reserves for seller onboarding with no XLM. The fee model, state machine, trust model and deliberate scope cuts are documented with reasons.

Honest gaps: path payment liquidity and slippage are unproven because the evidence uses self seeded test assets. Anchor cash out is a named next step, not built. Legal review market by market has not happened, so no country lock stays a design property, never a licence claim.

## Stage 5. Engineering completeness. Partial.

Evidence: one complete thin loop plus the 2.0 systems around it. Create, open fund, ship, confirm, auto release, expiry refund, dispute, bounded dispute expiry, and arbiter resolve run against the deployed testnet contract. Link, Escrow, Deal Passport, Resolve, and Signal ship in the app with obsidian and ivory themes and a lazy 3D hero. Caparra Connect ships as a typed client with a developer playground, write intents, and tested webhook, idempotency, and agent policy reference code. Role checks on every transition, checked arithmetic, deadlines against ledger time, events on every transition, terminal states closed. 36 contract unit tests and 15 Connect unit tests pass, plus a live Connect integration read. Honest caveats sit in the README and the feature status table in docs/limitations.md.

Honest gaps: testnet only and unaudited. Simulation mode is the web default and labels itself, so a judge must switch to testnet mode for the real contract path. The web UI settles in testnet XLM, with DEMO stand in asset path payment funding and own wallet signing in the screens. Demo role keys live in browser storage. Seller and arbiter actions run on the creating device. The claim link is a bearer credential until the seller secures the account. No hosted live demo exists yet, so the verified route is npm start from a local clone.

## Stage 6. Evidence and benchmarking. Partial.

Evidence: the README proof table links eight headline transactions on the explorer from a scripted run of six escrows and 34 confirmed transactions. The saved output sits in scripts/evidence/last-run.txt. Any judge can rerun the whole run with npm run evidence, using fresh friendbot accounts and no secrets. All 34 hashes were rechecked on Horizon during final verification and every one reports successful. Failure paths are shown next to successes: full refund when the seller never ships, auto release when the buyer goes silent, dispute split by the arbiter, unsupported asset refusal. The verification record in docs/verification-2.0.md carries journeys A to E, responsive widths, bundle sizes, and the bugs found and fixed. Incumbent fees are tabled for comparison.

Honest gaps: the rerun takes a few minutes while testnet confirms each step, so the instant check is the proof table, not the rerun. There is no traction, no user count and no benchmark against a live incumbent transaction. The any asset proof uses self seeded test assets, so real liquidity remains unproven.

## Stage 7. Onboarding and accessibility. Partial.

Evidence: the judge demo runs with zero setup from npm start, walking buyer, seller and arbiter roles in one browser. A seller needs no wallet and no account to start. A buyer needs only the link, and funding works from a fresh device that reads sale state from chain. The Developer Hub playground lets a builder read a real escrow and inspect passport JSON with no setup. Themes follow the device until the person picks, targets and focus states are built for touch and keyboard, and reduced motion swaps the 3D core for a still. The demo script in docs/demo-script.md walks the loop in 90 seconds.

Honest gaps: production signing is not solved. Demo keys in browser storage are fine for judging and never for real money, and smart accounts with passkey signing are still future work. The claim link bearer risk needs a securing flow a first time seller can actually follow. No hosted demo link exists yet, so first run still starts with a clone and a local command.

## Presentation standard

### README opens with pain, proof near the top, then how it works, evidence and caveats. Partial.

Evidence: the README opens with the standoff, puts the proof table and contract address near the top, then problem receipts, comparison, how it works, why Stellar and honest caveats.

Gap: proof links must be clicked once more on the public repo, since a rename pass can break paths.

### Live demo link that actually works, verified before submission. Fail.

Evidence: none yet. The verified route today is local, npm start from the repo root.

Gap: either deploy a hosted demo and verify it in a private window, or submit with the local route stated plainly and the demo video carrying the proof. Do not print a demo URL that has not been opened and walked end to end.

### Demo video with problem first, product doing the thing, proof on screen, clean. Fail.

Evidence: docs/demo-script.md is written, timestamped to 90 seconds, with exact on screen actions, spoken lines and a recording checklist.

Gap: the video is not recorded or uploaded yet. The dispute escrow must be prepared before the take, and the final export must be watched in full for errors, stray text and any visible secret.

### Submission text written for the track and rubric, every claim checkable. Pass as a draft.

Evidence: docs/submission.md maps each rubric item to evidence in the repo, points to the README proof table instead of restating hashes, names incumbents, and carries honest caveats and TODO markers for the repo URL and video URL.

Gap: the TODO markers must be replaced with real URLs at submission time, and the final text must be read once against the live repo so no claim outruns the shipped code.

### Winner skills used as the working toolkit. Partial.

Evidence: the build follows the standard those skills encode. Validation before code, proof first presentation, caveats stated plainly.

Gap: this checklist cannot verify which named skills were invoked during the build. Record that honestly in the submission only if it can be shown. Never claim a workflow that cannot be evidenced.

## Before submission action list

User steps, in order:

1. Create the GitHub repository named caparra. The Muse GitHub App cannot create repositories, but the browser route worked for triad on 2026-12-16, so this can be done for the user on their go-ahead.
2. Register on DoraHacks for Stellar Hacks Full Orbit well before 29 December 2026 at 20:00 UTC. Do not leave registration to the final day.
3. Record the demo video from docs/demo-script.md, upload it, and confirm the public link plays in a private window with no sign in.
4. Confirm the final name spelling everywhere: Caparra, with the tagline "The deposit that seals the deal, held by code until it lands."

Build and verification steps, in order:

1. Push the code to the caparra repository and confirm the repo is public.
2. Confirm the Caparra rename in the final build: search the repo for the old working name and confirm zero judge visible matches remain outside git history.
3. Replace both TODO markers in docs/submission.md with the real repo URL and demo video URL. Add a live demo URL only if a hosted demo is deployed and verified.
4. Clone the public repo fresh, run npm start, and walk the judge demo end to end. Then switch to testnet mode and walk create, fund from a second device, ship, confirm and dispute resolve.
5. Click every hash in the README proof table and confirm each explorer page shows a successful transaction.
6. Rerun npm run evidence once against the deployed contract, or state plainly in the submission that the saved run is the evidence of record.
7. Run the contract tests with npm run test:contract and confirm 36 passing. Run npm run test:connect and confirm 15 unit tests passing, then the live integration form and confirm 16 passing.
8. Scan the repo for secrets before pushing anything public: no private keys, no seed phrases, no claim link secrets, no environment files with credentials.
9. Read the final submission text once against the live repo. Every claim checkable, incumbents named, no first claim, no empty category claim, caveats intact.
10. Submit on DoraHacks with time to spare, then screenshot the confirmation and save it with the repo and video URLs.

## Weak stages, stated plainly

Stages 2, 3, 5, 6 and 7 are partial, and two presentation items fail today: no live demo link and no recorded video. The fixes are known and listed above. The weaknesses we accept even after those fixes: testnet only, unaudited, any asset flow proven in script rather than screens, demo keys in the browser, bearer claim link, no users and no willingness to pay evidence. Those limits are printed in the submission itself, because a judge who finds them there trusts everything else more.
