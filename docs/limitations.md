# Caparra limitations, risks, and feature status

Date: 2026-12-28. Testnet only, unaudited externally, no users, no
traction, no willingness to pay evidence. This file is the status
truth for every major feature. Where another document disagrees with
this table, this table wins until both are corrected.

Status meanings:

- **Implemented and tested**: built, and covered by automated tests,
  the asserted evidence run, or the headless verification drive.
- **Implemented, untested**: built and build verified or manually
  driven, without automated coverage of that path.
- **Partial**: a real piece exists and the missing piece is named.
- **Planned**: specified or intended, not built.
- **Blocked**: cannot proceed without a user step or an external
  change, named in the row.

## Feature status table

| Feature | Status | Evidence and honest gap |
|---|---|---|
| Soroban escrow contract, 12 functions, bounded deadlines | Implemented and tested | 36 contract unit tests, 8 evidence escrows (0 to 7), 11 escrows on chain in total and 48 proof transactions, live testnet contract. Internal review only, no independent audit |
| Open funding link, buyer set at fund time | Implemented and tested | Evidence escrow 0 funded by an account named nowhere at creation |
| Cross device link read with listing hash verification | Implemented and tested | Integration test reads escrow 0 through the product link reader. Unverified listing words suppressed |
| Non XLM or non standard fee escrow refusal in link reader | Implemented and tested | Integration test: escrow 4 settling in SETL is refused. Connect passport flags instead of refusing |
| Fund, ship, confirm, dispute, resolve on testnet from web UI | Implemented, untested by automation | Driven in earlier phases against testnet. Browser egress is blocked in the verification sandbox, so the final drive covered simulation plus error states, and chain paths are covered by evidence and integration reads |
| Own wallet fund and confirm by signed XDR | Implemented and tested at the guard | Connect unit test proves exact call verification. The same guard in the product wallet flow was found rejecting every signed transaction during verification and fixed. A live wallet signing round trip was not driven headlessly |
| DEMO path payment funding in UI | Implemented, untested by automation | Mechanism proven in evidence step E with PAY and SETL. DEMO liquidity is self seeded at a fixed rate, production liquidity unproven |
| Simulation mode | Implemented and tested | Headless journeys A and B. Pretend money, labelled references, illustrative quotes |
| Guided create, QR, share intents | Implemented, untested by automation in final drive | Driven in the frontend phase drive. Create page responsive checked at 8 widths in final verification |
| Deal Passport in app | Implemented, untested by automation in final drive | Screenshots both themes from the frontend phase. Verified facts and claims separated |
| Deal Passport data through Connect | Implemented and tested | Unit tests for verified and unverified listing words, unsupported asset, non standard fee. Live passport reads for escrows 0 to 4 |
| Resolve: category, explanation, evidence fingerprints, answer | Partial | Built in app. Statements and evidence are local to one device, so an arbiter on another device does not receive them through the app. Evidence files never upload |
| Dispute split control in UI | Partial | UI resolution is all or nothing, release or refund. Partial splits exist in the contract and evidence at 70 and 30, with no UI control |
| Dispute expiry fallback, 30 days, half and half | Implemented and tested | Contract tests for the bound. Not exercised on live testnet because it needs a 30 day wait. Disclosed before funding, in Resolve, and in FAQ |
| Expiry refund and auto release | Implemented and tested | Evidence escrows 2 and 3, re-read live through Connect during verification |
| Caparra Signal explainable checks | Implemented, untested by automation | Real local and chain data only, no score. Rule coverage is by construction, not by test suite |
| Obsidian and ivory themes, toggle, persistence | Implemented and tested | Headless screenshots both themes, theme attribute asserted. Contrast computed in `frontend-2.0.md` |
| 3D hero core with still fallbacks | Implemented, untested by automation in final drive | Lazy loaded, reduced motion and missing WebGL fallbacks from the frontend phase. About 490 kB before gzip, never in the money path |
| Local only analytics | Implemented, untested by automation | Counts on device only, nothing sent. See `analytics.md` |
| Connect typed client reads | Implemented and tested | 15 unit tests plus live integration reads of count, passports, and transaction verification |
| Connect write intents and unsigned XDR preparation | Implemented and tested | Intent validation mirrors contract caps. XDR preparation needs a funded source account and network, exercised by construction and guard tests, not by a live submission, because the client never submits |
| Connect evidence reference intent | Partial | Typed and validated. No hosted API exists to submit it to |
| Webhook signature verification | Partial | Reference implementation tested locally: valid, tampered, wrong secret, replay, malformed header. No delivery exists |
| Idempotency store | Partial | Reference implementation tested locally: replay, conflict, expiry, fingerprint stability. In memory only, hosted enforcement planned |
| Agent policy model | Partial | Pure evaluation tested locally: kinds, signer, asset, amount, approval threshold, expiry, resolve never delegable. No hosted agent identity or service |
| Developer playground | Implemented | Runs the client in the browser. Live read proven through the same client in Node. Browser read blocked by sandbox egress during verification and showed the handled error. Needs one confirmation on a normal network after hosting |
| Hosted REST API with keys and rate limits | Planned | Specified in `connect-api.md`. No server exists |
| Webhook delivery | Planned | Event types and signature scheme specified. Nothing sends webhooks |
| USDC settlement | Partial | Circle testnet USDC scripted end to end in escrow 7 on 2026-12-22, fee asserted. Web app still pins XLM, no UI trustline handling. See `assets.md` and `proof.md` |
| EURC | Planned, simulation only today | Illustrative quote in simulation, nothing wired |
| Production claim and securing flow | Planned | Web claim step reads the payout balance back. Sponsored account creation exists in evidence step F only. A claim link carrying a key is a bearer instrument until secured |
| Arbiter independence | Blocked for real funds | Demo arbiter key is generated on the seller device and disclosed. Production needs arbiter signing from their own device or account |
| Freighter signing | Implemented, tested without the extension | Official @stellar/freighter-api; checks the wallet is on Testnet before signing |
| SEP-7 mobile wallet signing | Implemented, link and QR tested | `web+stellar:tx` link and QR for fund and confirm. The wallet submits; the deal page picks up the new state from chain. Soroban transaction support differs between wallets |
| SEP-1 stellar.toml | Implemented | `/.well-known/stellar.toml` names the org and contract; CORS header set in render.yaml |
| Production signing, passkey or smart accounts | Planned | Demo keys in browser local storage are a judge convenience, never for real money |
| Telegram bot and Watchtower | Implemented and tested | Live @iCaparra_bot on Cloudflare Workers with webhook secret, minute cron, KV watch state, profile self sync from code, full read and draft surfaces and exact human signing links. Bot never signs or moves money. Cancel has no live web step yet. Hosted account linking remains planned |
| Hosted demo URL | Implemented | Live at https://caparra.onrender.com, Render static site, security headers and root no-cache verified 2026-12-18 |
| Public repository | Partial | Private repo https://github.com/HeIsRav3n/caparra exists, README images uploaded and rendering, flip public only at submission |
| DoraHacks registration and submission | Blocked on user step | Deadline Tuesday 2026-12-29 20:00 UTC. Registration and submission still to do, submit early |
| Demo video | Partial | Optional for Full Orbit. Final tweaked 82 second cut is ready locally, public upload link still pending |
| Mainnet owner-only proof | Scripted, rehearsed | One capped 1 XLM deal between the team's own accounts via scripts/evidence/mainnet-proof.mjs; wasm hash must match testnet; no public use |
| Mainnet deployment | Planned, gated | Needs independent audit, arbiter independence, production signing, tested stablecoin settlement, hosted headers, dependency audit where reachable, and legal review per market |
| Dependency vulnerability status | Blocked in this environment | `npm audit` returns 403 policy denied for web and evidence packages. Status is unverified, not clean. Lockfiles committed, versions current generation |
| Independent security audit | Planned | Internal review in `security-audit.md` must never be described as independent |

