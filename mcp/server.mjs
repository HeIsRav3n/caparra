#!/usr/bin/env node
/**
 * Caparra MCP server (stdio, Model Context Protocol).
 *
 * One trust layer, every platform: a thin interface over the shared
 * Caparra core (ecosystem/src/core.mjs), the same core the CLI,
 * Telegram bot and Watchtower call. No escrow logic is duplicated.
 *
 * Read tools do real Stellar testnet reads. Action tools only
 * prepare drafts and approval requests, require explicit human
 * confirmation, and are permission gated when CAPARRA_MCP_TOKEN is
 * set. No tool releases, refunds, resolves, signs or submits a
 * financial transaction, and no tool ever sees a private key. MCP
 * is an interface, not a security boundary: authorisation lives in
 * the core and the contract. Hosted deployment is planned.
 */
import { appendFileSync } from "node:fs";
import readline from "node:readline";
// The shared core lives in ../ecosystem with its own dependencies. If they
// were never installed the import fails deep inside Node; say what to run.
// Diagnostics go to stderr: stdout is the MCP protocol channel.
const PROTOCOL_REVISION = 78;
let core_;
try {
  core_ = await import("caparra-ecosystem/core");
} catch (err) {
  process.stderr.write(
    `[caparra-mcp:78] Could not load the shared Caparra core: ${err?.message ?? err}\n` +
    `[caparra-mcp] Run: npm --prefix ../ecosystem install   (from the mcp folder)\n`,
  );
  process.exit(1);
}
const { CaparraCore, AuditLog, RateLimiter, TEMPLATES } = core_;

const ACTION_TOKEN = process.env.CAPARRA_MCP_TOKEN || "";
const AUDIT_FILE = process.env.CAPARRA_MCP_AUDIT_FILE || "";
const audit = new AuditLog((entry) => {
  process.stderr.write(`[caparra-mcp audit] ${JSON.stringify(entry)}\n`);
  if (AUDIT_FILE) { try { appendFileSync(AUDIT_FILE, JSON.stringify(entry) + "\n"); } catch { /* best effort */ } }
});
const core = new CaparraCore({ audit });
const limiter = new RateLimiter(Number(process.env.CAPARRA_MCP_RATE_LIMIT || 60));

const idSchema = { type: "object", properties: { escrowId: { type: "integer", minimum: 0 } },
  required: ["escrowId"], additionalProperties: false };
const confirmSchema = { type: "boolean",
  description: "Must be true after a human reviewed the exact terms. Preparation still moves no money." };
const addressSchema = { type: "object", properties: {
  address: { type: "string", pattern: "^[GC][A-Z2-7]{55}$" } }, additionalProperties: false };

