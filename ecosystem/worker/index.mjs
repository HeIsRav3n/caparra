/**
 * Caparra Telegram bot on Cloudflare Workers: always on, no server.
 *
 * Telegram POSTs each update to this Worker (webhook). The Worker runs the
 * same TelegramBot and Watchtower code as the long-polling runner, so the
 * commands and replies are identical. A cron trigger runs the Watchtower
 * every minute. Watch lists and last-seen states live in KV, because a
 * Worker keeps nothing in memory between requests.
 *
 * Secrets (wrangler secret put): TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET.
 * The webhook secret is checked on every request, so nobody but Telegram can
 * drive the bot. Read and prepare only: never signs, releases or refunds.
 */
import { core } from "../src/core.mjs";
import { TelegramBot } from "../src/telegram.mjs";
import { Watchtower } from "../src/watchtower.mjs";

const KEY = "state:v1";

async function loadState(env) {
  const raw = await env.CAPARRA_BOT.get(KEY, "json");
  return { subs: raw?.subs ?? {}, last: raw?.last ?? {}, deadlines: raw?.deadlines ?? [] };
}

async function saveState(env, state) {
  // Keep the deadline memo bounded; old entries are long past.
  state.deadlines = state.deadlines.slice(-500);
  await env.CAPARRA_BOT.put(KEY, JSON.stringify(state));
}

function build(state) {
  const watchtower = new Watchtower({ core, escrowIds: Object.keys(state.subs).map(Number) });
  for (const [id, s] of Object.entries(state.last)) watchtower.lastState.set(Number(id), s);
  for (const d of state.deadlines) watchtower.history.push({ type: "deadline", escrowId: d.id, detail: d.detail });
  const bot = new TelegramBot({ core, watchtower });
  for (const [id, chats] of Object.entries(state.subs)) bot.subscribers.set(Number(id), new Set(chats));
  return { bot, watchtower };
}

function snapshot(bot, watchtower, previous) {
  const subs = {};
  for (const [id, chats] of bot.subscribers) if (chats.size) subs[id] = [...chats];
  const last = {};
  for (const [id, s] of watchtower.lastState) if (subs[id]) last[id] = s;
  const deadlines = watchtower.history
    .filter((h) => h.type === "deadline").map((h) => ({ id: h.escrowId, detail: h.detail }));
  return { subs, last, deadlines: deadlines.length ? deadlines : previous.deadlines };
}

async function send(env, { chatId, text, replyMarkup }) {
  if (chatId === undefined || chatId === null) return;
  const res = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true,
      ...(replyMarkup ? { reply_markup: replyMarkup } : {}) }),
  });
  if (!res.ok) console.log(`sendMessage HTTP ${res.status}`);
}

function sameSecret(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/") {
      return new Response("Caparra Telegram bot: https://t.me/iCaparra_bot\n", { headers: { "content-type": "text/plain" } });
    }
    if (request.method !== "POST" || url.pathname !== "/telegram") return new Response("Not found", { status: 404 });
    if (!sameSecret(request.headers.get("x-telegram-bot-api-secret-token"), env.TELEGRAM_WEBHOOK_SECRET)) {
      return new Response("Forbidden", { status: 403 });
    }
    let update;
    try { update = await request.json(); } catch { return new Response("Bad request", { status: 400 }); }

    const state = await loadState(env);
    const { bot, watchtower } = build(state);
    try {
      const { replies } = await bot.handleUpdate(update);
      for (const r of replies) await send(env, r);
      const text = String((update.message ?? update.edited_message)?.text ?? "");
      if (/^\/(un)?watch\b/.test(text)) await saveState(env, snapshot(bot, watchtower, state));
    } catch (err) {
      console.log(`update failed: ${err.message}`);
    }
    // Always 200, or Telegram retries the same update in a loop.
    return new Response("ok");
  },

  async scheduled(_event, env) {
    const state = await loadState(env);
    if (!Object.keys(state.subs).length) return;
    const { bot, watchtower } = build(state);
    const alerts = await watchtower.poll();
    for (const m of bot.alertsToMessages(alerts)) await send(env, m);
    await saveState(env, snapshot(bot, watchtower, state));
  },
};
