import { test } from "node:test";
import assert from "node:assert";
import worker from "../worker/index.mjs";

function fakeEnv(seed = {}) {
  const store = new Map(Object.entries(seed));
  const puts = [];
  return {
    store, puts,
    TELEGRAM_BOT_TOKEN: "123456:test-token",
    TELEGRAM_WEBHOOK_SECRET: "hook-secret",
    CAPARRA_BOT: {
      get: async (key, type) => {
        const value = store.get(key);
        if (value === undefined) return null;
        return type === "json" ? JSON.parse(value) : value;
      },
      put: async (key, value, options) => { puts.push({ key, value, options }); store.set(key, value); },
    },
  };
}

const post = (update, secret = "hook-secret") => new Request("https://worker.example/telegram", {
  method: "POST",
  headers: { "content-type": "application/json", "x-telegram-bot-api-secret-token": secret },
  body: JSON.stringify(update),
});

const startUpdate = (id) => ({
  update_id: id,
  message: { message_id: id, chat: { id: 100 }, from: { id: 42 }, text: "/start" },
});

test("worker rejects bad secret and unknown paths", async () => {
  const env = fakeEnv();
  assert.equal((await worker.fetch(post(startUpdate(1), "wrong"), env)).status, 403);
  assert.equal((await worker.fetch(new Request("https://worker.example/nope"), env)).status, 404);
  const root = await worker.fetch(new Request("https://worker.example/"), env);
  assert.equal(root.status, 200);
  assert.match(await root.text(), /t\.me\/iCaparra_bot/);
});

test("worker sends spaced HTML home with buttons, duplicates dropped", async () => {
  const env = fakeEnv();
  const sent = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    sent.push({ url: String(url), body: JSON.parse(options.body) });
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  };
  try {
    assert.equal((await worker.fetch(post(startUpdate(2)), env)).status, 200);
    assert.equal(sent.length, 1);
    assert.match(sent[0].url, /sendMessage$/);
    assert.equal(sent[0].body.parse_mode, "HTML");
    assert.match(sent[0].body.text, /<b>Caparra<\/b>/);
    assert.match(sent[0].body.text, /\n\n/);
    assert.ok(sent[0].body.reply_markup.inline_keyboard.flat().length >= 7);
    // Same update again: dropped by the KV marker, nothing resent.
    assert.equal((await worker.fetch(post(startUpdate(2)), env)).status, 200);
    assert.equal(sent.length, 1);
    // Home writes no watch state, only the duplicate marker.
    assert.deepEqual(env.puts.map((p) => p.key), ["update:2"]);
    assert.equal(env.puts[0].options.expirationTtl, 86400);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("cron with no watchers writes no watch state", async () => {
  const env = fakeEnv({ "profile:v2": "current" });
  // Seed the exact profile version through a first mocked sync is covered
  // below. Here a stale marker may write profile only, never watch state.
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ ok: true, result: true }), { status: 200 });
  try { await worker.scheduled({}, env); } finally { globalThis.fetch = realFetch; }
  assert.equal(env.puts.filter((p) => p.key === "state:v1").length, 0);
});

test("cron with unchanged state writes nothing", async () => {
  const state = { subs: { 6: [100] }, last: { 6: "Released" }, deadlines: [] };
  const env = fakeEnv({ "state:v1": JSON.stringify(state) });
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ ok: true }), { status: 200 });
  try {
    await worker.scheduled({}, env);
  } finally {
    globalThis.fetch = realFetch;
  }
  assert.equal(env.puts.filter((p) => p.key === "state:v1").length, 0);
});


test("cron self syncs profile once from existing secret", async () => {
  const env = fakeEnv();
  const calls = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    calls.push({ url: String(url), body: JSON.parse(options.body) });
    return new Response(JSON.stringify({ ok: true, result: true }), { status: 200 });
  };
  try {
    await worker.scheduled({}, env);
    assert.deepEqual(calls.map((c) => c.url.split("/").pop()),
      ["setMyName", "setMyDescription", "setMyShortDescription", "setMyCommands", "setChatMenuButton"]);
    assert.match(calls[1].body.description, /Nobody goes first/);
    assert.ok(calls[3].body.commands.length >= 25);
    assert.equal(env.puts.filter((p) => p.key === "profile:v2").length, 1);
    await worker.scheduled({}, env);
    assert.equal(calls.length, 5);
  } finally {
    globalThis.fetch = realFetch;
  }
});