const TOOLS = [
  { name: "create_transaction", kind: "action",
    description: "Prepare a protected transaction draft for human review and signing. Creates nothing on chain, moves no money, requires confirm true.",
    inputSchema: { type: "object", properties: {
      template: { type: "string", enum: TEMPLATES }, item: { type: "string", maxLength: 200 },
      amount: { type: "number", exclusiveMinimum: 0 }, asset: { type: "string", enum: ["XLM"] },
      shipDays: { type: "integer", minimum: 1, maximum: 90 },
      confirmDays: { type: "integer", minimum: 1, maximum: 90 },
      idempotencyKey: { type: "string", maxLength: 128 }, confirm: confirmSchema },
      required: ["item", "amount", "confirm"], additionalProperties: false },
    run: async (args) => core.prepareTransaction(args) },
  { name: "get_transaction", kind: "read",
    description: "Read one escrow state, parties, amount and deadlines from Stellar testnet.",
    inputSchema: idSchema, run: async (args) => core.getTransaction(args.escrowId) },
  { name: "verify_transaction", kind: "read",
    description: "Verify one escrow live on chain and attach its Proof of Commerce timeline when saved.",
    inputSchema: idSchema, run: async (args) => core.verifyTransaction(args.escrowId) },
  { name: "verify_evidence", kind: "read",
    description: "Hash evidence text locally and compare with a recorded SHA 256 commitment. A match proves integrity, not truth or delivery.",
    inputSchema: { type: "object", properties: {
      evidenceText: { type: "string", maxLength: 20000 },
      expectedHash: { type: "string", pattern: "^[0-9a-fA-F]{64}$" } },
      required: ["evidenceText"], additionalProperties: false },
    run: async (args) => core.verifyEvidence(args) },
  { name: "submit_evidence", kind: "action",
    description: "Prepare an evidence fingerprint for a human to submit from their own account. Uploads nothing, records nothing, requires confirm true.",
    inputSchema: { type: "object", properties: {
      escrowId: { type: "integer", minimum: 0 },
      evidenceText: { type: "string", maxLength: 20000 }, confirm: confirmSchema },
      required: ["escrowId", "evidenceText", "confirm"], additionalProperties: false },
    run: async (args) => core.prepareEvidence(args) },
  { name: "raise_dispute", kind: "action",
    description: "Prepare a dispute draft. Only the named buyer or seller can raise it by signing; AI never decides. Requires confirm true.",
    inputSchema: { type: "object", properties: {
      escrowId: { type: "integer", minimum: 0 },
      reason: { type: "string", maxLength: 500 }, confirm: confirmSchema },
      required: ["escrowId", "reason", "confirm"], additionalProperties: false },
    run: async (args) => core.prepareDispute(args) },
  { name: "get_reputation", kind: "read",
    description: "Reputation from real chain records only, for the contract proof set or one address. No scores are invented.",
    inputSchema: addressSchema, run: async (args) => core.reputation(args.address) },
  { name: "get_merchant_analytics", kind: "read",
    description: "Outcome analytics from chain records. Hosted merchant analytics and API keys are planned, not built.",
    inputSchema: addressSchema, run: async (args) => core.merchantAnalytics(args.address) },
  { name: "get_analytics", kind: "read",
    description: "Alias of get_merchant_analytics.",
    inputSchema: addressSchema, run: async (args) => core.merchantAnalytics(args.address) },
  { name: "caparra_supported_assets", kind: "read",
    description: "List settlement assets with honest support status.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    run: async () => core.supportedAssets() },
  { name: "caparra_templates", kind: "read",
    description: "List configurable transaction templates on the shared escrow infrastructure.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    run: async () => ({ templates: TEMPLATES }) },
  { name: "caparra_escrow_count", kind: "read",
    description: "Count escrows created on the testnet contract. A real chain read.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    run: async () => core.escrowCount() },
  { name: "caparra_escrow_status", kind: "read",
    description: "Read one escrow state, parties, amount and deadlines from chain.",
    inputSchema: idSchema, run: async (args) => core.getTransaction(args.escrowId) },
  { name: "caparra_deal_passport", kind: "read",
    description: "Assemble Deal Passport chain facts for one escrow. Submitted claims are never mixed into chain facts.",
    inputSchema: idSchema,
    run: async (args) => {
      const e = await core.getTransaction(args.escrowId);
      return { passportId: `caparra-testnet-${e.escrowId}`, chainFacts: e,
        submittedClaims: "None supplied to this tool. Listing words verify only against the listing hash.",
        verification: e.verifyUrl };
    } },
  { name: "caparra_dispute_status", kind: "read",
    description: "Read dispute state and deadline for one escrow. Software never decides a dispute.",
    inputSchema: idSchema,
    run: async (args) => {
      const e = await core.getTransaction(args.escrowId);
      return { escrowId: e.escrowId, state: e.state, disputeOpen: e.state === "Disputed",
        disputeDeadline: e.disputeDeadline,
        rule: "A named arbiter decides inside 30 days and can only split the held amount. Silence triggers the half and half fallback." };
    } },
  { name: "caparra_dispute_list", kind: "read",
    description: "List disputed and resolved escrows by scanning chain state.",
    inputSchema: { type: "object", properties: {
      scanLimit: { type: "integer", minimum: 1, maximum: 500 } }, additionalProperties: false },
    run: async (args) => core.listDisputes(args) },
  { name: "caparra_evidence_refs", kind: "read",
    description: "Explain evidence handling for one escrow. Files stay off chain; only fingerprints are recorded.",
    inputSchema: idSchema,
    run: async (args) => {
      const e = await core.getTransaction(args.escrowId);
      return { escrowId: e.escrowId, listingHashHex: e.listingHashHex,
        evidenceModel: "Evidence files never upload. SHA 256 fingerprints with timestamps are recorded beside the deal. A fingerprint proves integrity of a file, not that its contents are true." };
    } },
  { name: "caparra_policy_check", kind: "read",
    description: "Check a proposed agent action against a written grant. Pure evaluation, moves nothing.",
    inputSchema: { type: "object", properties: {
      operation: { type: "string" }, amount: { type: "number" }, maxAmount: { type: "number" },
      approvalAbove: { type: "number" }, revoked: { type: "boolean" } },
      required: ["operation"], additionalProperties: false },
    run: async (args) => core.policyCheck(args) },
  { name: "caparra_prepare_draft", kind: "action",
    description: "Legacy alias of create_transaction. Prepare only, requires confirm true.",
    inputSchema: { type: "object", properties: {
      template: { type: "string", enum: TEMPLATES }, item: { type: "string", maxLength: 200 },
      amount: { type: "number", exclusiveMinimum: 0 }, asset: { type: "string", enum: ["XLM"] },
      shipDays: { type: "integer", minimum: 1, maximum: 90 },
      confirmDays: { type: "integer", minimum: 1, maximum: 90 }, confirm: confirmSchema },
      required: ["template", "item", "amount", "confirm"], additionalProperties: false },
    run: async (args) => {
      const result = core.prepareTransaction(args);
      return { ...result, nextStep: `${result.nextStep} This tool created nothing.` };
    } },
  { name: "caparra_request_approval", kind: "action",
    description: "Record a human approval request for a prepared action. Approval never executes anything by itself.",
    inputSchema: { type: "object", properties: {
      action: { type: "string", maxLength: 120 }, summary: { type: "string", maxLength: 500 } },
      required: ["action", "summary"], additionalProperties: false },
    run: async (args) => core.requestApproval(args) },
];

function send(obj) { process.stdout.write(JSON.stringify(obj) + "\n"); }

async function handle(msg) {
  const { id, method, params } = msg;
  if (method === "initialize") {
    return send({ jsonrpc: "2.0", id, result: {
      protocolVersion: params?.protocolVersion || "2025-06-18",
      capabilities: { tools: {} },
      serverInfo: { name: "caparra-mcp", version: "0.2.0" },
      instructions: "Read tools return live Stellar testnet chain facts through the shared Caparra core. Action tools only prepare drafts and approval requests for human signing, with explicit confirmation. No tool releases, refunds, resolves, signs or submits a financial transaction, and no tool accepts a private key.",
    } });
  }
  if (method === "notifications/initialized" || method === "notifications/cancelled") return;
  if (method === "ping") return send({ jsonrpc: "2.0", id, result: {} });
  if (method === "tools/list") {
    return send({ jsonrpc: "2.0", id, result: { tools: TOOLS.map(({ name, description, inputSchema, kind }) => ({
      name, description, inputSchema,
      annotations: { readOnlyHint: kind === "read", destructiveHint: false, openWorldHint: kind === "read" },
    })) } });
  }
  if (method === "tools/call") {
    const name = params?.name;
    const args = params?.arguments ?? {};
    const tool = TOOLS.find((t) => t.name === name);
    const started = Date.now();
    const finish = (outcome, payload) => {
      audit.record({ tool: name, kind: tool?.kind ?? "unknown", outcome, ms: Date.now() - started });
      send({ jsonrpc: "2.0", id, result: payload });
    };
    if (!tool) return finish("unknown-tool", { content: [{ type: "text", text: `Unknown tool ${name}.` }], isError: true });
    if (!limiter.check()) return finish("rate-limited", { content: [{ type: "text", text: "Rate limit reached. Wait a minute and try again." }], isError: true });
    if (tool.kind === "action" && ACTION_TOKEN && args._token !== ACTION_TOKEN)
      return finish("unauthorised", { content: [{ type: "text", text: "Action tools require the configured token." }], isError: true });
    const { _token, ...cleanArgs } = args;
    try {
      const result = await tool.run(cleanArgs);
      return finish("ok", { content: [{ type: "text", text: JSON.stringify(result, null, 2) }], structuredContent: result });
    } catch (err) {
      return finish("error", { content: [{ type: "text", text: err instanceof Error ? err.message : "Tool failed." }], isError: true });
    }
  }
  if (id !== undefined) send({ jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } });
}

const rl = readline.createInterface({ input: process.stdin });
rl.on("line", (line) => {
  if (!line.trim()) return;
  let msg;
  try { msg = JSON.parse(line); } catch { return; }
  handle(msg).catch((err) => process.stderr.write(`[caparra-mcp] ${err}\n`));
});
