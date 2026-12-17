# Caparra security audit (internal, Caparra 2.0)

Date: 2026-12-17. Scope: Soroban contract
(`contracts/escrow/src/lib.rs`), web frontend (`web/src`), evidence
and deploy scripts, repo and git history, dependencies. Method:
manual code review against the lifecycle state machine, auth and
accounting checks, secret-pattern scan of tree and history, build and
test runs. **This is an internal review by the build team. It is not
an independent audit and must never be described as one.** Testnet
only; no real funds are custodied by this deployment.

Baseline before fixes: 31 contract tests passing, contract
`CBRBXI3HHDYP3UU5IN6BVIXSDFDQB7UUS367AV2AVRU7BQHRWV6L2LX2`.
After fixes: 36 contract tests passing, contract redeployed to
`CBTLGGKIBIBDKZN4ADCEM6GGQMLP65QDN2EL2S42FN4OJ4RDGQZPSYSZ`
(wasm sha256 `aad2e4661d9b8e33d36d9678da3a4463b6efba90f9f8263d2f0222bb1582ab1b`,
upload tx `fc1321224e5ff195888e6426c327bed6fc6ab29c209b163735a3d77319e1d662`,
deploy tx `bf11e830fc4da5402648562e0b002563f7f5272f35ffd774697653dcbb8a3c55`),
evidence rerun against the new contract, web build passing.

## Threat model

Assets: escrowed settlement funds (pooled per token in the contract),
payout correctness, listing integrity, demo role keys, buyer funds in
the own-wallet flow. Actors: seller, buyer (whoever funds), arbiter,
fee recipient, strangers (anyone can create their own escrow, fund an
open link, or trigger permissionless exits), a malicious link crafter
(tampered metadata, foreign escrow id), a malicious token contract
chosen by a seller, and a compromised web origin (XSS would reach
localStorage demo keys). Trust assumptions that remain by design:
the arbiter decides disputed splits fairly inside a 30-day window;
the settlement SAC is the genuine asset the buyer believes it is;
Stellar consensus and the SAC implementations are correct; the
browser and RPC/Horizon endpoints answer honestly (terms are read
from chain, but through one RPC endpoint).

## Contract review

Lifecycle and actors (every funded state has a deadline exit):

| From | Transition | Caller | To | Guard |
|---|---|---|---|---|
| (none) | `create` | seller (creator = seller, auth) | Created | seller ≠ arbiter, token/fee recipient ≠ contract, amount > 0, fee ≤ 10,000 bps, ship deadline ≤ 90 days, confirm window 1s to 90 days |
| Created | `fund` | anyone except seller/arbiter (auth) | Funded | at/before ship deadline; balance rises by exactly `amount` |
| Created | `cancel` | seller (auth) | Cancelled | unfunded only |
| Funded | `mark_shipped` | seller (auth) | Shipped | at/before ship deadline; sets confirm deadline |
| Shipped | `confirm_release` | buyer (auth) | Released | seller gets amount minus fee |
| Shipped | `auto_release` | anyone | Released | at/after confirm deadline |
| Funded/Shipped | `dispute` | buyer or seller (auth) | Disputed | inside dispute window; sets 30-day dispute deadline |
| Disputed | `resolve` | arbiter (auth) | Resolved | split bps ≤ 10,000, no fee |
| Disputed | `expire_dispute` | anyone | Resolved | at/after dispute deadline; 50/50 fallback, no fee |
| Funded | `refund_expired` | anyone | Refunded | after ship deadline, never shipped |

Checked and found sound: role check plus `require_auth` on every
gated call (unsigned calls fail host auth, tested); terminal states
reject every further transition (double fund/release/refund/resolve
tested); exact-amount funding check defeats short-pay/no-op tokens
against pooled custody (tested with a fake token); fee/split math
overflow-safe and exact at extremes (1 unit, 100% fee, 10^30);
state is saved before payout transfers, so a token callback cannot
re-enter a second payout from the same escrow; no admin, pause, or
upgrade function exists to abuse; events on every transition; TTL
extended on every write (about 60 days after 2.0), archival is
restorable and moves no funds. External calls go only to the
escrow's chosen token contract (`transfer`/`balance`).

Residual contract risks: a seller-chosen token can be worthless or
non-SAC (balance check proves amount arrived, not value; the web UI
now pins XLM, direct contract users must verify the SAC); fee terms
are seller-chosen up to 100% and fee recipient may equal seller or
arbiter (disclosed terms, buyer accepts by funding; the UI pins 1%);
`mark_shipped` is an attestation with no delivery oracle, remedy is
dispute; create-spam costs the spammer storage rent and cannot name
another seller.

