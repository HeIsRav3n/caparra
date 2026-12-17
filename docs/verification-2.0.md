# Caparra 2.0 final verification

Date: 2026-12-17. Scope: Phase 6 Connect plus Phase 7 final
verification. Contract
`CBTLGGKIBIBDKZN4ADCEM6GGQMLP65QDN2EL2S42FN4OJ4RDGQZPSYSZ` on
Stellar testnet. Nothing was pushed, hosted, registered, or
submitted during verification. No mainnet anything.

Every result below was observed in this run. Blocked items say what
blocked them. Nothing is upgraded beyond what the check proved.

## Test counts

| Suite | Command | Result |
|---|---|---|
| Contract unit tests | `cargo test` in `contracts/escrow` | **36 passed, 0 failed** |
| Connect unit tests | `npm run test:connect` | **15 passed, 1 skipped** by design. The skipped test is the live integration test, opt in by environment flag |
| Connect live integration | `CAPARRA_CONNECT_INTEGRATION=1 npm run test:connect` | **16 passed, 0 failed**, reading live testnet |
| Web typecheck and build | `npm --prefix web run build` | **Pass**, `tsc -b` then Vite build |
| Headless browser drive | Chromium over CDP against the built app | **66 checks passed, 0 failed** |

Connect unit coverage: unit formatting without floating point,
registry honesty, chain record normalisation, passport verified and
unverified listing handling, unsupported asset and non standard fee
warnings, create intent validation against contract caps, signer
naming per intent, evidence reference partial labelling, signed XDR
exact call verification with wrong escrow, unsigned, and unreadable
rejections, transport injected reads, Horizon answer mapping
including 404, unreachable RPC plain error mapping, signer mismatch
refusal, webhook valid, tampered, wrong secret, replay, and
malformed header cases, idempotency replay, conflict, expiry, and
fingerprint stability, agent policy kinds, signer, asset, amount,
approval threshold, and expiry.

Live integration coverage: escrow count at least 6, escrow 0
passport Released at 5 XLM with standard fee, escrow 1 Resolved,
escrow 2 Refunded by expiry, escrow 3 Released by auto release,
escrow 4 passport flagged unsupported with registry warning, product
link reader refusing escrow 4 and reading escrow 0 as claimable at
5 XLM, evidence release transaction verified successful on Horizon.

## Evidence hashes rechecked on Horizon

All 34 unique transaction hashes in `scripts/evidence/last-run.txt`
were fetched from Horizon testnet in this run. **34 of 34 report
successful**, ledgers 6299918 to 6299957. The wasm upload transaction
`fc132122` and contract deploy transaction `bf11e830` also report
successful, ledgers 6299909 and 6299910. First pass hit transient
connection resets on 9 hashes. Each was retried individually and
confirmed successful. No hash was taken on trust from the saved file.

## Journeys A to E

Driven headlessly in Chromium against the production build served
locally, plus live chain reads through the Connect client in Node
where the browser could not reach the network. Sandbox Chromium has
no external egress: a probe fetch to both Soroban RPC and Horizon
from inside the browser returned Failed to fetch, while shell and
Node reach both. That block is environmental, recorded per journey,
and never silently converted into a pass.

### A. Happy path

Simulation, labelled before start. Guided demo created, buyer funded,
simulated reference labelled not a real transaction, seller shipped,
buyer confirmed, seller claimed, end state seller paid. **12 checks
passed.** The same loop on testnet is proven by evidence escrow 0
and re-read live through Connect and the product link reader.

### B. Dispute and arbiter outcome

Second guided demo funded, dispute opened with category and reason,
30 day half and half fallback disclosure visible in the dispute form,
arbiter view reached, refund chosen, buyer end state refunded.
**7 checks passed.** The contract split path at 70 and 30 is proven
by evidence escrow 1. UI resolution is all or nothing, stated in
`limitations.md`.

### C. Expiry rules

FAQ surfaces state the arbiter silence fallback and the never
shipped refund, checked in the browser. Chain evidence re-read live:
escrow 2 Refunded after the ship deadline, escrow 3 Released by auto
release after the confirm window. Contract tests cover deadline
caps, boundary timestamps, dispute window closure, and the dispute
expiry bound. The 30 day dispute fallback itself was not exercised
on live testnet because it needs a 30 day wait. **Passed with that
limit stated.**

### D. Unsupported asset rejection

Escrow 4 settles in the SETL stand in asset. Connect passport for
escrow 4 returns `assetSupported: false` with a registry warning,
asserted live. The product link reader refuses escrow 4 with a
different asset error, asserted live through the adapter in Node.
The browser form of the refusal could not run because sandbox
Chromium cannot reach RPC, so the in browser refusal page is
**blocked in this environment**, with the identical code path proven
in Node. USDC and EURC remain planned and simulation only in every
surface checked.

