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
import { CaparraError, issueToken, verifyToken, verifyLink, passportLink, createLink, disputeLink, actionLink, appLink, templateDetails, TEMPLATE_DETAILS, TEMPLATES, HOOK, PROOF_HOOK, WEB_BASE } from "./core.mjs";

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
const openBtn = (text = "Open Caparra", url = `${WEB_BASE}/#/telegram`) => ({ text, web_app: { url } });
const linkBtn = (text, url) => ({ text, url });
const keyboard = (rows) => ({ inline_keyboard: rows });

const HOME_KEYS = keyboard([
  [openBtn()],
  [btn("Latest deals", "recent"), btn("Verify proof", "verify_help")],
  [btn("Create a draft", "create_help"), btn("Full proof", "proof")],
  [btn("Watch alerts", "watch_help"), btn("All commands", "help")],
]);

const BACK_KEYS = keyboard([
  [btn("Home", "home"), btn("Latest deals", "recent")],
  [openBtn()],
]);

const MORE_KEYS = keyboard([
  [btn("Templates", "templates"), btn("Assets", "assets")],
  [btn("Demo", "demo"), btn("Developers", "developers")],
  [btn("How it works", "how"), btn("Security", "security")],
  [btn("Home", "home"), openBtn()],
]);

function shortAddress(value) {
  if (!value) return "Not named yet";
  const text = String(value);
  return text.length > 14 ? `${text.slice(0, 6)}...${text.slice(-6)}` : text;
}

function nextAction(escrow) {
  return {
    Created: ["Fund this deal", "fund"],
    Funded: ["Mark shipped", "ship"],
    Shipped: ["Confirm delivery", "confirm"],
    Disputed: ["Resolve dispute", "resolve"],
    Released: ["Claim guidance", "claim"],
    Resolved: ["Claim guidance", "claim"],
    Refunded: ["View settlement", "claim"],
    Cancelled: ["Create another deal", "fund"],
  }[escrow.state] ?? ["Open deal", "fund"];
}

function dealKeys(id, { watching = false, escrow = null } = {}) {
  const [actionLabel, action] = escrow ? nextAction(escrow) : ["Open deal actions", "fund"];
  return keyboard([
    [openBtn(actionLabel, actionLink(id, action)), linkBtn("Full proof", verifyLink(id))],
    [btn("Intelligence", `intelligence:${id}`), btn("Signal", `signal:${id}`)],
    [btn("Refresh", `status:${id}`), watching ? btn("Stop alerts", `unwatch:${id}`) : btn("Watch deal", `watch:${id}`)],
    [btn("All actions", `actions:${id}`), btn("Home", "home")],
  ]);
}

export const HOME_TEXT = [
  "<b>Caparra</b>",
  `<b>${HOOK}</b>`,
  "",
  PROOF_HOOK,
  "Money stays locked until delivery is confirmed.",
  "",
  "<b>Start here</b>",
  "Tap a button below.",
  "Or send <code>/recent</code> to see live deals.",
  "",
  "<i>Testnet. Drafts move no money. Humans sign.</i>",
].join("\n");

