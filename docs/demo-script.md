# Caparra demo video script

**Online, someone always has to go first. Caparra makes sure nobody does.**

Two videos. The explainer is built and rendered in code; the walkthrough is a screen recording of the live app.

## Video 1. The explainer, 82 seconds (built)

Source: [video/](../video/) (Remotion). Render: `cd video && npm run render` writes `video/out/caparra-demo.mp4`. Narration (Kokoro voice `af_heart`, generated locally) comes from [video/scripts/voiceover.json](../video/scripts/voiceover.json) with `npm run vo`. Each line is a timed cue and the animations key off those cues. Style and editing rules: [.claude/skills/caparra-video/SKILL.md](../.claude/skills/caparra-video/SKILL.md).

Cast, in flat vector illustration: **Emma** (buyer, cobalt), **Mason** (seller, mint), and a **human arbiter** (amber, with scales).

| Time | Beat | On screen | Spoken |
|---|---|---|---|
| 0:00 to 0:07 | **Hook** | Emma and Mason apart, a "?" between them. The line builds, then "Caparra makes sure nobody does." lands and a bridge joins them | "Online, someone always has to go first. Caparra makes sure nobody does." |
| 0:07 to 0:33 | **Problem** | Emma and Mason walk in, speech bubbles show the standoff, both turn worried. Then a $1.03 trillion counter and "Only 4% got it back", source on screen | "Meet Emma. She found a laptop from Mason, a seller she has never met. She won't pay until he ships. He won't ship until she pays. Every deal between strangers starts with this standoff, and whoever blinks first takes all the risk. Scammers took an estimated one trillion dollars from people worldwide in a single year. Only four percent got it back." |
| 0:33 to 0:54 | **Product** | "...into verifiable proof." Mason on his phone beside the real create screen and the share link; chat, comment, bio; "Anyone. Anywhere." with cities; Emma's coin flies into the vault, "Not with Mason." | "Caparra turns a deal between strangers into verifiable proof. Mason creates one protected link, and shares it anywhere. A chat, a comment, a bio. Anyone, anywhere, can fund it. Emma pays, and the money waits in a Stellar smart contract. Not with Mason." |
| 0:54 to 1:16 | **Solution** | Progress steps tick; a truck drives the parcel to Emma; she opens it, delighted; coins fly from the vault to Mason, who cheers. Then the arbiter with scales beside the AI evidence review, "Can split / Can never take". Then the live verify page | "Mason ships, knowing the money is real. Emma confirms delivery, and the contract pays him in seconds. If something goes wrong, AI lines up the evidence, and a human arbiter decides. The arbiter can split the money, but can never take it. And every step is on Stellar, for anyone to verify." |
| 1:16 to 1:22 | **Close** | CAPARRA, "Nobody goes first. Everything is proven.", Emma and Mason waving | "Caparra. Nobody goes first. Everything is proven." |

The 500 USDC deal on screen is an illustration. The web app settles in XLM today, and USDC settlement is proven by script (escrow 7).

## Video 2. The live walkthrough, about 2 minutes (record)

Length: about 2 minutes. Two scenarios, one infrastructure. Every claim spoken here is visible on screen or checkable in docs/proof.md and docs/security-report.md.

Story: Emma wants a $500 laptop from an Instagram seller she has never met, and the deal completes. Liam tries the same purchase from another seller, and it goes wrong, and Caparra shows how a dispute is handled without anyone trusting first.

Setup before recording: the live site open on the homepage, a second tab on `#/verify?c=6`, the explorer ready on a release hash, and the MCP or CLI terminal ready. Clear browser storage first so the practice profiles start empty.

## 20 second hook cut, record this first

0:00 Homepage hero. "Online, someone always has to go first. Caparra makes sure nobody does."
0:05 Click Run both scenarios. The arbiter view opens with the AI review: "Needs human review. Two conflicts."
0:12 Reputation page. "Reputation comes only from outcomes that really happened. AI organises the evidence. Humans decide. Stellar proves every step."

## Beat 1. The problem. 0:00 to 0:12

On screen: homepage, scroll to "She will not pay first. You will not ship first."

Spoken: "I won't pay until you ship. I won't ship until you pay. Every deal between strangers starts with that standoff. Caparra turns it into verifiable proof: the money waits in a smart contract until the goods arrive."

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
