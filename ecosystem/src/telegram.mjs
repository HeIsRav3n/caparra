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

export function formatNotification(event) {
  const lines = {
    funded: `Payment secured for escrow ${event.escrowId}. Funds are held by the contract until delivery is confirmed.`,
    shipped: `Seller marked escrow ${event.escrowId} shipped. Review the evidence, then confirm or dispute.`,
    disputed: `A dispute opened on escrow ${event.escrowId}. A named arbiter decides; software never does.`,
    released: `Escrow ${event.escrowId} released. Settlement is final on chain.`,
    refunded: `Escrow ${event.escrowId} refunded. Settlement is final on chain.`,
    deadline: `Escrow ${event.escrowId} has a deadline approaching. Open Verify for exact terms.`,
  };
  const text = lines[event.type] ?? `Escrow ${event.escrowId} changed state to ${event.state ?? "unknown"}.`;
  return { text: `${text}\nVerify: ${verifyLink(event.escrowId)}`,
    note: "Notifications carry no private evidence, addresses beyond the public reference, or credentials." };
}

const HELP = [
  "Caparra — trust should be programmable.",
  "/create <item> <amount> — prepare a protected deal draft",
  "/status <id> — read escrow state live from chain",
  "/recent — newest escrows on the contract, live",
  "/stats — live outcome counts across the contract",
  "/watch <id> — get a message when this escrow changes",
  "/unwatch <id> — stop watching",
  "/verify <id> — public verification link and proof",
  "/dispute <id> <reason> — prepare a dispute draft",
  "/reputation — outcomes from real proof records",
  "/link <token> — bind this Telegram account",
  "/app — open the Mini App",
  "Drafts move no money. A human reviews and signs in Caparra. Never send a wallet key or seed phrase here.",
].join("\n");

/** Commands to register with Telegram's setMyCommands. */
export const BOT_COMMANDS = [
  { command: "recent", description: "Newest escrows, live from Stellar" },
  { command: "status", description: "Escrow state: /status <id>" },
  { command: "verify", description: "Verification link: /verify <id>" },
  { command: "watch", description: "Alerts for an escrow: /watch <id>" },
  { command: "unwatch", description: "Stop alerts: /unwatch <id>" },
  { command: "stats", description: "Live outcome counts" },
  { command: "create", description: "Draft a deal: /create <item> <amount>" },
  { command: "dispute", description: "Draft a dispute: /dispute <id> <reason>" },
  { command: "app", description: "Open the Mini App" },
  { command: "help", description: "What I can do" },
];

export class TelegramBot {
  constructor({ core, bindings = null, webhookSecret = null, watchtower = null } = {}) {
    this.core = core;
    this.watchtower = watchtower;
    /** escrowId -> Set of chat ids subscribed to it. */
    this.subscribers = new Map();
    this.bindings = bindings;
    this.webhookSecret = webhookSecret;
    this.seenUpdates = new Set();
  }

