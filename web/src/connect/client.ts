import {
  Address,
  BASE_FEE,
  nativeToScVal,
  Networks,
  Operation,
  rpc,
  scValToNative,
  Transaction,
  TransactionBuilder,
  xdr,
} from "@stellar/stellar-sdk";
import { canonicalListing, decodeListing } from "../chain/types";
import type { ListingMetadata } from "../chain/types";
import { assetForTokenContract, DEFAULT_CONNECT_CONFIG, supportedAssets, supportedPolicies } from "./registry";
import type {
  ChainEscrow,
  ConnectConfig,
  CreateIntentInput,
  DealPassportData,
  EvidenceReferenceInput,
  SupportedAsset,
  SupportedPolicies,
  TransactionVerification,
  WriteIntent,
} from "./types";
import { CHAIN_STATES, ConnectError } from "./types";

/**
 * Caparra Connect client.
 *
 * Reads are real: getEscrow, escrowCount, and passport assembly simulate
 * read only calls against the deployed testnet contract, and
 * verifyTransaction reads Horizon. Writes are intents only. An intent
 * describes the exact contract call and the account that must sign it, and
 * prepareIntentXdr turns it into unsigned transaction XDR for that account
 * to sign in their own wallet. This client holds no keys, signs nothing,
 * and submits nothing. The contract authorisation checks still decide
 * every call at submission time.
 */

export interface ConnectTransport {
  /** Simulate one read only contract call and return the native value. */
  simulate(functionName: "get_escrow" | "escrow_count", escrowId?: number): Promise<unknown>;
  /** GET JSON. Resolves with the HTTP status so callers can map 404 cleanly. */
  fetchJson(url: string): Promise<{ status: number; body: unknown }>;
  /** Prepare unsigned XDR for one contract call from a source account. */
  prepareXdr(functionName: string, args: xdr.ScVal[], sourceAddress: string): Promise<string>;
}

const PASSPHRASE = Networks.TESTNET;
const ADDRESS_PATTERN = /^[GC][A-Z2-7]{55}$/;
const ACCOUNT_PATTERN = /^G[A-Z2-7]{55}$/;
const HASH_PATTERN = /^[0-9a-f]{64}$/i;
const MAX_WINDOW_SECS = 90 * 24 * 3600;

export function isStellarAddress(value: string): boolean {
  return ADDRESS_PATTERN.test(value);
}

export function requireAddress(value: string, field: string): string {
  if (!isStellarAddress(value)) {
    throw new ConnectError(
      "invalid_address",
      `${field} must be a Stellar address of 56 characters starting with G or C.`,
    );
  }
  return value;
}

export function requireAccount(value: string, field: string): string {
  if (!ACCOUNT_PATTERN.test(value)) {
    throw new ConnectError(
      "invalid_address",
      `${field} must be a Stellar account address of 56 characters starting with G.`,
    );
  }
  return value;
}

export function requireEscrowId(value: number): number {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new ConnectError("invalid_escrow_id", "Escrow id must be a whole number of zero or more.");
  }
  return value;
}

function requireHashHex(value: string, field: string): string {
  if (!HASH_PATTERN.test(value)) {
    throw new ConnectError("invalid_hash", `${field} must be 64 hexadecimal characters.`);
  }
  return value.toLowerCase();
}

function requireAmountUnits(value: string): string {
  if (!/^\d+$/.test(value) || BigInt(value) <= 0n) {
    throw new ConnectError(
      "invalid_amount",
      "Amount must be a positive whole number of the smallest asset unit, as a decimal string.",
    );
  }
  return value;
}

/** Format smallest units for a 7 decimal asset without floating point. */
export function formatUnits(amountUnits: string, decimals = 7): string {
  const negative = amountUnits.startsWith("-");
  const digits = (negative ? amountUnits.slice(1) : amountUnits).padStart(decimals + 1, "0");
  const whole = digits.slice(0, digits.length - decimals);
  const fraction = digits.slice(digits.length - decimals).replace(/0+$/, "");
  return `${negative ? "-" : ""}${whole}${fraction ? `.${fraction}` : ""}`;
}

const toHex = (bytes: Uint8Array) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

