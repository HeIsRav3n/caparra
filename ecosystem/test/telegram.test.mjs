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
  assert.match(ok.replies[0].text, /Caparra commands/);
  assert.equal(ok.replies[0].parseMode, "HTML");
  assert.ok(ok.replies[0].replyMarkup.inline_keyboard.length >= 2);
  const dup = await bot.handleWebhook({
    headers: { "x-telegram-bot-api-secret-token": "s3cret" }, update: update(1, "/help") });
  assert.equal(dup.duplicate, true);
  assert.equal(dup.replies.length, 0);
});

test("commands prepare drafts and read chain, never move money", async () => {
  const bot = new TelegramBot({ core });
  const created = await bot.handleUpdate(update(2, "/create Laptop 500"));
  assert.match(created.replies[0].text, /No money has moved/);
  assert.match(created.replies[0].text, /Laptop/);
  assert.match(created.replies[0].text, /500 XLM/);
  const bad = await bot.handleUpdate(update(3, "/create Laptop"));
  assert.match(bad.replies[0].text, /Create a draft/);
  const dispute = await bot.handleUpdate(update(4, "/dispute 6 wrong colour delivered"));
  assert.match(dispute.replies[0].text, /Nothing has been raised/);
  const status = await bot.handleUpdate(update(5, "/status 6"));
  assert.match(status.replies[0].text, /Deal 6/);
  assert.match(status.replies[0].text, /Released/);
  const verify = await bot.handleUpdate(update(6, "/verify 6"));
  assert.match(verify.replies[0].text, /Deal 6 live state verified/);
  assert.match(verify.replies[0].text, /Proof timeline/);
  assert.match(verify.replies[0].text, /Screenshots can lie/);
  const rep = await bot.handleUpdate(update(7, "/reputation"));
  assert.match(rep.replies[0].text, /Live outcomes/);
  const recent = await bot.handleUpdate(update(11, "/recent"));
  assert.match(recent.replies[0].text, /Latest deals/);
  assert.match(recent.replies[0].text, /Deal \d+/);
  const app = await bot.handleUpdate(update(8, "/app"));
  assert.match(app.replies[0].text, /Open the app/);
  assert.match(JSON.stringify(app.replies[0].replyMarkup), /#\/telegram/);
});

test("identity binding uses short lived scoped tokens only", async () => {
  const bindings = new IdentityBindings({ secret: "bind-secret", ttlSeconds: 60 });
  const bot = new TelegramBot({ core, bindings });
  const token = bindings.issueLinkToken("merchant-9");
  const linked = await bot.handleUpdate(update(9, `/link ${token}`, 777));
  assert.match(linked.replies[0].text, /Account linked/);
  assert.match(linked.replies[0].text, /merchant-9/);
  assert.equal(bindings.accountFor(777), "merchant-9");
  const forged = await bot.handleUpdate(update(10, "/link forged.token", 888));
  assert.match(forged.replies[0].text, /did not verify/);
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
  assert.match(note.text, /Payment secured/);
  assert.match(JSON.stringify(note.replyMarkup), /#\/verify\?c=6/);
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
  assert.match(res.replies[0].text, /Watching this deal/);
  assert.equal(res.stateChanged, true);
  assert.deepEqual(watched, [3]);
  assert.equal(watchtower.lastState.get(3), "Funded");
  const msgs = bot.alertsToMessages([
    { escrowId: 3, type: "shipped", state: "Shipped", message: "Seller marked escrow 3 shipped." },
    { escrowId: 4, type: "shipped", state: "Shipped", message: "other" },
    { escrowId: 3, type: "read-failure" },
  ]);
  assert.equal(msgs.length, 1);
  assert.equal(msgs[0].chatId, 100);
  assert.equal(msgs[0].parseMode, "HTML");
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
  assert.match(res.replies[0].text, /Saved proof records/);
});

test("home and help are spaced, grouped and button led", async () => {
  const bot = new TelegramBot({ core });
  const home = await bot.handleUpdate(update(70, "/start"));
  assert.match(home.replies[0].text, /<b>Caparra<\/b>/);
  assert.match(home.replies[0].text, /\n\n/);
  assert.ok(home.replies[0].text.split("\n").length <= 12);
  const labels = home.replies[0].replyMarkup.inline_keyboard.flat().map((b) => b.text);
  assert.deepEqual(labels, ["Open Caparra", "Latest deals", "Verify proof", "Create a draft", "Full proof", "Watch alerts", "All commands"]);
  assert.match(home.replies[0].text, /Nobody goes first\. Everything is proven\./);
  const help = await bot.handleUpdate(update(71, "/help"));
  for (const group of ["Deals and proof", "Alerts", "Prepare", "Explore"]) assert.match(help.replies[0].text, new RegExp(group));
  assert.doesNotMatch(home.replies[0].text + help.replies[0].text, /[\u2014\u2013]/);
});

test("callbacks navigate and edit in place", async () => {
  const bot = new TelegramBot({ core });
  const cb = (id, data) => ({ update_id: id, callback_query: { id: `q${id}`, from: { id: 42 }, data,
    message: { message_id: 9, chat: { id: 100 } } } });
  const help = await bot.handleUpdate(cb(72, "help"));
  assert.match(help.replies[0].text, /Caparra commands/);
  assert.equal(help.replies[0].editMessageId, 9);
  assert.equal(help.callbackAnswer.callbackQueryId, "q72");
  const guide = await bot.handleUpdate(cb(73, "verify_help"));
  assert.match(guide.replies[0].text, /\/verify 6/);
  const home = await bot.handleUpdate(cb(74, "home"));
  assert.match(home.replies[0].text, /Start here/);
});

test("unknown commands and bad ids get plain guidance", async () => {
  const bot = new TelegramBot({ core });
  const unknown = await bot.handleUpdate(update(75, "/moon"));
  assert.match(unknown.replies[0].text, /do not know that command/);
  const bad = await bot.handleUpdate(update(76, "/status abc"));
  assert.match(bad.replies[0].text, /Check the deal number|Deal not found|Something went wrong/);
  const plain = await bot.handleUpdate(update(77, "hello"));
  assert.match(plain.replies[0].text, /Start here/);
});

test("bot profile copy is short and spaced", async () => {
  const { DESCRIPTION, ABOUT, profileCalls } = await import("../src/telegram-setup.mjs");
  assert.ok(DESCRIPTION.length <= 512);
  assert.ok(ABOUT.length <= 120);
  assert.match(DESCRIPTION, /\n\n/);
  assert.doesNotMatch(DESCRIPTION + ABOUT, /[\u2014\u2013]/);
  assert.deepEqual(profileCalls().map(([m]) => m),
    ["setMyName", "setMyDescription", "setMyShortDescription", "setMyCommands", "setChatMenuButton"]);
});


test("full parity surfaces, draft handoff and action links", async () => {
  const bot = new TelegramBot({ core });
  const created = await bot.handleUpdate(update(100, "/create freelance Logo 250"));
  assert.match(created.replies[0].text, /Freelance and Milestone Work/);
  assert.match(created.replies[0].text, /Milestones/);
  const createUrl = created.replies[0].replyMarkup.inline_keyboard.flat()[0].web_app.url;
  assert.match(createUrl, /#\/create\?/);
  assert.match(createUrl, /item=Logo/);
  assert.match(createUrl, /amount=250/);
  assert.match(createUrl, /template=freelance/);

  const dispute = await bot.handleUpdate(update(101, "/dispute 6 damaged Box was crushed"));
  assert.match(dispute.replies[0].text, /Item arrived damaged/);
  const disputeUrl = dispute.replies[0].replyMarkup.inline_keyboard.flat()[0].web_app.url;
  assert.match(disputeUrl, /#\/s\/chain-6\/buyer\?c=6&action=dispute/);
  assert.match(disputeUrl, /reason=Box\+was\+crushed/);

  for (const [id, command, pattern] of [
    [102, "/proof", /48.*proof transactions/],
    [103, "/templates", /Seven ways/],
    [104, "/assets", /EURC/],
    [105, "/demo", /Emma and Mason/],
    [106, "/developers", /Connect/],
    [107, "/how", /Nobody goes first/],
    [108, "/security", /Not independently audited/],
    [109, "/evidence Tracking received", /Evidence fingerprint/],
    [110, "/fund 6", /Freighter or SEP 7/],
    [111, "/intelligence 6", /never releases funds/],
    [112, "/signal 6", /Source/],
    [113, "/watching", /not watching/],
  ]) {
    const res = await bot.handleUpdate(update(id, command));
    assert.match(res.replies[0].text, pattern, command);
    assert.doesNotMatch(res.replies[0].text, /[\u2014\u2013]/, command);
  }
});
