/**
 * Caparra Telegram bot on Cloudflare Workers: always on, no server.
 *
 * Telegram POSTs each update to this Worker (webhook). The Worker runs the
 * same TelegramBot and Watchtower code as the local runner. A cron trigger
 * runs the Watchtower every minute. Watch lists live in KV.
 *
 * KV writes stay inside the free plan: state is written only when it
 * actually changes, never on every cron tick. Duplicate Telegram
 * deliveries are dropped with a short lived KV marker per update.
 *
 * Secrets: TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET.
 * Read and prepare only: never signs, releases or refunds.
 */
import { core } from "../src/core.mjs";
import { TelegramBot, profileCalls } from "../src/telegram.mjs";
import { Watchtower } from "../src/watchtower.mjs";

const KEY = "state:v1";

async function loadState(env) {
  const raw = await env.CAPARRA_BOT.get(KEY, "json");
  return { subs: raw?.subs ?? {}, last: raw?.last ?? {}, deadlines: raw?.deadlines ?? [] };
}

function snapshot(bot, watchtower, previous) {
  const subs = {};
  for (const [id, chats] of bot.subscribers) if (chats.size) subs[id] = [...chats];
  const last = {};
  for (const [id, s] of watchtower.lastState) if (subs[id]) last[id] = s;
  const deadlines = watchtower.history
    .filter((h) => h.type === "deadline").map((h) => ({ id: h.escrowId, detail: h.detail }));
  return { subs, last, deadlines: deadlines.slice(-500) };
}

/** Write only on real change, so a minute cron cannot burn the KV quota. */
async function saveIfChanged(env, previous, next) {
  if (JSON.stringify(previous) === JSON.stringify(next)) return false;
  await env.CAPARRA_BOT.put(KEY, JSON.stringify(next));
  return true;
}

function build(state) {
  const watchtower = new Watchtower({ core, escrowIds: Object.keys(state.subs).map(Number) });
  for (const [id, s] of Object.entries(state.last)) watchtower.lastState.set(Number(id), s);
  for (const d of state.deadlines) watchtower.history.push({ type: "deadline", escrowId: d.id, detail: d.detail });
  const bot = new TelegramBot({ core, watchtower });
  for (const [id, chats] of Object.entries(state.subs)) bot.subscribers.set(Number(id), new Set(chats));
  return { bot, watchtower };
}

async function api(env, method, body) {
  const res = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) console.log(`${method} HTTP ${res.status}`);
  return res;
}

async function syncProfile(env) {
  const calls = profileCalls();
  const version = JSON.stringify(calls);
  if (await env.CAPARRA_BOT.get("profile:v2") === version) return false;
  for (const [method, body] of calls) {
    const res = await api(env, method, body);
    const json = await res.clone().json().catch(() => ({ ok: res.ok }));
    if (!res.ok || json.ok === false) throw new Error(`${method} profile sync failed`);
  }
  await env.CAPARRA_BOT.put("profile:v2", version);
  return true;
}

async function send(env, reply) {
  const { chatId, text, parseMode, replyMarkup, editMessageId } = reply;
  if (chatId === undefined || chatId === null) return;
  const body = {
    chat_id: chatId,
    text,
    parse_mode: parseMode ?? "HTML",
    link_preview_options: { is_disabled: true },
    ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
  };
  if (editMessageId) {
    const res = await api(env, "editMessageText", { ...body, message_id: editMessageId });
    if (res.ok) return;
    // Message too old or unchanged: fall through to a fresh message,
    // unless Telegram only said the content is identical.
    const detail = await res.clone().text().catch(() => "");
    if (/message is not modified/i.test(detail)) return;
  }
  await api(env, "sendMessage", body);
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

    // Hosted per chat rate limit through the edge cache. No KV write
    // per update, and a cache miss fails open rather than dropping a
    // real command.
    const chatId = update.message?.chat?.id ?? update.callback_query?.message?.chat?.id;
    if (chatId !== undefined && globalThis.caches?.default) {
      try {
        const minute = Math.floor(Date.now() / 60000);
        const key = new Request(`https://caparra-rate.invalid/${chatId}/${minute}`);
        const hit = await caches.default.match(key);
        const count = hit ? Number(await hit.text()) || 0 : 0;
        if (count >= 30) {
          await send(env, { chatId, text: "<b>Slow down a moment</b>\n\nToo many commands in one minute.\nWait, then try again." });
          return new Response("ok");
        }
        await caches.default.put(key, new Response(String(count + 1), { headers: { "cache-control": "max-age=70" } }));
      } catch { /* fail open */ }
    }

    // Drop duplicate deliveries across Worker requests.
    const marker = `update:${update.update_id}`;
    if (await env.CAPARRA_BOT.get(marker)) return new Response("ok");
    await env.CAPARRA_BOT.put(marker, "1", { expirationTtl: 86400 });

    const state = await loadState(env);
    const { bot, watchtower } = build(state);
    try {
      const result = await bot.handleUpdate(update);
      if (result.callbackAnswer)
        await api(env, "answerCallbackQuery", { callback_query_id: result.callbackAnswer.callbackQueryId });
      for (const r of result.replies) await send(env, r);
      if (result.stateChanged) await saveIfChanged(env, state, snapshot(bot, watchtower, state));
    } catch (err) {
      console.log(`update failed: ${err.message}`);
    }
    // Always 200, or Telegram retries the same update in a loop.
    return new Response("ok");
  },

  async scheduled(_event, env) {
    try { await syncProfile(env); } catch (err) { console.log(`profile sync failed: ${err.message}`); }
    const state = await loadState(env);
    if (!Object.keys(state.subs).length) return;
    const { bot, watchtower } = build(state);
    const alerts = await watchtower.poll();
    for (const m of bot.alertsToMessages(alerts)) await send(env, m);
    await saveIfChanged(env, state, snapshot(bot, watchtower, state));
  },
};