### E. RPC failure state

Two forms. Natural: the playground read in sandbox Chromium failed
on egress and showed the handled error. Deterministic: RPC requests
were failed through CDP Fetch interception and the playground showed
the plain error, stated nothing was signed or submitted, and the
page stayed alive. **3 checks passed.** The client now maps an
unreachable RPC to one plain network error instead of raw SDK
wording, covered by a unit test.

## Playground verification

Developer Hub shows the Connect playground with a live testnet read
label, example request code, escrow id input defaulting to evidence
escrow 0, supported asset registry with planned and simulation
statuses, and Connect status split into implemented, reference, and
planned. The read itself is proven through the identical client in
the Node integration test. In the sandbox browser it is blocked by
egress and shows the handled error. One confirmation on a normal
network after hosting is still owed and listed in `limitations.md`.
The Developers page and landing Connect card state the same status.

## Responsive verification

No horizontal overflow on landing, Developer Hub, Developers, and
Create at widths 375, 390, 430, 768, 1024, 1280, 1440, and 1920.
Document and body scroll width equalled inner width in all 32
combinations. **32 checks passed.**

## Screenshots

Developer Hub at 390 and 1280 in both themes, inspected visually:
`2.0-devhub-dark-390.png`, `2.0-devhub-dark-1280.png`,
`2.0-devhub-light-390.png`, `2.0-devhub-light-1280.png`. Theme
attribute asserted per shot. Landing, create, passport, and dispute
screenshots from the frontend phase remain beside this file.

## Build and bundle sizes

Production build, minified, gzip measured on the emitted files:

| Chunk | Role | Bytes | Gzip bytes |
|---|---|---:|---:|
| `index` JS | Main app bundle | 360,373 | 104,413 |
| `index` CSS | Design system, both themes | 41,226 | 8,518 |
| `HeroCore` JS | Three.js hero, lazy with landing only | 489,986 | 123,522 |
| `network` JS | Stellar SDK shared chunk, loaded on demand | 594,788 | 121,447 |
| `testnet` JS | Testnet adapter, loaded on demand | 43,605 | 13,203 |
| `client` JS | Connect client, loaded on demand by the playground | 16,453 | 6,061 |
| Supporting chunks | SDK internals split by the bundler | 5,685 to 66,910 | 2,035 to 16,605 |

Vite warns that some chunks exceed 500 kB before gzip. The two large
chunks are the lazy 3D hero and the on demand Stellar SDK. Neither
blocks first paint of the money path, and the size is recorded as a
launch risk in `limitations.md` rather than hidden.

## Dependency audit

`npm audit` was attempted for `web/` and `scripts/evidence/`. Both
returned **403 policy denied** from the registry audit endpoint in
this environment, the same block recorded in the security audit.
Dependency vulnerability status is therefore **unverified, not
clean**. Lockfiles are committed. Direct versions: React 19,
Vite 6, TypeScript 5, stellar-sdk 17, Three.js 0.180.0 pinned,
soroban-sdk 30.0.0 pinned. Rerun the audit where the endpoint is
reachable before claiming a clean result anywhere.

## Secret scan

Pattern scan for Stellar secret keys, private key blocks, and common
API token shapes over the tracked tree and the full git history,
excluding lockfiles and images: **no matches**. No `.env` files are
tracked. The only environment variable read anywhere remains the
optional testnet `CAPARRA_CONTRACT_ID` in the evidence runner.

## Bugs found and fixed during verification

1. **Own wallet XDR guard rejected every signed transaction.** The
   guard read JSON field names off the parsed SDK operation. The SDK
   exposes `func.invokeContract` with an ScAddress, so the check
   always failed closed, including for the exact prepared call. The
   Connect XDR unit test caught it. Fixed in both the Connect
   verifier and `web/src/chain/testnet.ts`, with exact call, wrong
   escrow, unsigned, and unreadable cases tested. Fail closed meant
   no funds risk, but the own wallet path could never complete.
2. **Raw SDK error wording on unreachable RPC.** The playground
   surfaced an account not found style message when the network was
   unreachable. Client reads now map transport failure to one plain
   network error, unit tested.
3. **Duplicated retry sentence** in the playground error after fix 2.
   Removed.

## Still blocked or owed

- Browser live read confirmation on a normal network, after hosting.
- `npm audit` in an environment where the registry audit endpoint is
  reachable.
- Public repository creation and push, hosted demo, DoraHacks
  registration, demo video recording. All user gated, none done.
- Independent audit, arbiter independence, production claim flow,
  USDC wiring. All pre mainnet gates, none claimed done.
