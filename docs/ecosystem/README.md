# Caparra ecosystem

One trust layer, every platform. Website, CLI, MCP, Telegram bot,
Telegram Mini App and Watchtower are access points to the same core
(`ecosystem/src/core.mjs`). None of them duplicates escrow logic, and
none of them can sign, release, refund or resolve. Humans sign. The
Soroban contract decides.

| Surface | Status | Entry |
| --- | --- | --- |
| Website | Live testnet demo | https://caparra.onrender.com |
| CLI | Built, local | `ecosystem/src/cli.mjs` |
| MCP server | Built, local stdio | `mcp/server.mjs` |
| Telegram bot | Live 24/7 on Cloudflare Workers, profile self synced from code | [@iCaparra_bot](https://t.me/iCaparra_bot) |
| Telegram Mini App | Built route `#/telegram`, server validation tested | `web/src/telegram.tsx` |
| Watchtower | Live minute cron inside the Worker | `ecosystem/worker/index.mjs` |
| Hosted API, auth, webhooks, API keys | Planned, not built | see security architecture |

Reads are real Stellar testnet reads against contract
`CBTLGGKIBIBDKZN4ADCEM6GGQMLP65QDN2EL2S42FN4OJ4RDGQZPSYSZ`.
Writes prepare drafts and approval requests only.

Guides: [CLI](cli.md) · [MCP](mcp.md) · [Telegram](telegram.md) ·
[Watchtower](watchtower.md) · [Security architecture](security-architecture.md)
