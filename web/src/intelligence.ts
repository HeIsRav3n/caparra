/**
 * Caparra Intelligence: evidence review for a deal.
 *
 * Reads everything recorded on a deal (contract events, both sides'
 * statements, evidence notes and fingerprints), builds one timeline,
 * extracts dates, tracking numbers and amounts, checks which documents a
 * dispute of this kind needs, flags conflicts, and writes a neutral
 * summary for the arbiter.
 *
 * It recommends and explains. It never releases, refunds, decides a
 * dispute or says who is at fault: those stay with the authorised human
 * and the contract. Every finding names the record it came from, so the
 * arbiter can check it instead of trusting it.
 *
 * Runs entirely in the browser with no network call and no model key, so
 * every judge sees the same deterministic result. The same analysis runs
 * in the shared core for the CLI and MCP.
 */
import type { Escrow, Role } from "./chain/types";

export type Source = "chain" | "claim" | "evidence";
export type Severity = "high" | "medium" | "info";

export interface TimelineEntry {
  at: number;
  label: string;
  detail: string;
  source: Source;
  /** Who recorded it. Chain entries come from the contract, not a person. */
  by?: Role | "contract";
  txHash?: string;
}

export interface Finding {
  severity: Severity;
  title: string;
  explanation: string;
  /** Where the finding came from, so the arbiter can check it. */
  basis: string;
}

export interface MissingDocument {
  from: Role;
  document: string;
  why: string;
}

export interface Extracted {
  dates: Array<{ text: string; at: number; where: string }>;
  tracking: Array<{ value: string; by: Role; where: string }>;
  amounts: Array<{ value: number; asset?: string; where: string }>;
}

export interface Analysis {
  timeline: TimelineEntry[];
  extracted: Extracted;
  missing: MissingDocument[];
  findings: Finding[];
  needsHumanReview: boolean;
  reviewReasons: string[];
  summary: string;
  /** Questions the arbiter should ask before deciding. */
  questions: string[];
  /** Always shown with the analysis. */
  boundary: string;
}

export const INTELLIGENCE_BOUNDARY =
  "Caparra Intelligence recommends and explains. It never releases funds, refunds payments or decides who is right. The arbiter decides, and the contract enforces only that decision.";

const DAY = 24 * 3600 * 1000;

/* ── Extraction ────────────────────────────────────────────────────── */

const MONTHS: Record<string, number> = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11,
};

/** Dates written the way people write them in chats and receipts. */
export function extractDates(text: string, referenceYear: number): Array<{ text: string; at: number }> {
  const out: Array<{ text: string; at: number }> = [];
  const push = (raw: string, y: number, m: number, d: number) => {
    if (m < 0 || m > 11 || d < 1 || d > 31) return;
    const at = Date.UTC(y, m, d);
    if (!Number.isNaN(at)) out.push({ text: raw, at });
  };
  // 2026-12-20
  for (const m of text.matchAll(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/g)) push(m[0], +m[1], +m[2] - 1, +m[3]);
  // 20/12/2026 or 20.12.2026 (day first, the common format outside the US)
  for (const m of text.matchAll(/\b(\d{1,2})[/.](\d{1,2})[/.](20\d{2})\b/g)) push(m[0], +m[3], +m[2] - 1, +m[1]);
  // 20 Dec, 20 December 2026
  for (const m of text.matchAll(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.?(?:,?\s+(20\d{2}))?/gi))
    push(m[0], m[3] ? +m[3] : referenceYear, MONTHS[m[2].toLowerCase()], +m[1]);
  // Dec 20, December 20 2026
  for (const m of text.matchAll(/\b(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?!\d)(?:st|nd|rd|th)?(?:,?\s+(20\d{2}))?/gi))
    push(m[0], m[3] ? +m[3] : referenceYear, MONTHS[m[1].toLowerCase()], +m[2]);
  // One date written once can match two patterns; keep each day once.
  const seen = new Set<number>();
  return out.filter((d) => (seen.has(d.at) ? false : (seen.add(d.at), true)));
}

