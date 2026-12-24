# Caparra demo video script

**Trust should be programmable.**

Length: about 2 minutes. Two scenarios, one infrastructure. Every claim spoken here is visible on screen or checkable in docs/proof.md and docs/security-report.md.

Story: Emma wants a $500 laptop from an Instagram seller she has never met, and the deal completes. Liam tries the same purchase from another seller, and it goes wrong, and Caparra shows how a dispute is handled without anyone trusting first.

Setup before recording: the live site open on the homepage, a second tab on `#/verify?c=6`, the explorer ready on a release hash, and the MCP or CLI terminal ready. Clear browser storage first so the practice profiles start empty.

## 20 second hook cut, record this first

0:00 Homepage hero. "Trust should be programmable."
0:05 Click Run both scenarios. The arbiter view opens with the AI review: "Needs human review. Two conflicts."
0:12 Reputation page. "Reputation comes only from outcomes that really happened. AI organises the evidence. Humans decide. Stellar proves every step."

## Beat 1. The problem. 0:00 to 0:12

On screen: homepage, scroll to "She will not pay first. You will not ship first."

Spoken: "Buyers and sellers online do not know each other. Somebody has to trust first, and that is where scams happen. Caparra is the protection layer between them."

## Beat 2. The six layers. 0:12 to 0:25

On screen: the "Six layers of programmable trust" section.

Spoken: "Escrow holds the money. Proof of Commerce records every step on Stellar. Disputes get evidence and a human decision. AI Intelligence reviews the evidence. Reputation builds from verified outcomes. And Connect brings all of it to links, APIs, Telegram, the CLI and AI agents."

## Beat 3. Scenario one: the laptop that arrives. 0:25 to 0:50

On screen: click Run both scenarios, then open "Demo · Laptop from an Instagram seller" from Deals. Walk the timeline: created, funded with 500 USDC, shipped with DHL tracking and receipt, delivery confirmed, released.

Spoken: "Emma funds 500 USDC into escrow. Mason ships and uploads the courier receipt. Every file gets a SHA 256 fingerprint. Emma confirms delivery and the money releases. The AI review finds nothing to flag, so no human needs to step in."

Then, testnet proof: switch to the verify tab (`#/verify?c=6`) and the explorer hash. "On testnet these are real transactions against the deployed contract. Anyone can check them."

## Beat 4. Scenario two: the laptop that never arrives. 0:50 to 1:30

On screen: the disputed deal in the arbiter view. Point at each part of the AI Intelligence panel in turn:

1. Status: Needs human review.
2. Conflict: the dispatch date on the seller's receipt is earlier than the funding date.
3. Conflict: buyer and seller quote different tracking numbers.
4. Gap: the seller mentions 520 USD while escrow holds 500.
5. Missing: no proof of delivery from the seller.
6. The timeline, with chain facts marked apart from claims and evidence.
7. The neutral summary and the questions for each side.

Spoken: "Liam says the laptop never arrived. Caparra's AI reads the evidence from both sides. It builds the timeline, finds the receipt dated before payment, the two different tracking numbers, the amount that does not match, and the missing proof of delivery. Then it writes a neutral summary. It never decides. It cannot release or refund, and it never calls anyone guilty."

Then resolve as arbiter. "A human arbiter decides. The arbiter can only split money already in escrow, and can never take it."

## Beat 5. Reputation updates. 1:30 to 1:45

On screen: the Reputation page. Show Mason with one completed deal and Nova with the dispute outcome. Then show the "Verified on chain" profiles.

Spoken: "Reputation updates from outcomes only. No stars and no reviews to fake. Testnet profiles come from the chain and are never mixed with practice deals."

## Beat 6. One core, every interface. 1:45 to 2:00

On screen: MCP or CLI reading the same escrow, then the Security page and the end card (live link, repo, contract address).

Spoken: "The same core runs the web app, CLI, Telegram and the MCP server for AI agents. Agents read and prepare. Humans sign. Thirty six contract tests cover the attacks, and every claim links to proof. Caparra. Trust should be programmable."

## Lines we never say

* Never claim an independent audit, fuzzing or mainnet. Say "36 adversarial contract tests" and "testnet".
* Never say the AI decides, judges, releases or refunds. It organises, flags and explains.
* Never claim Caparra is first or the category is empty.
* Never imply real money. Scenario deals are labelled practice; testnet deals are labelled testnet.
* Never claim users, traction or a hosted API.
* Never show a claim link secret or any private key on screen.

## Recording checklist

* Rehearse once and time it. If testnet is slow, record in segments and cut on state changes.
* Clear site storage before the take, so the practice profiles start clean.
* Use large screen text so findings, amounts and hashes read at video resolution.
* Pause two seconds on each AI finding and three seconds on the explorer hash.
* Afterwards, watch the full export, check spoken claims against the screen, upload, confirm it plays signed out, then paste the URL into docs/submission.md and the DoraHacks form.
