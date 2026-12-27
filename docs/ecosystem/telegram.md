# Caparra Telegram bot and Mini App

Status: the bot runs for real by long polling (`npm run telegram` in
`ecosystem`). It needs a token from BotFather, which only the owner can
create. Until that token exists and the runner is started, no bot is live.

## Run it

1. In Telegram, message @BotFather, send `/newbot`, and copy the token.
2. Optional: send BotFather `/setmenubutton` with
   `https://caparra.onrender.com/#/telegram` to open the Mini App.
3. Start the bot:

   ```bash
   cd ecosystem
   npm run telegram   # token from ecosystem/.env (git ignored) or the environment
   ```

   On Windows PowerShell: `$env:TELEGRAM_BOT_TOKEN="<token>"; npm run telegram`.

Long polling needs no public URL, so this runs from a laptop. To keep it
up around the clock, run the same command on any always-on host (for
example a Render background worker). The token stays in the environment
and is never logged.

## Commands

All reads are live from the deployed contract.

| Command | What it does |
|---|---|
| `/recent` | Newest 5 escrows with state and amount |
| `/status <id>` | One escrow's live state |
| `/verify <id>` | Verification link and proof timeline |
| `/watch <id>` | Messages you when that escrow changes state or a deadline is inside 24 hours (Watchtower polls every 60 s) |
| `/unwatch <id>` | Stop those messages |
| `/stats` | Live outcome counts across the contract (falls back to saved proof records, labelled, if testnet is unreachable) |
| `/create <item> <amount>` | Prepares a draft deal. No money moves |
| `/dispute <id> <reason>` | Prepares a dispute draft. Nothing is raised |
| `/app` | Opens the Mini App |
| `/link <token>` | Binds an account (only when a binding secret is configured) |

Watch subscriptions live in the running process's memory and reset on restart.
Create and dispute prepare drafts only. Notifications carry the
public reference and Verify link, never private evidence or
credentials. Duplicate webhook deliveries are dropped by update id,
and the `X-Telegram-Bot-Api-Secret-Token` header is verified in
constant time before any handler runs.

Account linking binds a Telegram user to a Caparra account with a
short lived scoped token from the core (read and prepare scopes
only, 15 minute default). Hosted auth is planned; binding grants no
financial authority and wallet credentials are never accepted in chat.

Mini App route: `#/telegram` on the web app, reusing Create,
Overview, Disputes and Verify. The browser labels Telegram identity
unverified. A hosted server must validate initData before trusting
it: HMAC with the `WebAppData` derived key plus an `auth_date`
freshness check, implemented and tested in
`ecosystem/src/telegram.mjs` (`validateInitData`). Financial state
is never taken from the client; Verify reads the contract live.

## Always on (Cloudflare Workers)

The live bot runs as a Cloudflare Worker, `caparra-telegram-bot`
([ecosystem/worker/index.mjs](../../ecosystem/worker/index.mjs),
[ecosystem/wrangler.toml](../../ecosystem/wrangler.toml)), on the free plan:

- Telegram delivers each update to `/telegram` by webhook. The Worker runs
  the same `TelegramBot` code as the local runner, so replies are identical.
- Every request must carry Telegram's `X-Telegram-Bot-Api-Secret-Token`;
  anything else gets 403.
- A cron trigger runs the Watchtower every minute. Watch lists and
  last-seen states live in KV, because Workers keep no memory between requests.
- `TELEGRAM_BOT_TOKEN` and `TELEGRAM_WEBHOOK_SECRET` are Worker secrets,
  never in the repo.

Deploy: `cd ecosystem && npx wrangler deploy`, set both secrets with
`npx wrangler secret put`, then call Telegram `setWebhook` with the Worker
URL and the same secret.

Webhook and polling cannot both be active. `npm run telegram` (local long
polling) deletes the webhook when it starts, so use it only for development,
then call `setWebhook` again.