interface RawChainEscrow {
  buyer: string | null;
  seller: string;
  arbiter: string;
  token: string;
  amount: bigint;
  state: number;
  ship_deadline: bigint;
  confirm_window_secs: bigint;
  confirm_deadline: bigint;
  dispute_deadline: bigint;
  fee_bps: number;
  fee_recipient: string;
  item_ref: Uint8Array;
}

/** Normalise the contract record into JSON safe types. Pure and unit tested. */
export function normaliseChainEscrow(raw: unknown, escrowId: number): ChainEscrow {
  const r = raw as Partial<RawChainEscrow> | null;
  if (!r || typeof r.seller !== "string" || typeof r.token !== "string") {
    throw new ConnectError("unexpected_chain_data", "The contract returned an escrow record this client cannot read.");
  }
  const stateCode = Number(r.state);
  const state = CHAIN_STATES[stateCode];
  if (!state) {
    throw new ConnectError("unexpected_chain_data", `The contract returned unknown escrow state ${stateCode}.`);
  }
  return {
    escrowId,
    state,
    stateCode,
    buyer: r.buyer ?? null,
    seller: r.seller,
    arbiter: String(r.arbiter),
    tokenContract: r.token,
    amountUnits: BigInt(r.amount as bigint).toString(),
    shipDeadlineUnix: Number(r.ship_deadline),
    confirmWindowSecs: Number(r.confirm_window_secs),
    confirmDeadlineUnix: Number(r.confirm_deadline),
    disputeDeadlineUnix: Number(r.dispute_deadline),
    feeBps: Number(r.fee_bps),
    feeRecipient: String(r.fee_recipient),
    itemRefHex: toHex(new Uint8Array(r.item_ref as Uint8Array)),
  };
}

const isoOrNull = (unix: number) => (unix > 0 ? new Date(unix * 1000).toISOString() : null);

/**
 * Assemble Deal Passport data from chain facts. Listing words are included
 * only when their hash matches the item reference stored on chain, the same
 * rule the product link reader enforces. Pure apart from the hash check,
 * which the caller supplies as a boolean after computing it.
 */
export function assemblePassport(
  escrow: ChainEscrow,
  cfg: ConnectConfig,
  listing: { words: ListingMetadata; verified: boolean } | null,
  readAt: Date = new Date(),
): DealPassportData {
  const asset = assetForTokenContract(escrow.tokenContract);
  const warnings: string[] = [];
  if (!asset) {
    warnings.push(
      "This escrow settles in an asset contract that is not in the supported registry. The contract proves the exact amount arrived, not that the asset has value. Verify the asset contract before funding.",
    );
  }
  if (escrow.feeBps !== cfg.standardFeeBps) {
    warnings.push(
      `This escrow carries a fee of ${escrow.feeBps} basis points, not the standard ${cfg.standardFeeBps}. Read the fee before funding.`,
    );
  }
  if (listing && !listing.verified) {
    warnings.push(
      "The listing words supplied with this passport do not hash to the value stored on chain, so they are not shown. Trust the contract terms, not the words.",
    );
  }
  if (escrow.state === "Disputed" && escrow.disputeDeadlineUnix > 0) {
    warnings.push(
      "This deal is disputed. If the arbiter does not resolve it by the dispute deadline, anyone can trigger the half and half fallback split.",
    );
  }
  return {
    passportId: `CAP ${cfg.contractId.slice(0, 8)} ${escrow.escrowId}`,
    network: cfg.network,
    contractId: cfg.contractId,
    escrowId: escrow.escrowId,
    state: escrow.state,
    parties: {
      buyer: escrow.buyer,
      seller: escrow.seller,
      arbiter: escrow.arbiter,
      feeRecipient: escrow.feeRecipient,
    },
    terms: {
      amountUnits: escrow.amountUnits,
      amountDisplay: asset?.decimals ? formatUnits(escrow.amountUnits, asset.decimals) : null,
      assetCode: asset?.code ?? null,
      tokenContract: escrow.tokenContract,
      assetSupported: asset !== null && asset.status === "tested",
      feeBps: escrow.feeBps,
      feeIsStandard: escrow.feeBps === cfg.standardFeeBps,
      shipDeadline: new Date(escrow.shipDeadlineUnix * 1000).toISOString(),
      confirmWindowSecs: escrow.confirmWindowSecs,
      confirmDeadline: isoOrNull(escrow.confirmDeadlineUnix),
      disputeDeadline: isoOrNull(escrow.disputeDeadlineUnix),
      itemRefHex: escrow.itemRefHex,
    },
    listing: listing
      ? { verified: listing.verified, words: listing.verified ? listing.words : null }
      : null,
    provenance: {
      source: "Stellar testnet contract read through Soroban RPC simulation. Nothing was signed or submitted.",
      readAt: readAt.toISOString(),
      explorerContractUrl: `${cfg.explorerContractBase}${cfg.contractId}`,
    },
    warnings,
  };
}