## Frontend, scripts, infrastructure review

No backend, no API routes, no database, no cookies, no accounts.
React escapes rendered text; no `dangerouslySetInnerHTML`, `eval`, or
`innerHTML` anywhere in `web/src`. External links use
`rel="noreferrer"`; listing images are https-only (enforced at create
and at link decode) with `referrerPolicy="no-referrer"`. Redirects:
none; hash routing only, role and escrow id parsed from the fragment
with strict patterns. Secrets: pattern scan (Stellar secret keys,
private-key blocks, common API-token shapes) over the tracked tree
and full git history found **none**; no `.env` or credential files
tracked; the only env var read anywhere is the optional testnet
`CAPARRA_CONTRACT_ID` in the evidence runner. Dependencies:
`npm audit` was attempted for `web/` and `scripts/evidence/` and the
registry audit endpoint returned 403 policy-denied in this
environment, so vulnerability status is **unverified**, not clean;
lockfiles are committed and versions are current-generation
(React 19.3.1, Vite 6.4.6, stellar-sdk 17.x, soroban-sdk 30.0.0).
Headers: CSP and referrer policy now ship as meta tags with the
theme script externalised; a hosted deploy must still add real
headers (`frame-ancestors`, HSTS) — there is no hosting config in
the repo yet.

## Findings

Severity scale: Critical (funds stealable/lockable at scale), High
(funds lockable or misdirected in a realistic flow), Medium
(deception or loss needing user error or a narrower setup), Low
(hardening/docs), Info (accepted design property). A finding is
marked Fixed only where the fix is implemented and tested.

| ID | Severity | Location | Attack scenario / impact | Reproduction | Fix | Status |
|---|---|---|---|---|---|---|
| H1 | High | `lib.rs` `dispute`/`resolve` | Arbiter vanishes or refuses: disputed funds frozen forever, no exit existed. Permanent lock of the full amount | Fund, dispute, wait: no transition out of Disputed except arbiter `resolve` | 30-day dispute deadline stored at dispute; permissionless `expire_dispute` pays disclosed 50/50 (seller floored, remainder buyer, no fee); TTL raised to ~60 days so the entry survives the window; 3 new tests; redeployed + evidence rerun | **Fixed, tested, redeployed** |
| H2 | High | `web/src/chain/testnet.ts` `readChain` | Anyone creates an escrow directly on the contract settling in a worthless/other token or with a 100% fee, shares its id in a Caparra link; page displayed it as an XLM sale at 1% fee and the buyer funds the wrong asset/terms | Create escrow with non-XLM SAC or fee_bps 10000, open `#/s/x/buyer?c=<id>` | `readChain` verifies token is the native XLM SAC, fee_bps equals configured 100, amount displayable exactly; otherwise refuses with an explorer-check warning | **Fixed** (build-verified; no frontend test harness) |
| H3 | High | `testnet.ts` `submitWalletTx` | Pasted signed XDR was submitted and labelled funded/released without checking what it actually was; a signed transaction for something else (or another escrow/action/address) would execute and mislabel the sale | Paste any valid signed testnet XDR into the wallet flow | `verifyWalletXdr` checks single invokeHostFunction op, this contract, expected function, exact escrow id + buyer address args, source = address, signed, no fee-bump wrapper, before submit | **Fixed** (build-verified; XDR shape checked against SDK) |
| H4 | High (production) / accepted demo limit | `testnet.ts` `prepare`, `store.ts` | Demo arbiter key is generated on the seller device and stored in localStorage beside seller/buyer keys; seller can resolve own dispute. Any XSS or device compromise takes all role keys | Create testnet sale, open arbiter view on same device | Not fixable inside the zero-setup judge demo without separate arbiter onboarding; disclosed plainly in the arbiter view (2.0) and here. Production requires arbiter signing from their own device/account and no plaintext role keys in localStorage | **Open, accepted for testnet demo; blocker for real funds** |
| M1 | Medium | `testnet.ts` `readChain`, `App.tsx` | Tampered link metadata still rendered item/seller/photo above the mismatch warning; buyer could fund on fake listing words | Edit `m=` in a sale link | Unverified listing words are suppressed entirely; only contract terms + warning show | **Fixed** |
| M2 | Medium | `lib.rs` `create` token choice | Seller picks a lookalike/worthless token; contract guarantees exact amount, not value. Direct contract integrators could be deceived | Create escrow with self-issued SAC named like a stablecoin | UI pins native XLM SAC (H2); registry in `assets.md` defines supported assets; contract-level allowlist rejected (would need an admin). Buyer-side SAC verification remains a stated trust assumption | **Mitigated, residual documented** |
| M3 | Medium | `web/index.html` | No CSP/headers while demo keys sit in localStorage; any injected script would have free network egress | Inspect page head | CSP meta (same-origin scripts, connect only to the three testnet services), referrer no-referrer, theme script externalised to `web/public/theme.js`; host must add frame-ancestors/HSTS headers at deploy | **Fixed in page; host headers still owed** |
| M4 | Medium | `web/src/config.ts` `sellerNet` | Display rounding could promise a stroop more than the contract's floor-fee payout | Amounts where 1% fee lands between stroops | `sellerNet` now mirrors contract stroop math exactly | **Fixed** |
| M5 | Medium | `types.ts` `decodeListing`, `App.tsx` route parse | Oversized metadata blob or huge escrow id in a link: decode cost / precision loss on buyer device | Craft link with megabyte `m=` or 40-digit `c=` | Metadata capped at 8192 chars before decode; escrow id capped at 15 digits | **Fixed** |
| M6 | Medium | `App.tsx` create form | Photo URL accepted any scheme for the creator's own view | Create sale with non-https image URL | https-only validation at create (decode already enforced it) | **Fixed** |
| L1 | Low | `store.ts` QUOTES, simulation | Illustrative quotes/USDC/EURC could be mistaken for real rates/assets | Open simulation pay picker | Already labelled illustrative in UI; registry in `assets.md` states simulation-only | **Documented** |
| L2 | Low | `web/README.md` | Stale docs describe classic payments and empty contract slot; could mislead a reviewer | Read file | Flagged in `audit-2.0.md`; rewrite owed | **Open** |
| L3 | Low | Dependencies | `npm audit` blocked (403 policy) in this environment; vulnerability status unknown | Run `npm audit` in `web/` | Rerun where registry audit is reachable; lockfiles committed meanwhile | **Open, unverified** |
| I1 | Info | Contract design | No admin/upgrade/pause; fee up to 100% and fee recipient = seller/arbiter allowed as disclosed terms; confirm after confirm deadline pays identically to auto-release | Code review | Accepted; UI pins standard terms (H2) | **Accepted** |
| I2 | Info | Evidence/deploy scripts | Fresh keys per run, never printed; `CAPARRA_CONTRACT_ID` override is operator-only testnet | Code review | Accepted | **Accepted** |

