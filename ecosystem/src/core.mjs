/**
 * Caparra unified core API layer.
 *
 * One trust layer, every platform. Website, CLI, MCP, Telegram and
 * Watchtower all call this module. None of them reimplements escrow
 * logic, and none of them can sign, release, refund or resolve: the
 * Soroban contract and a human signature decide settlement.
 *
 * Reads are real Stellar testnet reads (Soroban RPC simulation of the
 * deployed contract, Horizon for transaction lookup). Writes are
 * prepare-only drafts and approval requests. Hosted authentication,
 * hosted API keys, webhooks and rate-limit infrastructure are planned,
 * not built; the local permission model below is the contract those
 * hosted services must enforce.
 */
import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { Contract, Networks, rpc, scValToNative, nativeToScVal, TransactionBuilder, BASE_FEE } from "@stellar/stellar-sdk";

/** Core schema revision, kept in step with the web config. */
export const CORE_REVISION = 8651;

export const CONTRACT_ID = process.env.CAPARRA_CONTRACT_ID || "CBTLGGKIBIBDKZN4ADCEM6GGQMLP65QDN2EL2S42FN4OJ4RDGQZPSYSZ";
export const RPC_URL = process.env.CAPARRA_RPC_URL || "https://soroban-testnet.stellar.org";
export const HORIZON_URL = process.env.CAPARRA_HORIZON_URL || "https://horizon-testnet.stellar.org";
export const READ_SOURCE = process.env.CAPARRA_READ_SOURCE || "GCWACQBPII4T6O4KKVZZU2PISELTODPIZHMOMVDERBG5D77WIHQOPBK4";
export const WEB_BASE = (process.env.CAPARRA_WEB_BASE || "https://caparra.onrender.com").replace(/\/$/, "");
export const STATES = ["Created", "Funded", "Shipped", "Released", "Disputed", "Resolved", "Refunded", "Cancelled"];
export const TEMPLATES = [
  "social-commerce", "freelance", "business-trade", "professional-services",
  "equipment-rental", "humanitarian", "digital-commerce",
];

/** Proof escrows 0 to 7, transcribed from web/src/proof.ts (48 proof
 * transactions rechecked on Horizon 2026-12-22). Outcomes only; the
 * full hash timeline lives in the web proof page and Verify. */
export const PROOF_ESCROWS = [
  { id: 0, title: "Open funding, release", amount: "5 XLM", outcome: "Released" },
  { id: 1, title: "Dispute, arbiter resolve 70/30", amount: "5 XLM", outcome: "Resolved" },
  { id: 2, title: "Never shipped, expiry refund", amount: "5 XLM", outcome: "Refunded" },
  { id: 3, title: "Buyer silent, auto release", amount: "5 XLM", outcome: "Released" },
  { id: 4, title: "Pay PAY, settle SETL (stand-in)", amount: "25 SETL", outcome: "Released" },
  { id: 5, title: "No-wallet seller, sponsored account", amount: "5 XLM", outcome: "Released" },
  { id: 6, title: "Fresh no wallet seller, 22 December 2026", amount: "5 XLM", outcome: "Released" },
  { id: 7, title: "Circle testnet USDC settlement, 2026-12-22", amount: "5 USDC", outcome: "Released" },
];

/** Testnet Stellar Asset Contracts we can name. Anything else shows raw units. */
export const KNOWN_TOKENS = {
  CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC: "XLM",
  CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA: "USDC",
};

export class CaparraError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

export function sha256Hex(text) {
  return createHash("sha256").update(String(text), "utf8").digest("hex");
}

export function escrowIdArg(value) {
  const id = typeof value === "string" && /^\d{1,15}$/.test(value) ? Number(value) : value;
  if (!Number.isSafeInteger(id) || id < 0)
    throw new CaparraError("invalid_argument", "escrowId must be a whole number of zero or more.");
  return id;
}