export const HELP_TEXT = [
  "<b>Caparra commands</b>",
  `<i>${HOOK}</i>`,
  "",
  "<b>Deals and proof</b>",
  "<code>/recent</code>  Latest deals",
  "<code>/status 6</code>  Deal status",
  "<code>/verify 6</code>  Proof and timeline",
  "<code>/proof</code>  Full proof set",
  "<code>/disputes</code>  Open and settled disputes",
  "",
  "<b>Prepare</b>",
  "<code>/create Laptop 500</code>",
  "<code>/create freelance Logo 250</code>",
  "<code>/dispute 6 Item arrived damaged</code>",
  "<code>/evidence Tracking received</code>",
  "",
  "<b>Deal actions in Caparra</b>",
  "<code>/fund 6</code>  <code>/ship 6</code>  <code>/confirm 6</code>",
  "<code>/claim 6</code>  <code>/resolve 6</code>",
  "",
  "<b>Alerts</b>",
  "<code>/watch 6</code>  <code>/watching</code>  <code>/unwatch 6</code>",
  "",
  "<b>Explore</b>",
  "<code>/templates</code>  <code>/assets</code>  <code>/demo</code>",
  "<code>/stats</code>  <code>/reputation</code>  <code>/analytics</code>",
  "<code>/developers</code>  <code>/how</code>  <code>/security</code>",
  "",
  "Telegram reads and prepares.",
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
  evidence_help: [
    "<b>Evidence fingerprint</b>", "",
    "Send short evidence words.",
    "", "<code>/evidence Tracking received</code>", "",
    "I return a fingerprint only.",
    "Private files stay off chain and outside Telegram.",
    "A match proves the words match the record.",
    "It does not prove the claim was true.",
  ].join("\n"),
  reputation_help: [
    "<b>Reputation</b>", "",
    "Send a Stellar address for address records.",
    "", "<code>/reputation G...</code>", "",
    "Or send <code>/reputation</code> for live outcomes.",
    "Real records only. No invented trust score.",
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

function dealCard(escrow, heading = null, result = null) {
  const fee = Number.isFinite(escrow.feeBps) ? `${escrow.feeBps / 100}%` : "Shown in Caparra";
  const lines = [
    heading ?? `<b>Deal ${escrow.escrowId}</b>`,
    "",
    `<b>Status</b>  ${esc(escrow.state)}`,
    `<b>Amount</b>  ${esc(escrow.amountDisplay)}`,
    `<b>Fee</b>  ${esc(fee)}${escrow.feeBps !== 100 ? "  Check this term" : ""}`,
    `<b>Asset</b>  ${esc(escrow.asset ?? "Unnamed asset. Check carefully")}`,
  ];
  const plain = STATE_LINE[escrow.state];
  if (plain) lines.push("", plain);
  lines.push("", "<b>Parties</b>",
    `Buyer  <code>${esc(shortAddress(escrow.buyer))}</code>`,
    `Seller  <code>${esc(shortAddress(escrow.seller))}</code>`,
    `Arbiter  <code>${esc(shortAddress(escrow.arbiter))}</code>`);
  const dates = [
    ["Ship by", escrow.shipDeadline, ["Created", "Funded"]],
    ["Confirm by", escrow.confirmDeadline, ["Shipped"]],
    ["Arbiter by", escrow.disputeDeadline, ["Disputed"]],
  ];
  const shownDates = dates.filter(([, value, states]) => value && states.includes(escrow.state));
  if (shownDates.length) {
    lines.push("", "<b>Deadlines</b>");
    for (const [label, value] of shownDates) lines.push(`${label}  ${fmtDate(value)}`);
  }
  if (result?.timeline?.length) {
    lines.push("", "<b>Proof timeline</b>");
    for (const step of result.timeline) lines.push(`${esc(step.label)}\n${esc(step.detail)}`);
  }
  if (escrow.escrowId >= 0 && escrow.escrowId <= 7)
    lines.push("", "Saved proof set. 8 proof escrows. 48 proof transactions.");
  lines.push("", `<i>${PROOF_HOOK}</i>`);
  return lines.join("\n");
}

export function formatNotification(event) {
  const title = {
    funded: "Payment secured",
    shipped: "Deal shipped",
    disputed: "Dispute opened",
    released: "Deal released",
    resolved: "Dispute settled",
    refunded: "Deal refunded",
    cancelled: "Deal cancelled",
    deadline: "Deadline close",
  }[event.type] ?? "Deal updated";
  const body = {
    funded: "Money is locked until delivery is confirmed.",
    shipped: "Check the evidence. Then confirm or dispute in Caparra.",
    disputed: "Evidence is reviewed. A named human decides.",
    released: "Seller has been paid. Settlement is final.",
    resolved: "A named human arbiter settled the dispute.",
    refunded: "Buyer has been refunded. Settlement is final.",
    cancelled: "This deal was cancelled before settlement.",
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
  { command: "start", description: "Home and proof hook" },
  { command: "recent", description: "Latest live deals" },
  { command: "status", description: "Deal status, example /status 6" },
  { command: "verify", description: "Proof timeline, example /verify 6" },
  { command: "proof", description: "Full proof set" },
  { command: "disputes", description: "Dispute list" },
  { command: "create", description: "Draft a deal, example /create Laptop 500" },
  { command: "templates", description: "Deal templates and milestones" },
  { command: "assets", description: "Supported assets and fees" },
  { command: "fund", description: "Open funding in Caparra" },
  { command: "ship", description: "Open shipping in Caparra" },
  { command: "confirm", description: "Open confirmation in Caparra" },
  { command: "claim", description: "Claim guidance in Caparra" },
  { command: "resolve", description: "Arbiter view in Caparra" },
  { command: "dispute", description: "Draft a dispute" },
  { command: "evidence", description: "Evidence fingerprint" },
  { command: "intelligence", description: "Evidence review summary" },
  { command: "signal", description: "Explainable deal checks" },
  { command: "watch", description: "Alerts, example /watch 6" },
  { command: "watching", description: "Your watched deals" },
  { command: "unwatch", description: "Stop alerts, example /unwatch 6" },
  { command: "stats", description: "Live outcomes" },
  { command: "reputation", description: "Real outcome records" },
  { command: "analytics", description: "Outcome analytics" },
  { command: "demo", description: "Scenarios and demo store" },
  { command: "developers", description: "Connect, CLI and MCP" },
  { command: "how", description: "How Caparra works" },
  { command: "security", description: "Safety and honest bounds" },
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
    this.rate = new Map();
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

    const now = Date.now();
    const recentHits = (this.rate.get(chatId) ?? []).filter((t) => now - t < 60000);
    recentHits.push(now);
    this.rate.set(chatId, recentHits);
    const reply = (text, replyMarkup = BACK_KEYS) => ({
      duplicate: false,
      stateChanged: this.stateChanged,
      ...(callback ? { callbackAnswer: { callbackQueryId: callback.id } } : {}),
      replies: [{ chatId, text, parseMode: "HTML", replyMarkup, ...(editMessageId ? { editMessageId } : {}) }],
    });

    try {
      if (recentHits.length > 30) return reply([
        "<b>Slow down a moment</b>", "",
        "Too many requests in one minute.",
        "Wait, then tap again.",
      ].join("\n"), BACK_KEYS);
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
      case "proof": return this.proofView();
      case "disputes": return this.disputesView();
      case "templates": return this.templatesView();
      case "template": return this.templateView(arg);
      case "assets": return this.assetsView();
      case "demo": return this.demoView();
      case "developers": return this.developersView();
      case "how": return this.howView();
      case "security": return this.securityView();
      case "watching": return this.watchingView(chatId);
      case "stopall": return this.stopAllView(chatId);
      case "status": return this.statusView(arg, chatId);
      case "verify": return this.verifyView(arg, chatId);
      case "intelligence": return this.intelligenceView(arg, chatId);
      case "signal": return this.signalView(arg, chatId);
      case "actions": return this.actionsView(arg, chatId);
      case "action": {
        const [id, action] = String(arg ?? "").split("-");
        return this.actionView(id, action, chatId);
      }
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
      case "/proof": return this.proofView();
      case "/disputes": return this.disputesView();
      case "/templates": return rest[0] ? this.templateView(rest[0]) : this.templatesView();
      case "/assets": return this.assetsView();
      case "/demo": return this.demoView();
      case "/store": return this.demoView();
      case "/developers":
      case "/connect":
      case "/cli":
      case "/mcp": return this.developersView();
      case "/how": return this.howView();
      case "/security": return this.securityView();
      case "/watching": return this.watchingView(chatId);
      case "/count": {
        const r = await this.core.escrowCount();
        return [[
          "<b>Live deal count</b>", "",
          `<b>${r.escrowCount}</b> deals created on testnet.`,
          "Saved proof set is separate. 8 proof escrows. 48 proof transactions.",
        ].join("\n"), BACK_KEYS];
      }
      case "/intelligence":
        if (!rest[0]) return [GUIDE.verify_help.replace("Verify a deal", "Intelligence").replace("/verify 6", "/intelligence 6"), BACK_KEYS];
        return this.intelligenceView(rest[0], chatId);
      case "/signal":
        if (!rest[0]) return [GUIDE.verify_help.replace("Verify a deal", "Signal checks").replace("/verify 6", "/signal 6"), BACK_KEYS];
        return this.signalView(rest[0], chatId);
      case "/evidence": return this.evidenceView(rest);
      case "/analytics": return this.analyticsView(rest[0]);
      case "/fund": case "/ship": case "/confirm": case "/claim":
      case "/cancel": case "/refund": case "/resolve": {
        if (!rest[0]) return [GUIDE.verify_help.replace("Verify a deal", "Open a deal action").replace("/verify 6", `${command} 6`), BACK_KEYS];
        return this.actionView(rest[0], command.slice(1), chatId);
      }
      case "/stats": return this.statsView();
      case "/reputation": return rest[0] ? this.reputationView(rest[0]) : this.statsView();
      case "/status":
        if (!rest[0]) return [GUIDE.verify_help.replace("Verify a deal", "Deal status").replace("/verify 6", "/status 6"), BACK_KEYS];
        return this.statusView(rest[0], chatId);
      case "/verify": {
        if (!rest[0]) return [GUIDE.verify_help, BACK_KEYS];
        return this.verifyView(rest[0], chatId);
      }
      case "/watch":
        if (!rest[0]) return [GUIDE.watch_help, BACK_KEYS];
        return this.watchView(rest[0], chatId);
      case "/unwatch":
        if (!rest[0]) return [GUIDE.watch_help, BACK_KEYS];
        return this.unwatchView(rest[0], chatId);
      case "/create": {
        let template = "social-commerce";
        let words = [...rest];
        if (TEMPLATES.includes(words[0])) template = words.shift();
        const amount = Number(words[words.length - 1]);
        const item = words.slice(0, -1).join(" ");
        if (!item || !(amount > 0)) return [GUIDE.create_help, BACK_KEYS];
        const draft = this.core.prepareTransaction({ template, item, amount, confirm: true });
        const detail = draft.template;
        return [[
          "<b>Draft ready</b>", "",
          `<b>Item</b>  ${esc(draft.draft.item)}`,
          `<b>Amount</b>  ${esc(draft.draft.amount)} ${esc(draft.draft.asset)}`,
          `<b>Template</b>  ${esc(detail.name)}`,
          `<b>Ship window</b>  ${esc(draft.draft.shipDays)} days`,
          `<b>Confirm window</b>  ${esc(draft.draft.confirmDays)} days`,
          "",
          "<b>Milestones</b>",
          ...detail.milestones.map((m) => `• ${esc(m)}`),
          "",
          "<b>Evidence to keep</b>",
          ...detail.evidence.map((m) => `• ${esc(m)}`),
          "",
          "Terms travel into Caparra with the button.",
          "No money has moved. You review and sign there.",
        ].join("\n"), keyboard([
          [openBtn("Review exact draft", draft.createUrl)],
          [btn("Templates", "templates"), btn("Home", "home")],
        ])];
      }
      case "/dispute": {
        const categoryMap = { delivery: "Item never arrived", quality: "Item does not match the description", damaged: "Item arrived damaged", confirm: "Buyer will not confirm delivery", amount: "Wrong amount or asset", other: "Something else" };
        let words = [...rest];
        let category = "Item never arrived";
        const categoryKey = String(words[1] ?? "").toLowerCase();
        if (categoryMap[categoryKey]) category = categoryMap[words.splice(1, 1)[0].toLowerCase()];
        const reason = words.slice(1).join(" ");
        if (!words[0] || !reason) return [GUIDE.dispute_help, BACK_KEYS];
        const draft = this.core.prepareDispute({ escrowId: words[0], reason, category, confirm: true });
        return [[
          "<b>Dispute draft ready</b>", "",
          `<b>Deal</b>  ${esc(draft.escrowId)}`,
          `<b>Category</b>  ${esc(category)}`,
          `<b>Reason</b>  ${esc(reason)}`,
          "",
          "Reason and category travel into Caparra.",
          "Nothing has been raised in Telegram.",
          "Only the buyer or seller can raise it by signing.",
          "AI organises evidence. A named human decides.",
        ].join("\n"), keyboard([
          [openBtn("Review dispute draft", draft.disputeUrl)],
          [btn("Intelligence", `intelligence:${draft.escrowId}`), linkBtn("Full proof", draft.verifyUrl)],
          [btn("Home", "home"), btn("Latest deals", "recent")],
        ])];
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


  async verifyView(id, chatId) {
    const result = await this.core.verifyTransaction(id);
    const e = result.escrow;
    return [dealCard(e, `<b>Deal ${e.escrowId} live state verified</b>`, result),
      keyboard([
        [linkBtn("Full proof timeline", verifyLink(e.escrowId)), linkBtn("Deal Passport", passportLink(e.escrowId))],
        [linkBtn("Contract explorer", result.explorer), btn("Intelligence", `intelligence:${e.escrowId}`)],
        [btn("Signal checks", `signal:${e.escrowId}`), this.isWatching(chatId, e.escrowId) ? btn("Stop alerts", `unwatch:${e.escrowId}`) : btn("Watch deal", `watch:${e.escrowId}`)],
        [btn("All actions", `actions:${e.escrowId}`), btn("Home", "home")],
      ])];
  }

  async proofView() {
    const rows = [[btn("Verify escrow 6", "verify:6"), linkBtn("Full proof page", appLink("proof"))],
      [linkBtn("Verify escrow 7", verifyLink(7)), btn("Demo scenarios", "demo")],
      [btn("Home", "home"), openBtn()]];
    return [[
      "<b>Proof, not promises</b>", "",
      `<b>${PROOF_HOOK}</b>`, "",
      "<b>8</b> proof escrows",
      "<b>48</b> proof transactions",
      "<b>6</b> released. <b>1</b> resolved. <b>1</b> refunded.", "",
      "Escrow 6 proves a seller with no wallet can claim.",
      "Escrow 7 proves Circle testnet USDC settlement.",
      "Live deal count can grow beyond the saved proof set.",
    ].join("\n"), keyboard(rows)];
  }

  async disputesView() {
    const r = await this.core.listDisputes();
    if (!r.disputes.length) return [[
      "<b>Disputes</b>", "", "No disputed or resolved deals in the scan.",
      `Scanned ${r.scanned} of ${r.totalEscrows} live deals.`, "",
      "AI organises evidence. A named human decides.",
    ].join("\n"), BACK_KEYS];
    const blocks = r.disputes.slice(0, 8).map((d) =>
      `<b>Deal ${d.escrowId}</b>  ${esc(d.state)}${d.disputeDeadline ? `\nArbiter by ${fmtDate(d.disputeDeadline)}` : ""}`);
    const rows = r.disputes.slice(0, 8).map((d) => [btn(`Deal ${d.escrowId}`, `status:${d.escrowId}`), btn("Intelligence", `intelligence:${d.escrowId}`)]);
    rows.push([openBtn("Dispute centre", appLink("disputes")), btn("Home", "home")]);
    return [[
      "<b>Disputes</b>", `Scanned ${r.scanned} of ${r.totalEscrows} live deals.`, "",
      blocks.join("\n\n"), "",
      "A named arbiter can only split the held amount.",
      "Software never decides a dispute.",
    ].join("\n"), keyboard(rows)];
  }

  templatesView() {
    const rows = TEMPLATE_DETAILS.map((t) => [btn(t.name, `template:${t.id}`)]);
    rows.push([btn("Home", "home"), openBtn("Create in Caparra", appLink("create"))]);
    return [[
      "<b>Deal templates</b>", "",
      "Seven ways to shape terms, milestones and evidence.",
      "Milestones guide evidence. Settlement follows the contract.",
      "Partial milestone payout is planned, not live.", "",
      "Tap a template to see its checkpoints.",
    ].join("\n"), keyboard(rows)];
  }

  templateView(id) {
    const t = templateDetails(id);
    return [[
      `<b>${esc(t.name)}</b>`, esc(t.audience), "", esc(t.summary), "",
      `<b>Ship window</b>  ${t.shipDays} days`,
      `<b>Confirm window</b>  ${t.confirmDays} days`, "",
      "<b>Milestones</b>", ...t.milestones.map((m) => `• ${esc(m)}`), "",
      "<b>Evidence to keep</b>", ...t.evidence.map((m) => `• ${esc(m)}`), "",
      esc(t.disputeNote), "",
      `Draft example  <code>/create ${t.id} Laptop 500</code>`,
    ].join("\n"), keyboard([
      [openBtn("Start with template", createLink({ template: t.id, shipDays: t.shipDays, confirmDays: t.confirmDays }))],
      [btn("All templates", "templates"), btn("Home", "home")],
    ])];
  }

  assetsView() {
    const r = this.core.supportedAssets();
    const lines = r.assets.map((a) => `<b>${esc(a.code)}</b>  ${esc(a.status)}\n${esc(a.note ?? "Tested on Stellar testnet.")}`);
    return [[
      "<b>Assets and fees</b>", "",
      lines.join("\n\n"), "",
      "<b>Standard fee</b>  1% when a deal completes",
      "<b>Dispute window</b>  30 days",
      "<b>Silent arbiter</b>  Half and half split, no fee",
      "<b>Admin powers</b>  None", "",
      "Web creation pins XLM today.",
      "Any asset funding is proven in the contract path, with asset warnings before signing.",
    ].join("\n"), keyboard([
      [openBtn("Asset guide", appLink("assets")), btn("Templates", "templates")],
      [btn("Home", "home"), openBtn()],
    ])];
  }

  demoView() {
    return [[
      "<b>See Caparra prove it</b>", "",
      "<b>Emma and Mason</b>",
      "One $500 laptop deal completes.",
      "One disputed deal shows evidence conflicts.", "",
      "<b>Demo Store</b>",
      "A labelled store flow using escrow 6 proof.", "",
      "Demo data is labelled. Live proof stays separate.",
    ].join("\n"), keyboard([
      [openBtn("Run both scenarios", `${WEB_BASE}/#/?demo=scenarios&source=telegram`), openBtn("Demo Store", appLink("store-demo"))],
      [btn("Verify escrow 6", "verify:6"), btn("Full proof", "proof")],
      [btn("Home", "home"), openBtn()],
    ])];
  }

  developersView() {
    return [[
      "<b>Build with Caparra</b>", "",
      "<b>Connect</b>  Typed intents and unsigned transactions",
      "<b>CLI</b>  Read, verify, draft and inspect",
      "<b>MCP</b>  Bounded tools for AI agents",
      "<b>Watchtower</b>  State and deadline alerts", "",
      "Agents read and prepare. Humans sign.",
      "No agent can release, refund, resolve or sign.",
      "Hosted API, auth, webhooks and API keys are planned.", "",
      "SEP 1 discovery file is live in Caparra.",
    ].join("\n"), keyboard([
      [openBtn("Developer Hub", appLink("dev")), openBtn("Agent Centre", appLink("agents"))],
      [linkBtn("SEP 1 file", `${WEB_BASE}/.well-known/stellar.toml`), btn("Security", "security")],
      [btn("Home", "home"), openBtn()],
    ])];
  }

  howView() {
    return [[
      "<b>How Caparra works</b>", "",
      `<b>${HOOK}</b>`, "",
      "<b>1. Agree terms</b>",
      "Item, amount, windows, evidence and arbiter.", "",
      "<b>2. Fund one link</b>",
      "Money locks in the contract before shipping.", "",
      "<b>3. Ship and prove</b>",
      "Evidence joins the Proof of Commerce timeline.", "",
      "<b>4. Confirm or dispute</b>",
      "Buyer confirms, or a named human arbiter decides.", "",
      "<b>5. Reputation travels</b>",
      "Real outcomes stay readable. No invented score.",
    ].join("\n"), keyboard([
      [openBtn("Create a deal", appLink("create")), btn("Full proof", "proof")],
      [btn("Templates", "templates"), btn("Home", "home")],
    ])];
  }

  securityView() {
    return [[
      "<b>Safety and honest bounds</b>", "",
      "Testnet only. Not independently audited.",
      "Telegram never holds wallet keys.",
      "Drafts move no money. Humans sign in Caparra.",
      "AI organises evidence. It never decides funds.", "",
      "Demo seller and arbiter keys can sit on the creating device.",
      "Arbiter independence is not proven in the demo.",
      "A claim link can be bearer risk until secured.",
      "Users and willingness to pay are not yet proven.", "",
      "Never send wallet keys or seed phrases here.",
    ].join("\n"), keyboard([
      [openBtn("Security centre", appLink("security")), btn("How it works", "how")],
      [btn("Home", "home"), openBtn()],
    ])];
  }

  async intelligenceView(id, chatId) {
    const result = await this.core.verifyTransaction(id);
    const intel = result.intelligence;
    return [[
      `<b>Deal ${result.escrow.escrowId} intelligence</b>`, "",
      `<b>State</b>  ${esc(intel.state)}`, "",
      "<b>Timeline</b>", ...intel.timeline.map((t) => `• ${esc(t.label)}  ${esc(t.detail)}`), "",
      "<b>Missing evidence</b>",
      ...(intel.missing.length ? intel.missing.map((m) => `• ${esc(m)}`) : ["• Nothing missing from chain state alone."]), "",
      "<b>Conflicts</b>",
      ...(intel.conflicts.length ? intel.conflicts.map((m) => `• ${esc(m)}`) : ["• No fee conflict found."]), "",
      esc(intel.summary),
    ].join("\n"), dealKeys(result.escrow.escrowId, { watching: this.isWatching(chatId, result.escrow.escrowId), escrow: result.escrow })];
  }

  async signalView(id, chatId) {
    const result = await this.core.verifyTransaction(id);
    const signal = result.signal;
    return [[
      `<b>Deal ${result.escrow.escrowId} Signal</b>`, "",
      ...signal.checks.flatMap((c) => [`<b>${esc(c.label)}</b>`, esc(c.detail), `<i>Source  ${esc(c.source)}</i>`, ""]),
      esc(signal.note),
    ].join("\n"), dealKeys(result.escrow.escrowId, { watching: this.isWatching(chatId, result.escrow.escrowId), escrow: result.escrow })];
  }

  async actionsView(id, chatId) {
    const escrow = await this.core.getTransaction(id);
    const actions = [
      ["Fund", "fund"], ["Ship", "ship"], ["Confirm", "confirm"], ["Claim", "claim"],
      ["Cancel", "cancel"], ["Refund", "refund"], ["Dispute", "dispute"], ["Resolve", "resolve"],
    ];
    const rows = [];
    for (let i = 0; i < actions.length; i += 2)
      rows.push(actions.slice(i, i + 2).map(([label, action]) => btn(label, `action:${escrow.escrowId}-${action}`)));
    rows.push([linkBtn("Full proof", verifyLink(escrow.escrowId)), btn("Home", "home")]);
    return [[
      `<b>Deal ${escrow.escrowId} actions</b>`, "",
      `<b>Status</b>  ${esc(escrow.state)}`,
      `<b>Amount</b>  ${esc(escrow.amountDisplay)}`, "",
      "Choose the exact step.",
      "Caparra opens that deal and action.",
      action === "fund" || action === "confirm" ? "Freighter or SEP 7 signs that wallet step there." : "The named human signs that step in Caparra.",
      "Telegram never signs or moves money.",
    ].join("\n"), keyboard(rows)];
  }

  async actionView(id, action, chatId) {
    const escrow = await this.core.getTransaction(id);
    const labels = { fund: "Fund this deal", ship: "Mark shipped", confirm: "Confirm delivery", claim: "Claim guidance", cancel: "Cancel unfunded deal", refund: "Expiry refund", resolve: "Resolve as arbiter", dispute: "Raise dispute", evidence: "Add evidence", intelligence: "Review evidence" };
    if (!labels[action]) throw new CaparraError("invalid_argument", "Unknown deal action.");
    const guidance = {
      fund: "Buyer reviews exact terms, then signs funding.",
      ship: "Seller records shipment and evidence, then signs.",
      confirm: "Buyer confirms delivery, then signs release.",
      claim: "Seller secures the payout account and checks the balance. Guard the claim link until secured.",
      cancel: "Only an unfunded deal can be cancelled by its creator.",
      refund: "Expired funded deals follow the contract refund path.",
      resolve: "Only the named arbiter can split held money inside the deadline.",
      dispute: "Only buyer or seller can raise the dispute by signing.",
      evidence: "Evidence files stay off chain. Fingerprints travel with the deal.",
      intelligence: "Review timeline, gaps and conflicts. A human decides.",
    }[action];
    return [[
      `<b>${labels[action]}</b>`, "",
      `<b>Deal ${escrow.escrowId}</b>  ${esc(escrow.state)}`,
      `<b>Amount</b>  ${esc(escrow.amountDisplay)}`, "",
      guidance, "",
      "Open the exact step in Caparra.",
      action === "fund" || action === "confirm" ? "Freighter or SEP 7 signs on testnet." : "The named human signs in Caparra.",
      "Telegram holds no key and moves no money.",
    ].join("\n"), keyboard([
      [openBtn(labels[action], actionLink(escrow.escrowId, action))],
      [linkBtn("Full proof", verifyLink(escrow.escrowId)), btn("All actions", `actions:${escrow.escrowId}`)],
      [btn("Home", "home"), btn("Latest deals", "recent")],
    ])];
  }

  evidenceView(rest) {
    const raw = rest.join(" ").trim();
    if (!raw) return [GUIDE.evidence_help, BACK_KEYS];
    const [textPart, hashPart] = raw.split("|").map((x) => x.trim());
    const result = this.core.verifyEvidence({ evidenceText: textPart, expectedHash: hashPart });
    return [[
      "<b>Evidence fingerprint</b>", "",
      `<code>${esc(result.sha256)}</code>`, "",
      result.matches === null ? "Save this fingerprint with the deal evidence." : result.matches ? "<b>Match.</b> Words equal the recorded commitment." : "<b>No match.</b> Words differ from the recorded commitment.", "",
      esc(result.meaning), "",
      "Private files were not uploaded.",
    ].join("\n"), keyboard([
      [openBtn("Evidence checker", verifyLink(6)), btn("Full proof", "proof")],
      [btn("Home", "home"), openBtn()],
    ])];
  }

  async reputationView(address) {
    const r = await this.core.reputation(address);
    return [[
      "<b>Address reputation</b>", "",
      `<code>${esc(shortAddress(r.address))}</code>`, "",
      `<b>As seller</b>  ${r.asSeller}`,
      `<b>As buyer</b>  ${r.asBuyer}`,
      `<b>As arbiter</b>  ${r.asArbiter}`, "",
      `<b>Released</b>  ${r.released}`,
      `<b>Resolved</b>  ${r.resolved}`,
      `<b>Refunded</b>  ${r.refunded}`,
      `<b>Disputed</b>  ${r.disputed}`,
      `<b>Open</b>  ${r.open}`, "",
      `Scanned ${r.scanned} of ${r.totalEscrows} live deals.`,
      esc(r.note),
    ].join("\n"), BACK_KEYS];
  }

  async analyticsView(address) {
    const r = await this.core.merchantAnalytics(address);
    const title = address ? "Address analytics" : "Live analytics";
    return [[
      `<b>${title}</b>`, "",
      `<b>Deals</b>  ${r.escrows ?? r.scanned ?? 0}`,
      `<b>Released</b>  ${r.released}`,
      `<b>Resolved</b>  ${r.resolved}`,
      `<b>Refunded</b>  ${r.refunded}`,
      `<b>Disputed</b>  ${r.disputed}`, "",
      esc(r.analyticsNote),
      "Saved proof set stays separate. 48 proof transactions.",
    ].join("\n"), keyboard([
      [btn("Live stats", "stats"), btn("Full proof", "proof")],
      [btn("Home", "home"), openBtn()],
    ])];
  }

  watchingView(chatId) {
    const ids = [...this.subscribers.entries()].filter(([, chats]) => chats.has(chatId)).map(([id]) => id).sort((a, b) => a - b);
    if (!ids.length) return [[
      "<b>Your alerts</b>", "", "You are not watching any deal yet.", "",
      "Send <code>/watch 6</code> to start.",
    ].join("\n"), BACK_KEYS];
    const rows = ids.slice(0, 10).map((id) => [btn(`Deal ${id}`, `status:${id}`), btn("Stop", `unwatch:${id}`)]);
    rows.push([btn("Stop all alerts", "stopall"), btn("Home", "home")]);
    return [[
      "<b>Your alerts</b>", "",
      `Watching ${ids.length} ${ids.length === 1 ? "deal" : "deals"}.`,
      "State changes and deadline warnings arrive here.",
    ].join("\n"), keyboard(rows)];
  }

  stopAllView(chatId) {
    let stopped = 0;
    for (const chats of this.subscribers.values()) if (chats.delete(chatId)) stopped++;
    this.stateChanged = true;
    return [[
      "<b>All alerts stopped</b>", "",
      `Stopped ${stopped} ${stopped === 1 ? "watch" : "watches"}.`,
      "Watch any deal again with <code>/watch 6</code>.",
    ].join("\n"), BACK_KEYS];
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
      `${r.totalEscrows} live deals in total. Newest first.`,
      "",
      blocks.join("\n\n"),
      "",
      "Saved proof set is separate. 8 proof escrows. 48 proof transactions.",
      "",
      "Tap a deal for status, actions and alerts.",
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
      `<b>Proof transactions</b>  ${rep.proofTransactions ?? 48}`,
      "",
      live ? `Read ${rep.read ?? rep.escrows} live records. Scan cap is 500.` : "Saved proof records are labelled.",
      "Real records only. No invented scores.",
    ].join("\n"), keyboard([
      [btn("Refresh", "stats"), btn("Latest deals", "recent")],
      [openBtn()],
    ])];
  }

  async statusView(id, chatId) {
    const escrow = await this.core.getTransaction(id);
    return [dealCard(escrow), dealKeys(escrow.escrowId, { watching: this.isWatching(chatId, escrow.escrowId), escrow })];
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
    ].join("\n"), dealKeys(escrow.escrowId, { watching: true, escrow })];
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

export const BOT_NAME = "Caparra";
export const BOT_DESCRIPTION = [
  HOOK,
  "",
  PROOF_HOOK,
  "",
  "Check live deals, verify proof, watch alerts and prepare drafts.",
  "Open Caparra to fund, ship, confirm and claim by signing.",
  "",
  "Testnet. Never send wallet keys or seed phrases.",
].join("\n");
export const BOT_ABOUT = "Nobody goes first. Everything is proven. Escrow and proof on Stellar.";
export function profileCalls() {
  return [
    ["setMyName", { name: BOT_NAME }],
    ["setMyDescription", { description: BOT_DESCRIPTION }],
    ["setMyShortDescription", { short_description: BOT_ABOUT }],
    ["setMyCommands", { commands: BOT_COMMANDS }],
    ["setChatMenuButton", { menu_button: { type: "web_app", text: "Open Caparra", web_app: { url: `${WEB_BASE}/#/telegram` } } }],
  ];
}
