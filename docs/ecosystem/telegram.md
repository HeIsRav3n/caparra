# Caparra Telegram bot and Mini App

Status honesty: bot logic and Mini App are built and tested locally
with fixtures. No bot is registered, no token is used, and nothing
has been sent to Telegram. Registration and hosted webhook deployment
need the owner's go-ahead.

Bot commands (`ecosystem/src/telegram.mjs`): `/start`, `/help`,
`/create <item> <amount>`, `/status <id>`, `/verify <id>`,
`/dispute <id> <reason>`, `/reputation`, `/link <token>`, `/app`.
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
