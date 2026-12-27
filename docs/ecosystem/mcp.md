# Caparra MCP server

Local stdio server over the shared core. Hosted deployment is planned.

```sh
cd mcp && npm install && npm start
```

Client configuration example (Claude Desktop style):

```json
{
  "mcpServers": {
    "caparra": {
      "command": "node",
      "args": ["/path/to/caparra/mcp/server.mjs"],
      "env": { "CAPARRA_MCP_TOKEN": "set-a-local-secret" }
    }
  }
}
```

Tools: `create_transaction` (prepare, confirm required),
`get_transaction`, `verify_transaction`, `verify_evidence`,
`submit_evidence` (prepare fingerprint), `raise_dispute` (prepare),
`get_reputation`, `get_merchant_analytics`, `get_analytics`, plus
`caparra_supported_assets`, `caparra_templates`,
`caparra_escrow_count`, `caparra_escrow_status`,
`caparra_deal_passport`, `caparra_dispute_status`,
`caparra_dispute_list`, `caparra_evidence_refs`,
`caparra_policy_check` and `caparra_request_approval`. Typed schemas, per-process rate limiting,
audit records on stderr or `CAPARRA_MCP_AUDIT_FILE`, and an optional
shared token gate action tools.

Agent to agent commerce fits the same boundary: agents negotiate and
prepare, policy is a local check only, a human reviews and signs,
the buyer wallet funds, evidence is submitted, fulfilment is
confirmed by a human, and Soroban settles. No tool
releases, refunds, resolves, signs or submits a financial
transaction, and no tool accepts a private key. MCP is an interface,
not a security boundary.
