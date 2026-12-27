/**
 * Caparra Telegram bot logic and Mini App initData validation.
 *
 * Pure handlers over the shared core: no bot registration, no token
 * use and no external send happens in this module. A hosted webhook
 * server would verify the secret header, call handleUpdate, and send
 * the returned payloads. Sensitive wallet credentials are never
 * accepted through chat; create and dispute commands prepare drafts
 * for human review and signing in Caparra.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { CaparraError, issueToken, verifyToken, verifyLink, createLink, WEB_BASE } from "./core.mjs";

function safeEqual(a, b) {
  const x = Buffer.from(String(a ?? "")), y = Buffer.from(String(b ?? ""));
  return x.length === y.length && x.length > 0 && timingSafeEqual(x, y);
}

/** Telegram sends the webhook secret in X-Telegram-Bot-Api-Secret-Token. */
export function verifyWebhookSecret(headerValue, configuredSecret) {
  if (!configuredSecret) return false;
  return safeEqual(headerValue, configuredSecret);
}

/**
 * Validate Telegram Mini App initData server-side.
 * Algorithm: secret key = HMAC_SHA256("WebAppData", botToken);
 * hash = HMAC_SHA256(secret key, data-check-string of sorted fields).
 * Client supplied identity is never trusted without this check, and
 * financial state is never taken from the client at all.
 */
