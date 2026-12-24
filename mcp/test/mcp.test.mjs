import { test } from "node:test";
import assert from "node:assert";
import { spawn } from "node:child_process";

function client(env = {}) {
  const proc = spawn("node", ["server.mjs"], { cwd: new URL("..", import.meta.url), env: { ...process.env, ...env } });
  let buf = ""; const waiters = new Map();
  proc.stdout.on("data", (d) => { buf += d; let i;
    while ((i = buf.indexOf("\n")) >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 1);
      if (!line.trim()) continue; const msg = JSON.parse(line);
      if (waiters.has(msg.id)) { waiters.get(msg.id)(msg); waiters.delete(msg.id); } } });
  let nextId = 1;
  const call = (method, params) => new Promise((resolve) => {
    const id = nextId++; waiters.set(id, resolve);
    proc.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n"); });
  return { proc, call };
}

test("initialize, list tools, no dangerous tools", async () => {
  const { proc, call } = client();
  const init = await call("initialize", { protocolVersion: "2025-06-18" });
  assert.equal(init.result.serverInfo.name, "caparra-mcp");
  const list = await call("tools/list", {});
  const names = list.result.tools.map((t) => t.name);
  assert.ok(names.includes("caparra_escrow_status"));
  assert.ok(!names.some((n) => /release|refund|resolve|sign|submit_transaction|fund/.test(n)), names.join(","));
  for (const required of ["create_transaction","get_transaction","verify_transaction","verify_evidence",
    "submit_evidence","raise_dispute","get_reputation","get_merchant_analytics"])
    assert.ok(names.includes(required), required);
  proc.kill();
});

test("policy check denies never delegable and over limit", async () => {
  const { proc, call } = client();
  await call("initialize", {});
  const denied = await call("tools/call", { name: "caparra_policy_check", arguments: { operation: "release-funds" } });
  assert.equal(denied.result.structuredContent.allowed, false);
  const over = await call("tools/call", { name: "caparra_policy_check", arguments: { operation: "prepare-draft", amount: 200, maxAmount: 100, approvalAbove: 50 } });
  assert.equal(over.result.structuredContent.allowed, false);
  const ok = await call("tools/call", { name: "caparra_policy_check", arguments: { operation: "prepare-draft", amount: 75, maxAmount: 100, approvalAbove: 50 } });
  assert.equal(ok.result.structuredContent.allowed, true);
  assert.equal(ok.result.structuredContent.requiresHumanApproval, true);
  proc.kill();
});

test("draft preparation creates nothing, approval stays pending", async () => {
  const { proc, call } = client();
  await call("initialize", {});
  const draft = await call("tools/call", { name: "caparra_prepare_draft", arguments: { template: "freelance", item: "Logo design", amount: 40, confirm: true } });
  assert.match(draft.result.structuredContent.nextStep, /created nothing/);
  const bad = await call("tools/call", { name: "caparra_prepare_draft", arguments: { template: "nope", item: "x", amount: 1, confirm: true } });
  assert.equal(bad.result.isError, true);
  const approval = await call("tools/call", { name: "caparra_request_approval", arguments: { action: "create", summary: "Logo design 40 XLM" } });
  assert.equal(approval.result.structuredContent.status, "pending-human");
  proc.kill();
});

test("action tools require token when configured", async () => {
  const { proc, call } = client({ CAPARRA_MCP_TOKEN: "test-token" });
  await call("initialize", {});
  const denied = await call("tools/call", { name: "caparra_prepare_draft", arguments: { template: "freelance", item: "x", amount: 1, confirm: true } });
  assert.equal(denied.result.isError, true);
  const ok = await call("tools/call", { name: "caparra_prepare_draft", arguments: { template: "freelance", item: "x", amount: 1, confirm: true, _token: "test-token" } });
  assert.ok(ok.result.structuredContent.draft);
  proc.kill();
});

test("live testnet reads: count, escrow 0, passport, dispute", async () => {
  const { proc, call } = client();
  await call("initialize", {});
  const count = await call("tools/call", { name: "caparra_escrow_count", arguments: {} });
  assert.ok(count.result.structuredContent.escrowCount > 0, JSON.stringify(count.result));
  const status = await call("tools/call", { name: "caparra_escrow_status", arguments: { escrowId: 0 } });
  assert.equal(status.result.structuredContent.escrowId, 0);
  assert.ok(status.result.structuredContent.state);
  const passport = await call("tools/call", { name: "caparra_deal_passport", arguments: { escrowId: 0 } });
  assert.match(passport.result.structuredContent.passportId, /caparra-testnet-0/);
  const dispute = await call("tools/call", { name: "caparra_dispute_status", arguments: { escrowId: 0 } });
  assert.equal(typeof dispute.result.structuredContent.disputeOpen, "boolean");
  const invalid = await call("tools/call", { name: "caparra_escrow_status", arguments: { escrowId: -1 } });
  assert.equal(invalid.result.isError, true);
  proc.kill();
});

test("ecosystem tools: confirmation gate, prepare only, reputation, evidence", async () => {
  const { proc, call } = client();
  await call("initialize", {});
  const unconfirmed = await call("tools/call", { name: "create_transaction",
    arguments: { item: "Laptop", amount: 500 } });
  assert.equal(unconfirmed.result.isError, true);
  assert.match(unconfirmed.result.content[0].text, /confirmation/);
  const draft = await call("tools/call", { name: "create_transaction",
    arguments: { item: "Laptop", amount: 500, confirm: true } });
  assert.equal(draft.result.structuredContent.status, "prepared-not-created");
  const dispute = await call("tools/call", { name: "raise_dispute",
    arguments: { escrowId: 6, reason: "wrong colour", confirm: true } });
  assert.equal(dispute.result.structuredContent.status, "prepared-not-raised");
  const evidence = await call("tools/call", { name: "submit_evidence",
    arguments: { escrowId: 6, evidenceText: "tracking 123", confirm: true } });
  assert.equal(evidence.result.structuredContent.status, "prepared-not-submitted");
  const check = await call("tools/call", { name: "verify_evidence",
    arguments: { evidenceText: "tracking 123",
      expectedHash: evidence.result.structuredContent.evidenceHashHex } });
  assert.equal(check.result.structuredContent.matches, true);
  const rep = await call("tools/call", { name: "get_reputation", arguments: {} });
  assert.equal(rep.result.structuredContent.escrows, 8);
  const analytics = await call("tools/call", { name: "get_merchant_analytics", arguments: {} });
  assert.match(analytics.result.structuredContent.analyticsNote, /planned, not built/);
  proc.kill();
});

test("live ecosystem reads: get and verify transaction 6", async () => {
  const { proc, call } = client();
  await call("initialize", {});
  const got = await call("tools/call", { name: "get_transaction", arguments: { escrowId: 6 } });
  assert.equal(got.result.structuredContent.state, "Released");
  const verified = await call("tools/call", { name: "verify_transaction", arguments: { escrowId: 6 } });
  assert.equal(verified.result.structuredContent.verified, true);
  proc.kill();
});
