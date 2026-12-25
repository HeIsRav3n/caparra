# Security report

Caparra has **not** been independently audited. This page maps each attack
we defend against to the test that proves the defence, so anyone can rerun
it. Threat model: [../THREAT_MODEL.md](../THREAT_MODEL.md).

Run all 36 contract tests: `npm run build:contract -- --test` (Docker,
stellar-cli 30.0.1, reproduces wasm sha256 `aad2e466…`).

## Adversarial cases and the tests that cover them

| Attack | Defence | Test in `contracts/escrow/src` |
|---|---|---|
| Someone who is not the buyer confirms delivery, or a stranger resolves a dispute | Every state change needs auth from the right role | `unauthorized_callers_rejected`, `gated_calls_fail_without_auth` |
| Releasing or refunding twice | Each state allows only one move forward | `double_transitions_rejected`, `second_fund_attempt_rejected` |
| Funding after cancel, cancelling after funding | State machine checks | `cancel_before_funding_then_fund_rejected`, `cancel_after_funding_rejected` |
| Seller or arbiter funding their own deal to fake volume | Rejected at fund time | `seller_and_arbiter_cannot_fund_own_escrow` |
| Fake token that lies about transfers | Contract checks its real balance change | `fake_token_funding_is_rejected_by_balance_check` |
| Contract set as its own token or fee recipient | Rejected at create | `contract_cannot_be_its_own_token_or_fee_recipient` |
| Arbiter takes the money or does more than split a dispute | Arbiter can only split funds already held, only in a dispute | `arbiter_cannot_escalate_beyond_resolving_a_dispute`, `resolve_split_validation_and_not_found` |
| Arbiter goes silent forever | Dispute expires and funds return on rule | `dispute_expiry_bounds_a_silent_arbiter`, `expire_dispute_rejected_outside_disputed_state` |
| Seller opens a late dispute to block a refund | Dispute window closes on deadlines | `dispute_after_ship_deadline_cannot_block_refund`, `dispute_window_closes_at_confirm_deadline` |
| Off-by-one deadline exploits | Boundaries tested to the second | `boundary_timestamps_are_exact`, `ship_deadline_and_confirm_window_are_capped` |
| Rounding steals dust or overflows | Fee math sums exactly at 1 unit, full fee and huge amounts | `fee_math_floors_and_sums_exactly`, `full_fee_and_one_unit_amounts_sum_exactly`, `large_amount_fee_math_is_exact`, `excessive_amount_cannot_create_an_unfunded_claim` |
| One deal drains another's money | Pooled custody tracked per escrow and per token | `pooled_custody_tracks_live_escrows_exactly`, `multiple_escrows_are_independent`, `escrows_in_different_tokens_are_isolated` |
| Underfunded transfer leaves bad state | Reverts cleanly | `insufficient_balance_fund_reverts_cleanly` |
| Unknown escrow ids | Not found on every call | `unknown_id_is_not_found_on_every_call` |

## Off-chain layers

- **AI Intelligence** (`web/src/intelligence.ts`) runs locally and calls no network. It
  can only read a deal and write text. It has no way to release, refund or
  sign, and its summary is tested to take no side
  (`web/src/tests/intelligence.test.ts`, `npm run test:intel`).
- **Reputation** is built only from deal outcomes. Testnet profiles are keyed
  by address and never merged with practice profiles. Open disputes are not
  counted against anyone (tested in the same file).
- **MCP and agents** prepare transactions only; humans sign.
- **Web**: strict CSP and HSTS on the live site; `npm audit` reports 0 vulnerabilities.

## Not done yet

- Property-based fuzzing of the contract. The boundary and math cases above
  are hand-written edge tests, not fuzzing.
- An independent third-party audit.
- Mainnet deployment.
