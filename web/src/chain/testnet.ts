import {
  Address,
  Asset,
  authorizeEntry,
  BASE_FEE,
  Horizon,
  Keypair,
  nativeToScVal,
  Networks,
  Operation,
  rpc,
  scValToNative,
  Transaction,
  TransactionBuilder,
  xdr,
} from "@stellar/stellar-sdk";
import { config, sellerNet } from "../config";
import type { ChainAdapter, ChainIndexResult, Escrow, EscrowStatus, Role, StepResult } from "./types";
import { canonicalListing, decodeListing, eventId, newId } from "./types";

/**
 * Stellar testnet adapter: every step is a real call to the deployed
 * Soroban escrow contract (config.contractId). The contract custodies the
 * money; browser generated demo keys only sign the role calls the
 * contract authorises, so a judge needs no wallet and no setup.
 *
 * Open funding: no buyer is named when the link is created. Whoever opens
 * the link and funds it becomes the buyer, on any device. A shared link
 * carries the contract escrow id, so a fresh device reads the sale state
 * straight from chain (readChain) even with no local data.
 *
 * Paying in another asset runs here too: the buyer can fund with DEMO, a
 * testnet stand in asset seeded fresh for the sale because testnet has no
 * guaranteed stablecoin liquidity. A classic path payment strict receive
 * converts DEMO into the exact XLM settlement amount, then the contract
 * fund call runs. The mechanism is the production one; the asset and its
 * seeded liquidity are the demo part, and the UI says so.
 *
 * Buyers with their own testnet wallet can fund and confirm by signing
 * the transaction XDR in Freighter or any Stellar wallet. The zero setup
 * demo account path stays the default for judges.
 *
 * Demo keys in browser storage are a judge convenience, not production
 * custody.
 */

const PASSPHRASE = Networks.TESTNET;
const rpcServer = new rpc.Server(config.rpcUrl);
const horizon = new Horizon.Server(config.horizonUrl);
const NATIVE_SAC = Asset.native().contractId(PASSPHRASE);
const STROOPS = 10_000_000;

const addr = (publicKey: string) => Address.fromString(publicKey).toScVal();
const u64 = (n: number) => nativeToScVal(BigInt(n), { type: "u64" });
const u32 = (n: number) => nativeToScVal(n, { type: "u32" });
const i128 = (n: bigint) => nativeToScVal(n, { type: "i128" });

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function friendbotFund(publicKey: string): Promise<void> {
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    const res = await fetch(`${config.friendbotUrl}?addr=${encodeURIComponent(publicKey)}`);
    if (res.ok) return;
    if (attempt === 4) {
      throw new Error("Friendbot could not fund a demo account. Wait a few seconds and try again.");
    }
    await sleep(2500 * attempt);
  }
}

async function listingDigest(escrow: Escrow): Promise<Uint8Array> {
  const text = canonicalListing(escrow);
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
}

async function itemRef(escrow: Escrow): Promise<xdr.ScVal> {
  return xdr.ScVal.scvBytes(await listingDigest(escrow));
}

const toHex = (bytes: Uint8Array) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

/** Classic transaction via Horizon, signed by the given keypairs. */
async function classicTx(
  source: Keypair,
  operations: xdr.Operation[],
  signers: Keypair[],
): Promise<string> {
  const account = await horizon.loadAccount(source.publicKey());
  const builder = new TransactionBuilder(account, {
    fee: String(Number(BASE_FEE) * operations.length),
    networkPassphrase: PASSPHRASE,
  });
  for (const op of operations) builder.addOperation(op);
  const tx = builder.setTimeout(120).build();
  tx.sign(...signers);
  const res = await horizon.submitTransaction(tx);
  return res.hash;
}

/**
 * Seed a DEMO asset market for one sale and convert the buyer payment.
 * Rate: 2 DEMO buys 1 XLM, so funding a sale of N XLM costs 2N DEMO.
 * Returns the path payment hash. Everything is testnet and labelled.
 */
