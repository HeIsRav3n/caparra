# Caparra competitor research

Date: 2026-12-17. Method: fetched each public homepage (and Trustless
Work developer docs) as text. No accounts created, nothing tested
behind a login. **Verified** below means the capability is documented
in developer docs or otherwise checkable from the fetched pages;
**claim** means marketing copy on a homepage, taken at face value and
labelled as such. Escrow for social commerce and escrow on Stellar
both already exist. Caparra claims neither first nor empty category;
the wedge is composition, stated at the end.

Positioning: **trust that travels with every transaction** — open
escrow infrastructure a sale can carry into any chat, marketplace, or
app, instead of trust locked inside one platform.

## Trustless Work — https://www.trustlesswork.com/

Escrow-as-a-Service for stablecoin payments on Stellar (Soroban),
aimed at builders and platforms, not end sellers.

- Verified from docs (https://docs.trustlesswork.com/): non-custodial
  Soroban escrow contracts driven via REST API or SDKs (React hooks
  SDK, Escrow Blocks UI SDK), milestones, approvals, partial releases,
  disputes, configurable roles/permissions per signer, API key
  request flow, Swagger for mainnet API, backoffice and demo dApps,
  GitHub org. Documentation is agent-readable (llms.txt, MCP server).
- Claims on homepage: supported by Stellar Development Foundation,
  Draper University, Circle Alliance; $258,102 released mainnet
  volume, 1,285 mainnet escrows, 2,593 testnet escrows (attributed to
  Dune/analytics as of 2026-09-09; not independently re-verified
  here); named ecosystem builders (bounty, marketplace, lending,
  freelance, crowdfunding platforms); multichain roadmap and agentic
  commerce writing.
- Read: the closest infrastructure neighbour and the maturity bar.
  They sell escrow plumbing to platforms with milestones; the end
  user experience belongs to their integrators. Caparra must not copy
  their API/SDK surface or positioning; the difference is a
  seller-first shareable link with open funding and wallet-light
  claim, usable with no integration at all, plus a verifiable
  per-deal history (Deal Passport, planned).

## Fliepe — https://www.fliepe.com/

Social commerce trust platform for sellers: store links, deal
creation, escrow protection, trust scores, dispute resolution across
WhatsApp/Instagram/Facebook/TikTok/Telegram.

- Claims on homepage (none independently verified): 10,000+ active
  sellers, $2.4M protected in escrow, 0.8% dispute rate, 4.9/5 seller
  rating; bank-transfer only through licensed providers (Paystack,
  Flutterwave named), explicitly non-custodial and not holding money;
  identity verification and reputation/trust score per user;
  testimonials with growth figures (avatar images served from a
  stock-photo service, so treat testimonials as illustrative).
- Verified from the page itself: the product shape (store + single
  deal, shareable store link, buyer pays into escrow, seller ships,
  release on confirmation) and the stated model (fiat rails via
  licensed processors, reputation layer on top).
- Read: closest end-user neighbour. Their trust comes from identity,
  reputation scores, and regulated fiat processors inside their
  platform. Caparra's trust comes from contract custody, deadlines,
  and hash-verifiable history that travels with the link; no account,
  no platform lock-in, settlement asset chosen per sale. Fliepe's
  reputation idea validates the Deal Passport direction; Caparra's
  version must be built from verifiable on-chain deal history, not
  copied scores.

## Relyvora — https://www.relyvora.com/

Africa-first payment protection link for online/social commerce,
starting in Nigeria.

- Claims on homepage: payments held with a banking partner until the
  buyer confirms delivery with a six-digit code; funds held via a
  regulated Banking-as-a-Service partner with CBN-licensed
  institutions (partner name blank in the fetched page text, so the
  custodian is not identifiable from the homepage); Nigeria/NGN live,
  Ghana, Kenya, South Africa coming soon.
- Stated pricing (checkable as published terms): 3% fee, minimum
  ₦500, paid by the buyer, shown before paying.
- Verified from the page itself: link-in-chat flow, confirmation-code
  release, single-country fiat scope today.
- Read: validates the link-in-chat shape and buyer-pays fee
  transparency. Bounded by country, currency, and banking partner.
  Caparra is global by design, settles in a chosen Stellar asset, and
  the contract, not a banking partner, holds the money; fee is 1%
  from the seller payout on release in the current build.

## TrustBridge — https://www.trustbridgeplatform.com/

**Unreachable on 2026-12-17**: the page fetch failed with no HTTP
status returned. No capabilities or claims are assessed here, and
none should be quoted until the site can be read directly. Re-check
before any submission text names it.

## Comparison

| Dimension | Trustless Work | Fliepe | Relyvora | Caparra (today / planned) |
|---|---|---|---|---|
| Buyer | Platforms/builders | Social sellers + buyers | Nigeria social commerce | Any seller + any funder, global |
| Form | API/SDK escrow infra | Store + deals platform | Payment link | Shareable escrow link, open funding |
| Custody | Non-custodial Soroban contracts | Licensed fiat processors, non-custodial claim | Banking partner claim | Soroban contract, pooled per asset, exact-amount funding check |
| Assets | Stablecoins on Stellar | Fiat bank transfer | NGN today | XLM tested in web app; DEMO stand-in path payment; Circle testnet USDC settlement script-proven in escrow 7, not in web picker (see `assets.md`) |
| Release logic | Milestones, approvals, partial releases, disputes | Confirm delivery, dispute review | Six-digit confirmation code | Confirm, auto-release timeout, expiry refund, arbiter split, 30-day dispute expiry fallback |
| Wallet/account | Integrator's UX | Platform account + identity | Platform flow | Wallet-light: no wallet to start, own-wallet signing optional; production claim flow planned |
| Reputation/history | Integrator's problem | Trust Score claim | Not stated | Deal Passport from verifiable on-chain history, in app and as Connect JSON |
| API/SDK/agents | Documented API, SDKs, agent-readable docs | Not stated | Not stated | Typed client and playground in repo, agent policy model tested locally. Hosted API **planned**. Open composable contract and typed events today |
| Maturity | Mainnet volume claimed with analytics links | Traction claimed, unverified | Single market, partner unnamed on page | Testnet only, 36 contract tests, asserted evidence run, no users yet |

## Caparra differentiation (honest split)

Built and testable today: open composable escrow contract on Stellar
(anyone can create/fund/inspect; no admin or upgrade powers);
shareable links with open funding (buyer set at fund time);
cross-device chain-read terms with listing-hash verification;
wallet-light start with optional own-wallet signing; bounded
disputes (arbiter window plus automatic 50/50 fallback, so funds
cannot freeze forever); verifiable history per deal via contract
events and explorer hashes.

Update 2026-12-17: Deal Passport, the typed Connect client with
developer playground, and the agent policy model have since shipped
in the repository with tests, see `limitations.md` for exact status.
Still planned, not built, and never to be claimed as live: hosted
public API with keys and webhook delivery, production
claim/securing flow, USDC settlement, mainnet. The competitors above show each piece exists
somewhere; Caparra's bet is composing them into one open link whose
trust travels with every transaction, across chats, platforms, and
borders, without asking either side to join anything first.

## Expanded field, checked 2026-12-17

Public pages and repositories only. Traction figures are self reported
and unverified unless stated. Caparra claims no first anywhere.

| Product | What it is | Overlap | Genuine gap |
| --- | --- | --- | --- |
| SecureFlow | Stellar testnet freelancer marketplace, milestone escrow, ratings | Milestones, disputes | Destination marketplace. No open link, passport, API, MCP or agents found |
| OpenEscrow | Ambiguous name. Ethereum and Base testnet prototypes, no Stellar product found | Milestone acceptance loops | No Stellar, no consumer link, no agent surface |
| SkillFlow | Stellar mentorship listings with XLM escrow deposits | Service escrow | Narrow vertical. No general templates, passport, API or agents |
| GigPay | Stellar testnet milestone escrow for Filipino freelancers, QR initiation | Link initiation, milestones | Testnet, one use case, app level disputes. No API, MCP, passport |
| Trustchain | Ambiguous. Closest is an open source Stellar escrow repo with multi tenant API design | Escrow, reputation, API architecture | Repository led, no consumer link product or agent surface found |
| Stellance | Stellar freelance escrow testnet plus separate USDC invoicing links | Escrow, payment links, receipts | Escrow and invoicing not unified. No passport, Signal, API, MCP |
| Trustless Work | Mature Stellar escrow as a service, mainnet V1, API, SDKs, MCP for builders | Very high: infrastructure, API, MCP | Integrator led. No consumer deal link, portable passport, Resolve or Signal layer, MCP is scaffolding oriented |
| Fliepe | Fiat social commerce escrow links, trust score, licensed providers | Links, social commerce, disputes | Fiat rails, no Stellar, no open API or agents |
| TrustBridge | Ambiguous. UK freelancer escrow on Stripe and partners, waitlist | Milestones, arbitration | Fiat, narrow, automation still roadmap |
| Relyvora | Nigerian fiat escrow checkout links, 3 percent buyer fee | Links, delivery code, structured disputes | One country, fiat partner, no open API or agents |

Defensible wedge, stated honestly: the combination in one deal object.
Shareable link, Stellar escrow, portable Deal Passport, evidence led
Resolve, explainable Signal, Connect SDK, MCP tools on live deals and
bounded agents. Escrow, links, milestones, APIs and MCP each exist
elsewhere. Trustless Work is the infrastructure benchmark, Fliepe and
Relyvora the link benchmarks. Caparra must demonstrate the unified,
portable, agent accessible deal layer, not assert novelty feature by
feature.
