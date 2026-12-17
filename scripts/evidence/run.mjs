#!/usr/bin/env node
/**
 * Caparra testnet evidence runner.
 *
 * Runs the complete escrow loop on Stellar TESTNET from fresh friendbot
 * accounts, printing a labelled transaction hash + stellar.expert link for
 * every step:
 *
 *   A. Open funding:      seller creates a link naming no buyer; a fresh
 *                         account named nowhere at creation funds it (and
 *                         thereby becomes the buyer) -> mark_shipped ->
 *                         confirm_release by that buyer
 *   B. Dispute:           create -> fund -> dispute -> arbiter resolve (70/30)
 *   C. Expiry refund:     create (short ship deadline) -> fund -> refund_expired
 *   D. Auto-release:      create -> fund -> ship (short window) -> auto_release
 *   E. Any-asset payment: buyer holds PAY, path-payment converts PAY -> SETL
 *                         (settlement asset) at an exact received amount,
 *                         then funds an escrow in SETL and the seller is
 *                         paid in SETL.
 *   F. No-wallet seller:  sponsored account creation (begin sponsoring ->
 *                         create account with 0 XLM -> end sponsoring), then
 *                         that seller creates their own sale link, ships and
 *                         is paid through the escrow.
 *
 * No secret env vars. The contract id is read from
 * ../../contracts/deployment.json (or CAPARRA_CONTRACT_ID if set).
 * All keys are generated fresh per run and discarded; testnet only.
 * Secret keys are never printed or written anywhere.
 *
 * Idempotent by construction: every run creates fresh accounts and fresh
 * escrows, so rerunning never depends on or disturbs a previous run. A
 * failed run is safe to rerun from the top; the partial transaction list
 * is printed on failure so nothing is silently lost. State and balance
 * deltas are asserted after each payout, not just printed: any mismatch
 * fails the run with a non-zero exit.
 *
 * Usage:  npm install   (once, in this directory)
 *         node scripts/evidence/run.mjs   (from the repo root)
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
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
  StrKey,
  TransactionBuilder,
  xdr,
} from "@stellar/stellar-sdk";

const PASSPHRASE = Networks.TESTNET;
const RPC_URL = "https://soroban-testnet.stellar.org";
const HORIZON_URL = "https://horizon-testnet.stellar.org";
const FRIENDBOT_URL = "https://friendbot.stellar.org";
const EXPLORER = "https://stellar.expert/explorer/testnet/tx";

const here = dirname(fileURLToPath(import.meta.url));
let CONTRACT_ID = process.env.CAPARRA_CONTRACT_ID;
if (!CONTRACT_ID) {
  const deploymentPath = join(here, "..", "..", "contracts", "deployment.json");
  let deployment;
  try {
    deployment = JSON.parse(readFileSync(deploymentPath, "utf8"));
  } catch (err) {
    throw new Error(
      `cannot read contract id from ${deploymentPath} (${err.message}). ` +
        "Deploy first (node scripts/evidence/deploy.mjs) or set CAPARRA_CONTRACT_ID.",
    );
  }
  CONTRACT_ID = deployment.contractId;
}
if (!CONTRACT_ID || !StrKey.isValidContract(CONTRACT_ID)) {
  throw new Error(
    `invalid contract id: ${CONTRACT_ID ?? "(missing)"}. Expected a testnet ` +
      "contract address (C...) from contracts/deployment.json or CAPARRA_CONTRACT_ID.",
  );
}

const server = new rpc.Server(RPC_URL);
const horizon = new Horizon.Server(HORIZON_URL);
const NATIVE_SAC = Asset.native().contractId(PASSPHRASE);

const results = [];
function record(label, hash, note = "") {
  results.push({ label, hash });
  console.log(`  ${label}`);
  console.log(`    tx: ${hash}`);
  console.log(`    ${EXPLORER}/${hash}${note ? `  (${note})` : ""}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const nowSecs = () => Math.floor(Date.now() / 1000);
const itemRef = (text) =>
  xdr.ScVal.scvBytes(createHash("sha256").update(text).digest());
const addr = (kp) => Address.fromString(kp.publicKey()).toScVal();
const u64 = (n) => nativeToScVal(BigInt(n), { type: "u64" });
const u32 = (n) => nativeToScVal(n, { type: "u32" });
const i128 = (n) => nativeToScVal(BigInt(n), { type: "i128" });

async function friendbot(kp, label) {
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const res = await fetch(`${FRIENDBOT_URL}/?addr=${kp.publicKey()}`, {
        signal: AbortSignal.timeout(30_000),
      });
      if (res.ok) {
        // Friendbot returning OK does not mean Horizon/RPC can see the
        // account yet; wait until it loads so the next step cannot race it.
        await waitForAccount(kp, label);
        console.log(`  funded ${label}: ${kp.publicKey()}`);
        return;
      }
      if (attempt === 4) {
        throw new Error(
          `friendbot failed for ${label} (${kp.publicKey()}): HTTP ${res.status}. ` +
            "Testnet friendbot may be rate-limiting; wait and rerun (safe: fresh accounts).",
        );
      }
    } catch (err) {
      if (attempt === 4) throw err;
      console.log(`  friendbot attempt ${attempt} for ${label} failed (${err.message}), retrying...`);
    }
    await sleep(3000 * attempt);
  }
}

async function waitForAccount(kp, label) {
  for (let attempt = 1; attempt <= 20; attempt++) {
    try {
      await horizon.loadAccount(kp.publicKey());
      return;
    } catch {
      await sleep(1500);
    }
  }
  throw new Error(`account for ${label} (${kp.publicKey()}) not visible on Horizon after 30s`);
}

/**
 * Submit a prepared Soroban tx and poll to completion. TRY_AGAIN_LATER and
 * DUPLICATE are resubmitted/polled rather than failing the run: resending
 * the identical signed envelope is safe (same sequence number).
 */