export const HOOK = "Nobody goes first. Everything is proven.";
export const PROOF_HOOK = "Screenshots can lie. Caparra proves the deal.";
export const TEMPLATE_DETAILS = [
  { id: "social-commerce", name: "Social Commerce", audience: "Sellers in chats and marketplaces", summary: "Protect a sale that started in a message thread. One link, funded before shipping, released on delivery.", shipDays: 7, confirmDays: 3, milestones: ["Link shared", "Funds held", "Shipped", "Delivered and released"], evidence: ["Parcel photo", "Courier receipt"], disputeNote: "Delivery evidence and the listing words are compared first." },
  { id: "freelance", name: "Freelance and Milestone Work", audience: "Designers, developers and consultants", summary: "Protect a project payment against agreed deliverables, with milestone checkpoints before confirmation.", shipDays: 21, confirmDays: 7, milestones: ["Brief agreed", "Funds held", "Work delivered", "Accepted and released"], evidence: ["Deliverable link", "Source file fingerprint"], disputeNote: "The written brief decides scope disputes, not chat memory." },
  { id: "business-trade", name: "Business Trade", audience: "Suppliers and procurement teams", summary: "Purchase order style protection with inspection milestones before settlement.", shipDays: 30, confirmDays: 14, milestones: ["Order agreed", "Funds held", "Goods dispatched", "Inspected and released"], evidence: ["Invoice", "Bill of lading", "Inspection report"], disputeNote: "Inspection evidence against the stated specification decides." },
  { id: "professional-services", name: "Professional Services", audience: "Bookings and staged services", summary: "Protect a booking or service engagement with completion and cancellation terms stated up front.", shipDays: 14, confirmDays: 5, milestones: ["Booking agreed", "Funds held", "Service completed", "Confirmed and released"], evidence: ["Completion note", "Deliverables receipt"], disputeNote: "Cancellation terms stated at creation govern late changes." },
  { id: "equipment-rental", name: "Equipment Rental", audience: "Rental deposits and handovers", summary: "Hold a rental deposit against handover and return condition records.", shipDays: 3, confirmDays: 7, milestones: ["Rental agreed", "Deposit held", "Handover recorded", "Returned and released"], evidence: ["Handover photos", "Condition report", "Return photos"], disputeNote: "Condition evidence from handover and return is compared." },
  { id: "humanitarian", name: "Humanitarian Procurement", audience: "Aid and restricted purpose buying", summary: "Restricted purpose procurement with milestone evidence and a portable audit trail.", shipDays: 45, confirmDays: 14, milestones: ["Purpose fixed", "Funds held", "Supplies delivered", "Verified and released"], evidence: ["Delivery note", "Recipient confirmation", "Procurement invoice"], disputeNote: "Purpose restriction and delivery evidence govern the outcome." },
  { id: "digital-commerce", name: "Digital Commerce", audience: "Digital goods and licences", summary: "Protect digital deliverables and licence transfers with fingerprint evidence.", shipDays: 2, confirmDays: 5, milestones: ["Terms agreed", "Funds held", "Delivered", "Confirmed and released"], evidence: ["File fingerprint", "Access confirmation"], disputeNote: "A fingerprint proves which file was delivered, not that it is fit for purpose. The terms decide." },
];

export function templateDetails(id) { return TEMPLATE_DETAILS.find((t) => t.id === id) ?? TEMPLATE_DETAILS[0]; }
function query(params) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") q.set(k, String(v));
  const text = q.toString();
  return text ? `?${text}` : "";
}
export function verifyLink(id) { return `${WEB_BASE}/#/verify?c=${escrowIdArg(id)}`; }
export function passportLink(id) { const n=escrowIdArg(id); return `${WEB_BASE}/#/passport/chain-${n}?c=${n}`; }
export function createLink(draft = {}) {
  return `${WEB_BASE}/#/create${query({ item: draft.item, amount: draft.amount, asset: draft.asset, template: draft.template, shipDays: draft.shipDays, confirmDays: draft.confirmDays, source: "telegram" })}`;
}
export function disputeLink(id, reason, category) {
  const n = escrowIdArg(id);
  return `${WEB_BASE}/#/s/chain-${n}/buyer${query({ c: n, action: "dispute", reason, category, source: "telegram" })}`;
}
export function actionLink(id, action) {
  const allowed = ["fund", "ship", "confirm", "claim", "cancel", "refund", "resolve", "dispute", "evidence", "intelligence"];
  if (!allowed.includes(action)) throw new CaparraError("invalid_argument", "Unknown deal action.");
  const n = escrowIdArg(id);
  const role = { fund: "buyer", ship: "seller", confirm: "buyer", claim: "seller", cancel: "seller", refund: "arbiter", resolve: "arbiter", dispute: "buyer", evidence: "buyer", intelligence: "buyer" }[action];
  return `${WEB_BASE}/#/s/chain-${n}/${role}${query({ c: n, action, source: "telegram" })}`;
}
export function appLink(route = "telegram", params = {}) {
  return `${WEB_BASE}/#/${route}${query(params)}`;
}

