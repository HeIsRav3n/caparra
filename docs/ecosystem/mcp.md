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
`get_reputation`, `get_merchant_analytics`, `get_analytics`, plus the
legacy `caparra_*` tools. Typed schemas, per-process rate limiting,
audit records on stderr or `CAPARRA_MCP_AUDIT_FILE`, and an optional
shared token gate action tools.

Agent to agent commerce fits the same boundary: agents negotiate and
prepare, a human or an independently authorised policy approves, the
buyer wallet funds, evidence is submitted, fulfilment is confirmed
by a human or predefined verification, and Soroban settles. No tool
releases, refunds, resolves, signs or submits a financial
transaction, and no tool accepts a private key. MCP is an interface,
not a security boundary.
