# CAPARRA

### Trust should be programmable.

## Online, someone always has to go first. Caparra makes sure nobody does.

**Caparra turns a deal between strangers into verifiable proof.** The money waits in a Stellar smart contract until the goods arrive, and every step is on chain for anyone to check. One link, any buyer, anywhere in the world. Web, Telegram, CLI and MCP for AI agents share one trust core: agents read and prepare, humans sign, the contract decides.

> **Nobody goes first. Everything is proven.**
>
> **Screenshots can lie. Caparra proves the deal.**
>
> Proof means live contract state, timeline and hashes. It does not prove parcel contents or honesty.

[**Live app**](https://caparra.onrender.com) · [**Verify a real deal**](https://caparra.onrender.com/#/verify?c=6) · [**Telegram bot @iCaparra_bot**](https://t.me/iCaparra_bot) · [**On-chain proof**](docs/proof.md) · [**Contract on the explorer**](https://stellar.expert/explorer/testnet/contract/CBTLGGKIBIBDKZN4ADCEM6GGQMLP65QDN2EL2S42FN4OJ4RDGQZPSYSZ) · [**MIT licence**](LICENSE)

**Demo video (82 seconds):** link to be added after upload. The cut is final; no public URL exists yet, so none is claimed here.

![Caparra landing page](docs/9.0-landing-light-1440.png)

---

## The biggest problem we solve: the first-move problem

Every deal between strangers online starts with the same standoff:

> **"I won't pay until you ship."  "I won't ship until you pay."**

Someone has to blink first, and whoever does takes **all the risk**.

- **If the buyer goes first**, the seller can disappear. Scammers took an estimated **$1.03 trillion** from people worldwide in 12 months, and only **4%** of victims got their money back [GASA 2024]. In the US alone, people reported losing **$2.1 billion** to scams that started on social media in 2025, and shopping scams were the most reported kind [FTC 2026].
- **If the seller goes first**, the buyer can refuse, return an empty box, or reverse the payment.
- **If they use a middleman**, both need the same marketplace, app, bank or country, usually an account and ID checks, and they pay a fee on top.

E-commerce fraud on physical goods alone was forecast to reach **$10 billion** worldwide in 2025 [Juniper 2025]. It happens on Instagram, WhatsApp, TikTok, Facebook Marketplace, Telegram, Discord, Reddit and in every country. **Billions of people sell online with nothing protecting the first move.**

## The fix: the first move becomes risk-free

*Caparra* is the Italian word for an earnest deposit: money set aside to bind a deal until it completes. We turned it into a link.

1. **The seller shares one Caparra link** anywhere: a chat, a comment, a bio. It carries the item, price and deadlines, and names no buyer.
2. **Anyone with the link can fund it.** The web app settles in XLM today, with a labelled DEMO path payment in the demo and USDC settlement proven by script. The contract design accepts any Stellar asset with a path payment route. The money goes into a smart contract, not to the seller.
3. **The seller ships**, knowing the money is real and locked.
4. **The buyer confirms delivery**, and the contract pays the seller within seconds.
5. **If something goes wrong**, either side opens a dispute. A named arbiter can split the money but **can never take it**.

Neither side goes first; the contract does. Nobody has to join the same app, bank or country. The fee is 1%, charged only when a deal completes.

> **Example:** Emma in Chicago buys a $500 laptop from Mason Electronics, a seller she found on Instagram. She funds the Caparra link. Mason sees the money is locked and ships with FedEx. The laptop arrives, Emma taps confirm, and Mason is paid in seconds. If the parcel had gone to Denver instead, Emma would open a dispute. Caparra's AI would line up the tracking number, the dates and the chat, and a human arbiter would decide. Neither of them could run off with the money. The same link works if Mason sells from Berlin and Emma pays from Chicago in a different currency.

---

## Try it in 60 seconds

| Step | What you'll see |
|---|---|
| 1. Open **https://caparra.onrender.com** | Live counts read straight from the contract on Stellar testnet |
| 2. Click **"Run both scenarios"** on the homepage | A $500 laptop deal that completes, and a second one where the buyer disputes delivery and the AI review flags the conflicts |
| 3. Open **[#/verify?c=6](https://caparra.onrender.com/#/verify?c=6)** | A public Proof of Commerce page for a real deal: timeline, QR code, evidence checker |
| 4. Message **[@iCaparra_bot](https://t.me/iCaparra_bot)** with `/start`, then `/verify 6` | Hooks, latest deals, full proof, templates, alerts and exact human signing links in Telegram |
| 5. Create a deal, then **scan the QR** with a phone wallet | Sign with a SEP-7 Stellar wallet that supports smart contract transactions, or with Freighter on desktop |

No wallet, account or sign-up needed for the scenarios, Verify, or the Telegram read and prepare flows. Signing a real testnet deal uses Freighter or a supported SEP-7 wallet, or the labelled in-browser demo keys.

---

## Six pillars of programmable trust

| Pillar | What it does | Why it matters |
|---|---|---|
| **Escrow** | A Soroban contract holds the money until delivery | Nobody pays or ships first |
| **Proof of Commerce** | Every step is a Stellar transaction anyone can verify (`#/verify`) | A timeline and hashes anyone can check. It proves state and records, not parcel contents |
| **Resolve** | Either side disputes; a named arbiter splits funds already held | The judge can decide, but can never take the money |
| **Intelligence** | Builds the timeline, finds missing documents, flags conflicting dates, tracking numbers and amounts, writes a neutral summary | Faster, fairer disputes. **AI never releases, refunds or declares guilt; humans decide** |
| **Reputation** | Built only from verified outcomes on chain | No fake stars, no bought reviews |
| **Connect** | Web, Telegram, CLI, MCP for AI agents, and Watchtower alerts, all on one core | Trust follows the buyer wherever they shop |

---

## Proof, not promises

Everything below is on Stellar testnet and anyone can check it.

**Contract:** `CBTLGGKIBIBDKZN4ADCEM6GGQMLP65QDN2EL2S42FN4OJ4RDGQZPSYSZ`
**Build fingerprint (wasm sha256):** `aad2e4661d9b8e33d36d9678da3a4463b6efba90f9f8263d2f0222bb1582ab1b`. Rebuild it yourself with `npm run build:contract` (Docker) and compare.

- **8 evidence escrows (0 to 7): 6 released, 1 resolved, 1 refunded.** 48 scripted proof transactions, each confirmed, with the state and the exact payout balances checked by the script, not just printed. All 48, plus the upload and deploy (50 of 50), were rechecked successful on Horizon on 2026-12-28.
- **36 contract tests** cover the happy path, refunds, disputes, auto-release, fee math up to 10^30, unauthorised callers, fake tokens and more.
- **11 escrows exist on chain in total.** Escrows 8, 9 and 10 were created through the app after the evidence run and sit in Created state. The live count is on the homepage and in `/stats` on the bot, so the contract total and the evidence set are never confused.

| What it proves | Transaction |
|---|---|
| A buyer named nowhere funds an open link | [041ec6f8](https://stellar.expert/explorer/testnet/tx/041ec6f82f7c5d42308e5b95c706f5d8517e12429aba65bfc17e9dde2e9d7f63) |
| Confirm and release: seller paid minus fee | [8c7b9775](https://stellar.expert/explorer/testnet/tx/8c7b9775e0c3db6200f9561ea5766fe1d3c9ba23eb649150ae685bf973c02835) |
| Dispute resolved by arbiter, 70/30 split | [77caa5d3](https://stellar.expert/explorer/testnet/tx/77caa5d3254074383c876e3e961429929df387a4957758c3b646a37bcfa20249) |
| Seller never shipped: buyer refunded in full | [6b376e18](https://stellar.expert/explorer/testnet/tx/6b376e18cf6368ef8a9efb05adc17eb99691c78e4129af67d7aff920bbd06e21) |
| Buyer went silent: auto-release after the window | [c3934689](https://stellar.expert/explorer/testnet/tx/c3934689eb77fbc8a0e3138b47d542cd7985d9addaba25fbc8626c332958134c) |
| Buyer pays in another asset; exact amount settles | [d80db6c9](https://stellar.expert/explorer/testnet/tx/d80db6c9a992899ddb3861ef80091d474a13ac03e2a8abfdbb87e40e775959d8) |
| Seller with **no wallet** gets a sponsored account | [7c64068c](https://stellar.expert/explorer/testnet/tx/7c64068cc902c3f98bac23e8f21b47e7af6410c87ea7a5e95a8153be5e28e872) |
| …and that seller ships and is paid | [e50c1ff6](https://stellar.expert/explorer/testnet/tx/e50c1ff6d0aecd3b33042c45c66bd2d0c05b7a6d42ca87012d75248f12663222) |
| Fresh no-wallet seller paid, escrow 6 | [e9002bdc](https://stellar.expert/explorer/testnet/tx/e9002bdc477c2f922655d86437857768d7e15796fdd3db0ad43646aa7a78c3c4) |
| Settles in Circle testnet **USDC**, escrow 7 | [9893ecdf](https://stellar.expert/explorer/testnet/tx/9893ecdfa51d6d6de2c1357d333a104d527f802efd01616228f02b808e9c5851) |

Full list by escrow: [docs/proof.md](docs/proof.md). Raw run output: [scripts/evidence/last-run.txt](scripts/evidence/last-run.txt). Rerun it yourself: `npm run evidence`.

---

## How it compares

How strangers pay each other today, anywhere in the world:

| Way to pay a stranger | Buyer protected | Seller protected | Works across borders | Both need the same platform or account |
|---|---|---|---|---|
| Bank transfer, wire, instant payment apps | No. Sent is gone | Yes | Often slow or costly | Yes, bank accounts |
| Card or wallet buyer protection | Yes | Weak. Chargebacks can reverse a finished sale | Depends on country support | Yes, an account each |
| Marketplace checkout (eBay, Amazon, Etsy and others) | Yes | Mostly | Only inside that marketplace | Yes, the same marketplace |
| Escrow services | Yes | Yes | Limited countries and currencies | Yes, accounts and usually ID checks |
| Cash on delivery | Yes | No. Failed deliveries cost the seller | Local only | No |
| **Caparra** | **Yes. Money locked until delivery** | **Yes. Money proven before shipping** | **Designed for it. Web settles XLM today; USDC proven by script** | **No. One link, no sign-up; a seller without a wallet gets a sponsored account** |

Every option protects one side, one platform or one country. Caparra is the **open** link that protects both sides of any deal. Named services with published fees, and our sources: [docs/validation.md](docs/validation.md) · [docs/competitors.md](docs/competitors.md).

---

## How it works

```mermaid
stateDiagram-v2
    [*] --> Created: seller shares link
    Created --> Funded: anyone funds (becomes buyer)
    Created --> Cancelled: contract state only, no live web cancel step yet
    Funded --> Shipped: seller marks shipped
    Funded --> Refunded: ship deadline passes
    Funded --> Disputed: either side disputes
    Shipped --> Released: buyer confirms, or window ends (auto-release)
    Shipped --> Disputed: either side disputes
    Disputed --> Resolved: arbiter splits funds held
    Disputed --> Resolved: arbiter silent 30 days, 50/50 fallback
    Released --> [*]
    Resolved --> [*]
    Refunded --> [*]
```

**The rules enforced in code:**
- The seller can't create a deal in someone else's name, and the seller and arbiter can't fund their own deal.
- Refunds are whole; the fee applies only on release.
- The arbiter acts only inside a dispute and can only split money already held, never take it.
- Silence can't freeze money: an absent buyer triggers auto-release, an absent seller triggers a refund, and an absent arbiter triggers the 50/50 fallback.

Deep dive: [DESIGN.md](DESIGN.md) · [contracts/README.md](contracts/README.md) · [THREAT_MODEL.md](THREAT_MODEL.md)

## Why Stellar

- **Fees under a cent**, so a $20 deal is worth protecting.
- **Soroban smart contracts** hold the money and enforce the deadlines.
- **Path payments:** the buyer can pay in one Stellar asset and the seller receives the settlement asset, where a route exists. Shipped today: XLM settlement in the web app, a labelled DEMO path payment in the demo, and USDC settlement proven by script.
- **Sponsored reserves:** a seller who has never owned a wallet can still be paid.
- **Stellar standards:** SEP-7 (sign from your phone by QR) and SEP-1 ([`stellar.toml`](https://caparra.onrender.com/.well-known/stellar.toml)) are built in, and Freighter works on desktop.

Caparra builds on Stellar's own features rather than replacing them.

---

## Every way to reach Caparra

All of them share one core ([ecosystem/src/core.mjs](ecosystem/src/core.mjs)). They read live and **prepare** drafts; a human always signs. No interface holds keys, releases, refunds or resolves.

| Interface | Status | How |
|---|---|---|
| **Web app** | Live | https://caparra.onrender.com |
| **Wallets** | Live | Freighter on desktop; any SEP-7 wallet by QR or link |
| **Telegram bot** | Live 24/7 on Cloudflare Workers | [@iCaparra_bot](https://t.me/iCaparra_bot): proof, disputes, templates, assets, Intelligence, Signal, evidence, reputation, analytics, alerts, draft handoff and exact action links. Profile self syncs from code |
| **Watchtower** | Live inside the bot | Messages you when a watched deal changes or a deadline is within 24 hours |
| **CLI** | In the repo | `npm run cli -- transaction recent` |
| **MCP server** | In the repo, runs locally | Lets AI agents read deals and prepare drafts with human confirmation. [docs/mcp-and-agents.md](docs/mcp-and-agents.md) |
| **Connect API client** | In the repo | Typed client and webhook reference code; hosted API planned. [docs/connect-api.md](docs/connect-api.md) |

---

## Run it yourself

Prerequisites: Node 20 or newer and npm for the web app, CLI, MCP and
ecosystem tests. Rust with cargo for the contract tests. Docker for the
reproducible contract build. No keys, accounts or environment files are
needed for the demo, the evidence run, or the test suites below.

```bash
git clone https://github.com/HeIsRav3n/caparra && cd caparra
npm start                 # installs web dependencies and starts the web app, then open the printed address
```

| Command | What it does |
|---|---|
| `npm run evidence` | Reruns the on-chain proof with fresh testnet accounts (no keys or setup needed) |
| `npm run test:contract` | 36 contract tests (needs Rust; see [contracts/README.md](contracts/README.md)) |
| `npm run build:contract` | Reproducible contract build in Docker; checks the fingerprint |
| `npm --prefix web install && npm run test:connect` | Connect client tests, 15 pass and 1 gated skip (add `CAPARRA_CONNECT_INTEGRATION=1` for live reads) |
| `npm --prefix web install && npm run test:claim` | Claim guard tests, 6 of 6 |
| `npm --prefix web install && npm --prefix web run test:intel` | Intelligence and wallet tests, 18 of 18 |
| `npm --prefix ecosystem install && npm run test:ecosystem` | Core, Telegram, Watchtower and Worker tests, 29 of 29 |
| `npm --prefix mcp install && npm run test:mcp` | MCP server tests |
| `npm --prefix ecosystem install && npm run cli -- --help` | The Caparra command line |

The demo needs no wallet: buyer, seller and arbiter roles all run in one browser.

---

## Honest by design

We'd rather you trust the README too.

- **Testnet only, not audited.** No real customer money has touched Caparra. An owner-only mainnet proof is scripted (one 1 XLM deal between our own accounts, with the build fingerprint checked against testnet). It has been [rehearsed end to end](contracts/DEPLOYMENT.md#mainnet-owner-only-proof), and public mainnet waits for an independent audit.
- **Demo keys live in the browser** so judges need no wallet. They can only sign what the contract allows for that role, and custody is always the contract. Production keys belong in wallets and smart accounts.
- **The web app settles in XLM.** USDC settlement is proven by script, not yet in the web picker. Path payment liquidity and slippage at real sizes are unproven.
- **The demo arbiter key is created on the seller's device.** This proves the contract's limits on an arbiter, not arbiter independence.
- **A claim link works like cash** until the seller secures the account, and the app says so.
- **"Any asset" means any Stellar asset with a path payment route, and it is not all in the web picker yet.** The web app settles in XLM, USDC is proven by script only, and EURC is simulation only. Cashing out to local money needs an anchor or exchange.
- **Cancel has no live web step yet.** The contract has the state; the bot labels it state only instead of pretending. Account linking waits for hosted accounts, partial milestone payout is planned, and the hosted API, auth, webhooks and API keys are planned, not built.
- **No country lock in the design doesn't mean legal everywhere.** Real-money use needs legal review in each market.
- **Some SEP-7 mobile wallets don't sign smart-contract transactions yet.**
- **Dependencies:** `npm audit` reports 0 known vulnerabilities in every package as of 2026-12-26.

Full status of every feature: [docs/limitations.md](docs/limitations.md) · Security evidence: [docs/security-report.md](docs/security-report.md)

---

## Repository map

| Path | What's inside |
|---|---|
| [`web/`](web/) | React 19 + Vite app, mobile first, judge demo built in |
| [`contracts/escrow/`](contracts/escrow/) | Soroban escrow contract (Rust) and 36 tests |
| [`ecosystem/`](ecosystem/) | Shared core, CLI, Telegram bot, Watchtower, Cloudflare Worker |
| [`mcp/`](mcp/) | MCP server for AI agents |
| [`scripts/evidence/`](scripts/evidence/) | Rerunnable on-chain proof, deploy and mainnet-proof scripts |
| [`video/`](video/) | Remotion demo video project, with free local voice-over |
| [`docs/`](docs/) | Proof, validation, architecture, security, submission and demo script |

**Read next:** [Demo script](docs/demo-script.md) · [Submission](docs/submission.md) · [Architecture](docs/architecture.md) · [Design](DESIGN.md) · [Threat model](THREAT_MODEL.md) · [Ecosystem](docs/ecosystem/README.md) · [Limitations](docs/limitations.md)

## Licence

[MIT](LICENSE), copyright Gbolahan Madehin.

## Prior work

Caparra was started for Stellar Hacks: Full Orbit on 2026-12-15, inside the event window. The concept, name, contract, web app, ecosystem surfaces and proof escrows were built during the event. No earlier Caparra product or codebase was reused. Standard open source libraries and Stellar tooling are used and credited through their licences.

---

<sub>Built for Stellar Hacks: Full Orbit. Built for the world, not one market. Sources for every figure: [docs/validation.md](docs/validation.md). [GASA 2024] Global Anti-Scam Alliance and Feedzai, Global State of Scams 2024 (survey of 58,329 people; an estimate). [FTC 2026] US Federal Trade Commission, Consumer Sentinel data. [Juniper 2025] Juniper Research e-commerce fraud forecast.</sub>