async function submitSoroban(label, prepared) {
  let sent;
  for (let attempt = 1; attempt <= 5; attempt++) {
    sent = await server.sendTransaction(prepared);
    if (sent.status === "PENDING" || sent.status === "DUPLICATE") break;
    if (sent.status === "ERROR") {
      throw new Error(
        `${label}: send rejected. The simulation succeeded but submission ` +
          `failed, usually a stale sequence or footprint: ${JSON.stringify(sent.errorResult)}`,
      );
    }
    // TRY_AGAIN_LATER: network is congested, resend the same envelope.
    console.log(`    ${label}: send status ${sent.status}, resending in 3s (${attempt})...`);
    await sleep(3000);
    if (attempt === 5) throw new Error(`${label}: send kept returning ${sent.status}`);
  }
  let got = await server.getTransaction(sent.hash);
  for (let i = 0; i < 40 && got.status === "NOT_FOUND"; i++) {
    await sleep(1500);
    got = await server.getTransaction(sent.hash);
  }
  if (got.status === "NOT_FOUND") {
    throw new Error(
      `${label}: tx ${sent.hash} still NOT_FOUND after 60s. It may land later; ` +
        `check ${EXPLORER}/${sent.hash} before rerunning.`,
    );
  }
  if (got.status !== "SUCCESS") {
    throw new Error(
      `${label}: tx ${sent.hash} ended ${got.status}. ` +
        `Inspect ${EXPLORER}/${sent.hash} for the contract error.`,
    );
  }
  return { hash: sent.hash, returnValue: got.returnValue };
}

