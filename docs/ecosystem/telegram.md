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

Nobody goes first. Everything is proven. Screenshots can lie.
Caparra proves the deal.

Phone first and button led. `/start` opens a short home screen with
buttons for latest deals, verify proof, create a draft, full proof,
watch alerts and all commands. Replies use bold headings, grouped
sections and blank space between groups. Deal cards carry parties,
fee, asset, deadlines, proof timeline, Intelligence, Signal, exact
next action, refresh and watch buttons. Tapping a button edits the
same message, so the chat stays clean. Copy stays plain, with no
backend words and no hyphens or em dashes in visible bot copy.

## Commands

All reads are live from the deployed contract.

| Command | What it does |
|---|---|
| `/start` | Home screen with hooks and buttons |
| `/recent` | Latest deals with live total and saved proof label |
| `/status <id>` | One deal with parties, fee, asset and deadlines |
| `/verify <id>` | Live proof card, timeline, Passport and explorer links |
| `/proof` | Full saved proof set, 8 escrows and 48 transactions |
| `/disputes` | Live disputed and resolved deals in the scanned set |
| `/create [template] <item> <amount>` | Draft carrying item, amount, template and windows into the web form |
| `/templates` | Seven templates with milestones, evidence and windows |
| `/assets` | XLM, DEMO, USDC, EURC status and 1 percent fee |
| `/fund <id>` `/ship <id>` `/confirm <id>` `/claim <id>` | Exact Mini App action link. Human signs with Freighter or SEP 7 where wallet signing applies |
| `/resolve <id>` | Arbiter decision link. Human arbiter decides and signs |
| `/dispute <id> [category] <reason>` | Draft carrying exact category and reason into the dispute form |
| `/evidence <text>` | SHA 256 fingerprint and optional match check. Private files stay out of chat |
| `/intelligence <id>` | Deterministic chain fact summary. It never decides or moves money |
| `/signal <id>` | Sourced checks. It never labels a person or blocks a deal |
| `/watch <id>` `/watching` `/unwatch <id>` | Watchtower alerts, list and stop controls |
| `/stats` `/reputation [address]` `/analytics [address]` | Live counts with scan cap labelled, real record reputation and analytics |
| `/demo` | Guided scenarios and Demo Store links |
| `/developers` | Connect, CLI, MCP, SEP 1 and developer hub |
| `/how` `/security` | Flow, honest bounds and safety rules |
| `/app` | Opens the Mini App |
| `/help` | All commands, grouped |
| `/link <code>` | Binds an account when hosted accounts open |

Create and dispute prepare drafts only. A human reviews and signs in
Caparra. The bot never holds keys and can never sign, release,
refund or resolve. Notifications carry the public deal number and a
proof button, never private evidence or credentials.

## Profile

The Worker self syncs the bot name, description, about text,
command menu and Mini App menu button from code on its minute cron,
using the existing `TELEGRAM_BOT_TOKEN` Worker secret. It writes a
KV profile version marker only after every Bot API call succeeds,
so the live profile cannot silently drift from the repo. The token
is never printed or committed. `npm run telegram:setup` remains a
manual equivalent for local setup.

## Deploy

```bash
cd ecosystem
npx wrangler deploy
npx wrangler secret put TELEGRAM_BOT_TOKEN
npx wrangler secret put TELEGRAM_WEBHOOK_SECRET
```

Then call Telegram `setWebhook` with the Worker `/telegram` URL and
the same secret. The next cron run syncs the profile from code.
A fork must create its own KV namespace and put that id in
`wrangler.toml`.

## Local development

`npm run telegram` runs the same bot by long polling from a laptop.
Webhook and polling cannot both be active: the local runner deletes
the webhook when it starts, so call `setWebhook` again afterwards.

## Mini App

Route `#/telegram` on the web app, reusing Create, Overview,
Disputes and Verify. Telegram draft and action links carry exact
terms into `#/create`, the sale role view, the dispute form,
Intelligence and evidence panels. They never auto submit, auto sign
or move money. Cancel has no live web step yet and is labelled as
state only. The browser labels Telegram identity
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