export function validateInitData(initData, botToken, { maxAgeSeconds = 3600, now = Date.now() } = {}) {
  if (!botToken) throw new CaparraError("auth_not_configured", "Bot token is not configured on the server.");
  const params = new URLSearchParams(String(initData ?? ""));
  const hash = params.get("hash");
  if (!hash) throw new CaparraError("unauthorised", "Mini App data carries no hash.");
  params.delete("hash");
  const checkString = [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join("\n");
  const secretKey = createHmac("sha256", "WebAppData").update(botToken).digest();
  const expected = createHmac("sha256", secretKey).update(checkString).digest("hex");
  if (!safeEqual(hash.toLowerCase(), expected))
    throw new CaparraError("unauthorised", "Mini App data does not verify.");
  const authDate = Number(params.get("auth_date"));
  if (!authDate || now / 1000 - authDate > maxAgeSeconds)
    throw new CaparraError("unauthorised", "Mini App data has expired. Reopen the Mini App.");
  let user = null;
  try { user = JSON.parse(params.get("user") ?? "null"); } catch { user = null; }
  return { valid: true, authDate, user, queryId: params.get("query_id") };
}

/** Test fixture builder: signs initData the way Telegram would. */
export function signInitDataForTest(fields, botToken) {
  const params = new URLSearchParams(fields);
  const checkString = [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join("\n");
  const secretKey = createHmac("sha256", "WebAppData").update(botToken).digest();
  const hash = createHmac("sha256", secretKey).update(checkString).digest("hex");
  params.set("hash", hash);
  return params.toString();
}

/**
 * Identity binding: a Telegram user binds to a Caparra account with a
 * short lived scoped token issued by the core. Binding grants prepare
 * and read scopes only, never financial authority.
 */
export class IdentityBindings {
  constructor({ secret, ttlSeconds = 900 } = {}) {
    this.secret = secret;
    this.ttlSeconds = ttlSeconds;
    this.byTelegramId = new Map();
  }
  issueLinkToken(accountId) {
    return issueToken({ secret: this.secret, subject: accountId,
      scopes: ["read", "prepare", "dispute:prepare", "evidence:prepare"], ttlSeconds: this.ttlSeconds });
  }
  bind(telegramUserId, token) {
    const claims = verifyToken({ secret: this.secret, token, requiredScope: "prepare" });
    this.byTelegramId.set(String(telegramUserId), { accountId: claims.sub, boundAt: new Date().toISOString() });
    return { bound: true, accountId: claims.sub };
  }
  accountFor(telegramUserId) {
    return this.byTelegramId.get(String(telegramUserId))?.accountId ?? null;
  }
}

/* ------------------------------------------------------------------ */
/* Presentation. Telegram native, phone first: one clear heading,     */
/* short lines, blank space between groups, buttons for every next    */
/* step. Visible copy stays plain. No backend words, no filler.       */
/* ------------------------------------------------------------------ */

export const esc = (value) =>
  String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

const btn = (text, data) => ({ text, callback_data: data });
const openBtn = (text = "Open Caparra") => ({ text, web_app: { url: `${WEB_BASE}/#/telegram` } });
const linkBtn = (text, url) => ({ text, url });
const keyboard = (rows) => ({ inline_keyboard: rows });

const HOME_KEYS = keyboard([
  [openBtn()],
  [btn("Latest deals", "recent"), btn("Live stats", "stats")],
  [btn("Verify a deal", "verify_help"), btn("Watch a deal", "watch_help")],
  [btn("Create a draft", "create_help"), btn("All commands", "help")],
]);

const BACK_KEYS = keyboard([
  [btn("Home", "home"), btn("Latest deals", "recent")],
  [openBtn()],
]);

function dealKeys(id, { watching = false } = {}) {
  return keyboard([
    [linkBtn("View proof", verifyLink(id))],
    [btn("Refresh", `status:${id}`), watching ? btn("Stop alerts", `unwatch:${id}`) : btn("Watch deal", `watch:${id}`)],
    [btn("Home", "home"), btn("Latest deals", "recent")],
  ]);
}

export const HOME_TEXT = [
  "<b>Caparra</b>",
  "Trust should be programmable.",
  "",
  "Buy and sell with strangers safely.",
  "Money stays locked until delivery is confirmed.",
  "",
  "<b>Start here</b>",
  "Tap a button below.",
  "Or send <code>/recent</code> to see live deals.",
  "",
  "<i>Testnet. Drafts move no money.</i>",
].join("\n");

export const HELP_TEXT = [
  "<b>Caparra commands</b>",
  "",
  "<b>Deals</b>",
  "<code>/recent</code>  Latest deals",
  "<code>/status 6</code>  Deal status",
  "<code>/verify 6</code>  Proof and timeline",
  "",
  "<b>Alerts</b>",
  "<code>/watch 6</code>  Alert me on changes",
  "<code>/unwatch 6</code>  Stop alerts",
  "",
  "<b>Prepare</b>",
  "<code>/create Laptop 500</code>",
  "<code>/dispute 6 Item arrived damaged</code>",
  "",
  "<b>More</b>",
  "<code>/stats</code>  Live outcomes",
  "<code>/app</code>  Open Caparra",
  "<code>/help</code>  This menu",
  "",
  "Drafts move no money.",
  "You review and sign in Caparra.",
  "Never send wallet keys or seed phrases here.",
].join("\n");

const GUIDE = {
  verify_help: [
    "<b>Verify a deal</b>",
    "",
    "Send the deal number.",
    "",
    "<code>/verify 6</code>",
    "",
    "You get the live status, amount and public proof.",
  ].join("\n"),
  watch_help: [
    "<b>Watch a deal</b>",
    "",
    "Send the deal number.",
    "",
    "<code>/watch 6</code>",
    "",
    "I will alert you when it changes.",
    "Stop anytime with <code>/unwatch 6</code>.",
  ].join("\n"),
  create_help: [
    "<b>Create a draft</b>",
    "",
    "Send the item, then the amount in XLM.",
    "",
    "<code>/create Laptop 500</code>",
    "",
    "This prepares a draft only.",
    "No money moves in Telegram.",
    "You review and sign in Caparra.",
  ].join("\n"),
  dispute_help: [
    "<b>Prepare a dispute</b>",
    "",
    "Send the deal number and a short reason.",
    "",
    "<code>/dispute 6 Item arrived damaged</code>",
    "",
    "This prepares a draft only.",
    "Nothing is raised in Telegram.",
  ].join("\n"),
};

const STATE_LINE = {
  Created: "Waiting for payment.",
  Funded: "Payment is locked safely.",
  Shipped: "Seller says it has shipped.",
  Disputed: "A dispute is open.",
  Released: "Seller has been paid.",
  Resolved: "A human arbiter settled it.",
  Refunded: "Buyer has been refunded.",
  Cancelled: "This deal was cancelled.",
};

function fmtDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit", timeZone: "UTC",
  }).format(date) + " UTC";
}