/** Invoke a contract function, sign auth entries for `signer`, submit, poll. */
async function invoke(label, fn, args, signer, note = "") {
  const account = await server.getAccount(signer.publicKey());
  const tx = new TransactionBuilder(account, {
    fee: BASE_FEE,
    networkPassphrase: PASSPHRASE,
  })
    .addOperation(
      Operation.invokeContractFunction({
        contract: CONTRACT_ID,
        function: fn,
        args,
      }),
    )
    .setTimeout(120)
    .build();
  const prepared = await server.prepareTransaction(tx);

  // Sign every recorded auth entry belonging to the signer (covers both the
  // contract's require_auth and the token transfer sub-invocation).
  const latest = await server.getLatestLedger();
  const op = prepared.operations[0];
  if (op.auth && op.auth.length > 0) {
    // Every auth entry here belongs to the signer (the tx source account);
    // authorizeEntry is a no-op for source-account credentials, which the
    // tx signature itself covers, and signs address credentials otherwise.
    op.auth = await Promise.all(
      op.auth.map((entry) =>
        authorizeEntry(entry, signer, latest.sequence + 100, PASSPHRASE),
      ),
    );
  }
  prepared.sign(signer);
  const { hash, returnValue } = await submitSoroban(label, prepared);
  record(label, hash, note);
  return returnValue ? scValToNative(returnValue) : null;
}

/** Read-only contract call via simulation (no tx submitted). */
async function simulate(fn, args, sourceKp) {
  const account = await server.getAccount(sourceKp.publicKey());
  const tx = new TransactionBuilder(account, {
    fee: BASE_FEE,
    networkPassphrase: PASSPHRASE,
  })
    .addOperation(
      Operation.invokeContractFunction({
        contract: CONTRACT_ID,
        function: fn,
        args,
      }),
    )
    .setTimeout(60)
    .build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) {
    throw new Error(`simulate ${fn}: ${sim.error}`);
  }
  return scValToNative(sim.result.retval);
}

/** Submit a single Soroban host-function operation (e.g. deploy a SAC). */
async function sorobanOp(label, operation, signer, note = "") {
  const account = await server.getAccount(signer.publicKey());
  const tx = new TransactionBuilder(account, {
    fee: BASE_FEE,
    networkPassphrase: PASSPHRASE,
  })
    .addOperation(operation)
    .setTimeout(120)
    .build();
  const prepared = await server.prepareTransaction(tx);
  prepared.sign(signer);
  const { hash, returnValue } = await submitSoroban(label, prepared);
  record(label, hash, note);
  return returnValue ? scValToNative(returnValue) : null;
}

/** Classic (non-Soroban) transaction via Horizon. */
async function classic(label, sourceKp, operations, signers, note = "") {
  const account = await horizon.loadAccount(sourceKp.publicKey());
  const builder = new TransactionBuilder(account, {
    fee: String(Number(BASE_FEE) * operations.length),
    networkPassphrase: PASSPHRASE,
  });
  for (const op of operations) builder.addOperation(op);
  const tx = builder.setTimeout(120).build();
  tx.sign(...signers);
  let res;
  try {
    res = await horizon.submitTransaction(tx);
  } catch (err) {
    const codes = err.response?.data?.extras?.result_codes;
    throw new Error(
      `${label}: Horizon rejected the transaction` +
        (codes ? ` (${JSON.stringify(codes)})` : ` (${err.message})`) +
        ". No state from this step was applied; rerunning is safe (fresh accounts).",
    );
  }
  record(label, res.hash, note);
  return res.hash;
}

const STATE_NAMES = [
  "Created", "Funded", "Shipped", "Released",
  "Disputed", "Resolved", "Refunded", "Cancelled",
];

async function createEscrow({
  creator, seller, arbiter, token, amount,
  shipDeadline, confirmWindow, feeBps, feeRecipient, item,
}) {
  const id = await invoke(
    `create escrow (${item})`,
    "create",
    [
      addr(creator), addr(seller), addr(arbiter),
      Address.fromString(token).toScVal(), i128(amount),
      u64(shipDeadline), u64(confirmWindow), u32(feeBps),
      addr(feeRecipient), itemRef(item),
    ],
    creator,
  );
  console.log(`    escrow id: ${id}`);
  return id;
}

async function printState(id, sourceKp) {
  const escrow = await simulate("get_escrow", [u64(id)], sourceKp);
  console.log(
    `    escrow ${id} state: ${STATE_NAMES[Number(escrow.state)]} ` +
      `(amount ${escrow.amount}, fee_bps ${escrow.fee_bps}, ` +
      `buyer ${escrow.buyer ?? "none (open link, unfunded)"})`,
  );
  return escrow;
}

