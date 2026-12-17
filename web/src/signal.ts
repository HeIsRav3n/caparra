import type { Escrow } from "./chain/types";
import { assetStatus } from "./assets";

/**
 * Caparra Signal: explainable indicators computed only from data this device
 * actually holds, meaning the deal terms, the link metadata check, the local
 * evidence list, and the asset registry. There is no trust score, no rating
 * of a person, and no scammer label. Every indicator says why it fired and
 * where the data came from, so a reader can judge it directly.
 */

export interface SignalIndicator {
  id: string;
  level: "attention" | "info" | "clear";
  title: string;
  why: string;
  source: string;
}

export function evaluateSignal(escrow: Escrow): SignalIndicator[] {
  const out: SignalIndicator[] = [];

  if (!escrow.sellerContact.trim()) {
    out.push({
      id: "missing-seller-contact",
      level: "attention",
      title: "No seller contact on the deal",
      why: "The buyer has no stated way to reach the seller with questions before funding. That is common in a quick chat sale, and it also removes one way to check the deal is real.",
      source: "Deal terms stored with this link on this device.",
    });
  }

  if (!escrow.sellerCity.trim()) {
    out.push({
      id: "missing-seller-city",
      level: "info",
      title: "No seller city on the deal",
      why: "Delivery time and cost are harder to judge when the seller location is not stated. The contract still holds the money either way.",
      source: "Deal terms stored with this link on this device.",
    });
  }

  if (escrow.description.trim().length < 20) {
    out.push({
      id: "incomplete-terms",
      level: "attention",
      title: "Thin item description",
      why: "The description is under 20 characters, so size, condition, and delivery detail may be missing. A dispute is harder to decide when the agreed terms were never written down.",
      source: "Listing words carried in the share link.",
    });
  }

  const shipDays = escrow.terms?.shipDays;
  if (shipDays !== undefined && shipDays <= 2) {
    out.push({
      id: "short-ship-window",
      level: "attention",
      title: "Short shipping window",
      why: `The seller has ${shipDays} ${shipDays === 1 ? "day" : "days"} to ship after funding. A short window raises the chance the deadline passes before the parcel moves, which refunds the buyer and ends the sale.`,
      source: "Deadlines chosen when the deal was created.",
    });
  }

  const confirmDays = escrow.terms?.confirmDays;
  if (confirmDays !== undefined && confirmDays <= 1) {
    out.push({
      id: "short-confirm-window",
      level: "attention",
      title: "Short confirmation window",
      why: "The buyer has about a day after shipping before the money can release on its own. Slow delivery can outrun that window, so the buyer should watch the parcel closely.",
      source: "Deadlines chosen when the deal was created.",
    });
  }

  if (escrow.remote && escrow.metadataVerified === false) {
    out.push({
      id: "metadata-mismatch",
      level: "attention",
      title: "Listing words do not match the chain",
      why: "The words in this link do not hash to the value the seller committed on chain. Amount, parties, and state still come from the contract. The item words may have been changed after the link was made, so check with the seller before funding.",
      source: "SHA 256 check of link metadata against the on chain item reference.",
    });
  }

  if (escrow.remote && escrow.metadataVerified === true) {
    out.push({
      id: "metadata-verified",
      level: "clear",
      title: "Listing words match the chain",
      why: "The words in this link hash to the value committed on chain at creation, so the listing was not edited after the deal was made.",
      source: "SHA 256 check of link metadata against the on chain item reference.",
    });
  }

  if (escrow.status === "disputed" && (escrow.evidence ?? []).length === 0) {
    out.push({
      id: "missing-evidence",
      level: "attention",
      title: "Dispute with no evidence recorded here",
      why: "A dispute is open and this device holds no evidence hashes for it. The arbiter decides from what both sides submit, so an empty record weakens the side that stays silent.",
      source: "Evidence list stored on this device for this deal.",
    });
  }

  if (escrow.status === "shipped" && (escrow.evidence ?? []).length === 0) {
    out.push({
      id: "missing-shipping-evidence",
      level: "info",
      title: "No shipping evidence recorded here",
      why: "The seller marked the item shipped and no tracking note or receipt hash is recorded on this device. Recording one now makes a later dispute easier to decide.",
      source: "Evidence list stored on this device for this deal.",
    });
  }

  const registry = assetStatus(escrow.settlementAsset, escrow.mode);
  if (!registry || registry.status === "planned") {
    out.push({
      id: "unsupported-asset",
      level: "attention",
      title: "Settlement asset is not tested",
      why: `${escrow.settlementAsset} is not in the tested part of the asset registry, so this deal should not be treated as settling in a proven asset.`,
      source: "Caparra asset registry, mirrored from the project asset record.",
    });
  } else if (registry.status === "simulation") {
    out.push({
      id: "simulation-asset",
      level: "info",
      title: "Simulation money only",
      why: "This deal runs in simulation with pretend money and illustrative quotes. Nothing here settles on chain.",
      source: "Deal mode and the Caparra asset registry.",
    });
  } else if (registry.status === "tested") {
    out.push({
      id: "tested-asset",
      level: "clear",
      title: "Tested settlement asset",
      why: "This deal settles in XLM on Stellar testnet, the one settlement asset with a recorded end to end run.",
      source: "Caparra asset registry, mirrored from the project asset record.",
    });
  }

  if (escrow.mode === "testnet" && escrow.chain.contractEscrowId === undefined) {
    out.push({
      id: "missing-contract-id",
      level: "attention",
      title: "No contract escrow id on this copy",
      why: "This device holds a testnet deal with no contract escrow id, so its state cannot be checked against the chain from here.",
      source: "Local deal record on this device.",
    });
  }

  return out;
}
