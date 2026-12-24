#!/usr/bin/env node
/**
 * Caparra fresh proof, Stellar TESTNET only. Two flows, fresh friendbot
 * accounts, exact balance-delta assertions, every hash printed:
 *
 *   G. No-wallet seller: sponsored account creation at 0 XLM, then that
 *      seller creates a 5 XLM sale, ships, and is paid 4.95 XLM after the
 *      1 percent fee (platform +0.05 XLM asserted).
 *   H. Circle testnet USDC settlement: buyer path-pays XLM into exactly
 *      5 USDC on the testnet DEX, funds an escrow settling in USDC,
 *      seller ships, buyer confirms, seller +4.95 USDC and platform
 *      +0.05 USDC asserted. USDC issuer is Circle's published Stellar
 *      testnet issuer (developers.circle.com stablecoin quickstart,
 *      checked 2026-12-22); the SAC derived from it is asserted against
 *      the Stellar developer docs testnet USDC SAC before any step runs.
 *      Testnet USDC has no real value and testnet DEX liquidity is thin
 *      and not guaranteed; this proves the settlement path, not
 *      production liquidity. The web app still pins settlement to XLM.
 *
 * No secret env vars, no mainnet, keys generated fresh and discarded,
 * secrets never printed. Rerunning creates fresh accounts and escrows.
 *
 * Usage: node scripts/evidence/fresh-proof.mjs
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  Address, Asset, authorizeEntry, BASE_FEE, Horizon, Keypair,
  nativeToScVal, Networks, Operation, rpc, scValToNative,
  TransactionBuilder, xdr,
} from "@stellar/stellar-sdk";

const PASSPHRASE = Networks.TESTNET;
const EXPLORER = "https://stellar.expert/explorer/testnet/tx";
const USDC_ISSUER = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";
const USDC_SAC_EXPECTED = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";

const here = dirname(fileURLToPath(import.meta.url));
const deployment = JSON.parse(
  readFileSync(join(here, "..", "..", "contracts", "deployment.json"), "utf8"),
);
const CONTRACT_ID = process.env.CAPARRA_CONTRACT_ID || deployment.contractId;

const server = new rpc.Server("https://soroban-testnet.stellar.org");
const horizon = new Horizon.Server("https://horizon-testnet.stellar.org");
const NATIVE_SAC = Asset.native().contractId(PASSPHRASE);
const usdc = new Asset("USDC", USDC_ISSUER);
const USDC_SAC = usdc.contractId(PASSPHRASE);
if (USDC_SAC !== USDC_SAC_EXPECTED) {
  throw new Error(`USDC SAC mismatch: derived ${USDC_SAC}, expected ${USDC_SAC_EXPECTED}`);
}

const results = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const nowSecs = () => Math.floor(Date.now() / 1000);
const itemRef = (text) => xdr.ScVal.scvBytes(createHash("sha256").update(text).digest());
const addr = (kp) => Address.fromString(kp.publicKey()).toScVal();
const u64 = (n) => nativeToScVal(BigInt(n), { type: "u64" });
const u32 = (n) => nativeToScVal(n, { type: "u32" });
const i128 = (n) => nativeToScVal(BigInt(n), { type: "i128" });

function record(label, hash, note = "") {
  results.push({ label, hash });
  console.log(`  ${label}\n    tx: ${hash}\n    ${EXPLORER}/${hash}${note ? `  (${note})` : ""}`);
}

async function friendbot(kp, label) {
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const res = await fetch(`https://friendbot.stellar.org/?addr=${kp.publicKey()}`, {
        signal: AbortSignal.timeout(30_000),
      });
      if (res.ok) {
        for (let i = 0; i < 20; i++) {
          try { await horizon.loadAccount(kp.publicKey()); break; }
          catch { await sleep(1500); }
        }
        console.log(`  funded ${label}: ${kp.publicKey()}`);
        return;
      }
    } catch { /* retry below */ }
    if (attempt === 4) throw new Error(`friendbot failed for ${label}`);
    await sleep(3000 * attempt);
  }
}