function dealCard(escrow, heading = null) {
  const lines = [
    heading ?? `<b>Deal ${escrow.escrowId}</b>`,
    "",
    `<b>Status</b>  ${esc(escrow.state)}`,
    `<b>Amount</b>  ${esc(escrow.amountDisplay)}`,
  ];
  const plain = STATE_LINE[escrow.state];
  if (plain) lines.push("", plain);
  const ship = fmtDate(escrow.shipDeadline);
  if (ship && ["Created", "Funded"].includes(escrow.state)) lines.push("", `<b>Ship by</b>  ${ship}`);
  const confirm = fmtDate(escrow.confirmDeadline);
  if (confirm && escrow.state === "Shipped") lines.push("", `<b>Confirm by</b>  ${confirm}`);
  return lines.join("\n");
}

export function formatNotification(event) {
  const title = {
    funded: "Payment secured",
    shipped: "Deal shipped",
    disputed: "Dispute opened",
    released: "Deal released",
    refunded: "Deal refunded",
    deadline: "Deadline close",
  }[event.type] ?? "Deal updated";
  const body = {
    funded: "Money is locked until delivery is confirmed.",
    shipped: "Check the evidence. Then confirm or dispute in Caparra.",
    disputed: "Evidence is reviewed. A named human decides.",
    released: "Seller has been paid. Settlement is final.",
    refunded: "Buyer has been refunded. Settlement is final.",
    deadline: "Open the proof to see the exact terms.",
  }[event.type] ?? `Status is now ${esc(event.state ?? "updated")}.`;
  return {
    text: [`<b>${title}</b>`, "", `<b>Deal ${event.escrowId}</b>`, body].join("\n"),
    parseMode: "HTML",
    replyMarkup: dealKeys(event.escrowId, { watching: true }),
    note: "Notifications carry no private evidence or credentials.",
  };
}

/** Commands shown in Telegram's command menu. Short and plain. */
export const BOT_COMMANDS = [
  { command: "start", description: "Home" },
  { command: "recent", description: "Latest deals" },
  { command: "status", description: "Deal status, example /status 6" },
  { command: "verify", description: "Proof, example /verify 6" },
  { command: "watch", description: "Alerts, example /watch 6" },
  { command: "unwatch", description: "Stop alerts, example /unwatch 6" },
  { command: "stats", description: "Live outcomes" },
  { command: "create", description: "Draft a deal, example /create Laptop 500" },
  { command: "dispute", description: "Draft a dispute" },
  { command: "app", description: "Open Caparra" },
  { command: "help", description: "All commands" },
];

function friendlyError(err) {
  const message = String(err?.message ?? "");
  if (/does not verify|unauthorised/i.test(message))
    return ["<b>That code did not verify</b>", "", "Get a fresh code in Caparra.", "Then send it again."].join("\n");
  if (/may not exist|not found|no escrow/i.test(message))
    return ["<b>Deal not found</b>", "", "Check the number, then try again.", "", "Example  <code>/verify 6</code>"].join("\n");
  if (/whole number|escrow id|invalid/i.test(message))
    return ["<b>Check the deal number</b>", "", "Use a whole number.", "", "Example  <code>/status 6</code>"].join("\n");
  return [
    "<b>Something went wrong</b>",
    "",
    "I could not read that just now.",
    "Wait a moment, then try again.",
  ].join("\n");
}

export class TelegramBot {
  constructor({ core, bindings = null, webhookSecret = null, watchtower = null } = {}) {
    this.core = core;
    this.watchtower = watchtower;
    /** escrowId -> Set of chat ids subscribed to it. */
    this.subscribers = new Map();
    this.bindings = bindings;
    this.webhookSecret = webhookSecret;
    this.seenUpdates = new Set();
    this.stateChanged = false;
  }