/**
 * Tracking and waybill numbers: 8 to 30 characters mixing letters and
 * digits, or long digit runs, usually after a courier word.
 */
export function extractTracking(text: string): string[] {
  const found = new Set<string>();
  for (const m of text.matchAll(/\b(?:tracking|waybill|awb|consignment|parcel|shipment)(?:\s+(?:tracking|waybill|awb|consignment|parcel|shipment))*(?:\s*(?:no\.?|number|#|id|code))?\s*[:#]?\s*([A-Z0-9-]{6,30})\b/gi)) {
    if (/\d/.test(m[1])) found.add(m[1].toUpperCase().replace(/-/g, ""));
  }
  // Bare courier style codes like 1Z999AA10123456784 or EE123456789NG.
  for (const m of text.matchAll(/\b([A-Z]{2}\d{9}[A-Z]{2}|1Z[A-Z0-9]{16})\b/g)) found.add(m[1].toUpperCase());
  return [...found];
}

export function extractAmounts(text: string): Array<{ value: number; asset?: string }> {
  const out: Array<{ value: number; asset?: string }> = [];
  // Worldwide: symbols and codes for the common settlement and local currencies.
  const prefixes = String.raw`\$|€|£|¥|₹|₦|usdc|usd|xlm|eurc|eur|gbp|jpy|inr|ngn`;
  const suffixes = String.raw`usdc|usd|xlm|eurc|eur|euros?|gbp|pounds?|jpy|yen|inr|rupees?|ngn|naira|dollars?`;
  const pattern = new RegExp(`(?:(?:${prefixes})\\s*)?\\b(\\d{1,3}(?:,\\d{3})+|\\d+)(?:\\.(\\d{1,7}))?\\s*(${suffixes})?\\b`, "gi");
  const SYMBOL: Record<string, string> = { $: "USD", DOLLAR: "USD", DOLLARS: "USD", "€": "EUR", EURO: "EUR", EUROS: "EUR",
    "£": "GBP", POUND: "GBP", POUNDS: "GBP", "¥": "JPY", YEN: "JPY", "₹": "INR", RUPEE: "INR", RUPEES: "INR", "₦": "NGN", NAIRA: "NGN" };
  for (const m of text.matchAll(pattern)) {
    const prefix = m[0].trim().match(new RegExp(`^(${prefixes})`, "i"))?.[1];
    const suffix = m[3];
    if (!prefix && !suffix) continue; // a bare number is not an amount
    const value = Number(m[1].replace(/,/g, "") + (m[2] ? `.${m[2]}` : ""));
    if (!Number.isFinite(value) || value === 0) continue;
    const raw = (suffix ?? prefix ?? "").toUpperCase();
    const asset = SYMBOL[raw] ?? raw;
    out.push({ value, asset });
  }
  return out;
}

/* ── Document expectations per dispute kind ────────────────────────── */

interface Expectation { from: Role; document: string; why: string; match: RegExp }

const SELLER_DISPATCH: Expectation = {
  from: "seller",
  document: "Proof of dispatch: courier receipt or waybill with a tracking number",
  why: "Shows the item left the seller and when.",
  match: /receipt|waybill|dispatch|courier|tracking|shipp|posted|drop.?off|awb/i,
};
const DELIVERY_PROOF: Expectation = {
  from: "seller",
  document: "Proof of delivery: courier delivery scan, signature or handover photo",
  why: "Shows the parcel reached the buyer, not only that it was sent.",
  match: /deliver|signed|signature|handover|received by|pod\b|collected/i,
};
const BUYER_ITEM_PHOTOS: Expectation = {
  from: "buyer",
  document: "Photos or video of the item as received",
  why: "Lets the arbiter compare what arrived with the listing.",
  match: /photo|picture|image|video|unbox|screenshot|\.(jpe?g|png|heic|mp4|mov)\b/i,
};
const BUYER_PACKAGING: Expectation = {
  from: "buyer",
  document: "Photos of the packaging and courier label",
  why: "Damage claims depend on the state of the parcel on arrival.",
  match: /packag|box|label|parcel|wrapping/i,
};
const CHAT_RECORD: Expectation = {
  from: "buyer",
  document: "The chat where the sale was agreed",
  why: "Shows what was promised: item, condition, price and delivery terms.",
  match: /chat|whatsapp|instagram|dm\b|message|conversation|agreed/i,
};

function expectationsFor(category: string | undefined): Expectation[] {
  const c = (category ?? "").toLowerCase();
  if (c.includes("never arrived")) return [SELLER_DISPATCH, DELIVERY_PROOF];
  if (c.includes("does not match")) return [BUYER_ITEM_PHOTOS, CHAT_RECORD, SELLER_DISPATCH];
  if (c.includes("damaged")) return [BUYER_ITEM_PHOTOS, BUYER_PACKAGING, SELLER_DISPATCH];
  if (c.includes("will not confirm")) return [SELLER_DISPATCH, DELIVERY_PROOF];
  if (c.includes("wrong amount")) return [CHAT_RECORD];
  return [SELLER_DISPATCH, CHAT_RECORD];
}

/* ── Analysis ──────────────────────────────────────────────────────── */

/** A statement inside quotes, ending with the punctuation the sentence needs. */
function quote(text: string | undefined): string {
  const t = (text ?? "").trim();
  return /[.!?]$/.test(t) ? t : `${t}.`;
}

function fmtDay(at: number): string {
  return new Date(at).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

function chainStep(label: string): "created" | "funded" | "shipped" | "confirmed" | "disputed" | "other" {
  const l = label.toLowerCase();
  if (/dispute/.test(l)) return "disputed";
  if (/confirm|release|claimable/.test(l)) return "confirmed";
  if (/ship/.test(l)) return "shipped";
  if (/fund/.test(l)) return "funded";
  if (/creat|link/.test(l)) return "created";
  return "other";
}

export function analyzeDeal(escrow: Escrow): Analysis {
  const evidence = escrow.evidence ?? [];
  const year = new Date(escrow.createdAt).getUTCFullYear();

  /* Timeline: contract facts and submitted claims side by side. */
  const timeline: TimelineEntry[] = [];
  for (const e of escrow.events) {
    timeline.push({
      at: e.at, label: e.label, detail: e.detail,
      source: e.txHash ? "chain" : "claim", by: e.txHash ? "contract" : undefined, txHash: e.txHash,
    });
  }
  if (escrow.disputeOpenedAt && escrow.disputeBy) {
    timeline.push({
      at: escrow.disputeOpenedAt, label: `Dispute opened by the ${escrow.disputeBy}`,
      detail: `${escrow.disputeCategory ?? "Dispute"}: ${escrow.disputeReason ?? ""}`.trim(),
      source: "claim", by: escrow.disputeBy,
    });
  }
  for (const item of evidence) {
    timeline.push({
      at: item.at, label: `Evidence: ${item.label}`,
      detail: [item.note, item.fileName ? `File ${item.fileName}` : "", `SHA 256 ${item.hash.slice(0, 16)}…`].filter(Boolean).join(" · "),
      source: "evidence", by: item.by,
    });
  }
  timeline.sort((a, b) => a.at - b.at);

  /* Extraction from every piece of free text, with where it came from. */
  const texts: Array<{ text: string; by?: Role; where: string }> = [];
  if (escrow.disputeReason) texts.push({ text: escrow.disputeReason, by: escrow.disputeBy, where: `${escrow.disputeBy ?? "dispute"} statement` });
  if (escrow.disputeResponse) texts.push({ text: escrow.disputeResponse, by: escrow.disputeResponseBy, where: `${escrow.disputeResponseBy ?? "response"} answer` });
  for (const item of evidence) texts.push({ text: `${item.label} ${item.note} ${item.fileName ?? ""}`, by: item.by, where: `evidence "${item.label}" (${item.by})` });

  const extracted: Extracted = { dates: [], tracking: [], amounts: [] };
  for (const t of texts) {
    for (const d of extractDates(t.text, year)) extracted.dates.push({ ...d, where: t.where });
    if (t.by) for (const v of extractTracking(t.text)) extracted.tracking.push({ value: v, by: t.by, where: t.where });
    for (const a of extractAmounts(t.text)) extracted.amounts.push({ ...a, where: t.where });
  }

  /* Missing documents for this kind of dispute. */
  const missing: MissingDocument[] = [];
  const disputed = escrow.status === "disputed" || escrow.status === "resolved" || !!escrow.disputeBy;
  const expectations = disputed
    ? expectationsFor(escrow.disputeCategory)
    : escrow.status === "shipped" || escrow.status === "claimable" ? [SELLER_DISPATCH] : [];
  for (const exp of expectations) {
    const has = evidence.some((e) => e.by === exp.from && exp.match.test(`${e.label} ${e.note} ${e.fileName ?? ""}`));
    if (!has) missing.push({ from: exp.from, document: exp.document, why: exp.why });
  }

  /* Findings: conflicts and gaps, each with its basis. */
  const findings: Finding[] = [];
  const chain = escrow.events.filter((e) => e.txHash || escrow.mode === "simulation");
  const stepAt = (step: ReturnType<typeof chainStep>) => chain.find((e) => chainStep(e.label) === step)?.at;
  const fundedAt = stepAt("funded");
  const shippedAt = stepAt("shipped");

  // Dispatch dates claimed before the money was even held.
  for (const d of extracted.dates) {
    const where = d.where.toLowerCase();
    const aboutDispatch = texts.some((t) => t.where === d.where && /ship|dispatch|sent|posted|courier|drop/i.test(t.text));
    if (aboutDispatch && fundedAt && d.at < Date.UTC(new Date(fundedAt).getUTCFullYear(), new Date(fundedAt).getUTCMonth(), new Date(fundedAt).getUTCDate())) {
      findings.push({
        severity: "high",
        title: "Dispatch date is earlier than funding",
        explanation: `${d.where} mentions ${d.text}, but the escrow was funded on ${fmtDay(fundedAt)}. Sellers normally ship after the money is held, so the date, the parcel or the deal may not match.`,
        basis: `${d.where}; funding event in the contract timeline`,
      });
    }
    if (d.at > Date.now() + DAY && !/deadline|until|by\b/i.test(where)) {
      findings.push({
        severity: "medium",
        title: "Date in the future",
        explanation: `${d.where} mentions ${d.text}, which has not happened yet. It may be a typo or an expected date presented as a fact.`,
        basis: d.where,
      });
    }
  }

  // Delivery claimed before the contract shows shipping.
  if (shippedAt) {
    for (const t of texts) {
      if (!/deliver|arrived|received/i.test(t.text)) continue;
      for (const d of extractDates(t.text, year)) {
        if (d.at < Date.UTC(new Date(shippedAt).getUTCFullYear(), new Date(shippedAt).getUTCMonth(), new Date(shippedAt).getUTCDate())) {
          findings.push({
            severity: "high",
            title: "Delivery dated before shipping",
            explanation: `${t.where} places delivery on ${d.text}, before the seller marked it shipped on ${fmtDay(shippedAt)}.`,
            basis: `${t.where}; shipping event in the contract timeline`,
          });
        }
      }
    }
  }

  // Each side quotes a different tracking number.
  const sellerTracking = new Set(extracted.tracking.filter((t) => t.by === "seller").map((t) => t.value));
  const buyerTracking = new Set(extracted.tracking.filter((t) => t.by === "buyer").map((t) => t.value));
  if (sellerTracking.size && buyerTracking.size && ![...buyerTracking].some((v) => sellerTracking.has(v))) {
    findings.push({
      severity: "high",
      title: "Buyer and seller quote different tracking numbers",
      explanation: `Seller: ${[...sellerTracking].join(", ")}. Buyer: ${[...buyerTracking].join(", ")}. They may be talking about different parcels. Check both with the courier.`,
      basis: "tracking numbers in both sides' evidence and statements",
    });
  }
  if (sellerTracking.size > 1) {
    findings.push({
      severity: "medium",
      title: "Seller gives more than one tracking number",
      explanation: `${[...sellerTracking].join(", ")}. Ask which parcel carried this item.`,
      basis: "seller evidence and statements",
    });
  }

  // Amounts that do not match what the contract holds.
  for (const a of extracted.amounts) {
    const sameAsset = !a.asset || a.asset === escrow.settlementAsset || (a.asset === "USD" && escrow.settlementAsset === "USDC");
    if (sameAsset && Math.abs(a.value - escrow.amount) > Math.max(0.01, escrow.amount * 0.005) && a.value > escrow.amount * 0.2) {
      findings.push({
        severity: "medium",
        title: "Amount mentioned differs from the amount held",
        explanation: `${a.where} mentions ${a.value}${a.asset ? ` ${a.asset}` : ""}, while the contract holds ${escrow.amount} ${escrow.settlementAsset}. The price may have changed after the link was made, or extra payment happened outside escrow.`,
        basis: `${a.where}; escrow amount from the contract`,
      });
    }
  }

  // The same file presented under two different labels or by both sides.
  const byHash = new Map<string, typeof evidence>();
  for (const item of evidence) byHash.set(item.hash, [...(byHash.get(item.hash) ?? []), item]);
  for (const [hash, items] of byHash) {
    if (items.length < 2) continue;
    const sides = new Set(items.map((i) => i.by));
    findings.push({
      severity: sides.size > 1 ? "high" : "medium",
      title: sides.size > 1 ? "Both sides submitted the identical file" : "The same file was submitted twice",
      explanation: `Fingerprint ${hash.slice(0, 16)}… appears as ${items.map((i) => `"${i.label}" (${i.by})`).join(" and ")}. Identical bytes cannot be two different pieces of evidence.`,
      basis: "SHA 256 fingerprints of the evidence",
    });
  }

  // Evidence recorded only after the dispute opened.
  if (escrow.disputeOpenedAt && escrow.disputeBy) {
    const other: Role = escrow.disputeBy === "buyer" ? "seller" : "buyer";
    const late = evidence.filter((e) => e.by === other && e.at > escrow.disputeOpenedAt!);
    const early = evidence.filter((e) => e.by === other && e.at <= escrow.disputeOpenedAt!);
    if (late.length && !early.length) {
      findings.push({
        severity: "info",
        title: `All ${other} evidence came after the dispute opened`,
        explanation: "That is normal when a dispute prompts people to gather records, but timestamps inside the files deserve a closer look.",
        basis: "evidence timestamps against the dispute time",
      });
    }
  }

  // A side that has said nothing.
  if (escrow.status === "disputed" && escrow.disputeBy) {
    const other: Role = escrow.disputeBy === "buyer" ? "seller" : "buyer";
    const heard = escrow.disputeResponseBy === other || evidence.some((e) => e.by === other);
    if (!heard) {
      findings.push({
        severity: "medium",
        title: `No statement or evidence from the ${other} yet`,
        explanation: `Only the ${escrow.disputeBy}'s side is on record. A fair decision needs to hear from the ${other} first.`,
        basis: "dispute statements and evidence list",
      });
    }
  }

  // Shipping deadline passed with no shipping on record.
  if (escrow.terms && !shippedAt && fundedAt && Date.now() > escrow.createdAt + escrow.terms.shipDays * DAY && escrow.status === "funded") {
    findings.push({
      severity: "info",
      title: "Shipping deadline has passed",
      explanation: `The seller had ${escrow.terms.shipDays} days to ship and the contract shows no shipping. The buyer can reclaim the full amount through the expiry refund without a dispute.`,
      basis: "deal terms and contract timeline",
    });
  }

  for (const m of missing) {
    findings.push({
      severity: disputed ? "medium" : "info",
      title: `Missing from the ${m.from}: ${m.document.split(":")[0].toLowerCase()}`,
      explanation: `${m.document}. ${m.why}`,
      basis: `expected documents for "${escrow.disputeCategory ?? "this stage"}"`,
    });
  }

  // The same check can fire for one fact read from two places; show it once.
  const unique = new Map<string, Finding>();
  for (const f of findings) if (!unique.has(f.title + f.explanation)) unique.set(f.title + f.explanation, f);
  findings.splice(0, findings.length, ...unique.values());

  const order: Record<Severity, number> = { high: 0, medium: 1, info: 2 };
  findings.sort((a, b) => order[a.severity] - order[b.severity]);

  /* Why a human needs to look. */
  const reviewReasons: string[] = [];
  if (escrow.status === "disputed") reviewReasons.push(`A dispute is open, so only the arbiter can move the ${escrow.amount} ${escrow.settlementAsset} held.`);
  const highs = findings.filter((f) => f.severity === "high");
  if (highs.length) reviewReasons.push(`${highs.length} conflict${highs.length > 1 ? "s" : ""} in the records: ${highs.map((h) => h.title.toLowerCase()).join("; ")}.`);
  if (missing.length && disputed) reviewReasons.push(`${missing.length} expected document${missing.length > 1 ? "s are" : " is"} missing, so the record is incomplete.`);
  const needsHumanReview = escrow.status === "disputed" || highs.length > 0;

  /* Questions to ask before deciding. */
  const questions: string[] = [];
  for (const m of missing) questions.push(`Ask the ${m.from} for ${m.document.split(":")[0].toLowerCase()}.`);
  if (highs.some((h) => h.title.includes("tracking"))) questions.push("Check both tracking numbers with the courier and ask which parcel carried this item.");
  if (highs.some((h) => h.title.includes("funding") || h.title.includes("before shipping"))) questions.push("Ask for the original courier receipt showing the dispatch date.");
  if (findings.some((f) => f.title.includes("Amount"))) questions.push("Confirm the agreed price in the original chat.");

  /* Neutral summary. */
  const parts: string[] = [];
  parts.push(`${escrow.item}: ${escrow.amount} ${escrow.settlementAsset} held in escrow${escrow.mode === "testnet" ? " on Stellar testnet" : " (simulation)"}.`);
  const chainSteps = timeline.filter((t) => t.source === "chain").map((t) => t.label.toLowerCase());
  if (chainSteps.length) parts.push(`The contract records: ${chainSteps.join(", ")}.`);
  if (escrow.disputeBy) {
    parts.push(`The ${escrow.disputeBy} opened a dispute${escrow.disputeOpenedAt ? ` on ${fmtDay(escrow.disputeOpenedAt)}` : ""} (${escrow.disputeCategory ?? "no category"}): "${quote(escrow.disputeReason)}"`);
    const other: Role = escrow.disputeBy === "buyer" ? "seller" : "buyer";
    parts.push(escrow.disputeResponseBy === other ? `The ${other} answered: "${quote(escrow.disputeResponse)}"` : `The ${other} has not answered on record.`);
  }
  const bySide = (r: Role) => evidence.filter((e) => e.by === r).length;
  parts.push(`Evidence: ${bySide("buyer")} item${bySide("buyer") === 1 ? "" : "s"} from the buyer, ${bySide("seller")} from the seller, each fingerprinted with SHA 256.`);
  parts.push(
    highs.length
      ? `There ${highs.length === 1 ? "is one conflict" : `are ${highs.length} conflicts`} to resolve before deciding.`
      : findings.some((f) => f.severity === "medium")
        ? "No direct conflicts, but the record has gaps worth closing first."
        : "No conflicts found in the recorded material.",
  );
  parts.push("This summary takes no side. The arbiter weighs it and decides.");

  return {
    timeline, extracted, missing, findings, needsHumanReview, reviewReasons,
    summary: parts.join(" "), questions: [...new Set(questions)], boundary: INTELLIGENCE_BOUNDARY,
  };
}
