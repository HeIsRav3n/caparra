# Threat model

Scope: Soroban escrow contract, static web app, Connect client, local MCP server. Testnet only. Not independently audited.

| Threat | Control today | Residual |
|---|---|---|
| Unauthorized release or refund | Contract authorization and state machine, 36 contract tests | Demo keys in browser local storage on creating device |
| Duplicate settlement | Terminal states, duplicate release tests | None known |
| Replay | Stellar sequence numbers, contract state checks | None known |
| Claim link bearer | Explicit confirmation, optional one time code hash only 30 day expiry | Compromised browser storage still acts as role, passkey claim planned |
| Evidence tampering | SHA 256 commitments, Verify hash checker, off chain sensitive evidence | Hash proves match, not truth of claim |
| Arbiter conflict or vanishing | Bounded arbiter, 30 day dispute deadline 50/50 expiry | Arbiter independence not proven in demo |
| Storage expiry | TTL extended, extension script, rerun before about 2026-12-31 | Production needs rent monitoring |
| Metadata tampering in link | Hash check against chain, Signal warning | Item words can differ, amount parties state from contract |
| AI prompt injection via evidence | Intelligence explainable indicators only, never decides funds | Human reviewer must treat summaries as untrusted |
| Webhook or API abuse | Hosted API planned not live, Connect typed client, idempotency and signed webhook design in docs/connect-api.md | No production backend, auth, rate limits yet |
| Secret leakage | No secrets in repo, friendbot testnet keys only in browser | Device compromise above |
| Unsupported asset | Registry labels tested, stand in, planned; web picker pins XLM | USDC proven by script escrow 7, not web picker |

AI never seizes, releases, refunds, resolves, signs or submits. Humans sign. Contract decides.