/** Read state back from chain and fail the run if it is not as expected. */
async function assertState(id, sourceKp, expectedState, expectedBuyer) {
  const escrow = await printState(id, sourceKp);
  const actual = STATE_NAMES[Number(escrow.state)];
  if (actual !== expectedState) {
    throw new Error(`escrow ${id}: expected state ${expectedState}, chain says ${actual}`);
  }
  if (expectedBuyer !== undefined) {
    const buyer = escrow.buyer ?? null;
    if (buyer !== expectedBuyer) {
      throw new Error(
        `escrow ${id}: expected buyer ${expectedBuyer ?? "none"}, chain says ${buyer ?? "none"}`,
      );
    }
  }
  return escrow;
}

/** Classic balance in stroops (7 decimals) for native XLM or an issued asset. */
async function balanceStroops(kp, asset = null) {
  const account = await horizon.loadAccount(kp.publicKey());
  const entry = account.balances.find((b) =>
    asset === null
      ? b.asset_type === "native"
      : b.asset_code === asset.getCode() && b.asset_issuer === asset.getIssuer(),
  );
  if (!entry) return 0n;
  const [whole, frac = ""] = entry.balance.split(".");
  return BigInt(whole) * 10_000_000n + BigInt(frac.padEnd(7, "0"));
}

/**
 * Assert an exact balance delta around a payout. Balances are captured
 * immediately before the payout transaction (whose fee is paid by a
 * different account), so the delta is the payout to the stroop.
 */
function assertDelta(label, before, after, expected) {
  const delta = after - before;
  if (delta !== expected) {
    throw new Error(`${label}: expected balance delta ${expected} stroops, got ${delta}`);
  }
  console.log(`    asserted ${label}: +${expected} stroops exactly`);
}