  isWatching(chatId, escrowId) {
    return this.subscribers.get(Number(escrowId))?.has(chatId) ?? false;
  }

  /** Turn Watchtower alerts into messages for subscribed chats. */
  alertsToMessages(alerts) {
    const out = [];
    for (const a of alerts) {
      if (a.type === "read-failure") continue;
      for (const chatId of this.subscribers.get(a.escrowId) ?? []) {
        if (a.type === "deadline") {
          const when = fmtDate(String(a.detail ?? "").match(/\d{4}-\d{2}-\d{2}T[\d:.]+Z/)?.[0]);
          out.push({
            chatId,
            text: [
              "<b>Deadline close</b>", "",
              `<b>Deal ${a.escrowId}</b>`,
              when ? `Due ${when}.` : "A deadline lands inside 24 hours.",
              "", "Open the proof to act in time.",
            ].join("\n"),
            parseMode: "HTML",
            replyMarkup: dealKeys(a.escrowId, { watching: true }),
          });
        } else if (a.message) {
          out.push({ chatId, text: a.message, parseMode: "HTML", replyMarkup: dealKeys(a.escrowId, { watching: true }) });
        } else {
          const note = formatNotification({ type: a.type, escrowId: a.escrowId, state: a.state });
          out.push({ chatId, text: note.text, parseMode: "HTML", replyMarkup: note.replyMarkup });
        }
      }
    }
    return out;
  }

  async handleWebhook({ headers = {}, update }) {
    const secret = headers["x-telegram-bot-api-secret-token"] ?? headers["X-Telegram-Bot-Api-Secret-Token"];
    if (this.webhookSecret && !verifyWebhookSecret(secret, this.webhookSecret))
      throw new CaparraError("unauthorised", "Webhook secret does not verify.");
    return this.handleUpdate(update);
  }

  async handleUpdate(update) {
    if (!update || typeof update.update_id !== "number")
      throw new CaparraError("invalid_argument", "Update carries no update_id.");
    if (this.seenUpdates.has(update.update_id))
      return { duplicate: true, replies: [] };
    this.seenUpdates.add(update.update_id);
    if (this.seenUpdates.size > 500) this.seenUpdates.delete(this.seenUpdates.values().next().value);
    this.stateChanged = false;

    const callback = update.callback_query;
    const message = callback?.message ?? update.message ?? update.edited_message;
    const chatId = message?.chat?.id;
    const fromId = callback?.from?.id ?? message?.from?.id;
    const editMessageId = callback ? message?.message_id : null;

    const reply = (text, replyMarkup = BACK_KEYS) => ({
      duplicate: false,
      stateChanged: this.stateChanged,
      ...(callback ? { callbackAnswer: { callbackQueryId: callback.id } } : {}),
      replies: [{ chatId, text, parseMode: "HTML", replyMarkup, ...(editMessageId ? { editMessageId } : {}) }],
    });

    try {
      if (callback) return reply(...(await this.handleCallback(String(callback.data ?? ""), chatId)));
      const text = String(message?.text ?? "").trim();
      if (!text.startsWith("/")) return reply(HOME_TEXT, HOME_KEYS);
      const [command, ...rest] = text.split(/\s+/);
      return reply(...(await this.handleCommand(command.split("@")[0], rest, chatId, fromId)));
    } catch (err) {
      return reply(friendlyError(err), keyboard([
        [btn("Try latest deals", "recent"), btn("Home", "home")],
        [openBtn()],
      ]));
    }
  }

  async handleCallback(data, chatId) {
    const [action, arg] = data.split(":");
    switch (action) {
      case "home": return [HOME_TEXT, HOME_KEYS];
      case "help": return [HELP_TEXT, BACK_KEYS];
      case "recent": return this.recentView();
      case "stats": return this.statsView();
      case "status": return this.statusView(arg, chatId);
      case "watch": return this.watchView(arg, chatId);
      case "unwatch": return this.unwatchView(arg, chatId);
      default:
        if (GUIDE[action]) return [GUIDE[action], BACK_KEYS];
        return [HOME_TEXT, HOME_KEYS];
    }
  }