## Known limitations in plain words

- Testnet XLM has no real value and simulation money is pretend. No
  real money has moved through Caparra.
- The seller and arbiter demo keys live on the creating device, so
  those role actions run there. Funding works from the device that
  opens the link.
- A buyer with their own wallet can fund and confirm. Shipping,
  dispute, and resolve from a separate wallet are not offered in the
  UI, though Connect intents cover every call.
- Listing words ride in the share link. They are display only and
  hash checked, but anyone holding the link can read them. Do not put
  private detail in a listing.
- Path payment conversion is proven as a mechanism with self seeded
  liquidity. Real liquidity, spread, and slippage are unproven, and
  cash out to local money still needs an anchor or exchange.
- Any asset means any Stellar asset with a path into the settlement
  asset. It does not mean any currency in the world.
- No country lock in the design is not a claim of licensing or legal
  availability anywhere. Real money use needs legal review market by
  market.
- The contract proves the exact amount arrived, not that the asset
  has value, not that the parcel contained the item, and not that
  either party is honest. Signal and Passport narrow what must be
  trusted. They do not remove trust.
- Telegram Watchtower alerts cover watched deals through the live bot.
  There is no general push service for unwatched deals.
- Overview reads live contract counts. Device analytics remain local
  counts only and are never platform metrics, user numbers, volume,
  or growth.

