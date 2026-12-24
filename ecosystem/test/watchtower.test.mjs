import { test } from "node:test";
import assert from "node:assert";
import { Watchtower } from "../src/watchtower.mjs";

function fakeCore(states) {
  let calls = 0;
  return {
    calls: () => calls,
    async getTransaction(id) {
      calls++;
      const state = states[Math.min(calls - 1, states.length - 1)];
      if (state instanceof Error) throw state;
      return { escrowId: id, state, shipDeadline: null, confirmDeadline: null, disputeDeadline: null };
    },
    async verifyHorizonTransaction(hash) {
      return { found: true, hash, successful: true };
    },
  };
}
const noSleep = async () => {};

test("state changes raise alerts with history, first sighting is silent", async () => {
  const tower = new Watchtower({ core: fakeCore(["Funded", "Shipped", "Released"]),
    escrowIds: [6], sleep: noSleep });
  assert.equal((await tower.poll()).length, 0);
  const shipped = await tower.poll();
  assert.equal(shipped[0].type, "shipped");
  assert.match(shipped[0].message, /marked escrow 6 shipped/);
  const released = await tower.poll();
  assert.equal(released[0].type, "released");
  assert.equal(tower.status().alerts, 2);
  assert.match(tower.status().authority, /observe-only/);
});

test("read failures retry then record, recovery resumes", async () => {
  const flaky = fakeCore([new Error("rpc down"), new Error("rpc down"), "Funded"]);
  const tower = new Watchtower({ core: flaky, escrowIds: [6], maxRetries: 2, sleep: noSleep });
  const alerts = await tower.poll();
  assert.equal(alerts.length, 0);
  assert.equal(flaky.calls(), 3);

  const down = new Watchtower({ core: fakeCore([new Error("rpc down")]),
    escrowIds: [6], maxRetries: 1, sleep: noSleep });
  const failed = await down.poll();
  assert.equal(failed[0].type, "read-failure");
  assert.equal(down.status().failures, 1);
});

test("deadline inside 24 hours alerts once", async () => {
  const now = new Date("2026-12-24T12:00:00Z");
  const core = {
    async getTransaction(id) {
      return { escrowId: id, state: "Funded",
        shipDeadline: "2026-12-25T06:00:00Z", confirmDeadline: null, disputeDeadline: null };
    },
  };
  const tower = new Watchtower({ core, escrowIds: [6], sleep: noSleep, now: () => now });
  const first = await tower.poll();
  assert.equal(first.filter((a) => a.type === "deadline").length, 1);
  const second = await tower.poll();
  assert.equal(second.filter((a) => a.type === "deadline").length, 0);
});

test("settlement check reads Horizon through the core", async () => {
  const tower = new Watchtower({ core: fakeCore(["Released"]), sleep: noSleep });
  const result = await tower.checkSettlement("a".repeat(64));
  assert.equal(result.found, true);
  assert.equal(result.successful, true);
});
