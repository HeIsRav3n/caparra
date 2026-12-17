# Caparra MCP and intelligence agents

## MCP server: Implemented and tested locally, hosted Planned

`mcp/server.mjs` is a Model Context Protocol server over stdio. Run it
with `npm --prefix mcp install` then `npm --prefix mcp start`. Tests:
`npm --prefix mcp test` (5 tests, including live testnet reads).

Read tools, all real Stellar testnet reads: supported assets and
policies, templates, escrow count, escrow status, Deal Passport chain
facts, dispute status, evidence model, policy check.

Action tools, prepare only: prepare a transaction draft, request human
approval. There is no tool that releases, refunds, resolves, signs or
submits, and no tool ever sees a private key. High risk outcomes always
need the authorised human signer in their own wallet, and the contract
checks the signer role again at submission.

Controls: strict argument validation, per process rate limiting
(60 calls a minute by default), an audit record for every call on
stderr and optionally to a file, and an optional shared token for
action tools. A hosted MCP endpoint with per user authentication is
Planned, not shipped.

## Agents: Implemented locally, hosted service Planned

Orchestrator, Deal, Guardian, Fulfilment, Resolve, Settlement and Trade
agents are defined in `web/src/agents.ts` with explicit may and never
lists, and the Agent Centre runs the real permission check: spending
limit, approved assets and counterparties, allowed operations, expiry,
revocation, approval threshold, and a device audit history. Resolve,
release, refund and signing are never delegable. Agents hold no keys
and cannot bypass the contract. A hosted multi agent service is
Planned.

## Templates and Observatory: Implemented and tested

Seven templates (Social Commerce, Freelance and Milestone Work,
Business Trade, Professional Services, Equipment Rental, Humanitarian
Procurement, Digital Commerce) shape terms, milestones and evidence
expectations on the shared contract. Milestones are guidance and
evidence checkpoints; settlement follows the contract state machine,
which has no partial milestone release today, and the interface says
so. The Transaction Observatory renders buyer, escrow and seller from
the real deal record: funded shows secured, disputed shows paused,
settled shows confirmed. Nothing is fabricated activity.
