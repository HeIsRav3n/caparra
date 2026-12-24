export type ChainMode = "simulation" | "testnet";

export type EscrowStatus =
  | "created"
  | "funded"
  | "shipped"
  | "claimable"
  | "claimed"
  | "disputed"
  | "resolved"
  | "refunded"
  | "cancelled";

export type Role = "buyer" | "seller" | "arbiter";

export interface TimelineEvent {
  id: string;
  label: string;
  detail: string;
  at: number;
  /** Real testnet transaction hash. Absent for off chain steps and simulation. */
  txHash?: string;
  /** Fake reference produced by the simulation adapter. Never a real hash. */
  simulatedRef?: string;
}

/** Terms chosen at creation. Deadlines are enforced by the contract. */
export interface EscrowTerms {
  /** Days the seller has to ship after creation. Contract cap is 90. */
  shipDays: number;
  /** Days after shipping before the money can release on its own. */
  confirmDays: number;
  /** Plain words for how a dispute is decided, shown before funding. */
  disputePolicy: string;
  /** Template that shaped these terms, where one was used. */
  templateId?: string;
  /** Milestone checkpoints from the template. Guidance, not contract state. */
  milestones?: Array<{ label: string; detail: string }>;
}

/** A locally recorded evidence fingerprint. The file itself never uploads. */
export interface EvidenceItem {
  id: string;
  label: string;
  /** SHA 256 hex of the file bytes or note text, computed in the browser. */
  hash: string;
  note: string;
  by: Role;
  at: number;
  fileName?: string;
  fileSize?: number;
}

export interface Escrow {
  id: string;
  item: string;
  description: string;
  /** Amount held in escrow, in the settlement asset. */
  amount: number;
  settlementAsset: string;
  sellerName: string;
  sellerCity: string;
  sellerContact: string;
  /** Optional listing photo link, carried in the share link metadata. */
  imageUrl?: string;
  buyerName: string;
  mode: ChainMode;
  status: EscrowStatus;
  createdAt: number;
  disputeReason?: string;
  disputeBy?: Role;
  disputeCategory?: string;
  disputeOpenedAt?: number;
  /** The other party answer, recorded locally in Resolve. */
  disputeResponse?: string;
  disputeResponseBy?: Role;
  terms?: EscrowTerms;
  evidence?: EvidenceItem[];
  /** Asset the buyer actually paid with, once funded. */
  paidWith?: string;
  paidAmount?: number;
  /** True when this sale was loaded from chain on a device that did not create it. */
  remote?: boolean;
  /**
   * Listing metadata carried in the share link, checked against the hash
   * stored on chain. True means the words in the link match the hash the
   * seller committed at creation. Settlement never trusts the metadata:
   * amount, parties and state always come from the contract.
   */
  metadataVerified?: boolean;
  events: TimelineEvent[];
  chain: {
    /** Escrow id inside the Soroban contract (testnet mode). */
    contractEscrowId?: number;
    buyerAddress?: string;
    /** Contract address in testnet mode; simulated address in simulation. */
    escrowAddress?: string;
    sellerAddress?: string;
    arbiterAddress?: string;
    /**
     * Demo keys, testnet only, generated in the browser and kept in local
     * storage so a judge can finish the loop with no wallet. Custody of the
     * money itself belongs to the Soroban contract, never to these keys:
     * they only sign the role calls the contract authorises. Production
     * keys belong in smart accounts, not in a web page.
     */
    buyerSecret?: string;
    sellerSecret?: string;
    arbiterSecret?: string;
    /** SHA-256 hash of the optional one-time claim code. Never the code. */
    claimCodeHash?: string;
    claimCodeExpiresAt?: number;
    claimCodeUsedAt?: number;
  };
}

export interface CreateInput {
  item: string;
  description: string;
  amount: number;
  settlementAsset: string;
  sellerName: string;
  sellerCity: string;
  sellerContact: string;
  imageUrl?: string;
  terms?: EscrowTerms;
}

/** Listing words carried in a share link so a fresh device shows the real sale. */
export interface ListingMetadata {
  item: string;
  description: string;
  sellerName: string;
  sellerCity: string;
  sellerContact: string;
  imageUrl?: string;
}

/**
 * Canonical listing text. Its SHA-256 is stored on chain as item_ref at
 * creation, so any device can check link metadata against the chain.
 */
export function canonicalListing(m: ListingMetadata): string {
  return JSON.stringify([
    m.item, m.description, m.sellerName, m.sellerCity, m.sellerContact, m.imageUrl ?? "",
  ]);
}

