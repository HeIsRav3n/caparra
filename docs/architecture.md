# Caparra architecture

Date: 2026-12-17. Testnet only. Deadline Tuesday 2026-12-29 20:00
UTC. Positioning: **trust that travels with every transaction**.

Caparra is a shareable escrow link for a sale agreed anywhere. The
seller creates a link naming no buyer. Whoever funds it becomes the
buyer. A Soroban contract holds the settlement asset. The seller
ships. Buyer confirmation, a confirm window timeout, an expiry
refund, or a bounded arbiter dispute decides the payout. Escrow for
social commerce and escrow on Stellar both already exist. Caparra
claims neither first nor empty category. The wedge is composition:
open funding, cross device chain read links with listing hash
verification, wallet light start with optional own wallet signing,
bounded disputes, a verifiable Deal Passport, explainable Signal
checks, and a typed Connect client, in one open link.

## System map

```text
Seller device                    Buyer device                 Any device
     |                                |                            |
     |  React and Vite web app (static, hash routing)           |
     |  Link, Escrow, Passport, Resolve, Signal, Connect       |
     |                                |                            |
     +----------- Stellar testnet ----+---- Soroban RPC reads ---+
                  |        Horizon, friendbot (demo accounts)
                  v
        Soroban escrow contract
        CBTLGGKIBIBDKZN4ADCEM6GGQMLP65QDN2EL2S42FN4OJ4RDGQZPSYSZ
        12 functions, typed events, no admin powers
```

There is no backend, no database, no accounts system, and no hosted
API in this build. The browser talks directly to Stellar testnet RPC,
Horizon, and friendbot. Local state lives in browser local storage:
deal copies, demo role keys in testnet mode, theme choice, and local
only analytics counts. Nothing is sent to a Caparra server because
there is none.

## Contract layer

`contracts/escrow/src/lib.rs`, crate `caparra-escrow`, `soroban-sdk`
30.0.0 pinned. One deployed contract holds many escrows, one per sale
link. Twelve exported functions: `create`, `fund`, `mark_shipped`,
`confirm_release`, `auto_release`, `dispute`, `resolve`,
`expire_dispute`, `refund_expired`, `cancel`, `get_escrow`,
`escrow_count`.

State machine:

```text
Created --fund--> Funded --mark_shipped--> Shipped
Shipped --confirm_release / auto_release--> Released
Funded|Shipped --dispute--> Disputed --resolve--> Resolved
Disputed --expire_dispute after 30 days--> Resolved, half and half
Funded --refund_expired after ship deadline--> Refunded
Created --cancel--> Cancelled
```

Properties enforced in code and covered by 36 unit tests:

- Every actor gated call checks the stored role and calls
  `require_auth`. Unsigned calls fail host auth.
- Open funding: the funder becomes the buyer, set once. Seller and
  arbiter are barred from funding their own escrow.
- Terms are immutable after creation. No admin key, no pause, no
  upgrade function, no fee skim beyond the stated terms.
- Funding verifies the contract balance rose by exactly the amount,
  so a short pay or no op token cannot under collateralise pooled
  custody.
- Fee and split math is floor based, overflow safe, and exact at
  extremes including 1 unit, 100 percent fee, and 10^30 amounts. Fee
  applies on release only. No fee on dispute resolution, dispute
  expiry fallback, or expiry refund.
- Every funded state has a deadline exit. Ship deadline at most 90
  days, confirm window 1 second to 90 days, dispute inside its
  window, arbiter 30 days to resolve before the permissionless half
  and half fallback.
- One typed event per transition with the escrow id as topic, so an
  indexer or agent can follow deal state without trusting the web
  page.
- Persistent entry TTL is extended on every write to about 60 days of
  ledgers, so an entry survives a full dispute window untouched.
  Archival moves no funds and restoration is permissionless.

The contract is asset agnostic: it custodies the Stellar Asset
Contract address chosen at creation. Product support is narrower and
lives in `assets.md`: XLM tested on testnet, DEMO a tested stand in
for path payment conversion, Circle testnet USDC settlement script-proven in escrow 7 but not in the web picker, EURC simulation only.

Conversion happens before funding, never inside the contract. The
buyer converts into the exact settlement amount with a classic path
payment strict receive, then funds. The contract only ever custodies
and accounts the settlement asset, which keeps accounting exact.

## Web layer

`web/src/`, React 19 and Vite 6, TypeScript strict, hash routing so
links work from any static host with no rewrites.

| Area | Files | Role |
|---|---|---|
| Shell and routing | `App.tsx`, `main.tsx`, `styles.css` | Header, app navigation, sale page with buyer, seller, and arbiter role views, theme toggle |
| Public pages and app sections | `pages.tsx` | How it works, buyers, sellers, developers, security, assets, FAQ, terms, privacy, contact, overview, transactions, passport index, disputes, Signal page, Developer Hub with Connect playground, notifications, settings |
| Landing and guided create | `landing.tsx` | Hero, five systems, guided demo entry, five step create flow with QR and share intents |
| Systems | `systems.tsx` | Logo, share panel, Deal Passport, Resolve centre, Signal panel, asset registry view |
| 3D hero | `HeroCore.tsx` | Lazy Three.js glass escrow core with still fallbacks, reduced motion and missing WebGL safe |
| Chain seam | `chain/types.ts`, `chain/simulation.ts`, `chain/testnet.ts` | `ChainAdapter` interface, labelled local simulation, real testnet contract calls |
| Connect client | `connect/` | Typed reads, passport assembly, write intents, webhook and idempotency reference code, agent policy. See `connect-api.md` |
| Local state | `store.ts`, `analytics.ts`, `assets.ts`, `signal.ts`, `config.ts` | Persistence, adapter dispatch, local only analytics, asset registry, explainable checks, testnet constants |

