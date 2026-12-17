import type { ChainAdapter, ChainMode, CreateInput, Escrow, EscrowStatus, Role } from "./chain/types";
import { newId } from "./chain/types";
import { simulationAdapter } from "./chain/simulation";

const STORAGE_KEY = "caparra.escrows.v1";

/**
 * The testnet adapter pulls in the Stellar SDK, so it loads on demand.
 * Simulation judges on slow phones never download it.
 */
export async function adapterFor(mode: ChainMode): Promise<ChainAdapter> {
  if (mode === "testnet") {
    const { testnetAdapter } = await import("./chain/testnet");
    return testnetAdapter;
  }
  return simulationAdapter;
}

export function loadEscrows(): Escrow[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Escrow[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveEscrows(escrows: Escrow[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(escrows));
  } catch {
    // Storage can be unavailable in private browsing. The app still works
    // for the current session from memory.
  }
}

export async function createEscrow(input: CreateInput, mode: ChainMode): Promise<Escrow> {
  const escrow: Escrow = {
    id: newId(),
    item: input.item,
    description: input.description,
    amount: input.amount,
    settlementAsset: mode === "testnet" ? "XLM" : input.settlementAsset,
    sellerName: input.sellerName,
    sellerCity: input.sellerCity,
    sellerContact: input.sellerContact,
    imageUrl: input.imageUrl,
    terms: input.terms,
    evidence: [],
    buyerName: "",
    mode,
    status: "created",
    createdAt: Date.now(),
    events: [],
    chain: {},
  };
  const result = await (await adapterFor(mode)).prepare(escrow);
  escrow.events = [result.event];
  escrow.chain = { ...escrow.chain, ...result.chainPatch };
  return escrow;
}

function apply(escrow: Escrow, status: EscrowStatus, result: Awaited<ReturnType<ChainAdapter["fund"]>>): Escrow {
  return {
    ...escrow,
    status,
    events: [...escrow.events, ...(result.extraEvents ?? []), result.event],
    chain: { ...escrow.chain, ...result.chainPatch },
    paidWith: result.paidWith ?? escrow.paidWith,
    paidAmount: result.paidAmount ?? escrow.paidAmount,
  };
}

export async function fundEscrow(escrow: Escrow, payAsset: string, payAmount: number, buyerName: string): Promise<Escrow> {
  const result = await (await adapterFor(escrow.mode)).fund(escrow, payAsset, payAmount);
  return { ...apply(escrow, "funded", result), buyerName: buyerName || escrow.buyerName };
}

export async function shipEscrow(escrow: Escrow): Promise<Escrow> {
  return apply(escrow, "shipped", await (await adapterFor(escrow.mode)).markShipped(escrow));
}

export async function confirmEscrow(escrow: Escrow): Promise<Escrow> {
  return apply(escrow, "claimable", await (await adapterFor(escrow.mode)).confirmDelivery(escrow));
}

export async function disputeEscrow(
  escrow: Escrow,
  by: Role,
  reason: string,
  category = "Something else",
): Promise<Escrow> {
  const result = await (await adapterFor(escrow.mode)).openDispute(escrow, by, reason);
  return {
    ...apply(escrow, "disputed", result),
    disputeReason: reason,
    disputeBy: by,
    disputeCategory: category,
    disputeOpenedAt: Date.now(),
  };
}

export async function resolveEscrow(escrow: Escrow, outcome: "release" | "refund"): Promise<Escrow> {
  const result = await (await adapterFor(escrow.mode)).resolveDispute(escrow, outcome);
  return apply(escrow, outcome === "release" ? "claimable" : "refunded", result);
}

export async function claimEscrow(escrow: Escrow): Promise<Escrow> {
  return apply(escrow, "claimed", await (await adapterFor(escrow.mode)).claim(escrow));
}

/**
 * Load a testnet sale from chain by contract escrow id, for a shared link
 * opened on a device that never created it. Open funding then works from
 * that device: funding generates the buyer account there.
 */
export async function readRemoteEscrow(contractEscrowId: number, metadata?: string): Promise<Escrow> {
  const adapter = await adapterFor("testnet");
  if (!adapter.readChain) throw new Error("Chain reading is unavailable.");
  return adapter.readChain(contractEscrowId, metadata);
}

/** Own wallet path: unsigned XDR for the buyer to sign in their wallet. */
export async function prepareWalletTx(
  escrow: Escrow,
  action: "fund" | "confirm",
  address: string,
): Promise<string> {
  const adapter = await adapterFor(escrow.mode);
  if (!adapter.prepareWalletTx) throw new Error("Own wallet signing runs in testnet mode.");
  return adapter.prepareWalletTx(escrow, action, address);
}

/** Submit the buyer signed XDR and apply the resulting step. */
export async function submitWalletTx(
  escrow: Escrow,
  action: "fund" | "confirm",
  signedXdr: string,
  address: string,
  buyerName = "",
): Promise<Escrow> {
  const adapter = await adapterFor(escrow.mode);
  if (!adapter.submitWalletTx) throw new Error("Own wallet signing runs in testnet mode.");
  const result = await adapter.submitWalletTx(escrow, action, signedXdr, address);
  const next = apply(escrow, action === "fund" ? "funded" : "claimable", result);
  return buyerName ? { ...next, buyerName } : next;
}

/** Refresh a local testnet sale status from chain. Returns null if unreadable. */
export async function syncEscrowStatus(escrow: Escrow): Promise<EscrowStatus | null> {
  if (escrow.mode !== "testnet") return null;
  const adapter = await adapterFor("testnet");
  return adapter.syncStatus ? adapter.syncStatus(escrow) : null;
}

/** Simulated conversion quotes for the pay in any asset picker. */
export const QUOTES: Record<string, number> = {
  USDC: 1,
  XLM: 6.4,
  EURC: 0.92,
};

export function quotePayAmount(amount: number, settlementAsset: string, payAsset: string): number {
  const settleRate = QUOTES[settlementAsset] ?? 1;
  const payRate = QUOTES[payAsset] ?? 1;
  const usdValue = amount / settleRate;
  return Math.round(usdValue * payRate * 100) / 100;
}
