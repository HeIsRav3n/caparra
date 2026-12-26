#!/usr/bin/env node
/**
 * Caparra MAINNET proof: one capped, owner-only deal on Stellar public network.
 *
 * Not an invitation to use Caparra with real money. The contract has had no
 * independent audit. This proves the exact testnet build also runs on mainnet:
 *
 *   1. upload the reproducible wasm (refuses unless sha256 matches testnet)
 *   2. create the contract
 *   3. create a buyer and an arbiter account from the deployer
 *   4. one escrow of exactly 1 XLM: create -> fund -> ship -> confirm_release
 *   5. assert Released on chain, record every tx hash
 *
 * Keys live in scripts/evidence/.mainnet-keys.json (git-ignored, never
 * printed). Usage, from scripts/evidence:
 *   node mainnet-proof.mjs address   create or show the deployer address
 *   node mainnet-proof.mjs run       deploy and run the proof (needs >= 12 XLM)
 *   node mainnet-proof.mjs sweep     merge buyer + arbiter back into deployer
 *
 * RPC: MAINNET_RPC_URL (default https://mainnet.sorobanrpc.com).
 */
import { createHash, randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  Address, Asset, authorizeEntry, BASE_FEE, Horizon, Keypair, nativeToScVal,
  Networks, Operation, rpc, scValToNative, TransactionBuilder,
} from "@stellar/stellar-sdk";

// REHEARSE=1 runs the identical flow on testnet (friendbot) before spending XLM.
const REHEARSE = process.env.REHEARSE === "1";
const PASSPHRASE = REHEARSE ? Networks.TESTNET : Networks.PUBLIC;
const RPC_URL = REHEARSE ? "https://soroban-testnet.stellar.org"
  : process.env.MAINNET_RPC_URL || "https://mainnet.sorobanrpc.com";
const HORIZON_URL = REHEARSE ? "https://horizon-testnet.stellar.org" : "https://horizon.stellar.org";
const EXPLORER = `https://stellar.expert/explorer/${REHEARSE ? "testnet" : "public"}`;
const DEAL_STROOPS = 10_000_000n; // 1 XLM, hard cap
const FEE_BPS = 100; // 1%, same as the testnet proofs
const MIN_DEPLOYER_XLM = 15;

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const keysPath = join(here, REHEARSE ? ".rehearse-keys.json" : ".mainnet-keys.json");
const wasmPath = join(root, "contracts", "escrow", "target-docker", "caparra_escrow.wasm");
const testnetPath = join(root, "contracts", "deployment.json");
const outPath = REHEARSE ? join(here, "rehearse-last.json") : join(root, "contracts", "deployment.mainnet.json");

const server = new rpc.Server(RPC_URL);
const horizon = new Horizon.Server(HORIZON_URL);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const NATIVE_SAC = Asset.native().contractId(PASSPHRASE);
const log = [];

function loadKeys(create) {
  if (existsSync(keysPath)) {
    const k = JSON.parse(readFileSync(keysPath, "utf8"));
    return Object.fromEntries(Object.entries(k).map(([n, s]) => [n, Keypair.fromSecret(s)]));
  }
  if (!create) throw new Error("no keys yet: run `node mainnet-proof.mjs address` first");
  const keys = { deployer: Keypair.random(), buyer: Keypair.random(), arbiter: Keypair.random() };
  writeFileSync(keysPath, JSON.stringify(
    Object.fromEntries(Object.entries(keys).map(([n, kp]) => [n, kp.secret()])), null, 2), { mode: 0o600 });
  return keys;
}

async function xlm(pub) {
  try {
    const a = await horizon.loadAccount(pub);
    return Number(a.balances.find((b) => b.asset_type === "native").balance);
  } catch { return null; }
}

function record(label, hash) {
  log.push({ label, hash, url: `${EXPLORER}/tx/${hash}` });
  console.log(`  ${label}: ${EXPLORER}/tx/${hash}`);
}