Two modes, always labelled. Simulation is pretend money end to end
with simulated references that are never presented as real
transactions. Testnet mode calls the deployed contract for create,
fund, ship, confirm, dispute, and resolve, with explorer hashes in
the timeline. Demo role keys are generated in the browser and funded
by friendbot so a judge needs no wallet. They only sign the calls the
contract authorises for that role. Custody belongs to the contract,
never to the keys. Production signing belongs in wallets and smart
accounts, not a web page, and the interface says so.

A testnet share link carries the contract escrow id plus listing
words. A fresh device reads terms from chain and checks the words
against the SHA 256 listing hash stored at creation. Unverified
listing words are suppressed entirely. A chain escrow settling in a
non XLM token or carrying a non standard fee is refused rather than
mislabelled. Own wallet funding and confirmation prepare unsigned
XDR, the buyer signs in their wallet, and the pasted signed XDR is
verified to be exactly the prepared call before submission.

Identity: obsidian dark and warm ivory light themes, each designed
rather than inverted, persisted choice with device preference until
the person picks. Sora headlines, Geist Sans interface, IBM Plex Mono
technical references, self hosted through Fontsource. Computed
contrast pairs at WCAG AA or better in both themes, targets at least
44px, visible focus, reduced motion respected. Record in
`frontend-2.0.md`.

## Five systems plus Connect

1. **Caparra Link.** Guided creation, QR code, copy, native share
   sheet, WhatsApp, Telegram, X, and email intents. Deadlines chosen
   in the flow reach the contract create call, clamped to contract
   caps.
2. **Caparra Escrow.** The contract loop above, in simulation and on
   testnet, with open funding and DEMO path payment funding.
3. **Deal Passport.** Portable per deal record. Verified chain facts
   and submitted claims sit in separate labelled blocks. In
   simulation the verified block says plainly that there are no chain
   facts. The public view carries no keys. Connect assembles the
   same data as JSON from chain reads.
4. **Caparra Resolve.** Dispute category, explanation, evidence
   fingerprints computed locally with SHA 256, the other party
   answer, bounded arbiter authority, and the 30 day fallback
   disclosed before funding and in Resolve. Evidence files never
   upload. Statements are local to the device in this build, which
   the interface states. Software never decides a dispute.
5. **Caparra Signal.** Explainable indicators from real local and
   chain data only, each stating why it fired and its source. No
   trust score and no label on any person.
6. **Caparra Connect.** Typed client, developer playground, and
   reference webhook and idempotency code in the repository. Hosted
   API planned. Specification in `connect-api.md`.

## Evidence layer

`scripts/evidence/run.mjs` runs the original six escrows (0 to 5) through 34 asserted
testnet transactions: open funding, dispute split 70 and 30, expiry
refund, auto release, PAY to SETL path payment, and sponsored no
wallet seller onboarding. `scripts/evidence/fresh-proof.mjs` added escrows 6 and 7
on 2026-12-22 (14 transactions: fresh no-wallet seller, Circle testnet USDC
settlement), for 8 evidence escrows and 48 proof transactions in total;
see `docs/proof.md`. Balance deltas are asserted exactly, not
just printed. Saved output in `scripts/evidence/last-run.txt`,
headline hashes in the README proof table. Any judge can rerun it
with `npm run evidence` using fresh friendbot accounts and no
secrets. `scripts/evidence/deploy.mjs` uploads the wasm and creates
the contract, writing `contracts/deployment.json`.

## Trust boundaries

- The contract is trusted for custody, deadlines, and payout
  correctness. It has had an internal review, not an independent
  audit. See `security-audit.md`.
- The arbiter is trusted to decide disputed splits fairly inside 30
  days, and bounded so silence cannot freeze funds. In the demo the
  arbiter key is generated on the seller device, disclosed in the
  arbiter view. The demo proves contract bounds, not arbiter
  independence.
- The settlement asset contract must be the genuine asset. The web
  app pins testnet settlement to native XLM and refuses other
  tokens. Direct contract and Connect users get warnings and must
  verify the asset contract themselves.
- Shipping is a seller attestation. There is no delivery oracle. The
  dispute path is the remedy.
- The browser and the single RPC endpoint answer honestly for reads.
  Terms come from chain, through one endpoint, in this build.
- Demo keys and claim links are bearer instruments until accounts
  are secured. A compromised device or page can act as those roles.

## Deliberate scope cuts

No marketplace, no search, no custody of buyer keys, no fiat ramp, no
reputation score, no partial payments, no hosted backend, no
mainnet. Each cut is documented where a reader would look for the
feature, with a status label from `limitations.md`.
