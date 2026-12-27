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
import { BOT_COMMANDS, BOT_NAME, BOT_DESCRIPTION, BOT_ABOUT, profileCalls } from "./telegram.mjs";

export const DESCRIPTION = BOT_DESCRIPTION;
export const ABOUT = BOT_ABOUT;
export { BOT_NAME, profileCalls };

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