async function pathPayDemoToXlm(buyer: Keypair, amountXlm: number): Promise<{ hash: string; paidDemo: number }> {
  const issuer = Keypair.random();
  const marketMaker = Keypair.random();
  await Promise.all([friendbotFund(issuer.publicKey()), friendbotFund(marketMaker.publicKey())]);
  const demo = new Asset("DEMO", issuer.publicKey());
  const paidDemo = amountXlm * 2;
  await classicTx(buyer, [Operation.changeTrust({ asset: demo })], [buyer]);
  await classicTx(marketMaker, [Operation.changeTrust({ asset: demo })], [marketMaker]);
  await classicTx(issuer, [
    Operation.payment({ destination: buyer.publicKey(), asset: demo, amount: String(paidDemo + 10) }),
  ], [issuer]);
  await classicTx(marketMaker, [
    Operation.manageSellOffer({
      selling: Asset.native(), buying: demo,
      amount: String(amountXlm * 2), price: "2", offerId: "0",
    }),
  ], [marketMaker]);
  const hash = await classicTx(buyer, [
    Operation.pathPaymentStrictReceive({
      sendAsset: demo,
      sendMax: String(Math.ceil(paidDemo * 1.05 * 100) / 100),
      destination: buyer.publicKey(),
      destAsset: Asset.native(),
      destAmount: String(amountXlm),
      path: [],
    }),
  ], [buyer]);
  return { hash, paidDemo };
}

/** Build a prepared contract call transaction for an external wallet signer. */
async function prepareWalletXdr(fn: string, args: xdr.ScVal[], address: string): Promise<string> {
  const account = await rpcServer.getAccount(address);
  const tx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: PASSPHRASE })
    .addOperation(Operation.invokeContractFunction({ contract: config.contractId, function: fn, args }))
    .setTimeout(300)
    .build();
  const prepared = await rpcServer.prepareTransaction(tx);
  return prepared.toXDR();
}

/**
 * A pasted signed XDR is untrusted input: verify it is exactly the call
 * this page prepared (one invoke of the expected function, on this
 * contract, for this escrow, from this buyer address, signed) before
 * submitting it or labelling the sale funded/released. Without this, a
 * signed transaction for something else entirely would be submitted and
 * mislabelled as the escrow step.
 */
function verifyWalletXdr(
  signedXdr: string,
  action: "fund" | "confirm",
  escrowId: number,
  address: string,
): void {
  const expectedFn = action === "fund" ? "fund" : "confirm_release";
  let tx: Transaction;
  try {
    const parsed = TransactionBuilder.fromXDR(signedXdr, PASSPHRASE);
    // A fee bump wrapper is never what this page prepares.
    if (!(parsed instanceof Transaction)) {
      throw new Error(
        `That signed transaction is not the ${expectedFn} call for this sale from your address, so it was not submitted. Prepare a fresh one and sign that.`,
      );
    }
    tx = parsed;
  } catch {
    throw new Error("That signed transaction could not be read. Prepare a fresh one and sign again.");
  }
  const reject = () => {
    throw new Error(
      `That signed transaction is not the ${expectedFn} call for this sale from your address, so it was not submitted. Prepare a fresh one and sign that.`,
    );
  };
  if (tx.source !== address || tx.signatures.length === 0) reject();
  if (tx.operations.length !== 1) reject();
  // The SDK exposes the parsed call as func.invokeContract with an
  // ScAddress contractAddress. Reading the JSON field names here instead
  // made this guard reject every signed transaction, including the exact
  // call the page prepared. Found by the Connect XDR unit test.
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
  if (contractAddress !== config.contractId || call!.functionName?.toString() !== expectedFn) reject();
  const args = (call!.args ?? []).map((a) => scValToNative(a));
  if (args.length !== 2 || Number(args[0]) !== escrowId || args[1] !== address) reject();
}

async function submitSignedXdr(signedXdr: string): Promise<string> {
  const tx = TransactionBuilder.fromXDR(signedXdr, PASSPHRASE);
  const sent = await rpcServer.sendTransaction(tx);
  if (sent.status === "ERROR") {
    throw new Error(`The signed transaction was rejected. ${JSON.stringify(sent.errorResult)}`);
  }
  let got = await rpcServer.getTransaction(sent.hash);
  for (let i = 0; i < 40 && got.status === "NOT_FOUND"; i += 1) {
    await sleep(1500);
    got = await rpcServer.getTransaction(sent.hash);
  }
  if (got.status !== "SUCCESS") {
    throw new Error(`The signed transaction ended with status ${got.status}. Prepare a fresh one and sign again.`);
  }
  return sent.hash;
}

