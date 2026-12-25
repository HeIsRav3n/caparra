import { test } from "node:test";
import assert from "node:assert";
import { CaparraCore } from "../src/core.mjs";
import {
  TelegramBot, IdentityBindings, verifyWebhookSecret,
  validateInitData, signInitDataForTest, formatNotification,
} from "../src/telegram.mjs";

const core = new CaparraCore();
const update = (id, text, fromId = 42) => ({
  update_id: id,
  message: { message_id: id, chat: { id: 100 }, from: { id: fromId }, text },
});

test("webhook secret verification and duplicate delivery guard", async () => {
  assert.equal(verifyWebhookSecret("s3cret", "s3cret"), true);
  assert.equal(verifyWebhookSecret("wrong", "s3cret"), false);
  assert.equal(verifyWebhookSecret("s3cret", ""), false);
  const bot = new TelegramBot({ core, webhookSecret: "s3cret" });
  await assert.rejects(
    bot.handleWebhook({ headers: { "x-telegram-bot-api-secret-token": "wrong" }, update: update(1, "/help") }),
    /does not verify/);
  const ok = await bot.handleWebhook({
    headers: { "x-telegram-bot-api-secret-token": "s3cret" }, update: update(1, "/help") });
  assert.match(ok.replies[0].text, /trust should be programmable/);
  const dup = await bot.handleWebhook({
    headers: { "x-telegram-bot-api-secret-token": "s3cret" }, update: update(1, "/help") });
  assert.equal(dup.duplicate, true);
  assert.equal(dup.replies.length, 0);
});

test("commands prepare drafts and read chain, never move money", async () => {
  const bot = new TelegramBot({ core });
  const created = await bot.handleUpdate(update(2, "/create Laptop 500"));
  assert.match(created.replies[0].text, /no funds have moved/);
  assert.match(created.replies[0].text, /Laptop: 500 XLM/);
  const bad = await bot.handleUpdate(update(3, "/create Laptop"));
  assert.match(bad.replies[0].text, /prepares a draft only/);
  const dispute = await bot.handleUpdate(update(4, "/dispute 6 wrong colour delivered"));
  assert.match(dispute.replies[0].text, /nothing raised/);
  const status = await bot.handleUpdate(update(5, "/status 6"));
  assert.match(status.replies[0].text, /Escrow 6: Released/);
  const verify = await bot.handleUpdate(update(6, "/verify 6"));
  assert.match(verify.replies[0].text, /Verified on Stellar testnet/);
  const rep = await bot.handleUpdate(update(7, "/reputation"));
  assert.match(rep.replies[0].text, /Live from the contract: \d+ escrows, \d+ released/);
  const recent = await bot.handleUpdate(update(11, "/recent"));
  assert.match(recent.replies[0].text, /read live:\n#\d+ \w+, [\d.]+ (XLM|USDC)/);
  const app = await bot.handleUpdate(update(8, "/app"));
  assert.match(app.replies[0].text, /#\/telegram/);
});

test("identity binding uses short lived scoped tokens only", async () => {
  const bindings = new IdentityBindings({ secret: "bind-secret", ttlSeconds: 60 });
  const bot = new TelegramBot({ core, bindings });
  const token = bindings.issueLinkToken("merchant-9");
  const linked = await bot.handleUpdate(update(9, `/link ${token}`, 777));
  assert.match(linked.replies[0].text, /bound to Caparra account merchant-9/);
  assert.equal(bindings.accountFor(777), "merchant-9");
  const forged = await bot.handleUpdate(update(10, "/link forged.token", 888));
  assert.match(forged.replies[0].text, /does not verify/);
  assert.equal(bindings.accountFor(888), null);
});

test("Mini App initData validates server-side, tampering and expiry fail", () => {
  const botToken = "123456:test-bot-token";
  const now = Date.now();
  const fields = {
    auth_date: String(Math.floor(now / 1000)),
    query_id: "AAE1",
    user: JSON.stringify({ id: 42, first_name: "RAV3N" }),
  };
  const signed = signInitDataForTest(fields, botToken);
  const valid = validateInitData(signed, botToken, { now });
  assert.equal(valid.valid, true);
  assert.equal(valid.user.id, 42);
  const tampered = signed.replace("RAV3N", "ATTACKER");
  assert.throws(() => validateInitData(tampered, botToken, { now }), /does not verify/);
  assert.throws(() => validateInitData(signed, "999:other-token", { now }), /does not verify/);
  const stale = signInitDataForTest(
    { ...fields, auth_date: String(Math.floor(now / 1000) - 7200) }, botToken);
  assert.throws(() => validateInitData(stale, botToken, { now }), /expired/);
});

test("notifications carry no private data", () => {
  const note = formatNotification({ type: "funded", escrowId: 6 });
  assert.match(note.text, /held by the contract/);
  assert.match(note.text, /#\/verify\?c=6/);
  assert.match(note.note, /no private evidence/);
});

test("watch subscribes a chat and alerts reach only subscribers", async () => {
  const fakeCore = {
    getTransaction: async (id) => ({ escrowId: Number(id), state: "Funded" }),
  };
  const watched = [];
  const watchtower = { watch: (id) => watched.push(id), lastState: new Map() };
  const bot = new TelegramBot({ core: fakeCore, watchtower });
  const res = await bot.handleUpdate(update(50, "/watch 3"));
  assert.match(res.replies[0].text, /Watching escrow 3, now Funded/);
  assert.deepEqual(watched, [3]);
  assert.equal(watchtower.lastState.get(3), "Funded");
  const msgs = bot.alertsToMessages([
    { escrowId: 3, type: "shipped", state: "Shipped", message: "Seller marked escrow 3 shipped." },
    { escrowId: 4, type: "shipped", state: "Shipped", message: "other" },
    { escrowId: 3, type: "read-failure" },
  ]);
  assert.deepEqual(msgs, [{ chatId: 100, text: "Seller marked escrow 3 shipped." }]);
  await bot.handleUpdate(update(51, "/unwatch 3"));
  assert.equal(bot.alertsToMessages([{ escrowId: 3, type: "released", message: "x" }]).length, 0);
});

test("stats falls back to saved proof records, labelled, when chain is unreachable", async () => {
  const { CaparraCore } = await import("../src/core.mjs");
  const offline = new CaparraCore();
  offline.escrowCount = async () => { throw new Error("offline"); };
  const rep = await offline.reputation();
  assert.match(rep.scope, /live read unavailable/);
  const bot = new TelegramBot({ core: offline });
  const res = await bot.handleUpdate(update(60, "/stats"));
  assert.match(res.replies[0].text, /saved proof records/);
});
