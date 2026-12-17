#!/usr/bin/env node
/**
 * Caparra MCP server (stdio, Model Context Protocol).
 *
 * Read tools do real Stellar testnet reads against the deployed escrow
 * contract. Action tools only prepare drafts and approval requests for a
 * human to sign in their own wallet. There is deliberately no tool that
 * releases, refunds, resolves, signs or submits anything, and no tool
 * ever sees a private key.
 *
 * Controls: strict argument validation, per process rate limiting, an
 * audit record for every tool call (stderr plus optional file), and an
 * optional shared token for action tools through CAPARRA_MCP_TOKEN.
 * Hosted deployment is planned; this server runs locally over stdio.
 */
import { appendFileSync } from "node:fs";
import readline from "node:readline";
import { Contract, Networks, rpc, scValToNative, nativeToScVal, TransactionBuilder, BASE_FEE } from "@stellar/stellar-sdk";

const CONTRACT_ID = process.env.CAPARRA_CONTRACT_ID || "CBTLGGKIBIBDKZN4ADCEM6GGQMLP65QDN2EL2S42FN4OJ4RDGQZPSYSZ";
const RPC_URL = process.env.CAPARRA_RPC_URL || "https://soroban-testnet.stellar.org";
const READ_SOURCE = process.env.CAPARRA_READ_SOURCE || "GCWACQBPII4T6O4KKVZZU2PISELTODPIZHMOMVDERBG5D77WIHQOPBK4";
const ACTION_TOKEN = process.env.CAPARRA_MCP_TOKEN || "";
const AUDIT_FILE = process.env.CAPARRA_MCP_AUDIT_FILE || "";
const RATE_LIMIT = Number(process.env.CAPARRA_MCP_RATE_LIMIT || 60); // calls per minute
const STATES = ["Created", "Funded", "Shipped", "Released", "Disputed", "Resolved", "Refunded", "Cancelled"];
const server = new rpc.Server(RPC_URL);

const audit = [];
const approvals = new Map();
let callTimes = [];

function record(entry) {
  audit.push(entry);
  const line = JSON.stringify(entry);
  process.stderr.write(`[caparra-mcp audit] ${line}\n`);
  if (AUDIT_FILE) { try { appendFileSync(AUDIT_FILE, line + "\n"); } catch { /* audit file is best effort */ } }
}

function rateLimited() {
  const now = Date.now();
  callTimes = callTimes.filter((t) => now - t < 60000);
  if (callTimes.length >= RATE_LIMIT) return true;
  callTimes.push(now);
  return false;
}

function escrowIdArg(args) {
  const id = args?.escrowId;
  if (!Number.isSafeInteger(id) || id < 0) throw new Error("escrowId must be a whole number of zero or more.");
  return id;
}

async function simulate(fn, args = []) {
  const account = await server.getAccount(READ_SOURCE);
  const tx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: Networks.TESTNET })
    .addOperation(new Contract(CONTRACT_ID).call(fn, ...args))
    .setTimeout(30)
    .build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new Error("The contract read failed. The escrow may not exist yet.");
  return scValToNative(sim.result.retval);
}

function plainEscrow(raw, escrowId) {
  const stateCode = Array.isArray(raw.state) ? raw.state[0] : raw.state;
  const stateName = typeof stateCode === "string" ? stateCode : STATES[Number(stateCode)] || "Unknown";
  const amountUnits = String(raw.amount);
  return {
    escrowId,
    state: stateName,
    buyer: raw.buyer ?? null,
    seller: raw.seller,
    arbiter: raw.arbiter,
    settlementAssetContract: raw.token,
    amountUnits,
    amountDisplay: `${(Number(BigInt(amountUnits)) / 1e7).toString()} (7 decimal asset units)`,
    shipDeadline: new Date(Number(raw.ship_deadline) * 1000).toISOString(),
    confirmWindowSecs: Number(raw.confirm_window),
    confirmDeadline: Number(raw.confirm_deadline) ? new Date(Number(raw.confirm_deadline) * 1000).toISOString() : null,
    disputeDeadline: Number(raw.dispute_deadline) ? new Date(Number(raw.dispute_deadline) * 1000).toISOString() : null,
    feeBps: Number(raw.fee_bps),
    listingHashHex: Buffer.from(raw.item_ref).toString("hex"),
    network: "stellar-testnet",
    contractId: CONTRACT_ID,
    source: "Live contract read. Amount, parties and state are chain facts.",
  };
}