  async handleCommand(command, rest, chatId, fromId) {
    switch (command) {
      case "/start": return [HOME_TEXT, HOME_KEYS];
      case "/help": return [HELP_TEXT, BACK_KEYS];
      case "/app":
        return [[
          "<b>Caparra</b>", "",
          "Open the app to create, fund and confirm deals.",
          "Your wallet signs. Telegram never holds keys.",
        ].join("\n"), keyboard([[openBtn()], [btn("Home", "home"), btn("Latest deals", "recent")]])];
      case "/recent": return this.recentView();
      case "/stats":
      case "/reputation": return this.statsView();
      case "/status":
        if (!rest[0]) return [GUIDE.verify_help.replace("Verify a deal", "Deal status").replace("/verify 6", "/status 6"), BACK_KEYS];
        return this.statusView(rest[0], chatId);
      case "/verify": {
        if (!rest[0]) return [GUIDE.verify_help, BACK_KEYS];
        const result = await this.core.verifyTransaction(rest[0]);
        const e = result.escrow;
        return [dealCard(e, `<b>Deal ${e.escrowId} verified</b>`), dealKeys(e.escrowId, { watching: this.isWatching(chatId, e.escrowId) })];
      }
      case "/watch":
        if (!rest[0]) return [GUIDE.watch_help, BACK_KEYS];
        return this.watchView(rest[0], chatId);
      case "/unwatch":
        if (!rest[0]) return [GUIDE.watch_help, BACK_KEYS];
        return this.unwatchView(rest[0], chatId);
      case "/create": {
        const amount = Number(rest[rest.length - 1]);
        const item = rest.slice(0, -1).join(" ");
        if (!item || !(amount > 0)) return [GUIDE.create_help, BACK_KEYS];
        const draft = this.core.prepareTransaction({ item, amount, confirm: true });
        return [[
          "<b>Draft ready</b>", "",
          `<b>Item</b>  ${esc(draft.draft.item)}`,
          `<b>Amount</b>  ${esc(draft.draft.amount)} ${esc(draft.draft.asset)}`,
          `<b>Ship window</b>  ${esc(draft.draft.shipDays)} days`,
          "",
          "No money has moved.",
          "Review the terms and sign in Caparra.",
        ].join("\n"), keyboard([
          [linkBtn("Review in Caparra", draft.createUrl)],
          [btn("Home", "home"), btn("Latest deals", "recent")],
        ])];
      }
      case "/dispute": {
        const reason = rest.slice(1).join(" ");
        if (!rest[0] || !reason) return [GUIDE.dispute_help, BACK_KEYS];
        const draft = this.core.prepareDispute({ escrowId: rest[0], reason, confirm: true });
        return [[
          "<b>Dispute draft ready</b>", "",
          `<b>Deal</b>  ${esc(draft.escrowId)}`,
          `<b>Reason</b>  ${esc(reason)}`,
          "",
          "Nothing has been raised.",
          "Only the buyer or seller can raise it by signing in Caparra.",
          "A named human decides. Software never does.",
        ].join("\n"), dealKeys(draft.escrowId, { watching: this.isWatching(chatId, draft.escrowId) })];
      }
      case "/link": {
        const argText = rest.join(" ");
        if (!this.bindings) return [[
          "<b>Linking is not open yet</b>", "",
          "Account linking opens with hosted accounts.",
          "Deals, proof and alerts work without it.",
        ].join("\n"), BACK_KEYS];
        if (!argText) return [[
          "<b>Link your account</b>", "",
          "Send the short code from Caparra.",
          "",
          "<code>/link CODE</code>",
          "",
          "Never send wallet keys or seed phrases.",
        ].join("\n"), BACK_KEYS];
        const bound = this.bindings.bind(fromId, argText);
        return [[
          "<b>Account linked</b>", "",
          `Caparra account  <code>${esc(bound.accountId)}</code>`,
          "",
          "Read and prepare access only.",
          "Telegram can never move your money.",
        ].join("\n"), BACK_KEYS];
      }
      default:
        return [[
          "<b>I do not know that command</b>", "",
          "Tap a button below.",
          "Or send <code>/help</code> for all commands.",
        ].join("\n"), HOME_KEYS];
    }
  }