async function submitSoroban(label, prepared) {
  let sent;
  for (let attempt = 1; attempt <= 5; attempt++) {
    sent = await server.sendTransaction(prepared);
    if (sent.status === "PENDING" || sent.status === "DUPLICATE") break;
    if (sent.status === "ERROR") throw new Error(`${label}: send rejected ${JSON.stringify(sent.errorResult)}`);
    await sleep(3000);
  }
  let got = await server.getTransaction(sent.hash);
  for (let i = 0; i < 40 && got.status === "NOT_FOUND"; i++) {
    await sleep(1500);
    got = await server.getTransaction(sent.hash);
  }
  if (got.status !== "SUCCESS") throw new Error(`${label}: tx ${sent.hash} ended ${got.status}`);
  return { hash: sent.hash, returnValue: got.returnValue };
}

async function invoke(label, fn, args, signer, note = "") {
  // Prepare can transiently quote an absurd resource fee for a just-created
  // sponsored account (observed 2026-12-22); rebuild and retry, nothing is
  // submitted until prepare succeeds with a sane fee.
  let prepared;
  for (let attempt = 1; ; attempt++) {
    const account = await server.getAccount(signer.publicKey());
    const tx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: PASSPHRASE })
      .addOperation(Operation.invokeContractFunction({ contract: CONTRACT_ID, function: fn, args }))
      .setTimeout(120).build();
    try {
      prepared = await server.prepareTransaction(tx);
      break;
    } catch (err) {
      if (attempt >= 6 || !String(err.message).includes("exceeds the maximum uint32")) throw err;
      console.log(`    ${label}: prepare quoted an absurd fee, retrying in 5s (${attempt})...`);
      await sleep(5000);
    }
  }
  const latest = await server.getLatestLedger();
  const op = prepared.operations[0];
  if (op.auth?.length) {
    op.auth = await Promise.all(op.auth.map((e) => authorizeEntry(e, signer, latest.sequence + 100, PASSPHRASE)));
  }
  prepared.sign(signer);
  const { hash, returnValue } = await submitSoroban(label, prepared);
  record(label, hash, note);
  return returnValue ? scValToNative(returnValue) : null;
}

async function simulate(fn, args, sourceKp) {
  const account = await server.getAccount(sourceKp.publicKey());
  const tx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: PASSPHRASE })
    .addOperation(Operation.invokeContractFunction({ contract: CONTRACT_ID, function: fn, args }))
    .setTimeout(60).build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new Error(`simulate ${fn}: ${sim.error}`);
  return scValToNative(sim.result.retval);
}

async function classic(label, sourceKp, operations, signers, note = "") {
  const account = await horizon.loadAccount(sourceKp.publicKey());
  const builder = new TransactionBuilder(account, {
    fee: String(Number(BASE_FEE) * operations.length), networkPassphrase: PASSPHRASE,
  });
  for (const op of operations) builder.addOperation(op);
  const tx = builder.setTimeout(120).build();
  tx.sign(...signers);
  let res;
  try { res = await horizon.submitTransaction(tx); }
  catch (err) {
    const codes = err.response?.data?.extras?.result_codes;
    throw new Error(`${label}: Horizon rejected (${codes ? JSON.stringify(codes) : err.message})`);
  }
  record(label, res.hash, note);
  return res.hash;
}

const STATE_NAMES = ["Created", "Funded", "Shipped", "Released", "Disputed", "Resolved", "Refunded", "Cancelled"];

async function createEscrow({ creator, seller, arbiter, token, amount, feeRecipient, item }) {
  const id = await invoke(`create escrow (${item})`, "create", [
    addr(creator), addr(seller), addr(arbiter),
    Address.fromString(token).toScVal(), i128(amount),
    u64(nowSecs() + 3600), u64(3600), u32(100), addr(feeRecipient), itemRef(item),
  ], creator);
  console.log(`    escrow id: ${id}`);
  return id;
}