function intentBase(cfg: ConnectConfig): Pick<WriteIntent, "contractId" | "network"> {
  return { contractId: cfg.contractId, network: cfg.network };
}

/** Build a create intent. Pure validation mirrors the contract caps. */
export function buildCreateIntent(
  input: CreateIntentInput,
  cfg: ConnectConfig = DEFAULT_CONNECT_CONFIG,
  nowUnix: number = Math.floor(Date.now() / 1000),
): WriteIntent {
  const seller = requireAccount(input.seller, "Seller");
  const arbiter = requireAccount(input.arbiter, "Arbiter");
  const feeRecipient = requireAddress(input.feeRecipient, "Fee recipient");
  const tokenContract = requireAddress(
    input.tokenContract ?? supportedAssets()[0].tokenContract ?? "",
    "Settlement asset contract",
  );
  const amountUnits = requireAmountUnits(input.amountUnits);
  const feeBps = input.feeBps ?? cfg.standardFeeBps;
  if (seller === arbiter) {
    throw new ConnectError("invalid_parties", "Seller and arbiter must be different accounts.");
  }
  if (tokenContract === cfg.contractId || feeRecipient === cfg.contractId) {
    throw new ConnectError(
      "invalid_parties",
      "The escrow contract cannot be its own settlement asset or fee recipient.",
    );
  }
  if (!Number.isSafeInteger(input.shipDeadlineUnix) || input.shipDeadlineUnix <= nowUnix) {
    throw new ConnectError("invalid_deadline", "Ship deadline must be a future Unix time in seconds.");
  }
  if (input.shipDeadlineUnix > nowUnix + MAX_WINDOW_SECS) {
    throw new ConnectError("invalid_deadline", "Ship deadline can be at most 90 days out.");
  }
  if (
    !Number.isSafeInteger(input.confirmWindowSecs) ||
    input.confirmWindowSecs < 1 ||
    input.confirmWindowSecs > MAX_WINDOW_SECS
  ) {
    throw new ConnectError(
      "invalid_deadline",
      "Confirm window must be between 1 second and 90 days, in seconds.",
    );
  }
  if (!Number.isSafeInteger(feeBps) || feeBps < 0 || feeBps > 10_000) {
    throw new ConnectError("invalid_fee", "Fee must be between 0 and 10000 basis points.");
  }
  const itemRefHex = requireHashHex(input.itemRefHex, "Listing hash");
  const asset = assetForTokenContract(tokenContract);
  const warnings: string[] = [];
  if (!asset) {
    warnings.push(
      "The settlement asset contract is not in the supported registry. Buyers must verify it is the genuine asset before funding.",
    );
  }
  if (feeBps !== cfg.standardFeeBps) {
    warnings.push(`Fee is ${feeBps} basis points, not the standard ${cfg.standardFeeBps}.`);
  }
  return {
    ...intentBase(cfg),
    kind: "create",
    functionName: "create",
    escrowId: null,
    signerRole: "seller",
    requiredSigner: seller,
    args: [
      seller,
      seller,
      arbiter,
      tokenContract,
      amountUnits,
      input.shipDeadlineUnix,
      input.confirmWindowSecs,
      feeBps,
      feeRecipient,
      itemRefHex,
    ],
    summary: `Create an open escrow link for ${formatUnits(amountUnits)} ${asset?.code ?? "units of the chosen asset"}. No buyer is named. Whoever funds it becomes the buyer.`,
    warnings,
    preparable: true,
  };
}