  async recentView() {
    const r = await this.core.recent(5);
    if (!r.escrows.length)
      return [["<b>Latest deals</b>", "", "No deals yet.", "Create the first protected deal in Caparra."].join("\n"),
        keyboard([[openBtn()], [btn("Home", "home")]])];
    const blocks = r.escrows.map((e) =>
      `<b>Deal ${e.escrowId}</b>  ${esc(e.state)}\n${esc(e.amountDisplay)}`);
    const rows = r.escrows.map((e) => [btn(`Deal ${e.escrowId}`, `status:${e.escrowId}`), linkBtn("Proof", verifyLink(e.escrowId))]);
    rows.push([btn("Refresh", "recent"), btn("Home", "home")]);
    return [[
      "<b>Latest deals</b>",
      `${r.totalEscrows} deals in total. Newest first.`,
      "",
      blocks.join("\n\n"),
      "",
      "Tap a deal for status and alerts.",
    ].join("\n"), keyboard(rows)];
  }

  async statsView() {
    const rep = await this.core.reputation();
    const open = (rep.open ?? 0) + (rep.disputed ?? 0);
    const live = rep.scope === "live contract";
    return [[
      "<b>Live outcomes</b>",
      live ? "Read from real deal records." : "Saved proof records. Live read is unavailable.",
      "",
      `<b>Deals</b>  ${rep.escrows}`,
      `<b>Released</b>  ${rep.released}`,
      `<b>Settled by arbiter</b>  ${rep.resolved}`,
      `<b>Refunded</b>  ${rep.refunded}`,
      `<b>In progress</b>  ${open}`,
      "",
      "Real records only. No invented scores.",
    ].join("\n"), keyboard([
      [btn("Refresh", "stats"), btn("Latest deals", "recent")],
      [openBtn()],
    ])];
  }

  async statusView(id, chatId) {
    const escrow = await this.core.getTransaction(id);
    return [dealCard(escrow), dealKeys(escrow.escrowId, { watching: this.isWatching(chatId, escrow.escrowId) })];
  }

  async watchView(id, chatId) {
    const escrow = await this.core.getTransaction(id);
    const set = this.subscribers.get(escrow.escrowId) ?? new Set();
    const already = set.has(chatId);
    set.add(chatId);
    this.subscribers.set(escrow.escrowId, set);
    this.watchtower?.watch(escrow.escrowId);
    this.watchtower?.lastState.set(escrow.escrowId, escrow.state);
    this.stateChanged = true;
    return [[
      already ? "<b>Already watching</b>" : "<b>Watching this deal</b>",
      "",
      `<b>Deal ${escrow.escrowId}</b>  ${esc(escrow.state)}`,
      `<b>Amount</b>  ${esc(escrow.amountDisplay)}`,
      "",
      "I will message you when it changes.",
      "I will also warn you before a deadline.",
    ].join("\n"), dealKeys(escrow.escrowId, { watching: true })];
  }

  async unwatchView(id, chatId) {
    const num = Number(id);
    if (!Number.isInteger(num) || num < 0) throw new CaparraError("invalid_argument", "escrow id must be a whole number");
    const was = this.subscribers.get(num)?.delete(chatId) ?? false;
    this.stateChanged = true;
    return [[
      was ? "<b>Alerts stopped</b>" : "<b>Not watching that deal</b>",
      "",
      `<b>Deal ${num}</b>`,
      "",
      was ? "You will get no more alerts for it." : "Tap Watch deal anytime to start alerts.",
    ].join("\n"), dealKeys(num, { watching: false })];
  }
}
