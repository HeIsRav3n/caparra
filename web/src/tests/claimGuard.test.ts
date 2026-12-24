import { test } from "node:test";
import assert from "node:assert/strict";
import { checkClaim, claimCodeStatus, setClaimCode, CLAIM_CODE_TTL_MS } from "../claimGuard";

test("claim always needs explicit confirmation", async () => {
  const result = await checkClaim({}, "escrow-1", { confirmed: false, code: "" });
  assert.equal(result.ok, false);
});

test("no code set: confirmed claim proceeds", async () => {
  const result = await checkClaim({}, "escrow-1", { confirmed: true, code: "" });
  assert.deepEqual(result, { ok: true, consumeCode: false });
});

test("set code: wrong code rejected, right code consumed once", async () => {
  const guard = await setClaimCode("escrow-1", "open-sesame", 1_000);
  assert.ok(guard.claimCodeHash);
  assert.ok(!guard.claimCodeHash.includes("open-sesame"));
  const wrong = await checkClaim(guard, "escrow-1", { confirmed: true, code: "nope-nope" }, 2_000);
  assert.equal(wrong.ok, false);
  const right = await checkClaim(guard, "escrow-1", { confirmed: true, code: "open-sesame" }, 2_000);
  assert.deepEqual(right, { ok: true, consumeCode: true });
  const used = { ...guard, claimCodeUsedAt: 2_000 };
  const again = await checkClaim(used, "escrow-1", { confirmed: true, code: "" }, 3_000);
  assert.deepEqual(again, { ok: true, consumeCode: false });
  assert.match(claimCodeStatus(used, 3_000), /already used/);
});

test("code is bound to the escrow id", async () => {
  const guard = await setClaimCode("escrow-1", "open-sesame", 1_000);
  const other = await checkClaim(guard, "escrow-2", { confirmed: true, code: "open-sesame" }, 2_000);
  assert.equal(other.ok, false);
});

test("expired code no longer gates, and status says so", async () => {
  const guard = await setClaimCode("escrow-1", "open-sesame", 1_000);
  const after = 1_000 + CLAIM_CODE_TTL_MS + 1;
  const result = await checkClaim(guard, "escrow-1", { confirmed: true, code: "" }, after);
  assert.deepEqual(result, { ok: true, consumeCode: false });
  assert.match(claimCodeStatus(guard, after), /expired/);
});

test("short codes are refused", async () => {
  await assert.rejects(() => setClaimCode("escrow-1", "abc"));
});
