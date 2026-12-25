/**
 * Caparra Reputation: trust profiles from verified outcomes only.
 *
 * A profile is a tally of what happened in deals a party took part in,
 * read from the contract (testnet) or from this device (simulation, kept
 * apart and labelled practice). Nothing here is a score on a person:
 * every number is a count you can trace to a deal, and an open dispute
 * is shown as open, never as guilt. Profiles update the moment an
 * outcome lands, because they are recomputed from the deals themselves.
 */
import type { Escrow, EscrowStatus, Role } from "./chain/types";

export type Outcome = "completed" | "resolved" | "refunded" | "disputed" | "open" | "cancelled";

export function outcomeOf(status: EscrowStatus): Outcome {
  switch (status) {
    case "claimable":
    case "claimed":
      return "completed"; // the contract released the money to the seller
    case "resolved": return "resolved";
    case "refunded": return "refunded";
    case "disputed": return "disputed";
    case "cancelled": return "cancelled";
    default: return "open";
  }
}

export interface ReputationProfile {
  /** Stellar address on testnet, display name in simulation. */
  key: string;
  label: string;
  verified: boolean; // true when every count comes from the contract
  roles: Record<Role, number>;
  outcomes: Record<Outcome, number>;
  /** Settled volume per asset, from completed deals only. */
  settled: Record<string, number>;
  /** Completed out of closed deals (completed, resolved, refunded). Null with no closed deals. */
  completionRate: number | null;
  deals: Array<{ id: string; contractEscrowId?: number; item: string; role: Role; outcome: Outcome; amount: number; asset: string }>;
}

function blank(key: string, label: string, verified: boolean): ReputationProfile {
  return {
    key, label, verified,
    roles: { buyer: 0, seller: 0, arbiter: 0 },
    outcomes: { completed: 0, resolved: 0, refunded: 0, disputed: 0, open: 0, cancelled: 0 },
    settled: {}, completionRate: null, deals: [],
  };
}

function partiesOf(escrow: Escrow): Array<{ role: Role; key: string; label: string }> {
  const out: Array<{ role: Role; key: string; label: string }> = [];
  if (escrow.mode === "testnet") {
    if (escrow.chain.sellerAddress) out.push({ role: "seller", key: escrow.chain.sellerAddress, label: escrow.sellerName });
    if (escrow.chain.buyerAddress) out.push({ role: "buyer", key: escrow.chain.buyerAddress, label: escrow.buyerName || "Buyer" });
    if (escrow.chain.arbiterAddress) out.push({ role: "arbiter", key: escrow.chain.arbiterAddress, label: "Arbiter" });
  } else {
    if (escrow.sellerName) out.push({ role: "seller", key: `sim:${escrow.sellerName.trim().toLowerCase()}`, label: escrow.sellerName });
    if (escrow.buyerName) out.push({ role: "buyer", key: `sim:${escrow.buyerName.trim().toLowerCase()}`, label: escrow.buyerName });
  }
  return out;
}

/** Build every profile from a set of deals. Testnet and simulation never merge. */
export function buildProfiles(escrows: Escrow[]): ReputationProfile[] {
  const map = new Map<string, ReputationProfile>();
  for (const escrow of escrows) {
    const outcome = outcomeOf(escrow.status);
    for (const p of partiesOf(escrow)) {
      const profile = map.get(p.key) ?? blank(p.key, p.label, escrow.mode === "testnet");
      // A real name from a device copy beats the generic chain label.
      if (profile.label.startsWith("Seller ") || profile.label.startsWith("Buyer ")) profile.label = p.label;
      profile.roles[p.role]++;
      profile.outcomes[outcome]++;
      if (outcome === "completed" && p.role !== "arbiter") {
        profile.settled[escrow.settlementAsset] = (profile.settled[escrow.settlementAsset] ?? 0) + escrow.amount;
      }
      profile.deals.push({
        id: escrow.id, contractEscrowId: escrow.chain.contractEscrowId, item: escrow.item,
        role: p.role, outcome, amount: escrow.amount, asset: escrow.settlementAsset,
      });
      map.set(p.key, profile);
    }
  }
  for (const profile of map.values()) {
    const closed = profile.outcomes.completed + profile.outcomes.resolved + profile.outcomes.refunded;
    profile.completionRate = closed ? profile.outcomes.completed / closed : null;
    for (const asset of Object.keys(profile.settled)) profile.settled[asset] = Math.round(profile.settled[asset] * 1e7) / 1e7;
  }
  return [...map.values()].sort(
    (a, b) => Number(b.verified) - Number(a.verified) || b.deals.length - a.deals.length,
  );
}

export function profileFor(escrows: Escrow[], key: string | undefined): ReputationProfile | null {
  if (!key) return null;
  return buildProfiles(escrows).find((p) => p.key === key) ?? null;
}

export function sellerKey(escrow: Escrow): string | undefined {
  return escrow.mode === "testnet" ? escrow.chain.sellerAddress : escrow.sellerName ? `sim:${escrow.sellerName.trim().toLowerCase()}` : undefined;
}

export const OUTCOME_LABEL: Record<Outcome, string> = {
  completed: "Completed",
  resolved: "Resolved by arbiter",
  refunded: "Refunded",
  disputed: "Dispute open",
  open: "In progress",
  cancelled: "Cancelled",
};
