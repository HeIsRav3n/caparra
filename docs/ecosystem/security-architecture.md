# Caparra ecosystem security architecture

## Boundary

Every interface calls one core. The core reads chain state and
prepares drafts. Settlement authority stays with Soroban contract
authorisation plus a human signature in their own wallet. AI,
agents, bots and monitors never decide a dispute, release, refund,
sign or submit.

## Controls built and tested

- Explicit human confirmation (`confirm: true`, CLI `--confirm`)
  before any prepare action; preparation still moves no money.
- Scoped short lived HMAC tokens (`read`, `prepare`,
  `dispute:prepare`, `evidence:prepare`). There is no financial
  scope. Expiry, signature and scope are enforced in the core.
- MCP action token gate (`CAPARRA_MCP_TOKEN`), typed schemas,
  per-process rate limiting, audit record per tool call.
- Idempotency keys on transaction drafts; duplicate Telegram
  webhook deliveries dropped by update id.
- Telegram webhook secret verified in constant time; Mini App
  initData HMAC and freshness validated server-side. Per chat rate
  limiting caps bot update floods. Bot profile self sync uses the
  existing Worker secret and never prints or commits it.
- Evidence hashed locally, never uploaded; a matching hash proves
  integrity, not truth or delivery.
- No private key is accepted, stored or logged by any interface.
  CLI config holds a local profile only, mode 0600.

## Planned, not built

Hosted API and authentication, API key management, signed webhooks
with retry, account recovery, passkey claim and hosted MCP. The
Telegram bot and Watchtower are live on Cloudflare Workers. Nothing
else should be described as hosted or production auth. The contract
is unaudited and testnet only.
