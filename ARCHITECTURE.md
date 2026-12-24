# Architecture

Full record: docs/architecture.md. Systems: Link, Escrow, Deal Passport and Proof of Commerce, Resolve, Signal intelligence, Connect, Verify, local MCP and Agent Centre. One transaction model, contract state is source of truth, sensitive evidence off chain with hash commitments, AI bounded to organisation and explanation.

## Ecosystem access layer

Website, CLI, MCP, Telegram and Watchtower share
`ecosystem/src/core.mjs` for chain reads, draft preparation,
permissions, confirmation, idempotency and audit. Interfaces hold no
escrow logic and no financial authority. See
[docs/ecosystem](docs/ecosystem/README.md).