function simpleIntent(
  cfg: ConnectConfig,
  kind: WriteIntent["kind"],
  functionName: string,
  escrowId: number,
  signerRole: WriteIntent["signerRole"],
  requiredSigner: string | null,
  args: WriteIntent["args"],
  summary: string,
  warnings: string[] = [],
): WriteIntent {
  return {
    ...intentBase(cfg),
    kind,
    functionName,
    escrowId: requireEscrowId(escrowId),
    signerRole,
    requiredSigner,
    args,
    summary,
    warnings,
    preparable: true,
  };
}

export function buildFundIntent(escrowId: number, buyer: string, cfg = DEFAULT_CONNECT_CONFIG): WriteIntent {
  const account = requireAccount(buyer, "Buyer");
  return simpleIntent(
    cfg, "fund", "fund", escrowId, "buyer", account, [escrowId, account],
    `Fund escrow ${escrowId} and become its buyer. The contract holds the money until the deal settles.`,
    ["Read the amount, asset, fee, and deadlines from the passport before signing. Funding accepts those exact terms."],
  );
}

export function buildMarkShippedIntent(escrowId: number, seller: string, cfg = DEFAULT_CONNECT_CONFIG): WriteIntent {
  const account = requireAccount(seller, "Seller");
  return simpleIntent(
    cfg, "markShipped", "mark_shipped", escrowId, "seller", account, [escrowId, account],
    `Mark escrow ${escrowId} shipped. This starts the confirm window.`,
  );
}

export function buildConfirmIntent(escrowId: number, buyer: string, cfg = DEFAULT_CONNECT_CONFIG): WriteIntent {
  const account = requireAccount(buyer, "Buyer");
  return simpleIntent(
    cfg, "confirmRelease", "confirm_release", escrowId, "buyer", account, [escrowId, account],
    `Confirm delivery for escrow ${escrowId}. The contract releases the money to the seller minus the stated fee.`,
  );
}

export function buildDisputeIntent(escrowId: number, caller: string, cfg = DEFAULT_CONNECT_CONFIG): WriteIntent {
  const account = requireAccount(caller, "Dispute caller");
  return simpleIntent(
    cfg, "dispute", "dispute", escrowId, "buyerOrSeller", account, [escrowId, account],
    `Open a dispute on escrow ${escrowId}. The money freezes and the arbiter has 30 days to decide before the half and half fallback can be triggered.`,
  );
}

export function buildResolveIntent(
  escrowId: number,
  arbiter: string,
  sellerBps: number,
  cfg = DEFAULT_CONNECT_CONFIG,
): WriteIntent {
  const account = requireAccount(arbiter, "Arbiter");
  if (!Number.isSafeInteger(sellerBps) || sellerBps < 0 || sellerBps > 10_000) {
    throw new ConnectError("invalid_split", "Seller share must be between 0 and 10000 basis points.");
  }
  return simpleIntent(
    cfg, "resolve", "resolve", escrowId, "arbiter", account, [escrowId, account, sellerBps],
    `Resolve escrow ${escrowId} with ${sellerBps} basis points to the seller and the rest to the buyer. No fee is taken on a dispute decision.`,
  );
}

export function buildExpireDisputeIntent(escrowId: number, cfg = DEFAULT_CONNECT_CONFIG): WriteIntent {
  return simpleIntent(
    cfg, "expireDispute", "expire_dispute", escrowId, "anyone", null, [escrowId],
    `Trigger the dispute expiry fallback for escrow ${escrowId}. It only succeeds after the 30 day dispute deadline and splits the money half and half.`,
  );
}

export function buildRefundExpiredIntent(escrowId: number, cfg = DEFAULT_CONNECT_CONFIG): WriteIntent {
  return simpleIntent(
    cfg, "refundExpired", "refund_expired", escrowId, "anyone", null, [escrowId],
    `Trigger the expiry refund for escrow ${escrowId}. It only succeeds when the ship deadline passed with no shipment marked, and it refunds the buyer in full.`,
  );
}

export function buildCancelIntent(escrowId: number, seller: string, cfg = DEFAULT_CONNECT_CONFIG): WriteIntent {
  const account = requireAccount(seller, "Seller");
  return simpleIntent(
    cfg, "cancel", "cancel", escrowId, "seller", account, [escrowId, account],
    `Cancel escrow ${escrowId}. Only an unfunded escrow can be cancelled, and only by its seller.`,
  );
}

