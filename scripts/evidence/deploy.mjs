#!/usr/bin/env node
/**
 * Deploy Caparra escrow to Stellar TESTNET and write contracts/deployment.json.
 *
 * Why a script instead of `stellar contract deploy`: in the build sandbox
 * the Stellar CLI could not connect to the testnet RPC through the egress
 * proxy (`error: client error (Connect)`), while Node could. This script is
 * the exact path used for the recorded deployment and is rerunnable by
 * judges: it generates a fresh friendbot-funded deployer, uploads the wasm
 * built by `stellar contract build`, creates the contract, and records the
 * contract id + tx hashes. No secret env vars; testnet only.
 *
 * Prereq: build the wasm first:
 *   cd contracts/escrow && stellar contract build --manifest-path Cargo.toml
 * Usage:
 *   cd scripts/evidence && npm install && node deploy.mjs
 */
import { createHash, randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  Address,
  BASE_FEE,
  Keypair,
  Networks,
  Operation,
  rpc,
  scValToNative,
  TransactionBuilder,
} from "@stellar/stellar-sdk";

const PASSPHRASE = Networks.TESTNET;
const RPC_URL = "https://soroban-testnet.stellar.org";
const here = dirname(fileURLToPath(import.meta.url));
const wasmPath = join(
  here, "..", "..", "contracts", "escrow",
  "target", "wasm32v1-none", "release", "caparra_escrow.wasm",
);
const deploymentPath = join(here, "..", "..", "contracts", "deployment.json");
const server = new rpc.Server(RPC_URL);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function submit(label, deployer, operation) {
  const account = await server.getAccount(deployer.publicKey());
  const tx = new TransactionBuilder(account, {
    fee: BASE_FEE,
    networkPassphrase: PASSPHRASE,
  })
    .addOperation(operation)
    .setTimeout(120)
    .build();
  const prepared = await server.prepareTransaction(tx);
  prepared.sign(deployer);
  // Resending the identical signed envelope is safe (same sequence), so
  // TRY_AGAIN_LATER is retried and DUPLICATE is polled, not fatal.
  let sent;
  for (let attempt = 1; attempt <= 5; attempt++) {
    sent = await server.sendTransaction(prepared);
    if (sent.status === "PENDING" || sent.status === "DUPLICATE") break;
    if (sent.status === "ERROR") {
      throw new Error(`${label}: send rejected: ${JSON.stringify(sent.errorResult)}`);
    }
    console.log(`${label}: send status ${sent.status}, resending in 3s (${attempt})...`);
    await sleep(3000);
    if (attempt === 5) throw new Error(`${label}: send kept returning ${sent.status}`);
  }
  let got = await server.getTransaction(sent.hash);
  for (let i = 0; i < 40 && got.status === "NOT_FOUND"; i++) {
    await sleep(1500);
    got = await server.getTransaction(sent.hash);
  }
  if (got.status === "NOT_FOUND") {
    throw new Error(`${label}: tx ${sent.hash} still NOT_FOUND after 60s; check the explorer before redeploying`);
  }
  if (got.status !== "SUCCESS") throw new Error(`${label}: ${sent.hash} ended ${got.status}`);
  console.log(`${label}: ${sent.hash}`);
  console.log(`  https://stellar.expert/explorer/testnet/tx/${sent.hash}`);
  return { hash: sent.hash, returnValue: got.returnValue };
}

async function main() {
  let wasm;
  try {
    wasm = readFileSync(wasmPath);
  } catch {
    throw new Error(
      `wasm not found at ${wasmPath}. Build it first:\n` +
        "  cd contracts/escrow && stellar contract build --manifest-path Cargo.toml",
    );
  }
  // WebAssembly magic number; catches pointing at a stale or wrong file.
  if (wasm.length < 4 || wasm.readUInt32BE(0) !== 0x0061736d) {
    throw new Error(`${wasmPath} is not a WebAssembly binary; rebuild with stellar contract build`);
  }
  try {
    const previous = JSON.parse(readFileSync(deploymentPath, "utf8"));
    if (previous.contractId) {
      console.log(`note: this deploy replaces ${previous.contractId} in deployment.json`);
      console.log("      the old contract stays on testnet; only the recorded id changes");
    }
  } catch {
    // No previous deployment recorded; nothing to replace.
  }
  const wasmHash = createHash("sha256").update(wasm).digest("hex");
  console.log(`wasm: ${wasmPath} (${wasm.length} bytes)`);
  console.log(`wasm sha256: ${wasmHash}`);

  const deployer = Keypair.random();
  console.log(`deployer (fresh, friendbot): ${deployer.publicKey()}`);
  let funded = false;
  for (let attempt = 1; attempt <= 4 && !funded; attempt++) {
    try {
      const fb = await fetch(`https://friendbot.stellar.org/?addr=${deployer.publicKey()}`, {
        signal: AbortSignal.timeout(30_000),
      });
      funded = fb.ok;
      if (!funded) console.log(`friendbot HTTP ${fb.status}, retrying (${attempt})...`);
    } catch (err) {
      console.log(`friendbot attempt ${attempt} failed (${err.message}), retrying...`);
    }
    if (!funded) await sleep(3000 * attempt);
  }
  if (!funded) {
    throw new Error("friendbot could not fund the deployer; wait and rerun (safe: fresh deployer each run)");
  }
  // Wait until RPC can see the account so the upload cannot race it.
  for (let attempt = 1; ; attempt++) {
    try {
      await server.getAccount(deployer.publicKey());
      break;
    } catch {
      if (attempt >= 20) throw new Error("deployer account not visible on RPC after 30s");
      await sleep(1500);
    }
  }

  const upload = await submit("upload wasm", deployer,
    Operation.uploadContractWasm({ wasm }));
  const uploadedHash = Buffer.from(scValToNative(upload.returnValue)).toString("hex");
  console.log(`uploaded wasm hash: ${uploadedHash}`);
  if (uploadedHash !== wasmHash) throw new Error("wasm hash mismatch after upload");

  const create = await submit("create contract", deployer,
    Operation.createCustomContract({
      address: Address.fromString(deployer.publicKey()),
      wasmHash: Buffer.from(wasmHash, "hex"),
      salt: randomBytes(32),
    }));
  const contractId = scValToNative(create.returnValue);
  console.log(`contract id: ${contractId}`);
  console.log(`  https://stellar.expert/explorer/testnet/contract/${contractId}`);

  const deployment = {
    network: "testnet",
    networkPassphrase: PASSPHRASE,
    rpcUrl: RPC_URL,
    contractId,
    wasmHash,
    wasmSizeBytes: wasm.length,
    uploadTxHash: upload.hash,
    deployTxHash: create.hash,
    deployerPublicKey: deployer.publicKey(),
    deployedAt: new Date().toISOString(),
    explorerContract: `https://stellar.expert/explorer/testnet/contract/${contractId}`,
    explorerDeployTx: `https://stellar.expert/explorer/testnet/tx/${create.hash}`,
  };
  writeFileSync(deploymentPath, JSON.stringify(deployment, null, 2) + "\n");
  console.log(`wrote ${deploymentPath}`);
}

main().catch((err) => {
  console.error("DEPLOY FAILED:", err.message ?? err);
  process.exit(1);
});
