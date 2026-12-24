/**
 * The two judge scenarios, as labelled simulation deals.
 *
 * 1. A 500 USDC laptop from an Instagram seller goes the whole way:
 *    funded, dispatch evidence submitted, delivery confirmed, settled,
 *    and the seller's reputation updates from the outcome.
 * 2. The same kind of sale where the buyer disputes delivery. The records
 *    carry real inconsistencies (a dispatch date before funding, two
 *    different tracking numbers, a price that does not match the escrow,
 *    no proof of delivery) so Caparra Intelligence has something to find.
 *
 * Simulation only: pretend money, clearly labelled, never summed with
 * testnet. The same steps run against the contract in testnet mode.
 */
import type { Escrow, EvidenceItem, Role } from "./chain/types";
import { eventId } from "./chain/types";
import { confirmEscrow, createEscrow, disputeEscrow, fundEscrow, shipEscrow } from "./store";

const DAY = 24 * 3600 * 1000;

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function evidence(by: Role, label: string, note: string, at: number, fileName?: string): Promise<EvidenceItem> {
  return { id: eventId(), label, note, by, at, hash: await sha256Hex(`${label}\n${note}\n${fileName ?? ""}`), fileName };
}

function day(at: number): string {
  return new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

const LAPTOP = {
  description: "MacBook Air M3, 13 inch, 16 GB, used for six months, with charger and box. Sold through an Instagram shop. Labelled simulation demo deal.",
  amount: 500,
  settlementAsset: "USDC",
  sellerCity: "Lagos",
  sellerContact: "Instagram @tunde.gadgets (demo)",
  terms: {
    shipDays: 5,
    confirmDays: 3,
    disputePolicy: "A named arbiter reviews both sides and decides inside 30 days. If the arbiter stays silent, the contract splits the held money half and half.",
    templateId: "social-commerce",
  },
};

/** Scenario 1: the happy path, end to end. */
export async function completedLaptop(): Promise<Escrow> {
  let e = await createEscrow({ ...LAPTOP, item: "Demo · Laptop from an Instagram seller", sellerName: "Tunde Gadgets (demo seller)" }, "simulation");
  e = await fundEscrow(e, "USDC", 500, "Ada (demo buyer)");
  const fundedAt = Date.now();
  e = await shipEscrow(e);
  e = {
    ...e,
    evidence: [
      await evidence("seller", "Courier receipt", `Dropped at DHL Ikeja on ${day(fundedAt)}. Waybill tracking JD014600006284719.`, Date.now(), "dhl-receipt.jpg"),
      await evidence("seller", "Delivery scan", `DHL delivered and signed by Ada on ${day(fundedAt + 2 * DAY)}, tracking JD014600006284719.`, Date.now(), "dhl-pod.pdf"),
    ],
  };
  return confirmEscrow(e);
}

/** Scenario 2: a disputed delivery with records that do not line up. */
export async function disputedLaptop(): Promise<Escrow> {
  let e = await createEscrow({ ...LAPTOP, item: "Demo · Laptop, buyer disputes delivery", sellerName: "Kemi Tech (demo seller)" }, "simulation");
  e = await fundEscrow(e, "USDC", 500, "Bola (demo buyer)");
  const fundedAt = Date.now();
  e = await shipEscrow(e);
  e = {
    ...e,
    evidence: [
      await evidence("seller", "Courier receipt", `Shipped with GIG Logistics on ${day(fundedAt - 2 * DAY)}, tracking GIG7781203345.`, Date.now(), "gig-receipt.jpg"),
    ],
  };
  e = await disputeEscrow(
    e,
    "buyer",
    "Nothing has arrived. The seller sent me tracking GIG7781209999 in chat and the courier says that parcel went to Abuja.",
    "Item never arrived",
  );
  return {
    ...e,
    disputeResponse: "I shipped it. The buyer has the tracking number. We agreed 520 USD because of the express delivery.",
    disputeResponseBy: "seller",
    evidence: [
      ...(e.evidence ?? []),
      await evidence("buyer", "Instagram chat screenshot", "Chat where we agreed the price and delivery to Ikeja. Seller sent tracking GIG7781209999.", Date.now() + 1000, "ig-chat.png"),
    ],
  };
}

export async function runScenarios(): Promise<{ completed: Escrow; disputed: Escrow }> {
  const [completed, disputed] = await Promise.all([completedLaptop(), disputedLaptop()]);
  return { completed, disputed };
}