/**
 * Evidence reference intent. The contract has no evidence store, so this
 * intent is deliberately not preparable as a transaction. It is the typed
 * record a hosted Connect API would accept and attach to the passport,
 * with the file itself staying on the submitter device. Labelled partial
 * until that API exists.
 */
export function buildEvidenceReferenceIntent(
  input: EvidenceReferenceInput,
  cfg = DEFAULT_CONNECT_CONFIG,
): WriteIntent {
  const submittedBy = requireAccount(input.submittedBy, "Evidence submitter");
  const fingerprintHex = requireHashHex(input.fingerprintHex, "Evidence fingerprint");
  const label = input.label.trim();
  if (label.length < 1 || label.length > 120) {
    throw new ConnectError("invalid_label", "Evidence label must be between 1 and 120 characters.");
  }
  return {
    ...intentBase(cfg),
    kind: "evidenceReference",
    functionName: null,
    escrowId: requireEscrowId(input.escrowId),
    signerRole: "submitter",
    requiredSigner: submittedBy,
    args: [input.escrowId, fingerprintHex, label, submittedBy],
    summary: `Record evidence fingerprint ${fingerprintHex.slice(0, 12)} for escrow ${input.escrowId}. The file itself never uploads.`,
    warnings: [
      "Partial: there is no hosted Connect API yet, so this reference cannot be submitted anywhere today. The fingerprint proves later that a file existed in this exact form.",
    ],
    preparable: false,
  };
}

/** Convert a preparable intent into contract call arguments. */
export function intentToScVals(intent: WriteIntent): xdr.ScVal[] {
  const addr = (v: string) => Address.fromString(v).toScVal();
  const u64 = (v: number) => nativeToScVal(BigInt(v), { type: "u64" });
  const u32 = (v: number) => nativeToScVal(v, { type: "u32" });
  const a = intent.args;
  switch (intent.kind) {
    case "create":
      return [
        addr(String(a[0])), addr(String(a[1])), addr(String(a[2])), addr(String(a[3])),
        nativeToScVal(BigInt(String(a[4])), { type: "i128" }),
        u64(Number(a[5])), u64(Number(a[6])), u32(Number(a[7])), addr(String(a[8])),
        xdr.ScVal.scvBytes(
          Uint8Array.from(String(a[9]).match(/.{2}/g) ?? [], (pair) => parseInt(pair, 16)),
        ),
      ];
    case "resolve":
      return [u64(Number(a[0])), addr(String(a[1])), u32(Number(a[2]))];
    case "expireDispute":
    case "refundExpired":
      return [u64(Number(a[0]))];
    case "evidenceReference":
      throw new ConnectError(
        "not_preparable",
        "An evidence reference is not a contract call and cannot be prepared as a transaction.",
      );
    default:
      return [u64(Number(a[0])), addr(String(a[1]))];
  }
}

/**
 * Verify a signed XDR is exactly the call an intent describes, before any
 * submission. This is the same guard the product wallet flow applies,
 * generalised to every intent kind.
 */
export function verifySignedIntentXdr(intent: WriteIntent, signedXdr: string, sourceAddress: string): void {
  requireAccount(sourceAddress, "Source account");
  if (!intent.preparable || !intent.functionName) {
    throw new ConnectError("not_preparable", "This intent is not a contract call, so no signed transaction can match it.");
  }
  let tx: Transaction;
  try {
    const parsed = TransactionBuilder.fromXDR(signedXdr, PASSPHRASE);
    if (!(parsed instanceof Transaction)) {
      throw new ConnectError("xdr_mismatch", "That signed transaction is a fee bump wrapper, not the call this intent describes.");
    }
    tx = parsed;
  } catch (error) {
    if (error instanceof ConnectError) throw error;
    throw new ConnectError("xdr_unreadable", "That signed transaction could not be read for this network.");
  }
  const reject = () => {
    throw new ConnectError(
      "xdr_mismatch",
      `That signed transaction is not the ${intent.functionName} call this intent describes, so it must not be submitted as this step.`,
    );
  };
  if (tx.source !== sourceAddress || tx.signatures.length === 0) reject();
  if (tx.operations.length !== 1) reject();
  const op = tx.operations[0] as {
    type?: string;
    func?: {
      invokeContract?: {
        contractAddress?: xdr.ScAddress;
        functionName?: { toString(): string };
        args?: xdr.ScVal[];
      };
    };
  };
  const call = op.func?.invokeContract;
  if (op.type !== "invokeHostFunction" || !call?.contractAddress) reject();
  const contractAddress = Address.fromScAddress(call!.contractAddress!).toString();
  if (contractAddress !== intent.contractId || call!.functionName?.toString() !== intent.functionName) {
    reject();
  }
  const expected = intentToScVals(intent).map((v) => v.toXDR("base64"));
  const actual = (call!.args ?? []).map((v) => v.toXDR("base64"));
  if (expected.length !== actual.length || expected.some((v, i) => v !== actual[i])) reject();
}