async function soroban(label, signer, operation) {
  const account = await server.getAccount(signer.publicKey());
  const tx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: PASSPHRASE })
    .addOperation(operation).setTimeout(120).build();
  const prepared = await server.prepareTransaction(tx);
  const op = prepared.operations[0];
  if (op.auth?.length) {
    const latest = await server.getLatestLedger();
    op.auth = await Promise.all(op.auth.map((e) => authorizeEntry(e, signer, latest.sequence + 100, PASSPHRASE)));
  }
  prepared.sign(signer);
  let sent;
  for (let i = 1; i <= 5; i++) {
    sent = await server.sendTransaction(prepared);
    if (sent.status === "PENDING" || sent.status === "DUPLICATE") break;
    if (sent.status === "ERROR") throw new Error(`${label}: rejected ${JSON.stringify(sent.errorResult)}`);
    await sleep(3000);
  }
  let got = await server.getTransaction(sent.hash);
  for (let i = 0; i < 40 && got.status === "NOT_FOUND"; i++) {
    await sleep(1500);
    got = await server.getTransaction(sent.hash);
  }
  if (got.status !== "SUCCESS") throw new Error(`${label}: ${sent.hash} ended ${got.status}`);
  record(label, sent.hash);
  return got.returnValue ? scValToNative(got.returnValue) : null;
}

async function classic(label, source, ops, signers) {
  const account = await horizon.loadAccount(source.publicKey());
  const b = new TransactionBuilder(account, { fee: String(Number(BASE_FEE) * ops.length), networkPassphrase: PASSPHRASE });
  ops.forEach((o) => b.addOperation(o));
  const tx = b.setTimeout(120).build();
  tx.sign(...signers);
  try {
    record(label, (await horizon.submitTransaction(tx)).hash);
  } catch (err) {
    throw new Error(`${label}: ${JSON.stringify(err.response?.data?.extras?.result_codes ?? err.message)}`);
  }
}

const addr = (kp) => Address.fromString(kp.publicKey()).toScVal();
const u64 = (n) => nativeToScVal(BigInt(n), { type: "u64" });

