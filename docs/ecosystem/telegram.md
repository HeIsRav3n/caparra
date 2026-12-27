# Caparra Telegram bot and Mini App

Live bot: [@iCaparra_bot](https://t.me/iCaparra_bot), running around
the clock as a Cloudflare Worker
([ecosystem/worker/index.mjs](../../ecosystem/worker/index.mjs),
[ecosystem/wrangler.toml](../../ecosystem/wrangler.toml)) on the free
plan. Telegram delivers each update by webhook. A cron trigger runs
the Watchtower every minute. Watch lists live in KV, written only
when they change, so the minute cron stays inside the free KV quota.
Duplicate deliveries are dropped by update id. Every request must
carry Telegram's `X-Telegram-Bot-Api-Secret-Token`; anything else
gets 403. `TELEGRAM_BOT_TOKEN` and `TELEGRAM_WEBHOOK_SECRET` are
Worker secrets, never in the repo.

## Experience

Phone first and button led. `/start` opens a short home screen with
buttons for latest deals, live stats, verify, watch, create and all
commands. Replies use bold headings, grouped sections and blank
space between groups. Deal cards carry proof, refresh and watch
buttons. Tapping a button edits the same message, so the chat stays
clean. Copy stays plain, with no backend words.

## Commands

All reads are live from the deployed contract.

| Command | What it does |
|---|---|
| `/start` | Home screen with buttons |
| `/recent` | Latest 5 deals with status and amount |
| `/status <id>` | One deal's live status |
| `/verify <id>` | Proof card with a link to the full timeline |
| `/watch <id>` | Alerts when that deal changes or a deadline is inside 24 hours |
| `/unwatch <id>` | Stop those alerts |
| `/stats` | Live outcome counts, with a labelled saved proof fallback |
| `/create <item> <amount>` | Prepares a draft deal. No money moves |
| `/dispute <id> <reason>` | Prepares a dispute draft. Nothing is raised |
| `/app` | Opens the Mini App |
| `/help` | All commands, grouped |
| `/link <code>` | Binds an account when hosted accounts open |

Create and dispute prepare drafts only. A human reviews and signs in
Caparra. The bot never holds keys and can never sign, release,
refund or resolve. Notifications carry the public deal number and a
proof button, never private evidence or credentials.

## Profile

`npm run telegram:setup` in `ecosystem` applies the bot name,
description, about text, command menu and Mini App menu button
through the Bot API. The token comes from `ecosystem/.env` (git
ignored) or the environment and is never printed.

## Deploy

```bash
cd ecosystem
npx wrangler deploy
npx wrangler secret put TELEGRAM_BOT_TOKEN
npx wrangler secret put TELEGRAM_WEBHOOK_SECRET
```

Then call Telegram `setWebhook` with the Worker `/telegram` URL and
the same secret, and run `npm run telegram:setup` for the profile.
A fork must create its own KV namespace and put that id in
`wrangler.toml`.

## Local development

`npm run telegram` runs the same bot by long polling from a laptop.
Webhook and polling cannot both be active: the local runner deletes
the webhook when it starts, so call `setWebhook` again afterwards.

## Mini App

Route `#/telegram` on the web app, reusing Create, Overview,
Disputes and Verify. The browser labels Telegram identity
unverified. A hosted server must validate initData before trusting
it: HMAC with the `WebAppData` derived key plus an `auth_date`
freshness check, implemented and tested in
`ecosystem/src/telegram.mjs` (`validateInitData`). Financial state
is never taken from the client; Verify reads the contract live.

Account linking binds a Telegram user to a Caparra account with a
short lived scoped token from the core (read and prepare scopes
only, 15 minute default). Hosted auth is planned; binding grants no
financial authority and wallet credentials are never accepted in
chat.
