# CAPARRA

### Trust should be programmable.

**When you buy from a stranger online, someone has to go first. With Caparra, nobody does.**

The money waits in a Stellar smart contract until the goods arrive. No bank, no platform, no middleman holding your cash: just code anyone can check.

[**Live app**](https://caparra.onrender.com) · [**Telegram bot @iCaparra_bot**](https://t.me/iCaparra_bot) · [**On-chain proof**](docs/proof.md) · [**Contract on the explorer**](https://stellar.expert/explorer/testnet/contract/CBTLGGKIBIBDKZN4ADCEM6GGQMLP65QDN2EL2S42FN4OJ4RDGQZPSYSZ)

![Caparra landing page](docs/9.0-landing-light-1440.png)

---

## The problem in one sentence

Every day, millions of people buy from sellers they found on Instagram, WhatsApp, TikTok or Facebook, and **one of them has to trust the other first.**

- **Buyer pays first:** the seller can vanish. In 2025, Americans reported losing **$2.1 billion** to scams that started on social media, and shopping scams were the most reported kind [FTC 2026].
- **Seller ships first:** the buyer can refuse to pay. One of Africa's largest online stores, Jumia, reported that **25%** of its cash-on-delivery orders failed delivery in 2025 [Jumia 2026].
- **Use an escrow service:** today's services each work inside **one country, one currency, one app**, and charge about **1.5% to 4%**.

Global e-commerce fraud on physical goods was forecast to reach **$10 billion** in 2025 [Juniper 2025]. Trust is the most expensive thing in online commerce, and it still runs on hope.

## The fix: a deposit that only code can move

*Caparra* is the Italian word for an earnest deposit: money set aside to bind a deal until it completes.

1. **The seller shares one link.** Item, price, deadlines. No buyer is named.
2. **Anyone with the link can fund it**, in the asset they hold. The money goes into a smart contract, not to the seller.
3. **The seller ships**, knowing the money is real and locked.
4. **The buyer confirms delivery**, and the contract pays the seller instantly.
5. **If something goes wrong**, either side opens a dispute. A named arbiter can split the money, but **can never take it**.

Nobody has to join the same app, bank or country first. The fee is 1%, charged only when a deal completes.

> **Example:** Emma in Chicago buys a $500 laptop from Mason Electronics, a seller she found on Instagram. She funds the Caparra link. Mason sees the money is locked and ships with FedEx. The laptop arrives, Emma taps confirm, and Mason is paid in seconds. If the parcel had gone to Denver instead, Emma would open a dispute. Caparra's AI would line up the tracking number, the dates and the chat, and a human arbiter would decide. Neither of them could run off with the money.

---

## Try it in 60 seconds

| Step | What you'll see |
|---|---|
| 1. Open **https://caparra.onrender.com** | Live counts read straight from the contract on Stellar testnet |
| 2. Click **"Run both scenarios"** on the homepage | A $500 laptop deal that completes, and a second one where the buyer disputes delivery and the AI review flags the conflicts |
| 3. Open **[#/verify?c=6](https://caparra.onrender.com/#/verify?c=6)** | A public Proof of Commerce page for a real deal: timeline, QR code, evidence checker |
| 4. Message **[@iCaparra_bot](https://t.me/iCaparra_bot)** with `/recent` | The newest deals, read live from the chain, in Telegram |
| 5. Create a deal, then **scan the QR** with a phone wallet | Sign with any SEP-7 Stellar wallet, or with Freighter on desktop |

No wallet, account or sign-up needed for the demo.

---

## Six pillars of programmable trust

| Pillar | What it does | Why it matters |
|---|---|---|
| **Escrow** | A Soroban contract holds the money until delivery | Nobody pays or ships first |
| **Proof of Commerce** | Every step is a Stellar transaction anyone can verify (`#/verify`) | A receipt nobody can fake or delete |
| **Dispute resolution** | Either side disputes; a named arbiter splits funds already held | The judge can decide, but can never take the money |
| **AI intelligence** | Builds the timeline, finds missing documents, flags conflicting dates, tracking numbers and amounts, writes a neutral summary | Faster, fairer disputes. **AI never releases, refunds or declares guilt; humans decide** |
| **Reputation** | Built only from verified outcomes on chain | No fake stars, no bought reviews |
| **Connect** | Web, Telegram, CLI, MCP for AI agents, and Watchtower alerts, all on one core | Trust follows the buyer wherever they shop |

---

## Proof, not promises

Everything below is on Stellar testnet and anyone can check it.

**Contract:** `CBTLGGKIBIBDKZN4ADCEM6GGQMLP65QDN2EL2S42FN4OJ4RDGQZPSYSZ`
**Build fingerprint (wasm sha256):** `aad2e4661d9b8e33d36d9678da3a4463b6efba90f9f8263d2f0222bb1582ab1b`. Rebuild it yourself with `npm run build:contract` (Docker) and compare.

- **48 scripted proof transactions** across escrows 0 to 7, each confirmed, with the state and the exact payout balances checked by the script, not just printed. All 48, plus the upload and deploy, were rechecked successful on Horizon on 2026-12-22.
- **36 contract tests** cover the happy path, refunds, disputes, auto-release, fee math up to 10^30, unauthorised callers, fake tokens and more.
- **More escrows have been created through the app since then.** The live count is on the homepage and in `/stats` on the bot.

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

Checked against public pages in December 2026. Where we couldn't confirm something, we say so instead of guessing.

| Service | Open link anyone can fund | Pay in any asset | Seller needs no account | Locked to | Fee |
|---|---|---|---|---|---|
| EscrowPay (Nigeria) | No. Both sides verify ID first | No, naira only | No. ID check before the first deal | Nigeria, WhatsApp | 2.3% buyer + 1.75% seller (capped) |
| OPay Shield Pay (Nigeria) | No. Inside the OPay app, invite only | No | No. OPay account | Nigeria, OPay | Not published |
| TrustLink (Ghana) | Link yes; open funding unverified | No, Mobile Money | Unverified | Ghana | Unverified |
| Handover (South Africa) | Link yes; email sign-in for both | No | No. Email sign-in | South Africa | 3% (min/max) |
| Confam Safe Pay (Nigeria) | Unverified | No, naira | No. Account levels | Nigeria | 2.5% (capped) |
| Commitment app (Nigeria) | No. In-app invite | No, naira | No. App account | Nigeria | ₦110–250 + 1.4% card |
| **Caparra** | **Yes. The buyer is set when they fund** | **Yes, via Stellar path payments** (proven into testnet USDC) | **Yes. Sponsored account, proven on chain** | **Nothing in the design** | **1%, on release only** |

Demand for escrow is proven in market after market. What's missing is an **open** one. Sources and notes: [docs/validation.md](docs/validation.md).

---

## How it works

```mermaid
stateDiagram-v2
    [*] --> Created: seller shares link
    Created --> Funded: anyone funds (becomes buyer)
    Created --> Cancelled: seller cancels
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
- **Path payments:** the buyer pays in what they hold, and the seller receives what they asked for.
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
| **Telegram bot** | Live 24/7 on Cloudflare Workers | [@iCaparra_bot](https://t.me/iCaparra_bot): `/recent`, `/verify <id>`, `/watch <id>`, `/stats`, `/app` (Mini App) |
| **Watchtower** | Live inside the bot | Messages you when a watched deal changes or a deadline is within 24 hours |
| **CLI** | In the repo | `npm run cli -- transaction recent` |
| **MCP server** | In the repo, runs locally | Lets AI agents read deals and prepare drafts with human confirmation. [docs/mcp-and-agents.md](docs/mcp-and-agents.md) |
| **Connect API client** | In the repo | Typed client and webhook reference code; hosted API planned. [docs/connect-api.md](docs/connect-api.md) |

---

## Run it yourself

```bash
git clone https://github.com/HeIsRav3n/caparra && cd caparra
npm start                 # installs and starts the web app, then open the printed address
```

| Command | What it does |
|---|---|
| `npm run evidence` | Reruns the on-chain proof with fresh testnet accounts (no keys or setup needed) |
| `npm run test:contract` | 36 contract tests (needs Rust; see [contracts/README.md](contracts/README.md)) |
| `npm run build:contract` | Reproducible contract build in Docker; checks the fingerprint |
| `npm run test:connect` | Connect client tests (add `CAPARRA_CONNECT_INTEGRATION=1` for live reads) |
| `npm run test:ecosystem` / `npm run test:mcp` | Core, Telegram, Watchtower and MCP tests |
| `npm run cli -- --help` | The Caparra command line |

The demo needs no wallet: buyer, seller and arbiter roles all run in one browser.

---

## Honest by design

We'd rather you trust the README too.

- **Testnet only, not audited.** No real customer money has touched Caparra. An owner-only mainnet proof is scripted (one 1 XLM deal between our own accounts, with the build fingerprint checked against testnet). It has been [rehearsed end to end](contracts/DEPLOYMENT.md#mainnet-owner-only-proof), and public mainnet waits for an independent audit.
- **Demo keys live in the browser** so judges need no wallet. They can only sign what the contract allows for that role, and custody is always the contract. Production keys belong in wallets and smart accounts.
- **The web app settles in XLM.** USDC settlement is proven by script, not yet in the web picker. Path payment liquidity and slippage at real sizes are unproven.
- **The demo arbiter key is created on the seller's device.** This proves the contract's limits on an arbiter, not arbiter independence.
- **A claim link works like cash** until the seller secures the account, and the app says so.
- **"Any asset" means any Stellar asset with a path payment route.** Cashing out to local money needs an anchor or exchange.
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

**Read next:** [Demo script](docs/demo-script.md) · [Submission](docs/submission.md) · [Architecture](docs/architecture.md) · [Design](DESIGN.md) · [Threat model](THREAT_MODEL.md) · [Ecosystem](docs/ecosystem/README.md)

---

<sub>Built for Stellar Hacks: Full Orbit. Sources for every figure: [docs/validation.md](docs/validation.md). [FTC 2026] US Federal Trade Commission, Consumer Sentinel data. [Juniper 2025] Juniper Research e-commerce fraud forecast. [Jumia 2026] Jumia 2025 annual results.</sub>