/** Invoke a contract function signed by `signer`; returns hash + return value. */
async function invoke(
  fn: string,
  args: xdr.ScVal[],
  signer: Keypair,
): Promise<{ hash: string; value: unknown }> {
  const account = await rpcServer.getAccount(signer.publicKey());
  const tx = new TransactionBuilder(account, {
    fee: BASE_FEE,
    networkPassphrase: PASSPHRASE,
  })
    .addOperation(
      Operation.invokeContractFunction({ contract: config.contractId, function: fn, args }),
    )
    .setTimeout(120)
    .build();
  const prepared = await rpcServer.prepareTransaction(tx);
  const latest = await rpcServer.getLatestLedger();
  const op = prepared.operations[0] as { auth?: xdr.SorobanAuthorizationEntry[] };
  if (op.auth && op.auth.length > 0) {
    op.auth = await Promise.all(
      op.auth.map((entry) => authorizeEntry(entry, signer, latest.sequence + 100, PASSPHRASE)),
    );
  }
  prepared.sign(signer);
  const sent = await rpcServer.sendTransaction(prepared);
  if (sent.status === "ERROR") {
    throw new Error(`The contract call ${fn} was rejected. ${JSON.stringify(sent.errorResult)}`);
  }
  let got = await rpcServer.getTransaction(sent.hash);
  for (let i = 0; i < 40 && got.status === "NOT_FOUND"; i += 1) {
    await sleep(1500);
    got = await rpcServer.getTransaction(sent.hash);
  }
  if (got.status !== "SUCCESS") {
    throw new Error(`The contract call ${fn} ended with status ${got.status}. Try again.`);
  }
  return { hash: sent.hash, value: got.returnValue ? scValToNative(got.returnValue) : null };
}

/** Read-only contract call via simulation. Signs nothing, submits nothing. */
async function simulate(fn: string, args: xdr.ScVal[]): Promise<unknown> {
  const account = await rpcServer.getAccount(config.readSourceAccount);
  const tx = new TransactionBuilder(account, {
    fee: BASE_FEE,
    networkPassphrase: PASSPHRASE,
  })
    .addOperation(
      Operation.invokeContractFunction({ contract: config.contractId, function: fn, args }),
    )
    .setTimeout(60)
    .build();
  const sim = await rpcServer.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) {
    throw new Error(`Could not read the sale from chain: ${sim.error}`);
  }
  return scValToNative(sim.result!.retval);
}

interface ChainEscrow {
  buyer: string | null;
  seller: string;
  arbiter: string;
  token: string;
  fee_recipient: string;
  amount: bigint;
  state: number;
  ship_deadline: bigint;
  confirm_deadline: bigint;
  fee_bps: number;
  item_ref: Uint8Array;
}

const CHAIN_STATUS: EscrowStatus[] = [
  "created", // Created
  "funded", // Funded
  "shipped", // Shipped
  "claimable", // Released: seller paid, claim step secures the wallet
  "disputed", // Disputed
  "resolved", // Resolved by arbiter
  "refunded", // Refunded
  "cancelled", // Cancelled
];

function requireContractId(escrow: Escrow): number {
  if (escrow.chain.contractEscrowId === undefined) {
    throw new Error("This sale has no contract escrow id. Create a fresh testnet sale link.");
  }
  return escrow.chain.contractEscrowId;
}

function clampDays(days: number | undefined, fallback: number): number {
  if (days === undefined || !Number.isFinite(days)) return fallback;
  return Math.min(90, Math.max(1, Math.round(days)));
}

function requireSecret(secret: string | undefined, role: string): Keypair {
  if (!secret) {
    throw new Error(
      `The ${role} demo key lives on the device that created this sale. ` +
        `In production the ${role} signs with their own wallet or claim link.`,
    );
  }
  return Keypair.fromSecret(secret);
}

