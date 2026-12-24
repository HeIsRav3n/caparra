#!/usr/bin/env node
/**
 * Keep the deployed Caparra testnet contract writable.
 *
 * Found 2026-12-22: the contract extends its instance TTL to 1,036,800
 * ledgers whenever remaining TTL falls below 100,000, and instance
 * extension also extends the wasm code entry. On testnet, extending the
 * 16,863 byte code entry that far quotes a resource fee around
 * 283,000,000,000 stroops, above the uint32 transaction fee cap, so every
 * write (create, fund, ship, confirm) fails at prepare time once
 * remaining TTL drops under the threshold. Reads keep working.
 *
 * Fix without redeploying: extend code + instance TTL in small
 * increments, each under the fee cap, paid by a fresh friendbot account
 * (testnet XLM, no real value), until remaining TTL is safely above the
 * contract threshold. Then contract writes no-op the extension and quote
 * normal fees again. Anyone can run this; it changes no contract state
 * other than entry TTLs.
 *
 * Usage: node scripts/evidence/extend-ttl.mjs [targetRemainingLedgers]
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  BASE_FEE, Contract, Keypair, Networks, Operation, rpc,
  SorobanDataBuilder, TransactionBuilder, xdr,
} from "@stellar/stellar-sdk";

const here = dirname(fileURLToPath(import.meta.url));
const deployment = JSON.parse(
  readFileSync(join(here, "..", "..", "contracts", "deployment.json"), "utf8"),
);
const CONTRACT_ID = deployment.contractId;
const WASM_HASH = deployment.wasmHash;
const TARGET = Number(process.argv[2] ?? 260_000);
const FEE_CAP = 3_800_000_000n; // stroops, safely under uint32 max
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const server = new rpc.Server("https://soroban-testnet.stellar.org");
const contract = new Contract(CONTRACT_ID);
const codeKey = xdr.LedgerKey.contractCode(
  new xdr.LedgerKeyContractCode({ hash: Buffer.from(WASM_HASH, "hex") }),
);
const keys = [codeKey, contract.getFootprint()];

async function remaining() {
  const latest = await server.getLatestLedger();
  const res = await server.getLedgerEntries(...keys);
  const mins = res.entries.map((e) => e.liveUntilLedgerSeq - latest.sequence);
  return { latest: latest.sequence, remaining: Math.min(...mins), mins };
}

async function main() {
  console.log("Caparra testnet TTL extension (friendbot funds, no real value)");
  console.log(`contract: ${CONTRACT_ID}`);
  let state = await remaining();
  console.log(`latest ledger ${state.latest}, remaining TTL code/instance: ${state.mins.join(" / ")}`);
  if (state.remaining >= TARGET) {
    console.log(`already at or above target ${TARGET}; nothing to do`);
    return;
  }
  const payer = Keypair.random();
  const res = await fetch(`https://friendbot.stellar.org/?addr=${payer.publicKey()}`);
  if (!res.ok) throw new Error(`friendbot failed: HTTP ${res.status}`);
  await sleep(3000);
  console.log(`payer (friendbot): ${payer.publicKey()}`);

  let step = 0;
  while (state.remaining < TARGET) {
    step += 1;
    let increment = Math.min(12_000, TARGET - state.remaining);
    let sim;
    let extendTo;
    for (;;) {
      extendTo = state.remaining + increment;
      const account = await server.getAccount(payer.publicKey());
      const tx = new TransactionBuilder(account, {
        fee: BASE_FEE, networkPassphrase: Networks.TESTNET,
      })
        .addOperation(Operation.extendFootprintTtl({ extendTo }))
        .setSorobanData(new SorobanDataBuilder().setReadOnly(keys).build())
        .setTimeout(120).build();
      sim = await server.simulateTransaction(tx);
      if (sim.error) throw new Error(`simulate extend: ${sim.error}`);
      if (BigInt(sim.minResourceFee) <= FEE_CAP || increment <= 1000) break;
      increment = Math.floor(increment / 2);
    }
    const account = await server.getAccount(payer.publicKey());
    const tx = new TransactionBuilder(account, {
      fee: BASE_FEE, networkPassphrase: Networks.TESTNET,
    })
      .addOperation(Operation.extendFootprintTtl({ extendTo }))
      .setSorobanData(new SorobanDataBuilder().setReadOnly(keys).build())
      .setTimeout(120).build();
    const prepared = await server.prepareTransaction(tx);
    prepared.sign(payer);
    const sent = await server.sendTransaction(prepared);
    if (sent.status === "ERROR") throw new Error(`send rejected: ${JSON.stringify(sent.errorResult)}`);
    let got = await server.getTransaction(sent.hash);
    for (let i = 0; i < 40 && got.status === "NOT_FOUND"; i++) {
      await sleep(1500);
      got = await server.getTransaction(sent.hash);
    }
    if (got.status !== "SUCCESS") throw new Error(`tx ${sent.hash} ended ${got.status}`);
    state = await remaining();
    console.log(
      `step ${step}: extendTo ${extendTo}, fee ${prepared.fee} stroops, ` +
      `remaining now ${state.remaining}\n  https://stellar.expert/explorer/testnet/tx/${sent.hash}`,
    );
  }
  console.log(`done: remaining TTL ${state.remaining} ledgers, above the contract 100000 threshold`);
}

main().catch((err) => {
  console.error("TTL EXTENSION FAILED:", err.message ?? err);
  process.exit(1);
});