/* ---------------- permissions, confirmation, audit ---------------- */

/** Scopes: read (chain facts), prepare (drafts), dispute:prepare,
 * evidence:prepare. There is no financial scope by design. */
export const SCOPES = ["read", "prepare", "dispute:prepare", "evidence:prepare"];

export class AuditLog {
  constructor(sink = null) { this.entries = []; this.sink = sink; }
  record(entry) {
    const full = { at: new Date().toISOString(), ...entry };
    this.entries.push(full);
    if (this.sink) { try { this.sink(full); } catch { /* audit sink is best effort */ } }
    return full;
  }
}

export class RateLimiter {
  constructor(limitPerMinute = 60) { this.limit = limitPerMinute; this.times = []; }
  check(now = Date.now()) {
    this.times = this.times.filter((t) => now - t < 60000);
    if (this.times.length >= this.limit) return false;
    this.times.push(now);
    return true;
  }
}

/**
 * Short lived scoped tokens for local integrations. HMAC signed with a
 * server-side secret supplied through the environment, never a wallet
 * key. Hosted auth is planned; this is the local enforcement shape.
 */
export function issueToken({ secret, subject, scopes = ["read"], ttlSeconds = 900, now = Date.now() }) {
  if (!secret) throw new CaparraError("auth_not_configured", "Token secret is not configured on the server.");
  const bad = scopes.filter((s) => !SCOPES.includes(s));
  if (bad.length) throw new CaparraError("invalid_argument", `Unknown scope: ${bad.join(", ")}.`);
  const payload = Buffer.from(JSON.stringify({
    sub: String(subject), scopes, exp: Math.floor(now / 1000) + ttlSeconds, jti: randomUUID(),
  })).toString("base64url");
  const sig = createHmac("sha256", secret).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyToken({ secret, token, requiredScope = "read", now = Date.now() }) {
  if (!secret) throw new CaparraError("auth_not_configured", "Token secret is not configured on the server.");
  const [payload, sig] = String(token ?? "").split(".");
  if (!payload || !sig) throw new CaparraError("unauthorised", "Malformed token.");
  const expected = createHmac("sha256", secret).update(payload).digest("base64url");
  const a = Buffer.from(sig), b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b))
    throw new CaparraError("unauthorised", "Token signature does not verify.");
  let claims;
  try { claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")); }
  catch { throw new CaparraError("unauthorised", "Token payload is unreadable."); }
  if (claims.exp * 1000 <= now) throw new CaparraError("unauthorised", "Token has expired.");
  if (!claims.scopes?.includes(requiredScope))
    throw new CaparraError("forbidden", `Token lacks the ${requiredScope} scope.`);
  return claims;
}

function requireConfirmation(args, action) {
  if (args?.confirm !== true)
    throw new CaparraError("confirmation_required",
      `${action} is prepare-only and still needs explicit human confirmation. Re-run with confirm true after reviewing the exact terms. Nothing was created and no funds moved.`);
}

/* ---------------- chain reads ---------------- */

export class CaparraCore {
  constructor({ contractId = CONTRACT_ID, rpcUrl = RPC_URL, horizonUrl = HORIZON_URL,
    readSource = READ_SOURCE, audit = new AuditLog(), fetchImpl = fetch } = {}) {
    this.contractId = contractId;
    this.horizonUrl = horizonUrl.replace(/\/$/, "");
    this.readSource = readSource;
    this.audit = audit;
    this.fetch = fetchImpl;
    this.server = new rpc.Server(rpcUrl);
    this.approvals = new Map();
    this.idempotency = new Map();
  }

