import { test } from "node:test";
import assert from "node:assert/strict";
import type { Escrow, EvidenceItem } from "../chain/types";
import { analyzeDeal, extractAmounts, extractDates, extractTracking, INTELLIGENCE_BOUNDARY } from "../intelligence";
import { buildProfiles, outcomeOf } from "../reputation";

const DAY = 86_400_000;
const FUNDED = Date.UTC(2026, 11, 20, 10);

function ev(by: EvidenceItem["by"], label: string, note: string, hash = label + note): EvidenceItem {
  return { id: label, label, note, by, at: FUNDED + DAY, hash };
}

function deal(over: Partial<Escrow> = {}): Escrow {
  return {
    id: "d1", item: "Laptop", description: "", amount: 500, settlementAsset: "USDC",
    sellerName: "Kemi", sellerCity: "", sellerContact: "", buyerName: "Bola",
    mode: "simulation", status: "shipped", createdAt: FUNDED - DAY,
    events: [
      { id: "1", label: "Link created", detail: "", at: FUNDED - DAY, simulatedRef: "x" },
      { id: "2", label: "Escrow funded", detail: "", at: FUNDED, simulatedRef: "x" },
      { id: "3", label: "Seller marked shipped", detail: "", at: FUNDED + DAY, simulatedRef: "x" },
    ],
    chain: {}, evidence: [],
    ...over,
  };
}

test("extracts dates in the formats people write", () => {
  const got = extractDates("Sent 18 Dec 2026, arrived 2026-12-22, receipt 23/12/2026, also Dec 24", 2026).map((d) => new Date(d.at).toISOString().slice(0, 10));
  assert.deepEqual(got.sort(), ["2026-12-18", "2026-12-22", "2026-12-23", "2026-12-24"]);
});

test("a year after a month is not read as a day", () => {
  assert.deepEqual(extractDates("Shipped 18 Dec 2026", 2026).length, 1);
});

test("extracts tracking numbers and ignores plain words", () => {
  assert.deepEqual(extractTracking("Waybill tracking JD014600006284719 via DHL"), ["JD014600006284719"]);
  assert.deepEqual(extractTracking("tracking number pending"), []);
});

test("amounts need a currency, bare numbers are ignored", () => {
  assert.deepEqual(extractAmounts("We agreed 520 USD, size 42, $1,200.50"), [
    { value: 520, asset: "USD" },
    { value: 1200.5, asset: "USD" },
  ]);
});

test("flags a dispatch date before funding", () => {
  const a = analyzeDeal(deal({ evidence: [ev("seller", "Courier receipt", "Shipped with DHL on 18 Dec 2026")] }));
  const f = a.findings.filter((x) => x.title === "Dispatch date is earlier than funding");
  assert.equal(f.length, 1, "reported once");
  assert.equal(f[0].severity, "high");
});

test("flags different tracking numbers from each side", () => {
  const a = analyzeDeal(deal({
    status: "disputed", disputeBy: "buyer", disputeCategory: "Item never arrived", disputeOpenedAt: FUNDED + 2 * DAY,
    disputeReason: "Seller gave tracking GIG7781209999",
    evidence: [ev("seller", "Courier receipt", "tracking GIG7781203345")],
  }));
  assert.ok(a.findings.some((f) => f.title === "Buyer and seller quote different tracking numbers"));
  assert.equal(a.needsHumanReview, true);
});

test("flags an amount that differs from the escrow", () => {
  const a = analyzeDeal(deal({ disputeBy: "seller", disputeResponse: "x", disputeReason: "We agreed 520 USD", status: "disputed", disputeCategory: "Something else" }));
  assert.ok(a.findings.some((f) => f.title === "Amount mentioned differs from the amount held"));
});

test("detects missing documents for the dispute kind", () => {
  const a = analyzeDeal(deal({ status: "disputed", disputeBy: "buyer", disputeCategory: "Item never arrived", disputeReason: "never came" }));
  const docs = a.missing.map((m) => m.document.split(":")[0]);
  assert.deepEqual(docs, ["Proof of dispatch", "Proof of delivery"]);
});

test("flags the identical file submitted by both sides", () => {
  const a = analyzeDeal(deal({ evidence: [ev("seller", "Photo", "a", "same"), ev("buyer", "Other photo", "b", "same")] }));
  assert.ok(a.findings.some((f) => f.title === "Both sides submitted the identical file" && f.severity === "high"));
});

test("a clean completed deal needs no review", () => {
  const a = analyzeDeal(deal({ status: "claimed", evidence: [ev("seller", "Courier receipt", "DHL tracking JD014600006284719 on 21 Dec 2026")] }));
  assert.equal(a.needsHumanReview, false);
  assert.equal(a.findings.filter((f) => f.severity === "high").length, 0);
});

test("never decides: the summary takes no side and the boundary is stated", () => {
  const a = analyzeDeal(deal({ status: "disputed", disputeBy: "buyer", disputeReason: "never came", disputeCategory: "Item never arrived" }));
  assert.match(a.summary, /takes no side/);
  assert.doesNotMatch(a.summary, /\b(guilty|at fault|scammer|fraud(ster)?|wins?|loses?)\b/i);
  assert.equal(a.boundary, INTELLIGENCE_BOUNDARY);
});

test("timeline keeps chain facts apart from claims and evidence", () => {
  const withChain = deal({
    mode: "testnet",
    events: [{ id: "1", label: "Escrow funded", detail: "", at: FUNDED, txHash: "ab".repeat(32) }],
    evidence: [ev("seller", "Receipt", "x")],
  });
  const sources = analyzeDeal(withChain).timeline.map((t) => t.source);
  assert.deepEqual(sources, ["chain", "evidence"]);
});

test("reputation counts outcomes only and never merges testnet with practice", () => {
  const seller = "G" + "A".repeat(55);
  const real = deal({ mode: "testnet", status: "claimed", chain: { sellerAddress: seller } });
  const real2 = deal({ id: "d2", mode: "testnet", status: "refunded", chain: { sellerAddress: seller } });
  const open = deal({ id: "d3", mode: "testnet", status: "disputed", chain: { sellerAddress: seller } });
  const practice = deal({ id: "d4", mode: "simulation", status: "claimed", sellerName: "Kemi" });
  const profiles = buildProfiles([real, real2, open, practice]);
  const onChain = profiles.find((p) => p.key === seller)!;
  assert.equal(onChain.verified, true);
  assert.equal(onChain.outcomes.completed, 1);
  assert.equal(onChain.outcomes.refunded, 1);
  assert.equal(onChain.outcomes.disputed, 1);
  assert.equal(onChain.completionRate, 0.5, "an open dispute is not counted against anyone");
  assert.deepEqual(onChain.settled, { USDC: 500 });
  const sim = profiles.find((p) => p.key === "sim:kemi")!;
  assert.equal(sim.verified, false);
  assert.equal(sim.deals.length, 1);
});

test("claimable counts as completed because the contract already released", () => {
  assert.equal(outcomeOf("claimable"), "completed");
  assert.equal(outcomeOf("funded"), "open");
});
