/**
 * Caparra Connect types.
 *
 * Connect is the typed client layer over the open escrow contract. It reads
 * real chain state and describes write intents that the caller signs with
 * their own wallet or account. It never holds keys, never signs, and never
 * submits a transaction on its own. There is no hosted Caparra backend in
 * this build, so anything that needs one is labelled planned in the docs.
 */

export type ConnectNetwork = "testnet";

export interface ConnectConfig {
  network: ConnectNetwork;
  contractId: string;
  rpcUrl: string;
  horizonUrl: string;
  explorerTxBase: string;
  explorerContractBase: string;
  /** Existing account used only as the simulation source for reads. Signs nothing. */
  readSourceAccount: string;
  /** Standard platform fee in basis points that the product surfaces pin. */
  standardFeeBps: number;
}

export type ChainStateName =
  | "Created"
  | "Funded"
  | "Shipped"
  | "Released"
  | "Disputed"
  | "Resolved"
  | "Refunded"
  | "Cancelled";

export const CHAIN_STATES: ChainStateName[] = [
  "Created",
  "Funded",
  "Shipped",
  "Released",
  "Disputed",
  "Resolved",
  "Refunded",
  "Cancelled",
];

/** Raw escrow record as stored by the contract, normalised to JSON safe types. */
export interface ChainEscrow {
  escrowId: number;
  state: ChainStateName;
  stateCode: number;
  buyer: string | null;
  seller: string;
  arbiter: string;
  /** Settlement asset contract address chosen at creation. */
  tokenContract: string;
  /** Amount in the smallest unit of the settlement asset, as a decimal string. */
  amountUnits: string;
  shipDeadlineUnix: number;
  confirmWindowSecs: number;
  /** Zero before shipment. */
  confirmDeadlineUnix: number;
  /** Zero before a dispute opens. */
  disputeDeadlineUnix: number;
  feeBps: number;
  feeRecipient: string;
  /** Hex of the 32 byte listing hash committed at creation. */
  itemRefHex: string;
}

export type AssetSupportStatus = "tested" | "standin" | "planned" | "simulation";

export interface SupportedAsset {
  code: string;
  role: string;
  status: AssetSupportStatus;
  statusLabel: string;
  detail: string;
  decimals: number | null;
  /** Stellar Asset Contract address on testnet, where one is wired. */
  tokenContract: string | null;
  trustlineRequired: boolean | null;
}

export interface SupportedPolicies {
  standardFeeBps: number;
  feeAppliesOn: string;
  maxShipWindowDays: number;
  confirmWindow: string;
  disputeWindowDays: number;
  disputeExpiryFallback: string;
  openFunding: string;
  adminPowers: string;
}

export interface PassportListing {
  /** True only when the supplied listing words hash to the on chain item reference. */
  verified: boolean;
  /** Listing words are included only when verified. Unverified words are never echoed. */
  words: {
    item: string;
    description: string;
    sellerName: string;
    sellerCity: string;
    sellerContact: string;
    imageUrl?: string;
  } | null;
}

/**
 * Deal Passport data assembled from chain facts. Verified chain facts and
 * submitted claims stay separate, exactly as in the product passport view.
 */
export interface DealPassportData {
  passportId: string;
  network: ConnectNetwork;
  contractId: string;
  escrowId: number;
  state: ChainStateName;
  parties: { buyer: string | null; seller: string; arbiter: string; feeRecipient: string };
  terms: {
    amountUnits: string;
    /** Human amount when the settlement asset is a known 7 decimal asset, else null. */
    amountDisplay: string | null;
    assetCode: string | null;
    tokenContract: string;
    assetSupported: boolean;
    feeBps: number;
    feeIsStandard: boolean;
    shipDeadline: string;
    confirmWindowSecs: number;
    confirmDeadline: string | null;
    disputeDeadline: string | null;
    itemRefHex: string;
  };
  listing: PassportListing | null;
  provenance: {
    source: string;
    readAt: string;
    explorerContractUrl: string;
  };
  /** Plain warnings a reader must see before trusting or funding this deal. */
  warnings: string[];
}

export interface TransactionVerification {
  hash: string;
  found: boolean;
  successful: boolean | null;
  ledger: number | null;
  createdAt: string | null;
  sourceAccount: string | null;
  feeChargedStroops: string | null;
  operationCount: number | null;
  explorerUrl: string;
}

export type WriteIntentKind =
  | "create"
  | "fund"
  | "markShipped"
  | "confirmRelease"
  | "dispute"
  | "resolve"
  | "expireDispute"
  | "refundExpired"
  | "cancel"
  | "evidenceReference";

export type SignerRole = "seller" | "buyer" | "arbiter" | "buyerOrSeller" | "anyone" | "submitter";

/**
 * A write intent is a complete, typed description of one contract call that
 * still needs the authorised account to sign it. Building an intent moves
 * no money. The contract checks the signer role again at submission, so an
 * intent can never widen what an account is allowed to do.
 */
export interface WriteIntent {
  kind: WriteIntentKind;
  /** Contract function name, or null for the off chain evidence reference. */
  functionName: string | null;
  contractId: string;
  network: ConnectNetwork;
  escrowId: number | null;
  signerRole: SignerRole;
  /** Address that must sign, where the intent names one. Null for open calls. */
  requiredSigner: string | null;
  /** JSON safe argument values in contract argument order. */
  args: Array<string | number | boolean | null>;
  summary: string;
  warnings: string[];
  /** True when the intent can be turned into unsigned transaction XDR. */
  preparable: boolean;
}

export interface CreateIntentInput {
  seller: string;
  arbiter: string;
  /** Settlement asset contract. Defaults to the tested native XLM contract on testnet. */
  tokenContract?: string;
  amountUnits: string;
  shipDeadlineUnix: number;
  confirmWindowSecs: number;
  feeBps?: number;
  feeRecipient: string;
  /** Hex of the 32 byte listing hash. */
  itemRefHex: string;
}

export interface EvidenceReferenceInput {
  escrowId: number;
  /** SHA 256 hex fingerprint of the evidence file or note. The file never uploads. */
  fingerprintHex: string;
  label: string;
  submittedBy: string;
}

export class ConnectError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "ConnectError";
    this.code = code;
  }
}
