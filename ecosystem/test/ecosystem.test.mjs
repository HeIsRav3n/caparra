import { fileURLToPath } from "node:url";
import { test } from "node:test";
import assert from "node:assert";
import { execFile } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import {
  CaparraCore, issueToken, verifyToken, sha256Hex, RateLimiter,
} from "../src/core.mjs";

const exec = promisify(execFile);
const core = new CaparraCore();
const FIXTURE_SEED = 8265865178;

test("prepare requires explicit confirmation and creates nothing", () => {
  assert.throws(() => core.prepareTransaction({ item: "Laptop", amount: 500 }), /confirmation/);
  const draft = core.prepareTransaction({ item: "Laptop", amount: FIXTURE_SEED / 10000000, confirm: true });
  assert.equal(draft.status, "prepared-not-created");
  assert.match(draft.nextStep, /moved no money/);
  const again = core.prepareTransaction({ item: "Laptop", amount: FIXTURE_SEED / 10000000, confirm: true });
  assert.equal(again.idempotencyKey, draft.idempotencyKey);
  assert.throws(() => core.prepareTransaction({ item: "x", amount: -1, confirm: true }), /above zero/);
  assert.throws(() => core.prepareTransaction({ item: "x", amount: 1, asset: "USDC", confirm: true }), /Only XLM/);
});

test("dispute and evidence preparation stay drafts, AI decides nothing", () => {
  assert.throws(() => core.prepareDispute({ escrowId: 6, reason: "wrong item" }), /confirmation/);
  const dispute = core.prepareDispute({ escrowId: 6, reason: "wrong item", confirm: true });
  assert.equal(dispute.status, "prepared-not-raised");
  const evidence = core.prepareEvidence({ escrowId: 6, evidenceText: "tracking 123", confirm: true });
  assert.equal(evidence.evidenceHashHex, sha256Hex("tracking 123"));
  assert.match(evidence.meaning, /does not prove/);
  const check = core.verifyEvidence({ evidenceText: "tracking 123", expectedHash: evidence.evidenceHashHex });
  assert.equal(check.matches, true);
  assert.equal(core.verifyEvidence({ evidenceText: "other", expectedHash: evidence.evidenceHashHex }).matches, false);
});

test("scoped short lived tokens enforce scope and expiry", () => {
  const secret = "test-secret";
  const token = issueToken({ secret, subject: "merchant-1", scopes: ["read", "prepare"], ttlSeconds: 60 });
  assert.equal(verifyToken({ secret, token, requiredScope: "prepare" }).sub, "merchant-1");
  assert.throws(() => verifyToken({ secret, token, requiredScope: "dispute:prepare" }), /lacks/);
  assert.throws(() => verifyToken({ secret: "wrong", token }), /does not verify/);
  const expired = issueToken({ secret, subject: "m", ttlSeconds: -1 });
  assert.throws(() => verifyToken({ secret, token: expired }), /expired/);
  assert.throws(() => issueToken({ secret, subject: "m", scopes: ["release"] }), /Unknown scope/);
});

test("policy check never delegates financial actions", () => {
  for (const op of ["release-funds", "refund-funds", "resolve-dispute", "sign-transaction"])
    assert.equal(core.policyCheck({ operation: op }).allowed, false);
  assert.equal(core.policyCheck({ operation: "prepare-draft", amount: 10, maxAmount: 5 }).allowed, false);
  const ok = core.policyCheck({ operation: "prepare-draft", amount: 75, maxAmount: 100, approvalAbove: 50 });
  assert.equal(ok.allowed, true);
  assert.equal(ok.requiresHumanApproval, true);
});

test("reputation and analytics come from real proof records only", async () => {
  const rep = await core.reputation();
  assert.equal(rep.scope, "live contract");
  assert.ok(rep.escrows >= 8, "at least the 8 proof escrows");
  assert.ok(rep.released >= 6 && rep.resolved >= 1 && rep.refunded >= 1);
  assert.equal(rep.read, rep.escrows, "every escrow read, none invented");
  assert.match(rep.note, /No reviews, scores, users or volume are invented/);
  await assert.rejects(() => core.reputation("not-an-address"), /Stellar account/);
});

test("rate limiter caps calls per minute", () => {
  const limiter = new RateLimiter(2);
  assert.equal(limiter.check(1000), true);
  assert.equal(limiter.check(1001), true);
  assert.equal(limiter.check(1002), false);
  assert.equal(limiter.check(1000 + 61000), true);
});

test("CLI init, auth placeholder, create draft, evidence, json errors", async () => {
  const home = mkdtempSync(join(tmpdir(), "caparra-cli-"));
  const env = { ...process.env, CAPARRA_HOME: home };
  const cli = fileURLToPath(new URL("../src/cli.mjs", import.meta.url));
  const init = await exec("node", [cli, "init", "--name", "Test Merchant", "--json"], { env });
  assert.equal(JSON.parse(init.stdout).auth, "local-profile-only");
  const status = await exec("node", [cli, "auth", "status", "--json"], { env });
  assert.equal(JSON.parse(status.stdout).loggedIn, true);
  const draft = await exec("node",
    [cli, "transaction", "create", "--item", "Laptop", "--amount", "500", "--confirm", "--json"], { env });
  assert.equal(JSON.parse(draft.stdout).status, "prepared-not-created");
  await assert.rejects(
    exec("node", [cli, "transaction", "create", "--item", "Laptop", "--amount", "500", "--json"], { env }),
    (err) => /confirmation/.test(err.stderr));
  const evidence = await exec("node",
    [cli, "evidence", "verify", "--text", "hello", "--hash", sha256Hex("hello"), "--json"], { env });
  assert.equal(JSON.parse(evidence.stdout).matches, true);
});

test("live testnet reads through the shared core", async () => {
  const count = await core.escrowCount();
  assert.ok(count.escrowCount >= 8, JSON.stringify(count));
  const escrow = await core.getTransaction(6);
  assert.equal(escrow.escrowId, 6);
  assert.equal(escrow.state, "Released");
  const verified = await core.verifyTransaction(6);
  assert.equal(verified.verified, true);
  assert.equal(verified.proofOfCommerce.outcome, "Released");
  const disputes = await core.listDisputes();
  assert.ok(disputes.disputes.some((d) => d.escrowId === 1 && d.state === "Resolved"));
});