async function assertState(id, sourceKp, expected) {
  const escrow = await simulate("get_escrow", [u64(id)], sourceKp);
  const actual = STATE_NAMES[Number(escrow.state)];
  console.log(`    escrow ${id} state: ${actual} (amount ${escrow.amount}, fee_bps ${escrow.fee_bps}, buyer ${escrow.buyer ?? "none"})`);
  if (actual !== expected) throw new Error(`escrow ${id}: expected ${expected}, chain says ${actual}`);
}

async function balanceStroops(kp, asset = null) {
  const account = await horizon.loadAccount(kp.publicKey());
  const entry = account.balances.find((b) =>
    asset === null ? b.asset_type === "native"
      : b.asset_code === asset.getCode() && b.asset_issuer === asset.getIssuer());
  if (!entry) return 0n;
  const [whole, frac = ""] = entry.balance.split(".");
  return BigInt(whole) * 10_000_000n + BigInt(frac.padEnd(7, "0"));
}

function assertDelta(label, before, after, expected) {
  const delta = after - before;
  if (delta !== expected) throw new Error(`${label}: expected +${expected} stroops, got ${delta}`);
  console.log(`    asserted ${label}: +${expected} stroops exactly`);
}

async function main() {
  console.log("Caparra fresh proof — Stellar TESTNET");
  console.log(`contract: ${CONTRACT_ID}`);
  console.log(`contract explorer: https://stellar.expert/explorer/testnet/contract/${CONTRACT_ID}`);
  console.log(`USDC testnet issuer (Circle published): ${USDC_ISSUER}`);
  console.log(`USDC SAC derived and asserted: ${USDC_SAC}\n`);

  const buyer = Keypair.random();
  const arbiter = Keypair.random();
  const platform = Keypair.random();
  console.log("Fresh accounts via friendbot:");
  for (const [kp, label] of [[buyer, "buyer"], [arbiter, "arbiter"], [platform, "platform"]]) {
    await friendbot(kp, label);
  }
  const countBefore = await simulate("escrow_count", [], buyer);
  console.log(`  escrow_count before fresh proof: ${countBefore}`);

  // G. No-wallet seller, sponsored at 0 XLM.
  console.log("\n[G] No-wallet seller: sponsored creation, then paid via escrow (5 XLM, 1% fee)");
  const newSeller = Keypair.random();
  console.log(`  new seller account (not yet on-chain, no wallet, no XLM): ${newSeller.publicKey()}`);
  await classic("G sponsored creation: begin sponsoring + create account (0 XLM) + end sponsoring",
    platform, [
      Operation.beginSponsoringFutureReserves({ sponsoredId: newSeller.publicKey() }),
      Operation.createAccount({ destination: newSeller.publicKey(), startingBalance: "0" }),
      Operation.endSponsoringFutureReserves({ source: newSeller.publicKey() }),
    ], [platform, newSeller], "reserve sponsored by platform");
  const sponsored = await horizon.loadAccount(newSeller.publicKey());
  console.log(`    balances after sponsored creation: ${JSON.stringify(sponsored.balances.map((b) => b.balance))}`);
  await classic("G activation float: platform sends 30 XLM for seller tx fees and escrow entry rent",
    platform, [Operation.payment({ destination: newSeller.publicKey(), asset: Asset.native(), amount: "30" })],
    [platform]);
  const g = await createEscrow({
    creator: newSeller, seller: newSeller, arbiter, token: NATIVE_SAC,
    amount: 50_000_000n, feeRecipient: platform,
    item: "G: Fresh no-wallet seller proof 2026-12-22",
  });
  await invoke("G fund (buyer, open link)", "fund", [u64(g), addr(buyer)], buyer);
  await invoke("G mark_shipped (new seller)", "mark_shipped", [u64(g), addr(newSeller)], newSeller);
  const gSellerBefore = await balanceStroops(newSeller);
  const gPlatformBefore = await balanceStroops(platform);
  await invoke("G confirm_release (buyer)", "confirm_release", [u64(g), addr(buyer)], buyer,
    "new seller +4.95 XLM, platform fee +0.05 XLM");
  assertDelta("G seller payout", gSellerBefore, await balanceStroops(newSeller), 49_500_000n);
  assertDelta("G platform fee", gPlatformBefore, await balanceStroops(platform), 500_000n);
  await assertState(g, buyer, "Released");

  // H. Circle testnet USDC settlement.
  console.log("\n[H] USDC settlement: buyer path-pays XLM into exactly 5 testnet USDC, escrow settles in USDC (1% fee)");
  const usdcSeller = Keypair.random();
  await friendbot(usdcSeller, "USDC seller");
  await classic("H setup: buyer trustline USDC", buyer,
    [Operation.changeTrust({ asset: usdc })], [buyer]);
  await classic("H setup: seller trustline USDC", usdcSeller,
    [Operation.changeTrust({ asset: usdc })], [usdcSeller]);
  await classic("H setup: platform trustline USDC", platform,
    [Operation.changeTrust({ asset: usdc })], [platform]);
  await classic("H path payment: buyer pays XLM, receives exactly 5 USDC",
    buyer, [Operation.pathPaymentStrictReceive({
      sendAsset: Asset.native(), sendMax: "10",
      destination: buyer.publicKey(), destAsset: usdc, destAmount: "5", path: [],
    })], [buyer], "testnet DEX, send capped at 10 XLM");
  const buyerUsdc = await balanceStroops(buyer, usdc);
  console.log(`    buyer USDC balance after path payment: ${buyerUsdc} stroops`);
  if (buyerUsdc < 50_000_000n) throw new Error("buyer holds less than 5 USDC after path payment");
  const h = await createEscrow({
    creator: usdcSeller, seller: usdcSeller, arbiter, token: USDC_SAC,
    amount: 50_000_000n, feeRecipient: platform,
    item: "H: USDC settlement proof 2026-12-22",
  });
  await invoke("H fund in USDC (buyer)", "fund", [u64(h), addr(buyer)], buyer);
  await invoke("H mark_shipped (seller)", "mark_shipped", [u64(h), addr(usdcSeller)], usdcSeller);
  const hSellerBefore = await balanceStroops(usdcSeller, usdc);
  const hPlatformBefore = await balanceStroops(platform, usdc);
  await invoke("H confirm_release (buyer)", "confirm_release", [u64(h), addr(buyer)], buyer,
    "seller +4.95 USDC, platform fee +0.05 USDC");
  assertDelta("H seller payout (USDC)", hSellerBefore, await balanceStroops(usdcSeller, usdc), 49_500_000n);
  assertDelta("H platform fee (USDC)", hPlatformBefore, await balanceStroops(platform, usdc), 500_000n);
  await assertState(h, buyer, "Released");

  const countAfter = await simulate("escrow_count", [], buyer);
  console.log(`\n  escrow_count after fresh proof: ${countAfter}`);
  console.log("\n=== Fresh proof summary ===");
  for (const { label, hash } of results) console.log(`${label}\n  ${EXPLORER}/${hash}`);
  console.log(`\n${results.length} transactions, all on Stellar testnet, all assertions passed.`);
  console.log(`Escrows: G=${g} (no-wallet seller, XLM), H=${h} (USDC settlement)`);
}

main().catch((err) => {
  console.error("\nFRESH PROOF FAILED:", err.message ?? err);
  if (results.length) {
    console.error(`${results.length} transaction(s) completed before the failure:`);
    for (const { label, hash } of results) console.error(`${label}\n  ${EXPLORER}/${hash}`);
  }
  process.exit(1);
});
