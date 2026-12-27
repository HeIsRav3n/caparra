#!/usr/bin/env node
/**
 * Apply Caparra's Telegram bot profile through the Bot API:
 * name, description, about text, command menu and Mini App button.
 *
 *   npm run telegram:setup    (token from ecosystem/.env or the environment)
 *
 * The token is never printed. Profile copy is exported so tests can
 * hold it to the same plain, spaced standard as bot replies.
 */
import { BOT_COMMANDS } from "./telegram.mjs";
import { WEB_BASE } from "./core.mjs";

export const BOT_NAME = "Caparra";

export const DESCRIPTION = [
  "Caparra holds money safely until delivery is confirmed.",
  "",
  "Check live deals, verify proof, watch alerts and prepare drafts.",
  "",
  "Tap Start, then choose a button.",
  "",
  "Testnet. Never send wallet keys or seed phrases.",
].join("\n");

export const ABOUT = "Safe deals for strangers. Escrow, proof, alerts and disputes on Stellar.";

export function profileCalls() {
  return [
    ["setMyName", { name: BOT_NAME }],
    ["setMyDescription", { description: DESCRIPTION }],
    ["setMyShortDescription", { short_description: ABOUT }],
    ["setMyCommands", { commands: BOT_COMMANDS }],
    ["setChatMenuButton", { menu_button: { type: "web_app", text: "Open Caparra", web_app: { url: `${WEB_BASE}/#/telegram` } } }],
  ];
}

async function main() {
  const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
  if (!TOKEN || !/^\d+:[\w-]{20,}$/.test(TOKEN)) {
    console.error("Put TELEGRAM_BOT_TOKEN=<token> in ecosystem/.env, then run again.");
    process.exit(1);
  }
  const api = async (method, body) => {
    const res = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body ?? {}),
    });
    const json = await res.json().catch(() => ({ ok: false, description: `HTTP ${res.status}` }));
    if (!json.ok) throw new Error(`${method}: ${json.description ?? "failed"}`);
    return json.result;
  };
  const me = await api("getMe");
  for (const [method, body] of profileCalls()) await api(method, body);
  const cmds = await api("getMyCommands");
  console.log(`@${me.username} profile applied: name, description, about, ${cmds.length} commands, menu button.`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => { console.error(`Setup failed: ${err.message}`); process.exit(1); });
}
