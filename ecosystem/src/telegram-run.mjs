#!/usr/bin/env node
/**
 * Run the Caparra Telegram bot for real, by long polling.
 *
 *   TELEGRAM_BOT_TOKEN=123:abc npm run telegram
 *
 * Long polling needs no public URL or webhook, so it runs from a laptop
 * or any always-on host. The bot reads the contract live and prepares
 * drafts; it never holds keys, signs, releases, refunds or resolves.
 * The token is read from the environment and is never logged.
 */
import { core } from "./core.mjs";
import { TelegramBot, BOT_COMMANDS } from "./telegram.mjs";
import { Watchtower } from "./watchtower.mjs";

const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const WATCH_EVERY_MS = Number(process.env.CAPARRA_WATCH_INTERVAL_MS) || 60000;

if (!TOKEN || !/^\d+:[\w-]{20,}$/.test(TOKEN)) {
  console.error("Set TELEGRAM_BOT_TOKEN to the token BotFather gave you, then run again.");
  process.exit(1);
}

const api = async (method, body) => {
  const res = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body ?? {}),
  });
  const json = await res.json().catch(() => ({ ok: false, description: `HTTP ${res.status}` }));
  if (!json.ok) throw new Error(`${method}: ${json.description ?? "failed"}`);
  return json.result;
};

const watchtower = new Watchtower({ core });
const bot = new TelegramBot({ core, watchtower });

async function send({ chatId, text, parseMode, replyMarkup, editMessageId }) {
  if (chatId === undefined || chatId === null) return;
  const body = { chat_id: chatId, text, parse_mode: parseMode ?? "HTML",
    link_preview_options: { is_disabled: true },
    ...(replyMarkup ? { reply_markup: replyMarkup } : {}) };
  try {
    if (editMessageId) {
      try { await api("editMessageText", { ...body, message_id: editMessageId }); return; }
      catch (err) { if (/message is not modified/i.test(err.message)) return; }
    }
    await api("sendMessage", body);
  } catch (err) {
    console.error(`send failed: ${err.message}`);
  }
}

let me;
try {
  me = await api("getMe");
} catch (err) {
  console.error(`Telegram refused the token (${err.message}). Check TELEGRAM_BOT_TOKEN from BotFather.`);
  process.exit(1);
}
// Long polling and a webhook cannot both be active.
await api("deleteWebhook", { drop_pending_updates: false });
await api("setMyCommands", { commands: BOT_COMMANDS });
console.log(`Caparra bot @${me.username} is live. Reading contract ${core.contractId}. Ctrl+C to stop.`);

let stopping = false;
process.on("SIGINT", () => { stopping = true; console.log("Stopping."); process.exit(0); });
process.on("SIGTERM", () => { stopping = true; process.exit(0); });

// Watchtower loop: push state changes and deadlines to subscribed chats.
setInterval(async () => {
  if (!watchtower.escrowIds.length) return;
  try {
    for (const message of bot.alertsToMessages(await watchtower.poll())) await send(message);
  } catch (err) {
    console.error(`watch cycle failed: ${err.message}`);
  }
}, WATCH_EVERY_MS).unref();

let offset = 0;
let backoff = 1000;
while (!stopping) {
  try {
    const updates = await api("getUpdates", { offset, timeout: 30, allowed_updates: ["message", "edited_message", "callback_query"] });
    backoff = 1000;
    for (const update of updates) {
      offset = update.update_id + 1;
      try {
        const result = await bot.handleUpdate(update);
        if (result.callbackAnswer)
          await api("answerCallbackQuery", { callback_query_id: result.callbackAnswer.callbackQueryId }).catch(() => {});
        for (const r of result.replies) await send(r);
      } catch (err) {
        console.error(`update ${update.update_id} failed: ${err.message}`);
      }
    }
  } catch (err) {
    console.error(`polling error: ${err.message}. Retrying in ${backoff / 1000}s.`);
    await new Promise((r) => setTimeout(r, backoff));
    backoff = Math.min(backoff * 2, 30000);
  }
}