async function readEscrow(id) {
  return plainEscrow(await simulate("get_escrow", [nativeToScVal(id, { type: "u64" })]), id);
}

const TEMPLATES = [
  "social-commerce", "freelance", "business-trade", "professional-services",
  "equipment-rental", "humanitarian", "digital-commerce",
];

const TOOLS = [
  { name: "caparra_supported_assets", kind: "read",
    description: "List settlement assets with honest support status. Only XLM is tested on testnet today.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    run: async () => ({ assets: [
      { code: "XLM", status: "tested", network: "stellar-testnet", decimals: 7 },
      { code: "DEMO", status: "standin", note: "Testnet stand in proving path payment conversion." },
      { code: "USDC", status: "planned", note: "Not wired yet. Never advertise as supported." },
    ], policies: { feeBps: 100, disputeWindowDays: 30, disputeFallback: "Half and half split, no fee.", adminPowers: "None." } }) },
  { name: "caparra_templates", kind: "read",
    description: "List configurable transaction templates that run on the shared escrow infrastructure.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    run: async () => ({ templates: TEMPLATES }) },
  { name: "caparra_escrow_count", kind: "read",
    description: "Count escrows created on the testnet contract. A real chain read.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    run: async () => ({ escrowCount: Number(await simulate("escrow_count")), network: "stellar-testnet" }) },
  { name: "caparra_escrow_status", kind: "read",
    description: "Read one escrow state, parties, amount and deadlines from chain.",
    inputSchema: { type: "object", properties: { escrowId: { type: "integer", minimum: 0 } }, required: ["escrowId"], additionalProperties: false },
    run: async (args) => readEscrow(escrowIdArg(args)) },
  { name: "caparra_deal_passport", kind: "read",
    description: "Assemble the Deal Passport chain facts for one escrow. Submitted claims are never mixed into chain facts.",
    inputSchema: { type: "object", properties: { escrowId: { type: "integer", minimum: 0 } }, required: ["escrowId"], additionalProperties: false },
    run: async (args) => {
      const e = await readEscrow(escrowIdArg(args));
      return { passportId: `caparra-testnet-${e.escrowId}`, chainFacts: e,
        submittedClaims: "None supplied to this tool. Listing words verify only against the listing hash.",
        verification: `https://stellar.expert/explorer/testnet/contract/${CONTRACT_ID}` };
    } },
  { name: "caparra_dispute_status", kind: "read",
    description: "Read dispute state and deadline for one escrow. Software never decides a dispute.",
    inputSchema: { type: "object", properties: { escrowId: { type: "integer", minimum: 0 } }, required: ["escrowId"], additionalProperties: false },
    run: async (args) => {
      const e = await readEscrow(escrowIdArg(args));
      return { escrowId: e.escrowId, state: e.state, disputeOpen: e.state === "Disputed",
        disputeDeadline: e.disputeDeadline,
        rule: "A named arbiter decides inside 30 days and can only split the held amount. Silence triggers the half and half fallback." };
    } },
  { name: "caparra_evidence_refs", kind: "read",
    description: "Explain evidence handling for one escrow. Files stay off chain; only fingerprints are recorded.",
    inputSchema: { type: "object", properties: { escrowId: { type: "integer", minimum: 0 } }, required: ["escrowId"], additionalProperties: false },
    run: async (args) => {
      const e = await readEscrow(escrowIdArg(args));
      return { escrowId: e.escrowId, listingHashHex: e.listingHashHex,
        evidenceModel: "Evidence files never upload. SHA 256 fingerprints with timestamps are recorded beside the deal. A fingerprint proves integrity of a file, not that its contents are true." };
    } },
  { name: "caparra_policy_check", kind: "read",
    description: "Check a proposed agent action against a written grant. Pure evaluation, moves nothing.",
    inputSchema: { type: "object", properties: {
      operation: { type: "string" }, amount: { type: "number" }, maxAmount: { type: "number" },
      approvalAbove: { type: "number" }, revoked: { type: "boolean" } },
      required: ["operation"], additionalProperties: false },
    run: async (args) => {
      const never = ["resolve-dispute", "release-funds", "refund-funds", "sign-transaction"];
      const reasons = [];
      if (args.revoked) reasons.push("Grant revoked.");
      if (never.includes(args.operation)) reasons.push("Never delegable to an agent.");
      if (args.amount !== undefined && args.maxAmount !== undefined && args.amount > args.maxAmount)
        reasons.push("Above the granted maximum.");
      return { allowed: reasons.length === 0,
        requiresHumanApproval: args.amount !== undefined && args.approvalAbove !== undefined && args.amount > args.approvalAbove,
        reasons };
    } },
  { name: "caparra_prepare_draft", kind: "action",
    description: "Prepare a transaction draft for a human to review and create. Creates nothing on chain and moves no money.",
    inputSchema: { type: "object", properties: {
      template: { type: "string", enum: TEMPLATES }, item: { type: "string", maxLength: 200 },
      amount: { type: "number", exclusiveMinimum: 0 }, asset: { type: "string", enum: ["XLM"] },
      shipDays: { type: "integer", minimum: 1, maximum: 90 }, confirmDays: { type: "integer", minimum: 1, maximum: 90 } },
      required: ["template", "item", "amount"], additionalProperties: false },
    run: async (args) => {
      if (!TEMPLATES.includes(args.template)) throw new Error("Unknown template.");
      if (typeof args.item !== "string" || !args.item.trim()) throw new Error("Item is required.");
      if (!(args.amount > 0)) throw new Error("Amount must be above zero.");
      return { draft: { template: args.template, item: args.item.trim(), amount: args.amount,
        asset: args.asset || "XLM", shipDays: args.shipDays ?? 7, confirmDays: args.confirmDays ?? 3 },
        nextStep: "A human reviews this draft in Caparra and creates the deal, signing with their own account. This tool created nothing." };
    } },
  { name: "caparra_request_approval", kind: "action",
    description: "Record a human approval request for a prepared action. Approval never executes anything by itself.",
    inputSchema: { type: "object", properties: {
      action: { type: "string", maxLength: 120 }, summary: { type: "string", maxLength: 500 } },
      required: ["action", "summary"], additionalProperties: false },
    run: async (args) => {
      const id = `approval-${approvals.size + 1}-${Date.now().toString(36)}`;
      approvals.set(id, { id, action: args.action, summary: args.summary, status: "pending-human", at: new Date().toISOString() });
      return { approvalId: id, status: "pending-human",
        note: "A human must approve and sign in their own wallet. No funds move from this request." };
    } },
];

function send(obj) { process.stdout.write(JSON.stringify(obj) + "\n"); }

async function handle(msg) {
  const { id, method, params } = msg;
  if (method === "initialize") {
    return send({ jsonrpc: "2.0", id, result: {
      protocolVersion: params?.protocolVersion || "2025-06-18",
      capabilities: { tools: {} },
      serverInfo: { name: "caparra-mcp", version: "0.1.0" },
      instructions: "Read tools return live Stellar testnet chain facts. Action tools only prepare drafts and approval requests for human signing. No tool releases, refunds, resolves, signs or submits.",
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
      record({ at: new Date().toISOString(), tool: name, kind: tool?.kind ?? "unknown", outcome, ms: Date.now() - started });
      send({ jsonrpc: "2.0", id, result: payload });
    };
    if (!tool) return finish("unknown-tool", { content: [{ type: "text", text: `Unknown tool ${name}.` }], isError: true });
    if (rateLimited()) return finish("rate-limited", { content: [{ type: "text", text: "Rate limit reached. Wait a minute and try again." }], isError: true });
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