async function main() {
  console.log("Caparra evidence run — Stellar TESTNET");
  console.log(`contract: ${CONTRACT_ID}`);
  console.log(`contract explorer: https://stellar.expert/explorer/testnet/contract/${CONTRACT_ID}`);
  console.log(`native XLM SAC (settlement asset for A-D, F): ${NATIVE_SAC}\n`);

  const buyer = Keypair.random();
  const seller = Keypair.random();
  const arbiter = Keypair.random();
  const platform = Keypair.random(); // fee recipient + sponsor + asset issuer
  const stranger = Keypair.random(); // permissionless trigger caller
  console.log("Fresh accounts via friendbot:");
  for (const [kp, label] of [
    [buyer, "buyer"], [seller, "seller"], [arbiter, "arbiter"],
    [platform, "platform"], [stranger, "stranger"],
  ]) {
    await friendbot(kp, label);
  }

  const FIVE_XLM = 50_000_000n; // stroops
  const base = {
    seller, arbiter, token: NATIVE_SAC, amount: FIVE_XLM,
    confirmWindow: 3600, feeBps: 100, feeRecipient: platform,
  };

  // ---- A. Open funding happy path ----
  console.log("\n[A] Open funding: seller creates link naming no buyer -> fresh account funds -> ship -> confirm -> release (5 XLM, 1% fee)");
  const openBuyer = Keypair.random();
  await friendbot(openBuyer, "open-link buyer (fresh, named nowhere at creation)");
  const a = await createEscrow({
    ...base, creator: seller, shipDeadline: nowSecs() + 3600,
    item: "A: Ankara sneakers, size 43",
  });
  await assertState(a, seller, "Created", null); // buyer: none before funding
  await invoke("A fund (open link: buyer named nowhere at creation)",
    "fund", [u64(a), addr(openBuyer)], openBuyer);
  await assertState(a, seller, "Funded", openBuyer.publicKey());
  await invoke("A mark_shipped (seller)", "mark_shipped", [u64(a), addr(seller)], seller);
  const aSellerBefore = await balanceStroops(seller);
  const aPlatformBefore = await balanceStroops(platform);
  await invoke("A confirm_release (open-link buyer)", "confirm_release",
    [u64(a), addr(openBuyer)], openBuyer,
    "seller +4.95 XLM, platform fee +0.05 XLM");
  assertDelta("A seller payout", aSellerBefore, await balanceStroops(seller), 49_500_000n);
  assertDelta("A platform fee", aPlatformBefore, await balanceStroops(platform), 500_000n);
  await assertState(a, openBuyer, "Released");

  // ---- B. Dispute + arbiter resolve ----
  console.log("\n[B] Dispute: create -> fund -> dispute -> arbiter resolve 70% seller / 30% buyer");
  const b = await createEscrow({
    ...base, creator: seller, shipDeadline: nowSecs() + 3600,
    item: "B: Phone case, buyer says wrong colour",
  });
  await invoke("B fund (buyer)", "fund", [u64(b), addr(buyer)], buyer);
  await invoke("B dispute (buyer)", "dispute", [u64(b), addr(buyer)], buyer);
  await assertState(b, buyer, "Disputed");
  const bSellerBefore = await balanceStroops(seller);
  const bBuyerBefore = await balanceStroops(buyer);
  await invoke("B resolve (arbiter, seller_bps=7000)", "resolve",
    [u64(b), addr(arbiter), u32(7000)], arbiter,
    "seller +3.5 XLM, buyer refund +1.5 XLM, no fee on disputes");
  assertDelta("B seller split", bSellerBefore, await balanceStroops(seller), 35_000_000n);
  assertDelta("B buyer split", bBuyerBefore, await balanceStroops(buyer), 15_000_000n);
  await assertState(b, buyer, "Resolved");

  // ---- C + D set up together so the waits overlap ----
  console.log("\n[C] Expiry refund + [D] auto-release (short deadlines, waits overlap)");
  const cDeadline = nowSecs() + 35;
  const c = await createEscrow({
    ...base, creator: seller, shipDeadline: cDeadline,
    item: "C: Seller never ships",
  });
  await invoke("C fund (buyer)", "fund", [u64(c), addr(buyer)], buyer);

  const d = await createEscrow({
    ...base, creator: seller, shipDeadline: nowSecs() + 3600,
    confirmWindow: 20, item: "D: Buyer never confirms",
  });
  await invoke("D fund (buyer)", "fund", [u64(d), addr(buyer)], buyer);
  await invoke("D mark_shipped (seller, 20s confirm window)",
    "mark_shipped", [u64(d), addr(seller)], seller);

  const waitMs = Math.max(0, (cDeadline + 10 - nowSecs()) * 1000);
  console.log(`  waiting ${Math.ceil(waitMs / 1000)}s for ship deadline + confirm window to pass...`);
  await sleep(waitMs);
  // Ledger timestamps lag wall clock by a few seconds; if simulation still
  // says DeadlineNotReached (contract error #8), wait and retry. A failed
  // simulation submits nothing, so retrying is safe.
  const invokeAfterDeadline = async (label, fn, args, signer, note) => {
    for (let attempt = 1; ; attempt++) {
      try {
        return await invoke(label, fn, args, signer, note);
      } catch (err) {
        if (!String(err.message).includes("Contract, #8") || attempt >= 8) throw err;
        console.log(`    ledger time not past deadline yet, retrying in 6s (${attempt})...`);
        await sleep(6000);
      }
    }
  };
  const cBuyerBefore = await balanceStroops(buyer);
  await invokeAfterDeadline("C refund_expired (permissionless trigger by stranger)",
    "refund_expired", [u64(c)], stranger, "buyer refunded full 5 XLM");
  assertDelta("C buyer refund", cBuyerBefore, await balanceStroops(buyer), 50_000_000n);
  await assertState(c, buyer, "Refunded");
  const dSellerBefore = await balanceStroops(seller);
  const dPlatformBefore = await balanceStroops(platform);
  await invokeAfterDeadline("D auto_release (permissionless trigger by stranger)",
    "auto_release", [u64(d)], stranger, "seller paid after window, minus 1% fee");
  assertDelta("D seller payout", dSellerBefore, await balanceStroops(seller), 49_500_000n);
  assertDelta("D platform fee", dPlatformBefore, await balanceStroops(platform), 500_000n);
  await assertState(d, buyer, "Released");

  // ---- E. Any-asset payment via path payment into a SETL escrow ----
  console.log("\n[E] Any-asset: buyer pays PAY, escrow settles in SETL (path payment strict receive)");
  console.log("  Testnet has no guaranteed canonical-USDC DEX liquidity, so SETL is a");
  console.log("  platform-issued stand-in for a settlement stablecoin and PAY is the");
  console.log("  buyer's asset. The mechanism is the production one: a classic");
  console.log("  PathPaymentStrictReceive on the Stellar DEX, exact amount received.");
  const payAsset = new Asset("PAY", platform.publicKey());
  const setlAsset = new Asset("SETL", platform.publicKey());
  const setlSac = setlAsset.contractId(PASSPHRASE);
  const marketMaker = Keypair.random();
  await friendbot(marketMaker, "market maker");

  await classic("E setup: buyer trustlines PAY + SETL", buyer, [
    Operation.changeTrust({ asset: payAsset }),
    Operation.changeTrust({ asset: setlAsset }),
  ], [buyer]);
  await classic("E setup: seller trustlines SETL", seller, [
    Operation.changeTrust({ asset: setlAsset }),
  ], [seller]);
  // The platform is the SETL issuer, so as fee recipient it needs no
  // trustline for its own asset (fees paid to an issuer burn back to it).
  await classic("E setup: platform sends XLM float to market maker", platform, [
    Operation.payment({
      destination: marketMaker.publicKey(), asset: Asset.native(), amount: "1",
    }),
  ], [platform], "1 XLM float to market maker");
  await classic("E setup: market maker trustlines SETL + PAY", marketMaker, [
    Operation.changeTrust({ asset: setlAsset }),
    Operation.changeTrust({ asset: payAsset }),
  ], [marketMaker]);
  await classic("E setup: issuer issues 100 PAY to buyer, 1000 SETL to market maker",
    platform, [
      Operation.payment({ destination: buyer.publicKey(), asset: payAsset, amount: "100" }),
      Operation.payment({ destination: marketMaker.publicKey(), asset: setlAsset, amount: "1000" }),
    ], [platform]);
  await classic("E setup: market maker offers SETL at 2 PAY per SETL", marketMaker, [
    Operation.manageSellOffer({
      selling: setlAsset, buying: payAsset, amount: "500", price: "2", offerId: "0",
    }),
  ], [marketMaker]);

  // Buyer converts PAY -> exactly 25 SETL (the escrow amount), sendMax 60 PAY.
  await classic("E path payment: buyer pays PAY, receives exactly 25 SETL",
    buyer, [
      Operation.pathPaymentStrictReceive({
        sendAsset: payAsset, sendMax: "60",
        destination: buyer.publicKey(),
        destAsset: setlAsset, destAmount: "25",
        path: [],
      }),
    ], [buyer], "expected cost 50 PAY at the quoted offer");

  await classic("E setup: fee recipient (stranger account) trustlines SETL", stranger, [
    Operation.changeTrust({ asset: setlAsset }),
  ], [stranger]);
  // A classic asset's SAC instance must be deployed before a Soroban
  // contract can transfer it (in production, canonical USDC's SAC already
  // exists; our test SETL asset is fresh each run).
  await sorobanOp("E setup: deploy SETL Stellar Asset Contract",
    Operation.createStellarAssetContract({ asset: setlAsset }), platform,
    `SAC ${setlSac}`);
  const e = await createEscrow({
    creator: seller, seller, arbiter, token: setlSac,
    amount: 250_000_000n, // 25 SETL at 7 decimals
    shipDeadline: nowSecs() + 3600, confirmWindow: 3600,
    feeBps: 100, feeRecipient: stranger, item: "E: Paid in PAY, settled in SETL",
  });
  await invoke("E fund in SETL (buyer)", "fund", [u64(e), addr(buyer)], buyer);
  await invoke("E mark_shipped (seller)", "mark_shipped", [u64(e), addr(seller)], seller);
  const eSellerBefore = await balanceStroops(seller, setlAsset);
  const eFeeBefore = await balanceStroops(stranger, setlAsset);
  await invoke("E confirm_release (buyer)", "confirm_release", [u64(e), addr(buyer)], buyer,
    "seller +24.75 SETL, fee +0.25 SETL");
  assertDelta("E seller payout (SETL)", eSellerBefore,
    await balanceStroops(seller, setlAsset), 247_500_000n);
  assertDelta("E fee (SETL)", eFeeBefore,
    await balanceStroops(stranger, setlAsset), 2_500_000n);
  await assertState(e, buyer, "Released");

  // ---- F. No-wallet seller via sponsored reserves ----
  console.log("\n[F] No-wallet seller: sponsored account creation, then paid via escrow");
  console.log("  Honest mechanism: Soroban cannot create classic claimable balances,");
  console.log("  so the claim link carries a fresh keypair and the platform sponsors");
  console.log("  the account reserve. The seller needed no XLM and no prior wallet.");
  const newSeller = Keypair.random();
  console.log(`  new seller account (not yet on-chain): ${newSeller.publicKey()}`);
  await classic("F sponsored creation: begin sponsoring + create account (0 XLM) + end sponsoring",
    platform, [
      Operation.beginSponsoringFutureReserves({ sponsoredId: newSeller.publicKey() }),
      Operation.createAccount({ destination: newSeller.publicKey(), startingBalance: "0" }),
      Operation.endSponsoringFutureReserves({ source: newSeller.publicKey() }),
    ], [platform, newSeller], "reserve sponsored by platform");
  const sponsored = await horizon.loadAccount(newSeller.publicKey());
  console.log(`    sponsored_by: ${sponsored.sponsored_by ?? "(see explorer)"}, ` +
    `balances: ${JSON.stringify(sponsored.balances.map((x) => x.balance))}`);
  await classic("F activation float: platform sends 3 XLM for seller tx fees",
    platform, [
      Operation.payment({
        destination: newSeller.publicKey(), asset: Asset.native(), amount: "3",
      }),
    ], [platform]);

  const f = await createEscrow({
    ...base, creator: newSeller, seller: newSeller,
    shipDeadline: nowSecs() + 3600, item: "F: First sale for a no-wallet seller",
  });
  await invoke("F fund (buyer)", "fund", [u64(f), addr(buyer)], buyer);
  await invoke("F mark_shipped (new seller, first ever tx as source)",
    "mark_shipped", [u64(f), addr(newSeller)], newSeller);
  const fSellerBefore = await balanceStroops(newSeller);
  await invoke("F confirm_release (buyer)", "confirm_release", [u64(f), addr(buyer)], buyer,
    "new seller paid 4.95 XLM");
  assertDelta("F new seller payout", fSellerBefore,
    await balanceStroops(newSeller), 49_500_000n);
  await assertState(f, buyer, "Released");

  console.log("\n=== Evidence summary ===");
  for (const { label, hash } of results) {
    console.log(`${label}\n  ${EXPLORER}/${hash}`);
  }
  if (results.length !== 34) {
    throw new Error(`expected 34 evidence transactions, recorded ${results.length}`);
  }
  console.log(`\n${results.length} transactions, all on Stellar testnet, all assertions passed.`);
  console.log(`Contract: https://stellar.expert/explorer/testnet/contract/${CONTRACT_ID}`);
}

main().catch((err) => {
  console.error("\nEVIDENCE RUN FAILED:", err.message ?? err);
  if (err.response?.data) console.error(JSON.stringify(err.response.data, null, 2));
  if (results.length > 0) {
    console.error(`\n${results.length} transaction(s) completed before the failure:`);
    for (const { label, hash } of results) {
      console.error(`${label}\n  ${EXPLORER}/${hash}`);
    }
  }
  console.error("\nRerunning is safe: every run uses fresh accounts and fresh escrows.");
  process.exit(1);
});