const CHAIN_STATE_LABEL = [
  "Waiting for funding",
  "Money held",
  "Shipped",
  "Seller paid",
  "Dispute under review",
  "Arbiter decided",
  "Buyer refunded",
  "Cancelled",
];

/**
 * Map one raw contract escrow to a dashboard row. Public chain facts
 * only: the listing words are not on chain, so the item is a generic
 * testnet label, and no creation date is invented (the contract stores
 * deadlines, not a creation time). A non native settlement token is
 * labelled by its contract id, never dressed up as XLM.
 */
function chainIndexEscrow(id: number, raw: ChainEscrow, readAt: number): Escrow | null {
  if (raw.amount > BigInt(Number.MAX_SAFE_INTEGER)) return null;
  const status = CHAIN_STATUS[Number(raw.state)] ?? "created";
  const amount = Number(raw.amount) / STROOPS;
  const isNative = raw.token === NATIVE_SAC;
  const asset = isNative ? "XLM" : `token ${raw.token.slice(0, 6)}…`;
  return {
    id: `chain-${id}`,
    item: `Testnet deal #${id}`,
    description:
      "Read live from the Stellar testnet escrow contract. Listing words stay in the " +
      "share link, so only contract facts are shown here.",
    amount,
    settlementAsset: asset,
    sellerName: `Seller ${raw.seller.slice(0, 6)}…`,
    sellerCity: "",
    sellerContact: "",
    buyerName: raw.buyer ? `Buyer ${raw.buyer.slice(0, 6)}…` : "",
    mode: "testnet",
    status,
    createdAt: 0,
    remote: true,
    paidWith: raw.buyer ? asset : undefined,
    paidAmount: raw.buyer ? amount : undefined,
    events: [
      {
        id: `chain-read-${id}`,
        label: `Live testnet state: ${CHAIN_STATE_LABEL[Number(raw.state)] ?? status}`,
        detail: `Escrow ${id} holds ${amount} ${asset} on Stellar testnet.`,
        at: readAt,
      },
    ],
    chain: {
      contractEscrowId: id,
      escrowAddress: config.contractId,
      sellerAddress: raw.seller,
      arbiterAddress: raw.arbiter,
      buyerAddress: raw.buyer ?? undefined,
    },
  };
}