  async simulate(fn, args = []) {
    const account = await this.server.getAccount(this.readSource);
    const tx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: Networks.TESTNET })
      .addOperation(new Contract(this.contractId).call(fn, ...args))
      .setTimeout(30)
      .build();
    const sim = await this.server.simulateTransaction(tx);
    if (rpc.Api.isSimulationError(sim))
      throw new CaparraError("not_found", "The contract read failed. The escrow may not exist yet.");
    return scValToNative(sim.result.retval);
  }

  plainEscrow(raw, escrowId) {
    const stateCode = Array.isArray(raw.state) ? raw.state[0] : raw.state;
    const stateName = typeof stateCode === "string" ? stateCode : STATES[Number(stateCode)] || "Unknown";
    const amountUnits = String(raw.amount);
    const symbol = KNOWN_TOKENS[raw.token];
    const amountNumber = Number(BigInt(amountUnits)) / 1e7;
    return {
      escrowId, state: stateName,
      buyer: raw.buyer ?? null, seller: raw.seller, arbiter: raw.arbiter,
      settlementAssetContract: raw.token, amountUnits,
      amountDisplay: symbol ? `${amountNumber} ${symbol}` : `${amountNumber} (7 decimal asset units)`, asset: symbol ?? null,
      shipDeadline: new Date(Number(raw.ship_deadline) * 1000).toISOString(),
      confirmWindowSecs: Number(raw.confirm_window),
      confirmDeadline: Number(raw.confirm_deadline) ? new Date(Number(raw.confirm_deadline) * 1000).toISOString() : null,
      disputeDeadline: Number(raw.dispute_deadline) ? new Date(Number(raw.dispute_deadline) * 1000).toISOString() : null,
      feeBps: Number(raw.fee_bps),
      listingHashHex: Buffer.from(raw.item_ref).toString("hex"),
      network: "stellar-testnet", contractId: this.contractId,
      verifyUrl: verifyLink(escrowId),
      source: "Live contract read. Amount, parties and state are chain facts.",
    };
  }

  async escrowCount() {
    return { escrowCount: Number(await this.simulate("escrow_count")), network: "stellar-testnet", contractId: this.contractId };
  }

  async getTransaction(id) {
    const escrowId = escrowIdArg(id);
    return this.plainEscrow(await this.simulate("get_escrow", [nativeToScVal(escrowId, { type: "u64" })]), escrowId);
  }

  async verifyTransaction(id) {
    const escrow = await this.getTransaction(id);
    const proof = PROOF_ESCROWS.find((p) => p.id === escrow.escrowId) ?? null;
    return {
      verified: true, escrow,
      proofOfCommerce: proof
        ? { ...proof, timeline: `${WEB_BASE}/#/verify?c=${proof.id}`,
            note: "Saved proof timeline with every transaction hash. A matching hash proves evidence matches its commitment, not that the claim inside it was true." }
        : null,
      timeline: this.proofTimeline(escrow),
      signal: this.signalSummary(escrow),
      intelligence: this.intelligenceSummary(escrow),
      passportUrl: passportLink(escrow.escrowId),
      explorer: `https://stellar.expert/explorer/testnet/contract/${this.contractId}`,
    };
  }

  proofTimeline(escrow) {
    const proof = PROOF_ESCROWS.find((p) => p.id === escrow.escrowId) ?? null;
    const steps = [
      { label: "Terms committed", detail: `Listing fingerprint ${escrow.listingHashHex.slice(0, 12)}` },
      { label: "Current state", detail: escrow.state },
      { label: "Amount and fee", detail: `${escrow.amountDisplay}, fee ${escrow.feeBps / 100}%` },
    ];
    if (proof) steps.push({ label: "Saved proof set", detail: `${proof.title}. ${proof.outcome}. One of 8 proof escrows and 48 proof transactions.` });
    return steps;
  }

  signalSummary(escrow) {
    const checks = [];
    checks.push({ label: "Live contract state", detail: escrow.state, source: "Soroban contract read" });
    checks.push({ label: "Fee terms", detail: escrow.feeBps === 100 ? "Standard 1% fee" : `Nonstandard fee ${escrow.feeBps / 100}%`, source: "Contract terms" });
    checks.push({ label: "Settlement asset", detail: escrow.asset ? `${escrow.asset} recognised` : "Asset not in the named registry. Check carefully before signing.", source: "Asset registry" });
    checks.push({ label: "Buyer", detail: escrow.buyer ? "Buyer named on chain" : "Open link. No buyer has funded yet.", source: "Contract parties" });
    checks.push({ label: "Arbiter", detail: escrow.arbiter ? "Named arbiter recorded. Independence is not proven by the record alone." : "No arbiter recorded.", source: "Contract parties" });
    return { checks, note: "Signal explains indicators with sources. It never labels a person a scammer and never blocks or decides a deal." };
  }

  intelligenceSummary(escrow) {
    const missing = [];
    if (!escrow.buyer) missing.push("Buyer funding record");
    if (["Funded", "Disputed"].includes(escrow.state)) missing.push("Shipment evidence");
    if (escrow.state === "Shipped") missing.push("Buyer delivery confirmation or dispute evidence");
    if (escrow.state === "Disputed") missing.push("Both sides evidence bundle for the arbiter");
    return {
      state: escrow.state,
      timeline: this.proofTimeline(escrow),
      missing,
      conflicts: escrow.feeBps === 100 ? [] : [`Fee is ${escrow.feeBps / 100}%, not the standard 1%.`],
      summary: "Evidence is organised for a human. Intelligence never releases funds, refunds payment or decides who is right.",
    };
  }

  async verifyHorizonTransaction(hash) {
    if (!/^[0-9a-f]{64}$/i.test(String(hash ?? "")))
      throw new CaparraError("invalid_argument", "Transaction hash must be 64 hexadecimal characters.");
    const res = await this.fetch(`${this.horizonUrl}/transactions/${hash.toLowerCase()}`);
    if (res.status === 404) return { found: false, hash: hash.toLowerCase(), network: "stellar-testnet" };
    if (!res.ok) throw new CaparraError("network_unavailable", `Horizon answered with status ${res.status}.`);
    const body = await res.json();
    return { found: true, hash: body.hash, successful: body.successful, ledger: body.ledger,
      createdAt: body.created_at, network: "stellar-testnet" };
  }

  verifyEvidence({ evidenceText, expectedHash }) {
    if (typeof evidenceText !== "string" || evidenceText.length === 0)
      throw new CaparraError("invalid_argument", "evidenceText is required and is hashed locally, never uploaded.");
    const actual = sha256Hex(evidenceText);
    const expected = String(expectedHash ?? "").trim().toLowerCase();
    return {
      sha256: actual,
      matches: expected ? actual === expected : null,
      meaning: "A match proves the evidence equals the recorded commitment. It does not prove the claim inside the evidence was true, and it never proves physical delivery.",
    };
  }

  async listDisputes({ scanLimit = 100 } = {}) {
    const { escrowCount } = await this.escrowCount();
    const limit = Math.min(escrowCount, Math.max(1, Math.min(scanLimit, 500)));
    const disputes = [];
    for (const e of await this.readMany([...Array(limit).keys()])) {
      if (e.state === "Disputed" || e.state === "Resolved")
        disputes.push({ escrowId: e.escrowId, state: e.state, disputeDeadline: e.disputeDeadline, verifyUrl: e.verifyUrl });
    }
    return { scanned: limit, totalEscrows: escrowCount, disputes,
      rule: "A named arbiter decides inside 30 days and can only split the held amount. Software never decides a dispute." };
  }

  /** Read many escrows in small parallel batches. Unreadable ones are
   * skipped, never invented. */
  async readMany(ids, batchSize = 8) {
    const out = [];
    for (let i = 0; i < ids.length; i += batchSize) {
      const settled = await Promise.allSettled(ids.slice(i, i + batchSize).map((id) => this.getTransaction(id)));
      for (const r of settled) if (r.status === "fulfilled") out.push(r.value);
    }
    return out;
  }

  /** Newest escrows first, read live from the contract. */
  async recent(limit = 5) {
    const n = Math.max(1, Math.min(Number(limit) || 5, 20));
    const { escrowCount } = await this.escrowCount();
    const ids = [];
    for (let id = escrowCount - 1; id >= Math.max(0, escrowCount - n); id--) ids.push(id);
    return { totalEscrows: escrowCount, escrows: await this.readMany(ids), readAt: new Date().toISOString() };
  }

  /** Whole-contract outcome counts, read live. Cached for 60 seconds so
   * a busy bot does not hammer the RPC. Falls back to the saved proof
   * records, labelled as such, if the network is unavailable. */
  async liveStats({ maxAgeMs = 60000 } = {}) {
    if (this.statsCache && Date.now() - this.statsCache.at < maxAgeMs) return this.statsCache.value;
    const { escrowCount } = await this.escrowCount();
    const limit = Math.min(escrowCount, 500);
    const escrows = await this.readMany([...Array(limit).keys()]);
    const tally = { released: 0, resolved: 0, refunded: 0, disputed: 0, open: 0, cancelled: 0 };
    for (const e of escrows) {
      const key = { Released: "released", Resolved: "resolved", Refunded: "refunded", Disputed: "disputed", Cancelled: "cancelled" }[e.state] ?? "open";
      tally[key]++;
    }
    const value = { scope: "live contract", escrows: escrowCount, read: escrows.length, ...tally,
      proofTransactions: 48, readAt: new Date().toISOString(), contractId: this.contractId };
    this.statsCache = { at: Date.now(), value };
    return value;
  }

  async reputation(address) {
    if (!address) {
      const note = "Derived from real contract records only. No reviews, scores, users or volume are invented. An open dispute is shown as open, never as guilt.";
      try {
        return { ...(await this.liveStats()), note };
      } catch {
        const count = (outcome) => PROOF_ESCROWS.filter((p) => p.outcome === outcome).length;
        return {
          scope: "saved proof records (live read unavailable)", escrows: PROOF_ESCROWS.length,
          released: count("Released"), resolved: count("Resolved"), refunded: count("Refunded"),
          disputed: 0, open: 0, cancelled: 0, proofTransactions: 48, note,
        };
      }
    }
    if (!/^[GC][A-Z2-7]{55}$/.test(address))
      throw new CaparraError("invalid_argument", "Address must be a Stellar account or contract address.");
    const { escrowCount } = await this.escrowCount();
    const limit = Math.min(escrowCount, 500);
    const tally = { asSeller: 0, asBuyer: 0, asArbiter: 0, released: 0, resolved: 0, refunded: 0, disputed: 0, open: 0 };
    for (const e of await this.readMany([...Array(limit).keys()])) {
      {
        const roles = [["seller", "asSeller"], ["buyer", "asBuyer"], ["arbiter", "asArbiter"]]
          .filter(([field]) => e[field] === address);
        if (!roles.length) continue;
        for (const [, key] of roles) tally[key]++;
        if (e.state === "Released") tally.released++;
        else if (e.state === "Resolved") tally.resolved++;
        else if (e.state === "Refunded") tally.refunded++;
        else if (e.state === "Disputed") tally.disputed++;
        else tally.open++;
      }
    }
    return { scope: "address", address, scanned: limit, totalEscrows: escrowCount, ...tally,
      note: "Counts chain outcomes for this address only. No trust score is computed and an open dispute is not guilt." };
  }

  async merchantAnalytics(address) {
    const rep = await this.reputation(address);
    return { ...rep, analyticsNote: "Outcome counts from chain records. Hosted merchant analytics, webhooks and API keys are planned, not built." };
  }

  /* -------- prepare-only actions: drafts, never execution -------- */

  prepareTransaction(args = {}) {
    requireConfirmation(args, "Creating a transaction draft");
    const { template = "social-commerce", item, amount, asset = "XLM", idempotencyKey } = args;
    const detail = templateDetails(template);
    const shipDays = args.shipDays ?? detail.shipDays;
    const confirmDays = args.confirmDays ?? detail.confirmDays;
    if (!TEMPLATES.includes(template)) throw new CaparraError("invalid_argument", `Unknown template. Use one of: ${TEMPLATES.join(", ")}.`);
    if (typeof item !== "string" || !item.trim() || item.length > 200)
      throw new CaparraError("invalid_argument", "Item is required, 200 characters at most.");
    if (!(Number(amount) > 0) || !Number.isFinite(Number(amount)))
      throw new CaparraError("invalid_argument", "Amount must be a number above zero.");
    if (asset !== "XLM")
      throw new CaparraError("invalid_argument", "Only XLM drafts are prepared today. USDC settled on testnet proof escrow 7 but is not in the web picker yet.");
    if (!Number.isInteger(shipDays) || shipDays < 1 || shipDays > 90)
      throw new CaparraError("invalid_argument", "shipDays must be a whole number from 1 to 90.");
    if (!Number.isInteger(confirmDays) || confirmDays < 1 || confirmDays > 90)
      throw new CaparraError("invalid_argument", "confirmDays must be a whole number from 1 to 90.");
    const draft = { template, item: item.trim(), amount: Number(amount), asset, shipDays, confirmDays };
    const key = idempotencyKey || sha256Hex(JSON.stringify(draft));
    if (this.idempotency.has(key)) return this.idempotency.get(key);
    const result = {
      draft, idempotencyKey: key, status: "prepared-not-created",
      createUrl: createLink(draft),
      template: detail,
      nextStep: "A human reviews these exact terms in Caparra and creates the deal, signing with their own account. This prepared nothing on chain and moved no money.",
    };
    this.idempotency.set(key, result);
    this.audit.record({ action: "prepare_transaction", idempotencyKey: key, outcome: "prepared" });
    return result;
  }

  prepareEvidence(args = {}) {
    requireConfirmation(args, "Preparing evidence");
    const escrowId = escrowIdArg(args.escrowId);
    const { sha256, meaning } = this.verifyEvidence({ evidenceText: args.evidenceText });
    const result = {
      escrowId, evidenceHashHex: sha256, status: "prepared-not-submitted", meaning,
      nextStep: "Evidence files stay off chain. A human submits this fingerprint from their own account. Nothing was uploaded or recorded.",
    };
    this.audit.record({ action: "prepare_evidence", escrowId, outcome: "prepared" });
    return result;
  }

  prepareDispute(args = {}) {
    requireConfirmation(args, "Preparing a dispute");
    const escrowId = escrowIdArg(args.escrowId);
    if (typeof args.reason !== "string" || !args.reason.trim() || args.reason.length > 500)
      throw new CaparraError("invalid_argument", "A dispute reason is required, 500 characters at most.");
    const category = typeof args.category === "string" && args.category.trim() ? args.category.trim().slice(0, 80) : "delivery";
    const result = {
      escrowId, reason: args.reason.trim(), category, status: "prepared-not-raised",
      verifyUrl: verifyLink(escrowId),
      disputeUrl: disputeLink(escrowId, args.reason.trim(), category),
      actionUrl: actionLink(escrowId, "dispute"),
      nextStep: "Only the buyer or seller named on chain can raise this dispute, signing in their own wallet. AI organises evidence; a named arbiter decides. Nothing was raised.",
    };
    this.audit.record({ action: "prepare_dispute", escrowId, outcome: "prepared" });
    return result;
  }

  requestApproval({ action, summary } = {}) {
    if (typeof action !== "string" || !action.trim() || action.length > 120)
      throw new CaparraError("invalid_argument", "Action is required, 120 characters at most.");
    if (typeof summary !== "string" || !summary.trim() || summary.length > 500)
      throw new CaparraError("invalid_argument", "Summary is required, 500 characters at most.");
    const id = `approval-${randomUUID()}`;
    const record = { id, action: action.trim(), summary: summary.trim(), status: "pending-human", at: new Date().toISOString() };
    this.approvals.set(id, record);
    this.audit.record({ action: "request_approval", approvalId: id, outcome: "pending-human" });
    return { approvalId: id, status: "pending-human",
      note: "A human must approve and sign in their own wallet. Approval alone executes nothing and no funds move from this request." };
  }

  policyCheck({ operation, amount, maxAmount, approvalAbove, revoked } = {}) {
    const never = ["resolve-dispute", "release-funds", "refund-funds", "sign-transaction", "submit-transaction"];
    const reasons = [];
    if (revoked) reasons.push("Grant revoked.");
    if (never.includes(operation)) reasons.push("Never delegable to an agent.");
    if (amount !== undefined && maxAmount !== undefined && amount > maxAmount)
      reasons.push("Above the granted maximum.");
    return {
      allowed: reasons.length === 0,
      requiresHumanApproval: amount !== undefined && approvalAbove !== undefined && amount > approvalAbove,
      reasons,
    };
  }

  supportedAssets() {
    return {
      assets: [
        { code: "XLM", status: "tested", network: "stellar-testnet", decimals: 7 },
        { code: "USDC", status: "testnet-proof", note: "Circle testnet USDC settled proof escrow 7. Not in the web picker yet." },
        { code: "DEMO", status: "standin", note: "Testnet stand in proving path payment conversion." },
        { code: "EURC", status: "planned", note: "Simulation quote only today. Nothing is wired." },
      ],
      policies: { feeBps: 100, disputeWindowDays: 30, disputeFallback: "Half and half split, no fee.", adminPowers: "None." },
    };
  }
}

export const core = new CaparraCore();