Critical findings: none. High: H1 to H4 (H1 to H3 fixed, H4 open
demo limit). Medium: M1 to M6 (fixed/mitigated/documented). Low:
L1 to L3. Info: I1, I2.

## Regression coverage added in 2.0

New contract tests (36 total): `dispute_expiry_bounds_a_silent_arbiter`
(odd amount, early trigger rejected, exact 50/50, terminal lockout),
`expire_dispute_rejected_outside_disputed_state`,
`arbiter_cannot_escalate_beyond_resolving_a_dispute`,
`escrows_in_different_tokens_are_isolated`,
`excessive_amount_cannot_create_an_unfunded_claim` (i128::MAX).
Brief-list coverage already present and re-verified: unauthorized and
unsigned callers, duplicate fund/release/refund/resolve, invalid
transitions, zero/negative amount, excessive fee/split, overflow-safe
math at 10^30, wrong/fake token, expiry refund, auto-release,
partial settlement via dispute split. Malformed metadata is a
frontend concern (decode caps and hash check, M1/M5); contract
`item_ref` is a fixed 32-byte type, so malformed lengths cannot be
submitted. Frontend has no test harness; H2/H3/M1 fixes are
build-verified and code-reviewed, which is weaker than tested and is
stated as such.

## Before real funds (blockers)

Independent external audit; arbiter independence and production
signing (H4); claim/securing flow that is not a bearer key; USDC
wiring per `assets.md` with trustlines; hosted deploy with real
security headers; dependency audit in an environment where it can
run; legal/licensing review per market. None of these are claimed
done.


## Addendum, final verification 2026-12-17

Phase 7 verification found one defect in the H3 fix itself: the
signed XDR guard read JSON field names off the parsed SDK operation
instead of the real `invokeContract` shape, so it rejected every
signed transaction, including the exact prepared call. The failure
was closed, so no funds were at risk, but the own wallet path could
never complete. Fixed in the product guard and in the new Connect
verifier, with exact call, wrong escrow, unsigned, and unreadable
cases under unit test. H3 stands as fixed and now tested at the
guard. L2 is closed: `web/README.md` was rewritten during the
frontend phase and describes the current build. L3 remains open:
`npm audit` still returns 403 policy denied in this environment, so
dependency vulnerability status remains unverified. Full record in
`verification-2.0.md`.