function defaultTransport(cfg: ConnectConfig): ConnectTransport {
  const server = new rpc.Server(cfg.rpcUrl);
  return {
    async simulate(functionName, escrowId) {
      const account = await server.getAccount(cfg.readSourceAccount);
      const args = escrowId === undefined ? [] : [nativeToScVal(BigInt(escrowId), { type: "u64" })];
      const tx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: PASSPHRASE })
        .addOperation(Operation.invokeContractFunction({ contract: cfg.contractId, function: functionName, args }))
        .setTimeout(60)
        .build();
      const sim = await server.simulateTransaction(tx);
      if (rpc.Api.isSimulationError(sim)) {
        throw new ConnectError(
          /#2\b|NotFound/.test(sim.error) ? "escrow_not_found" : "read_failed",
          `Could not read from the contract: ${sim.error}`,
        );
      }
      return scValToNative(sim.result!.retval);
    },
    async fetchJson(url) {
      const res = await fetch(url);
      let body: unknown = null;
      try {
        body = await res.json();
      } catch {
        body = null;
      }
      return { status: res.status, body };
    },
    async prepareXdr(functionName, args, sourceAddress) {
      const account = await server.getAccount(sourceAddress);
      const tx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: PASSPHRASE })
        .addOperation(Operation.invokeContractFunction({ contract: cfg.contractId, function: functionName, args }))
        .setTimeout(300)
        .build();
      const prepared = await server.prepareTransaction(tx);
      return prepared.toXDR();
    },
  };
}

export class CaparraConnect {
  readonly config: ConnectConfig;
  private readonly transport: ConnectTransport;

  constructor(config: ConnectConfig = DEFAULT_CONNECT_CONFIG, transport?: ConnectTransport) {
    this.config = config;
    this.transport = transport ?? defaultTransport(config);
  }

  supportedAssets(): SupportedAsset[] {
    return supportedAssets();
  }

  supportedPolicies(): SupportedPolicies {
    return supportedPolicies(this.config);
  }

  private async read<T>(run: () => Promise<T>): Promise<T> {
    try {
      return await run();
    } catch (error) {
      if (error instanceof ConnectError) throw error;
      // The SDK surfaces an unreachable RPC and a missing read source
      // account through similar errors. Either way the reader needs the
      // same plain answer: the read did not happen, try again.
      throw new ConnectError(
        "network_unavailable",
        "Stellar testnet could not be reached for this read. Check the connection and try again.",
      );
    }
  }

  async escrowCount(): Promise<number> {
    const value = await this.read(() => this.transport.simulate("escrow_count"));
    return Number(value as bigint);
  }

  async getEscrow(escrowId: number): Promise<ChainEscrow> {
    requireEscrowId(escrowId);
    const raw = await this.read(() => this.transport.simulate("get_escrow", escrowId));
    return normaliseChainEscrow(raw, escrowId);
  }

