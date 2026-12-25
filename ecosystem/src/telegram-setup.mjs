#!/usr/bin/env node
/**
 * Apply Caparra's Telegram bot profile through the Bot API:
 * description, about text, command menu and the Mini App menu button.
 *
 *   npm run telegram:setup    (token from ecosystem/.env or the environment)
 *
 * The token is never printed.
 */
import { BOT_COMMANDS } from "./telegram.mjs";
import { WEB_BASE } from "./core.mjs";

const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
if (!TOKEN || !/^\d+:[\w-]{20,}$/.test(TOKEN)) {
  console.error("Put TELEGRAM_BOT_TOKEN=<token> in ecosystem/.env, then run again.");
  process.exit(1);
}

export const DESCRIPTION = [
  "Caparra makes trust programmable. Buy from strangers online without anyone paying or shipping first: escrow holds the money on Stellar until delivery, every step is publicly verifiable, and disputes get evidence, AI review and a human decision.",
  "",
  "Try /recent to see live escrows, /watch <id> to get alerts on a deal, or /app to open Caparra.",
  "",
  "Testnet. I never ask for wallet keys or seed phrases.",
].join("\n");
export const ABOUT = "Programmable trust for online commerce. Escrow, proof and disputes on Stellar. Live deals, alerts and verification.";

async function api(method, body) {
  const res = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body ?? {}),
  });
  const json = await res.json().catch(() => ({ ok: false, description: `HTTP ${res.status}` }));
  if (!json.ok) throw new Error(`${method}: ${json.description ?? "failed"}`);
  return json.result;
}

try {
  const me = await api("getMe");
  await api("setMyDescription", { description: DESCRIPTION });
  await api("setMyShortDescription", { short_description: ABOUT });
  await api("setMyCommands", { commands: BOT_COMMANDS });
  await api("setChatMenuButton", { menu_button: { type: "web_app", text: "Open Caparra", web_app: { url: `${WEB_BASE}/#/telegram` } } });
  const cmds = await api("getMyCommands");
  console.log(`@${me.username} profile applied: description, about, ${cmds.length} commands, menu button → ${WEB_BASE}/#/telegram`);
} catch (err) {
  console.error(`Setup failed: ${err.message}`);
  process.exit(1);
}
