import type { ChainAdapter, ChainIndexResult, ChainMode, CreateInput, Escrow, EscrowStatus, Role } from "./chain/types";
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

const LIVE_CACHE_KEY = "caparra.liveIndex.v1";
const LIVE_CACHE_MS = 60_000;
export const LIVE_DEAL_LIMIT = 24;

function readLiveCache(): ChainIndexResult | null {
  try {
    const raw = sessionStorage.getItem(LIVE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ChainIndexResult;
    if (!parsed || !Array.isArray(parsed.escrows) || typeof parsed.readAt !== "number") return null;
    return Date.now() - parsed.readAt < LIVE_CACHE_MS ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Newest real testnet escrows for the dashboard, read from chain on
 * overview load and cached briefly in session storage so flipping
 * between pages does not refetch. `force` skips the cache for retry.
 */
export async function loadLiveDeals(force = false): Promise<ChainIndexResult> {
  if (!force) {
    const cached = readLiveCache();
    if (cached) return cached;
  }
  const adapter = await adapterFor("testnet");
  if (!adapter.readChainIndex) throw new Error("Live testnet reading is unavailable.");
  const result = await adapter.readChainIndex(LIVE_DEAL_LIMIT);
  try {
    sessionStorage.setItem(LIVE_CACHE_KEY, JSON.stringify(result));
  } catch {
    // Private browsing can refuse session storage. The read still counts.
  }
  return result;
}

/**
 * Merge device deals with live chain deals for the dashboard. A deal
 * created on this device also exists on chain, so dedupe by contract
 * escrow id and keep the device copy, which carries the listing words
 * and timeline. Simulation deals never collide: they have no contract id.
 */
export function mergeDeals(device: Escrow[], live: Escrow[]): Escrow[] {
  const deviceContractIds = new Set(
    device
      .map((escrow) => escrow.chain.contractEscrowId)
      .filter((id): id is number => id !== undefined),
  );
  const seen = new Set<number>();
  const fresh = live.filter((escrow) => {
    const id = escrow.chain.contractEscrowId;
    if (id === undefined || deviceContractIds.has(id) || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
  return [...device, ...fresh];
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