export const testnetAdapter: ChainAdapter = {
  mode: "testnet",

  async prepare(escrow): Promise<StepResult> {
    const seller = Keypair.random();
    const arbiter = Keypair.random();
    const platform = Keypair.random();
    await Promise.all([
      friendbotFund(seller.publicKey()),
      friendbotFund(arbiter.publicKey()),
      friendbotFund(platform.publicKey()),
    ]);
    const now = Math.floor(Date.now() / 1000);
    const { hash, value } = await invoke(
      "create",
      [
        addr(seller.publicKey()), // creator, must be the seller
        addr(seller.publicKey()),
        addr(arbiter.publicKey()),
        addr(NATIVE_SAC),
        i128(BigInt(Math.round(escrow.amount * STROOPS))),
        // Deadlines chosen in the create flow, clamped to contract caps.
        u64(now + clampDays(escrow.terms?.shipDays, 7) * 24 * 3600),
        u64(clampDays(escrow.terms?.confirmDays, 3) * 24 * 3600),
        u32(config.feeBps),
        addr(platform.publicKey()),
        await itemRef(escrow),
      ],
      seller,
    );
    const contractEscrowId = Number(value as bigint);
    return {
      event: {
        id: eventId(),
        label: "Sale link created on the contract",
        detail:
          `${escrow.sellerName} listed ${escrow.item} for ${escrow.amount} XLM. ` +
          `Escrow ${contractEscrowId} now exists on the Stellar testnet contract. ` +
          `No buyer is named: anyone with the link can fund it.`,
        at: Date.now(),
        txHash: hash,
      },
      chainPatch: {
        contractEscrowId,
        escrowAddress: config.contractId,
        sellerAddress: seller.publicKey(),
        sellerSecret: seller.secret(),
        arbiterAddress: arbiter.publicKey(),
        arbiterSecret: arbiter.secret(),
      },
    };
  },

  async fund(escrow, payAsset, payAmount): Promise<StepResult> {
    const id = requireContractId(escrow);
    // Open funding: a fresh buyer account for whoever opened the link.
    const buyer = Keypair.random();
    await friendbotFund(buyer.publicKey());
    const extraEvents: StepResult["extraEvents"] = [];
    let paidAmount = payAmount;
    if (payAsset === "DEMO") {
      const converted = await pathPayDemoToXlm(buyer, escrow.amount);
      paidAmount = converted.paidDemo;
      extraEvents.push({
        id: eventId(),
        label: "Buyer paid in DEMO, converted by path payment",
        detail:
          `The buyer paid ${converted.paidDemo} DEMO and a path payment strict receive ` +
          `delivered exactly ${escrow.amount} XLM, the settlement amount. DEMO is a testnet ` +
          `stand in asset seeded for this sale, because testnet has no guaranteed stablecoin ` +
          `liquidity. The conversion mechanism is the production one.`,
        at: Date.now(),
        txHash: converted.hash,
      });
    } else if (payAsset !== "XLM") {
      throw new Error("Testnet mode settles in XLM. Pay with XLM, or with DEMO to see the path payment conversion.");
    }
    const { hash } = await invoke("fund", [u64(id), addr(buyer.publicKey())], buyer);
    return {
      event: {
        id: eventId(),
        label: "Buyer funded the escrow",
        detail:
          `${escrow.amount} XLM moved from the buyer into the escrow contract. ` +
          `The contract holds it now, not the seller and not us. ` +
          `${escrow.sellerName} can ship knowing the money is real.`,
        at: Date.now(),
        txHash: hash,
      },
      extraEvents,
      chainPatch: { buyerAddress: buyer.publicKey(), buyerSecret: buyer.secret() },
      paidWith: payAsset,
      paidAmount,
    };
  },

  async markShipped(escrow): Promise<StepResult> {
    const id = requireContractId(escrow);
    const seller = requireSecret(escrow.chain.sellerSecret, "seller");
    const { hash } = await invoke("mark_shipped", [u64(id), addr(seller.publicKey())], seller);
    return {
      event: {
        id: eventId(),
        label: "Seller marked it shipped",
        detail:
          `${escrow.sellerName} handed the parcel over and marked it shipped on the contract. ` +
          `The confirm window is running. The money stays held until the buyer confirms.`,
        at: Date.now(),
        txHash: hash,
      },
    };
  },

  async confirmDelivery(escrow): Promise<StepResult> {
    const id = requireContractId(escrow);
    const buyer = requireSecret(escrow.chain.buyerSecret, "buyer");
    const { hash } = await invoke("confirm_release", [u64(id), addr(buyer.publicKey())], buyer);
    return {
      event: {
        id: eventId(),
        label: "Buyer confirmed delivery, money released",
        detail:
          `The contract released ${sellerNet(escrow.amount)} XLM to ${escrow.sellerName} ` +
          `and the 1 percent platform fee, in the same transaction. ` +
          `The hash below is the proof.`,
        at: Date.now(),
        txHash: hash,
      },
    };
  },

  async openDispute(escrow, by: Role, reason: string): Promise<StepResult> {
    const id = requireContractId(escrow);
    const caller =
      by === "seller"
        ? requireSecret(escrow.chain.sellerSecret, "seller")
        : requireSecret(escrow.chain.buyerSecret, "buyer");
    const { hash } = await invoke("dispute", [u64(id), addr(caller.publicKey())], caller);
    return {
      event: {
        id: eventId(),
        label: "Dispute opened",
        detail:
          `Opened by the ${by}. Reason given: ${reason} ` +
          `The contract froze the money. Only the arbiter can move it now.`,
        at: Date.now(),
        txHash: hash,
      },
    };
  },

  async resolveDispute(escrow, outcome): Promise<StepResult> {
    const id = requireContractId(escrow);
    const arbiter = requireSecret(escrow.chain.arbiterSecret, "arbiter");
    const sellerBps = outcome === "release" ? 10_000 : 0;
    const { hash } = await invoke(
      "resolve",
      [u64(id), addr(arbiter.publicKey()), u32(sellerBps)],
      arbiter,
    );
    return {
      event: {
        id: eventId(),
        label: outcome === "release" ? "Arbiter released to the seller" : "Arbiter refunded the buyer",
        detail:
          outcome === "release"
            ? `The arbiter reviewed the evidence and the contract paid ${escrow.amount} XLM to ${escrow.sellerName}. No fee is taken on a disputed sale.`
            : `The arbiter reviewed the evidence and the contract refunded ${escrow.amount} XLM to the buyer in full.`,
        at: Date.now(),
        txHash: hash,
      },
    };
  },

  async claim(escrow): Promise<StepResult> {
    const sellerAddress = escrow.chain.sellerAddress;
    if (!sellerAddress) throw new Error("Seller wallet is missing for this sale.");
    const account = await horizon.loadAccount(sellerAddress);
    const native = account.balances.find((b) => b.asset_type === "native");
    return {
      event: {
        id: eventId(),
        label: "Seller claimed the money",
        detail:
          `${escrow.sellerName} never needed a wallet to make this sale. ` +
          `The wallet the link created now holds ${native?.balance ?? "?"} XLM on testnet, ` +
          `including the released payout. Claiming secures that wallet as hers.`,
        at: Date.now(),
      },
      chainPatch: { sellerAddress },
    };
  },

  async readChain(contractEscrowId: number, metadata?: string): Promise<Escrow> {
    const raw = (await simulate("get_escrow", [u64(contractEscrowId)])) as ChainEscrow;
    // Anyone can create an escrow directly on the contract settling in a
    // different token or with a different fee, then share its id in a
    // Caparra link. This page only ever displays XLM at the configured
    // fee, so refuse anything else instead of mislabelling the terms a
    // buyer would fund.
    if (raw.token !== NATIVE_SAC) {
      throw new Error(
        "This escrow settles in a different asset than testnet XLM, so this page will not display or fund it as an XLM sale. Check the contract on the explorer before paying anything.",
      );
    }
    if (Number(raw.fee_bps) !== config.feeBps) {
      throw new Error(
        `This escrow carries a ${Number(raw.fee_bps) / 100} percent fee, not the ${config.feeBps / 100} percent this page displays, so it will not be shown as a standard Caparra sale. Check the contract on the explorer before paying anything.`,
      );
    }
    if (raw.amount > BigInt(Number.MAX_SAFE_INTEGER)) {
      throw new Error("This escrow amount is too large to display exactly, so this page will not fund it.");
    }
    const status = CHAIN_STATUS[Number(raw.state)] ?? "created";
    const amount = Number(raw.amount) / STROOPS;
    // Listing words ride in the link. They are display only: amount,
    // parties and state come from the contract, and the words are checked
    // against the hash the seller committed on chain at creation.
    const listing = metadata ? decodeListing(metadata) : null;
    let metadataVerified: boolean | undefined;
    if (listing) {
      const digest = new Uint8Array(
        await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonicalListing(listing))),
      );
      metadataVerified = toHex(digest) === toHex(new Uint8Array(raw.item_ref));
    }
    // Unverified listing words are attacker controlled: when the hash does
    // not match, show none of them (no fake item, seller name or photo),
    // only the contract terms and the warning.
    const shown = metadataVerified ? listing : null;
    return {
      id: newId(),
      item: shown?.item ?? `Sale ${contractEscrowId} on Stellar testnet`,
      description:
        shown?.description ??
        "This link was opened on a device with no local sale data, so the terms below " +
          "were read straight from the escrow contract. The chain is the source of truth.",
      amount,
      settlementAsset: "XLM",
      sellerName: shown?.sellerName ?? "Seller",
      sellerCity: shown?.sellerCity ?? "",
      sellerContact: shown?.sellerContact ?? "",
      imageUrl: shown?.imageUrl,
      buyerName: "",
      mode: "testnet",
      status,
      createdAt: Date.now(),
      remote: true,
      metadataVerified,
      paidWith: raw.buyer ? "XLM" : undefined,
      paidAmount: raw.buyer ? amount : undefined,
      events: [
        {
          id: eventId(),
          label: "Sale read from the contract",
          detail:
            `Escrow ${contractEscrowId} on contract ${config.contractId.slice(0, 8)}… ` +
            `holds ${amount} XLM for seller ${raw.seller.slice(0, 8)}… ` +
            (raw.buyer
              ? `Funded by buyer ${raw.buyer.slice(0, 8)}… `
              : "Not funded yet. Anyone with this link can fund it. ") +
            (listing
              ? metadataVerified
                ? "The listing words in this link match the hash stored on chain."
                : "Warning: the listing words in this link do not match the hash stored on chain. Trust the amount and parties from the contract, not the words."
              : "This link carries no listing words, so only contract terms are shown."),
          at: Date.now(),
        },
      ],
      chain: {
        contractEscrowId,
        escrowAddress: config.contractId,
        sellerAddress: raw.seller,
        arbiterAddress: raw.arbiter,
        buyerAddress: raw.buyer ?? undefined,
      },
    };
  },

  async prepareWalletTx(escrow, action, address): Promise<string> {
    const id = requireContractId(escrow);
    if (!/^G[A-Z2-7]{55}$/.test(address)) {
      throw new Error("That does not look like a Stellar account address. It starts with G and is 56 characters.");
    }
    return action === "fund"
      ? prepareWalletXdr("fund", [u64(id), addr(address)], address)
      : prepareWalletXdr("confirm_release", [u64(id), addr(address)], address);
  },

  async submitWalletTx(escrow, action, signedXdr, address): Promise<StepResult> {
    verifyWalletXdr(signedXdr, action, requireContractId(escrow), address);
    const hash = await submitSignedXdr(signedXdr);
    if (action === "fund") {
      return {
        event: {
          id: eventId(),
          label: "Buyer funded the escrow from their own wallet",
          detail:
            `${escrow.amount} XLM moved from the buyer wallet ${address.slice(0, 8)}… into the ` +
            `escrow contract. The contract holds it now. ${escrow.sellerName} can ship knowing the money is real.`,
          at: Date.now(),
          txHash: hash,
        },
        chainPatch: { buyerAddress: address },
        paidWith: "XLM",
        paidAmount: escrow.amount,
      };
    }
    return {
      event: {
        id: eventId(),
        label: "Buyer confirmed delivery, money released",
        detail:
          `The buyer signed from their own wallet. The contract released ` +
          `${sellerNet(escrow.amount)} XLM to ${escrow.sellerName} and the 1 percent platform ` +
          `fee, in the same transaction. The hash below is the proof.`,
        at: Date.now(),
        txHash: hash,
      },
    };
  },

  async readChainIndex(limit: number): Promise<ChainIndexResult> {
    const totalOnChain = Number(await simulate("escrow_count", []));
    const bounded = Math.max(0, Math.min(Math.floor(limit) || 0, 48));
    const firstId = Math.max(0, totalOnChain - bounded);
    const ids: number[] = [];
    for (let id = totalOnChain - 1; id >= firstId; id -= 1) ids.push(id);
    const readAt = Date.now();
    const escrows: Escrow[] = [];
    // Small batches so a phone on a slow network is not hit with a burst
    // of parallel simulations, and one unreadable escrow cannot sink the
    // whole dashboard. Failures are skipped, never invented.
    for (let start = 0; start < ids.length; start += 6) {
      const batch = ids.slice(start, start + 6);
      const settled = await Promise.allSettled(
        batch.map(async (id) => {
          const raw = (await simulate("get_escrow", [u64(id)])) as ChainEscrow;
          return chainIndexEscrow(id, raw, readAt);
        }),
      );
      for (const result of settled) {
        if (result.status === "fulfilled" && result.value) escrows.push(result.value);
      }
    }
    if (totalOnChain > 0 && escrows.length === 0) {
      throw new Error("No escrows could be read from the testnet contract.");
    }
    return { totalOnChain, escrows, readAt };
  },

  async syncStatus(escrow: Escrow): Promise<EscrowStatus | null> {
    if (escrow.chain.contractEscrowId === undefined) return null;
    try {
      const raw = (await simulate("get_escrow", [
        u64(escrow.chain.contractEscrowId),
      ])) as ChainEscrow;
      return CHAIN_STATUS[Number(raw.state)] ?? null;
    } catch {
      return null;
    }
  },
};