  /** Turn Watchtower alerts into messages for subscribed chats. */
  alertsToMessages(alerts) {
    const out = [];
    for (const a of alerts) {
      if (a.type === "read-failure") continue;
      for (const chatId of this.subscribers.get(a.escrowId) ?? []) {
        const text = a.type === "deadline" ? `${a.message}\n${a.detail}` : (a.message ?? `Escrow ${a.escrowId} is now ${a.state}.`);
        out.push({ chatId, text });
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

    const message = update.message ?? update.edited_message;
    const chatId = message?.chat?.id;
    const fromId = message?.from?.id;
    const text = String(message?.text ?? "").trim();
    const reply = (body, extra = {}) => ({ duplicate: false, replies: [{ chatId, text: body, ...extra }] });

    if (!text.startsWith("/")) return reply(HELP);
    const [command, ...rest] = text.split(/\s+/);
    const argText = rest.join(" ");

    try {
      switch (command.split("@")[0]) {
        case "/start":
        case "/help":
          return reply(HELP);
        case "/app":
          return reply(`Open the Caparra Mini App: ${WEB_BASE}/#/telegram`,
            { replyMarkup: { inline_keyboard: [[{ text: "Open Caparra", web_app: { url: `${WEB_BASE}/#/telegram` } }]] } });
        case "/link": {
          if (!this.bindings) return reply("Account linking is not configured on this server yet. Hosted auth is planned.");
          if (!argText) return reply("Send /link followed by the short lived token from Caparra. Never send a wallet key.");
          const bound = this.bindings.bind(fromId, argText);
          return reply(`Telegram account bound to Caparra account ${bound.accountId}. Prepare and read access only; no financial authority.`);
        }
        case "/create": {
          const amount = Number(rest[rest.length - 1]);
          const item = rest.slice(0, -1).join(" ");
          if (!item || !(amount > 0))
            return reply("Use /create <item> <amount>, for example /create Laptop 500. This prepares a draft only.");
          const draft = this.core.prepareTransaction({ item, amount, confirm: true });
          return reply(
            `Transaction preview — no funds have moved.\n${draft.draft.item}: ${draft.draft.amount} ${draft.draft.asset}\nProtection: escrow, ship within ${draft.draft.shipDays} days.\nReview the exact terms and sign as a human: ${draft.createUrl}`);
        }
        case "/status": {
          const escrow = await this.core.getTransaction(rest[0]);
          return reply(`Escrow ${escrow.escrowId}: ${escrow.state}, ${escrow.amountDisplay}.\nVerify: ${escrow.verifyUrl}`);
        }
        case "/verify": {
          const result = await this.core.verifyTransaction(rest[0]);
          return reply(`Verified on Stellar testnet. Escrow ${result.escrow.escrowId} is ${result.escrow.state}.\n${result.escrow.verifyUrl}`);
        }
        case "/dispute": {
          const reason = rest.slice(1).join(" ");
          if (!rest[0] || !reason) return reply("Use /dispute <id> <reason>. This prepares a draft; only the named buyer or seller can raise it by signing.");
          const draft = this.core.prepareDispute({ escrowId: rest[0], reason, confirm: true });
          return reply(`Dispute draft prepared for escrow ${draft.escrowId}, nothing raised.\n${draft.nextStep}`);
        }
        case "/stats":
        case "/reputation": {
          const rep = await this.core.reputation();
          const open = (rep.open ?? 0) + (rep.disputed ?? 0);
          return reply(`${rep.scope === "live contract" ? "Live from the contract" : "From saved proof records (live read unavailable)"}: ${rep.escrows} escrows, ${rep.released} released, ${rep.resolved} resolved by an arbiter, ${rep.refunded} refunded, ${open} in progress.\n${rep.note}`);
        }
        case "/recent": {
          const r = await this.core.recent(5);
          if (!r.escrows.length) return reply("No escrows on the contract yet.");
          const lines = r.escrows.map((e) => `#${e.escrowId} ${e.state}, ${e.amountDisplay}`);
          return reply(`Newest of ${r.totalEscrows} escrows, read live:\n${lines.join("\n")}\nVerify any: /verify <id>`);
        }
        case "/watch": {
          const escrow = await this.core.getTransaction(rest[0]);
          const set = this.subscribers.get(escrow.escrowId) ?? new Set();
          set.add(chatId);
          this.subscribers.set(escrow.escrowId, set);
          this.watchtower?.watch(escrow.escrowId);
          this.watchtower?.lastState.set(escrow.escrowId, escrow.state);
          return reply(`Watching escrow ${escrow.escrowId}, now ${escrow.state}. I will message you when it changes or a deadline is inside 24 hours.`);
        }
        case "/unwatch": {
          const id = Number(rest[0]);
          this.subscribers.get(id)?.delete(chatId);
          return reply(`Stopped watching escrow ${Number.isFinite(id) ? id : rest[0]}.`);
        }
        default:
          return reply(HELP);
      }
    } catch (err) {
      return reply(`Caparra: ${err.message}`);
    }
  }
}