export function encodeListing(m: ListingMetadata): string {
  // Pick the listing fields explicitly. Never serialize a whole escrow:
  // it carries demo role keys that must never ride in a share link.
  const listing: ListingMetadata = {
    item: m.item,
    description: m.description,
    sellerName: m.sellerName,
    sellerCity: m.sellerCity,
    sellerContact: m.sellerContact,
    imageUrl: m.imageUrl,
  };
  const bytes = new TextEncoder().encode(JSON.stringify(listing));
  let bin = "";
  bytes.forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodeListing(encoded: string): ListingMetadata | null {
  // Cap before decoding: a share link is untrusted input, and an oversized
  // metadata blob must not make the buyer device decode megabytes.
  if (encoded.length > 8192) return null;
  try {
    const bin = atob(encoded.replace(/-/g, "+").replace(/_/g, "/"));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const parsed = JSON.parse(new TextDecoder().decode(bytes)) as Partial<ListingMetadata>;
    if (typeof parsed.item !== "string" || typeof parsed.sellerName !== "string") return null;
    return {
      item: parsed.item.slice(0, 200),
      description: String(parsed.description ?? "").slice(0, 1000),
      sellerName: parsed.sellerName.slice(0, 100),
      sellerCity: String(parsed.sellerCity ?? "").slice(0, 100),
      sellerContact: String(parsed.sellerContact ?? "").slice(0, 200),
      imageUrl: typeof parsed.imageUrl === "string" && /^https:\/\//.test(parsed.imageUrl)
        ? parsed.imageUrl.slice(0, 500)
        : undefined,
    };
  } catch {
    return null;
  }
}

export interface StepResult {
  event: TimelineEvent;
  /** Extra timeline entries, for example a path payment before funding. */
  extraEvents?: TimelineEvent[];
  chainPatch?: Partial<Escrow["chain"]>;
  paidWith?: string;
  paidAmount?: number;
}

/**
 * The chain layer seam. The UI talks only to this interface. Simulation is
 * local and labelled; testnet calls the deployed Soroban escrow contract.
 */
export interface ChainAdapter {
  readonly mode: ChainMode;
  /** Create the sale. Testnet: seller demo account + contract create call. */
  prepare(escrow: Escrow): Promise<StepResult>;
  /** Open funding: whoever opens the link funds it and becomes the buyer. */
  fund(escrow: Escrow, payAsset: string, payAmount: number): Promise<StepResult>;
  markShipped(escrow: Escrow): Promise<StepResult>;
  confirmDelivery(escrow: Escrow): Promise<StepResult>;
  openDispute(escrow: Escrow, by: Role, reason: string): Promise<StepResult>;
  resolveDispute(escrow: Escrow, outcome: "release" | "refund"): Promise<StepResult>;
  /** Seller secures the wallet the link created and verifies the payout. */
  claim(escrow: Escrow): Promise<StepResult>;
  /**
   * Read an escrow straight from chain by contract id, for a shared link
   * opened on a device with no local sale data. Testnet only.
   */
  readChain?(contractEscrowId: number, metadata?: string): Promise<Escrow>;
  /**
   * Own wallet path (testnet): build the unsigned transaction XDR for a
   * buyer action so the buyer can sign it in Freighter or any Stellar
   * wallet. The zero setup demo account path stays the default.
   */
  prepareWalletTx?(escrow: Escrow, action: "fund" | "confirm", address: string): Promise<string>;
  /** Submit a buyer signed XDR from prepareWalletTx and record the step. */
  submitWalletTx?(
    escrow: Escrow,
    action: "fund" | "confirm",
    signedXdr: string,
    address: string,
  ): Promise<StepResult>;
  /** Current on-chain status for a local testnet sale, or null if unreadable. */
  syncStatus?(escrow: Escrow): Promise<EscrowStatus | null>;
  /**
   * Read the newest escrows straight from chain for the dashboard, so a
   * fresh visitor sees real testnet state instead of device local zeros.
   * Bounded by `limit`. Public chain facts only: listing words are not on
   * chain (only their hash is), so items carry generic testnet labels.
   */
  readChainIndex?(limit: number): Promise<ChainIndexResult>;
}

/** Result of a bounded chain index read for the dashboard. */
export interface ChainIndexResult {
  /** Total escrows that exist on the contract. */
  totalOnChain: number;
  /** Newest escrows read, newest contract id first. */
  escrows: Escrow[];
  /** When this snapshot was read from chain, epoch ms. */
  readAt: number;
}

export function newId(): string {
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  let out = "";
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  for (const b of bytes) out += alphabet[b % alphabet.length];
  return out;
}

export function eventId(): string {
  return newId() + newId();
}
