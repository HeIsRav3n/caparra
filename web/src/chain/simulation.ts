import type { ChainAdapter, Escrow, Role, StepResult } from "./types";
import { eventId } from "./types";

/**
 * Local simulation adapter. Runs the full escrow state machine in the
 * browser with realistic delays. Every reference it produces is prefixed
 * with "sim" and the UI labels it as simulated. Nothing here touches a
 * network and no reference is ever presented as a real transaction.
 */

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function simulatedRef(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return "sim" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function fakeAddress(): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const bytes = new Uint8Array(55);
  crypto.getRandomValues(bytes);
  return "G" + Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

export const simulationAdapter: ChainAdapter = {
  mode: "simulation",

  async prepare(escrow): Promise<StepResult> {
    await delay(500);
    return {
      event: {
        id: eventId(),
        label: "Sale link created",
        detail: `${escrow.sellerName} listed ${escrow.item} for ${escrow.amount} ${escrow.settlementAsset}.`,
        at: Date.now(),
        simulatedRef: simulatedRef(),
      },
      chainPatch: { escrowAddress: fakeAddress(), buyerAddress: fakeAddress() },
    };
  },

  async fund(escrow, payAsset, payAmount): Promise<StepResult> {
    await delay(1100);
    return {
      event: {
        id: eventId(),
        label: "Buyer funded the escrow",
        detail:
          payAsset === escrow.settlementAsset
            ? `${payAmount} ${payAsset} is now held safely until delivery is confirmed.`
            : `Buyer paid ${payAmount} ${payAsset}. It was converted and ${escrow.amount} ${escrow.settlementAsset} is held for the seller.`,
        at: Date.now(),
        simulatedRef: simulatedRef(),
      },
      paidWith: payAsset,
      paidAmount: payAmount,
    };
  },

  async markShipped(escrow): Promise<StepResult> {
    await delay(700);
    return {
      event: {
        id: eventId(),
        label: "Seller marked it shipped",
        detail: `${escrow.sellerName} handed the parcel to the rider. The money stays held until the buyer confirms.`,
        at: Date.now(),
      },
    };
  },

  async confirmDelivery(): Promise<StepResult> {
    await delay(900);
    return {
      event: {
        id: eventId(),
        label: "Buyer confirmed delivery",
        detail: "The buyer received the item, so the held money is ready for the seller to claim.",
        at: Date.now(),
        simulatedRef: simulatedRef(),
      },
    };
  },

  async openDispute(_escrow: Escrow, by: Role, reason: string): Promise<StepResult> {
    await delay(700);
    return {
      event: {
        id: eventId(),
        label: "Dispute opened",
        detail: `Opened by the ${by}. Reason given: ${reason}`,
        at: Date.now(),
      },
    };
  },

  async resolveDispute(escrow, outcome): Promise<StepResult> {
    await delay(1000);
    return {
      event: {
        id: eventId(),
        label: outcome === "release" ? "Arbiter released to the seller" : "Arbiter refunded the buyer",
        detail:
          outcome === "release"
            ? `The arbiter reviewed the evidence and released ${escrow.amount} ${escrow.settlementAsset} for ${escrow.sellerName} to claim.`
            : `The arbiter reviewed the evidence and sent ${escrow.amount} ${escrow.settlementAsset} back to the buyer.`,
        at: Date.now(),
        simulatedRef: simulatedRef(),
      },
    };
  },

  async claim(escrow): Promise<StepResult> {
    await delay(1200);
    const sellerAddress = fakeAddress();
    return {
      event: {
        id: eventId(),
        label: "Seller claimed the money",
        detail: `${escrow.sellerName} claimed ${escrow.amount} ${escrow.settlementAsset} into a brand new wallet created from the claim link.`,
        at: Date.now(),
        simulatedRef: simulatedRef(),
      },
      chainPatch: { sellerAddress },
    };
  },
};