  /**
   * Passport data for one escrow, read from chain. Pass the encoded listing
   * words from a share link and they are shown only when the hash matches.
   */
  async getPassport(escrowId: number, encodedListing?: string): Promise<DealPassportData> {
    const escrow = await this.getEscrow(escrowId);
    let listing: { words: ListingMetadata; verified: boolean } | null = null;
    if (encodedListing) {
      const words = decodeListing(encodedListing);
      if (words) {
        const digest = new Uint8Array(
          await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonicalListing(words))),
        );
        listing = { words, verified: toHex(digest) === escrow.itemRefHex };
      }
    }
    return assemblePassport(escrow, this.config, listing);
  }

  async verifyTransaction(hash: string): Promise<TransactionVerification> {
    const clean = requireHashHex(hash, "Transaction hash");
    const explorerUrl = `${this.config.explorerTxBase}${clean}`;
    let result: { status: number; body: unknown };
    try {
      result = await this.transport.fetchJson(`${this.config.horizonUrl}/transactions/${clean}`);
    } catch {
      throw new ConnectError("network_unavailable", "Horizon could not be reached to verify that transaction.");
    }
    if (result.status === 404) {
      return {
        hash: clean, found: false, successful: null, ledger: null, createdAt: null,
        sourceAccount: null, feeChargedStroops: null, operationCount: null, explorerUrl,
      };
    }
    if (result.status !== 200 || !result.body || typeof result.body !== "object") {
      throw new ConnectError("network_unavailable", `Horizon answered with status ${result.status} while verifying that transaction.`);
    }
    const body = result.body as Record<string, unknown>;
    return {
      hash: clean,
      found: true,
      successful: typeof body.successful === "boolean" ? body.successful : null,
      ledger: typeof body.ledger === "number" ? body.ledger : null,
      createdAt: typeof body.created_at === "string" ? body.created_at : null,
      sourceAccount: typeof body.source_account === "string" ? body.source_account : null,
      feeChargedStroops: typeof body.fee_charged === "string" ? body.fee_charged : null,
      operationCount: typeof body.operation_count === "number" ? body.operation_count : null,
      explorerUrl,
    };
  }

  createIntent(input: CreateIntentInput): WriteIntent {
    return buildCreateIntent(input, this.config);
  }
  fundIntent(escrowId: number, buyer: string): WriteIntent {
    return buildFundIntent(escrowId, buyer, this.config);
  }
  markShippedIntent(escrowId: number, seller: string): WriteIntent {
    return buildMarkShippedIntent(escrowId, seller, this.config);
  }
  confirmIntent(escrowId: number, buyer: string): WriteIntent {
    return buildConfirmIntent(escrowId, buyer, this.config);
  }
  disputeIntent(escrowId: number, caller: string): WriteIntent {
    return buildDisputeIntent(escrowId, caller, this.config);
  }
  resolveIntent(escrowId: number, arbiter: string, sellerBps: number): WriteIntent {
    return buildResolveIntent(escrowId, arbiter, sellerBps, this.config);
  }
  expireDisputeIntent(escrowId: number): WriteIntent {
    return buildExpireDisputeIntent(escrowId, this.config);
  }
  refundExpiredIntent(escrowId: number): WriteIntent {
    return buildRefundExpiredIntent(escrowId, this.config);
  }
  cancelIntent(escrowId: number, seller: string): WriteIntent {
    return buildCancelIntent(escrowId, seller, this.config);
  }
  evidenceReferenceIntent(input: EvidenceReferenceInput): WriteIntent {
    return buildEvidenceReferenceIntent(input, this.config);
  }

  /**
   * Turn an intent into unsigned transaction XDR for the required signer to
   * sign in their own wallet. For open calls the caller names the source
   * account that will trigger them. Nothing is signed or submitted here.
   */
  async prepareIntentXdr(intent: WriteIntent, sourceAddress: string): Promise<string> {
    requireAccount(sourceAddress, "Source account");
    if (!intent.preparable || !intent.functionName) {
      throw new ConnectError("not_preparable", "This intent is not a contract call and has no transaction to prepare.");
    }
    if (intent.requiredSigner && intent.requiredSigner !== sourceAddress) {
      throw new ConnectError(
        "signer_mismatch",
        `This intent must be signed by ${intent.requiredSigner}, not by the source account supplied.`,
      );
    }
    return this.read(() =>
      this.transport.prepareXdr(intent.functionName!, intentToScVals(intent), sourceAddress),
    );
  }

  verifySignedIntent(intent: WriteIntent, signedXdr: string, sourceAddress: string): void {
    verifySignedIntentXdr(intent, signedXdr, sourceAddress);
  }
}