## Remaining risks, ranked

1. **Demo key custody.** Browser local storage role keys plus a
   seller device arbiter are the weakest point. Any XSS or device
   compromise takes every role on that device. Mitigated for judging
   by testnet only labelling and disclosure. Blocker for real funds.
2. **Bearer claim link.** Whoever holds a claim link carrying a key
   holds the account until it is secured. Needs a securing flow a
   first time seller can actually follow, plus signer rotation.
3. **Unaudited contract.** Internal review found and fixed a
   permanent dispute lock and two link deception paths. An
   independent audit may find more. Testnet only until then.
4. **Asset deception for direct integrators.** The UI pins XLM and
   Connect flags foreign assets, but a direct contract user who skips
   asset verification can still fund a worthless token escrow.
5. **Single RPC endpoint trust for reads.** Terms come from chain
   through one endpoint. A lying or stale endpoint can mislead a
   reader even though it cannot move funds.
6. **Dependency vulnerabilities unverified.** The audit endpoint is
   policy blocked in this environment. Rerun where reachable before
   any public hosting claim of a clean audit.
7. **Testnet reset.** A network reset erases the contract and
   evidence. Recovery is redeploy plus fresh evidence, stated with
   dates.
8. **Bundle weight.** Main bundle about 360 kB before gzip, hero 3D
   chunk about 490 kB lazy, Stellar SDK chunk about 595 kB loaded on
   demand for testnet and Connect paths. Acceptable for judging,
   worth trimming before a consumer launch on slow networks.
9. **Originality is composition.** Escrow neighbours exist and are
   named in `competitors.md` and the README. The claim is the open
   link composition, and no user has yet validated that it matters
   more than closed services they already know.
10. **No adoption evidence.** No users, no willingness to pay, no
    distribution proof. Incumbent entry proves the market exists,
    not that Caparra wins it.

- Contract TTL operations: on 2026-12-22 the deployed testnet contract
  was unwritable because remaining instance and code TTL had fallen
  under the contract 100,000 ledger threshold and writes quoted a rent
  fee above the transaction fee cap. TTL was extended in increments to
  260,000 ledgers remaining with friendbot funds
  (`scripts/evidence/extend-ttl.mjs`). Rerun before remaining TTL falls
  under 100,000. A production deploy needs smaller TTL extension steps
  so one write can always pay its own rent.