async function run() {
  const k = loadKeys(false);
  const net = await server.getNetwork();
  if (net.passphrase !== PASSPHRASE) throw new Error(`RPC ${RPC_URL} is not mainnet`);
  if (REHEARSE && (await xlm(k.deployer.publicKey())) === null) {
    await fetch(`https://friendbot.stellar.org/?addr=${k.deployer.publicKey()}`);
  }
  const bal = await xlm(k.deployer.publicKey());
  if (bal === null || bal < MIN_DEPLOYER_XLM) {
    throw new Error(`deployer ${k.deployer.publicKey()} has ${bal ?? 0} XLM; send at least ${MIN_DEPLOYER_XLM} XLM first`);
  }
  const wasm = readFileSync(wasmPath);
  const wasmHash = createHash("sha256").update(wasm).digest("hex");
  const testnet = JSON.parse(readFileSync(testnetPath, "utf8"));
  if (wasmHash !== testnet.wasmHash) throw new Error(`wasm ${wasmHash} differs from testnet ${testnet.wasmHash}; refusing`);
  console.log(`Caparra ${REHEARSE ? "REHEARSAL (testnet)" : "MAINNET"} proof. Deployer ${k.deployer.publicKey()} (${bal} XLM)`);
  console.log(`wasm sha256 ${wasmHash} (matches testnet)\n`);

  const uploaded = Buffer.from(await soroban("upload wasm", k.deployer,
    Operation.uploadContractWasm({ wasm }))).toString("hex");
  if (uploaded !== wasmHash) throw new Error("uploaded hash mismatch");
  const contractId = await soroban("create contract", k.deployer, Operation.createCustomContract({
    address: Address.fromString(k.deployer.publicKey()),
    wasmHash: Buffer.from(wasmHash, "hex"), salt: randomBytes(32),
  }));
  console.log(`  contract ${contractId}`);

  if ((await xlm(k.buyer.publicKey())) === null || (await xlm(k.arbiter.publicKey())) === null) {
    await classic("create buyer + arbiter accounts", k.deployer, [
      Operation.createAccount({ destination: k.buyer.publicKey(), startingBalance: "4" }),
      Operation.createAccount({ destination: k.arbiter.publicKey(), startingBalance: "1.5" }),
    ], [k.deployer]);
  }

  const call = (fn, args) => Operation.invokeContractFunction({ contract: contractId, function: fn, args });
  const now = Math.floor(Date.now() / 1000);
  const item = createHash("sha256").update("Caparra mainnet proof, 1 XLM, owner-only").digest();
  const id = await soroban("create escrow (1 XLM)", k.deployer, call("create", [
    addr(k.deployer), addr(k.deployer), addr(k.arbiter),
    Address.fromString(NATIVE_SAC).toScVal(), nativeToScVal(DEAL_STROOPS, { type: "i128" }),
    u64(now + 3600), u64(3600), nativeToScVal(FEE_BPS, { type: "u32" }), addr(k.deployer),
    nativeToScVal(item, { type: "bytes" }),
  ]));
  await soroban("fund (buyer)", k.buyer, call("fund", [u64(id), addr(k.buyer)]));
  await soroban("mark_shipped (seller)", k.deployer, call("mark_shipped", [u64(id), addr(k.deployer)]));
  await soroban("confirm_release (buyer)", k.buyer, call("confirm_release", [u64(id), addr(k.buyer)]));

  const sim = await server.simulateTransaction(new TransactionBuilder(
    await server.getAccount(k.buyer.publicKey()), { fee: BASE_FEE, networkPassphrase: PASSPHRASE })
    .addOperation(call("get_escrow", [u64(id)])).setTimeout(60).build());
  const state = Number(scValToNative(sim.result.retval).state);
  if (state !== 3) throw new Error(`escrow ${id} state ${state}, expected 3 (Released)`);
  console.log(`\n  escrow ${id} is Released on ${REHEARSE ? "testnet (rehearsal)" : "mainnet"}.`);

  const deployment = {
    network: "mainnet", networkPassphrase: PASSPHRASE, rpcUrl: RPC_URL, contractId, wasmHash,
    wasmSizeBytes: wasm.length, deployerPublicKey: k.deployer.publicKey(),
    deployedAt: new Date().toISOString(),
    scope: "Owner-only proof. One 1 XLM deal between the team's own accounts. Not audited; not for public use.",
    proofEscrowId: Number(id), transactions: log,
    explorerContract: `${EXPLORER}/contract/${contractId}`,
  };
  writeFileSync(outPath, JSON.stringify(deployment, null, 2) + "\n");
  console.log(`wrote ${outPath}`);
}

async function sweep() {
  const k = loadKeys(false);
  for (const name of ["buyer", "arbiter"]) {
    if ((await xlm(k[name].publicKey())) === null) continue;
    await classic(`merge ${name} into deployer`, k[name],
      [Operation.accountMerge({ destination: k.deployer.publicKey() })], [k[name]]);
  }
}

const cmd = process.argv[2];
try {
  if (cmd === "address") {
    const k = loadKeys(true);
    const bal = await xlm(k.deployer.publicKey());
    console.log(`${REHEARSE ? "Rehearsal" : "Mainnet"} deployer: ${k.deployer.publicKey()}`);
    console.log(`Balance: ${bal === null ? "not yet created" : bal + " XLM"}. Send ${MIN_DEPLOYER_XLM}+ XLM, then: node mainnet-proof.mjs run`);
  } else if (cmd === "run") await run();
  else if (cmd === "sweep") await sweep();
  else console.log("usage: node mainnet-proof.mjs address | run | sweep");
} catch (err) {
  console.error("MAINNET PROOF FAILED:", err.message ?? err);
  process.exit(1);
}
