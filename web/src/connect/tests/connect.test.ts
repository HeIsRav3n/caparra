import assert from "node:assert/strict";
import { test } from "node:test";
import { Account, Keypair, Networks, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import {
  assemblePassport,
  buildCreateIntent,
  buildDisputeIntent,
  buildEvidenceReferenceIntent,
  buildFundIntent,
  buildResolveIntent,
  CaparraConnect,
  formatUnits,
  intentToScVals,
  normaliseChainEscrow,
  verifySignedIntentXdr,
} from "../client";
import type { ConnectTransport } from "../client";
import { ConnectError } from "../types";
import { DEFAULT_CONNECT_CONFIG, NATIVE_XLM_SAC_TESTNET, supportedAssets, supportedPolicies } from "../registry";
import { signWebhook, verifyWebhook } from "../webhooks";
import { canonicalJson, IdempotencyStore, requestFingerprint } from "../idempotency";
import { evaluateAgentIntent } from "../agent";
import type { AgentPolicy } from "../agent";

// Real testnet accounts from the saved evidence run. Public keys only.
const SELLER = "GDU5WR4ZV475SDAWO5TBFL7G6INFKVSLIXEYLELPXXYAFH5CFKMIN5IX";
const BUYER = "GA4EMHLUXYVEDKLZJJ4XUFQSQU4PIMSHPJJJVF6MUANWTT2FO4L3E7SO";
const ARBITER = "GCMXG3PF6YPLW5MKG7F6K7B7IKOU4C6GW74RLD33W3TQE5UNMWU4ULXE";
const PLATFORM = "GA7APIKUSMWVQKY3LVU4H7A2GQGKO3PVWFABFR5SRVSDW25ZOT5FN4MA";
const ITEM_REF = "a".repeat(64);
const NOW = 1_800_000_000;

function rawEscrow(overrides: Record<string, unknown> = {}) {
  return {
    buyer: BUYER,
    seller: SELLER,
    arbiter: ARBITER,
    token: NATIVE_XLM_SAC_TESTNET,
    amount: 50_000_000n,
    state: 3,
    ship_deadline: BigInt(NOW + 86_400),
    confirm_window_secs: 259_200n,
    confirm_deadline: BigInt(NOW + 90_000),
    dispute_deadline: 0n,
    fee_bps: 100,
    fee_recipient: PLATFORM,
    item_ref: new Uint8Array(32).fill(0xaa),
    ...overrides,
  };
}

test("formatUnits never uses floating point", () => {
  assert.equal(formatUnits("50000000"), "5");
  assert.equal(formatUnits("49500000"), "4.95");
  assert.equal(formatUnits("1"), "0.0000001");
  assert.equal(formatUnits("10000000000000000000000000000000"), "1000000000000000000000000");
});

test("registry states tested, stand in, scripted USDC, and simulation honestly", () => {
  const assets = supportedAssets();
  assert.equal(assets.find((a) => a.code === "XLM")?.status, "tested");
  assert.equal(assets.find((a) => a.code === "XLM")?.tokenContract, NATIVE_XLM_SAC_TESTNET);
  assert.equal(assets.find((a) => a.code === "DEMO")?.status, "standin");
  assert.equal(assets.find((a) => a.code === "USDC")?.status, "standin");
  assert.equal(assets.find((a) => a.code === "USDC")?.tokenContract, "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA");
  assert.equal(assets.find((a) => a.code === "EURC")?.status, "simulation");
  const policies = supportedPolicies();
  assert.equal(policies.standardFeeBps, 100);
  assert.equal(policies.disputeWindowDays, 30);
});

test("normaliseChainEscrow maps the contract record to JSON safe types", () => {
  const escrow = normaliseChainEscrow(rawEscrow(), 0);
  assert.equal(escrow.state, "Released");
  assert.equal(escrow.amountUnits, "50000000");
  assert.equal(escrow.itemRefHex, "aa".repeat(32));
  assert.throws(() => normaliseChainEscrow(rawEscrow({ state: 99 }), 0), ConnectError);
  assert.throws(() => normaliseChainEscrow(null, 0), ConnectError);
});

test("passport shows verified listing words and suppresses unverified words", () => {
  const escrow = normaliseChainEscrow(rawEscrow(), 0);
  const words = {
    item: "Ankara sneakers",
    description: "Size 43",
    sellerName: "Seller",
    sellerCity: "",
    sellerContact: "",
  };
  const verified = assemblePassport(escrow, DEFAULT_CONNECT_CONFIG, { words, verified: true });
  assert.equal(verified.listing?.words?.item, "Ankara sneakers");
  assert.equal(verified.terms.amountDisplay, "5");
  assert.equal(verified.terms.assetSupported, true);
  assert.deepEqual(verified.warnings, []);

  const unverified = assemblePassport(escrow, DEFAULT_CONNECT_CONFIG, { words, verified: false });
  assert.equal(unverified.listing?.words, null);
  assert.match(unverified.warnings.join(" "), /do not hash/);
});

test("passport warns on unsupported asset and nonstandard fee instead of hiding them", () => {
  const escrow = normaliseChainEscrow(
    rawEscrow({ token: "CDCFMUI5F5TZFBEZXABKOH7YAFFXBDCJC3HS2V4PZZBLUOBHOGAGXJTJ", fee_bps: 10_000 }),
    4,
  );
  const passport = assemblePassport(escrow, DEFAULT_CONNECT_CONFIG, null);
  assert.equal(passport.terms.assetSupported, false);
  assert.equal(passport.terms.assetCode, null);
  assert.equal(passport.terms.feeIsStandard, false);
  assert.equal(passport.warnings.length, 2);
});

test("create intent validates parties, caps, fee, and hash like the contract", () => {
  const base = {
    seller: SELLER,
    arbiter: ARBITER,
    amountUnits: "50000000",
    shipDeadlineUnix: NOW + 7 * 86_400,
    confirmWindowSecs: 3 * 86_400,
    feeRecipient: PLATFORM,
    itemRefHex: ITEM_REF,
  };
  const intent = buildCreateIntent(base, DEFAULT_CONNECT_CONFIG, NOW);
  assert.equal(intent.functionName, "create");
  assert.equal(intent.requiredSigner, SELLER);
  assert.equal(intent.args.length, 10);
  assert.deepEqual(intent.warnings, []);
  assert.equal(intentToScVals(intent).length, 10);

  assert.throws(() => buildCreateIntent({ ...base, arbiter: SELLER }, DEFAULT_CONNECT_CONFIG, NOW), /different/);
  assert.throws(
    () => buildCreateIntent({ ...base, shipDeadlineUnix: NOW + 91 * 86_400 }, DEFAULT_CONNECT_CONFIG, NOW),
    /90 days/,
  );
  assert.throws(() => buildCreateIntent({ ...base, confirmWindowSecs: 0 }, DEFAULT_CONNECT_CONFIG, NOW), /Confirm/);
  assert.throws(() => buildCreateIntent({ ...base, feeBps: 10_001 }, DEFAULT_CONNECT_CONFIG, NOW), /Fee/);
  assert.throws(() => buildCreateIntent({ ...base, amountUnits: "0" }, DEFAULT_CONNECT_CONFIG, NOW), /Amount/);
  assert.throws(() => buildCreateIntent({ ...base, itemRefHex: "xyz" }, DEFAULT_CONNECT_CONFIG, NOW), /64/);
  const foreign = buildCreateIntent(
    { ...base, tokenContract: "CDCFMUI5F5TZFBEZXABKOH7YAFFXBDCJC3HS2V4PZZBLUOBHOGAGXJTJ" },
    DEFAULT_CONNECT_CONFIG,
    NOW,
  );
  assert.match(foreign.warnings.join(" "), /not in the supported registry/);
});

test("write intents name the signer the contract will check", () => {
  assert.equal(buildFundIntent(0, BUYER).requiredSigner, BUYER);
  assert.equal(buildDisputeIntent(0, BUYER).signerRole, "buyerOrSeller");
  assert.throws(() => buildResolveIntent(0, ARBITER, 10_001), /basis points/);
  assert.throws(() => buildFundIntent(-1, BUYER), /Escrow id/);
  assert.throws(() => buildFundIntent(0, "not an address"), /address/);
});

test("evidence reference is typed, fingerprinted, and honestly not preparable", () => {
  const intent = buildEvidenceReferenceIntent({
    escrowId: 1,
    fingerprintHex: "b".repeat(64),
    label: "Courier receipt photo",
    submittedBy: SELLER,
  });
  assert.equal(intent.preparable, false);
  assert.equal(intent.functionName, null);
  assert.match(intent.warnings.join(" "), /no hosted Connect API yet/);
  assert.throws(() => intentToScVals(intent), /not a contract call/);
});

test("signed XDR verification accepts the exact call and rejects every other shape", () => {
  const buyer = Keypair.random();
  const intent = buildFundIntent(7, buyer.publicKey());
  const build = (escrowId: number, sign: boolean) => {
    const tx = new TransactionBuilder(new Account(buyer.publicKey(), "1"), {
      fee: "100",
      networkPassphrase: Networks.TESTNET,
    })
      .addOperation(
        Operation.invokeContractFunction({
          contract: DEFAULT_CONNECT_CONFIG.contractId,
          function: "fund",
          args: intentToScVals(buildFundIntent(escrowId, buyer.publicKey())),
        }),
      )
      .setTimeout(300)
      .build();
    if (sign) tx.sign(buyer);
    return tx.toXDR();
  };
  verifySignedIntentXdr(intent, build(7, true), buyer.publicKey());
  assert.throws(() => verifySignedIntentXdr(intent, build(8, true), buyer.publicKey()), /not the fund call/);
  assert.throws(() => verifySignedIntentXdr(intent, build(7, false), buyer.publicKey()), /not the fund call/);
  assert.throws(() => verifySignedIntentXdr(intent, "not xdr", buyer.publicKey()), /could not be read/);
});

function fakeTransport(overrides: Partial<ConnectTransport> = {}): ConnectTransport {
  return {
    async simulate(fn) {
      if (fn === "escrow_count") return 6n;
      return rawEscrow();
    },
    async fetchJson() {
      return {
        status: 200,
        body: {
          successful: true,
          ledger: 6299921,
          created_at: "2026-12-17T16:05:00Z",
          source_account: BUYER,
          fee_charged: "12345",
          operation_count: 1,
        },
      };
    },
    async prepareXdr() {
      return "unsigned xdr placeholder";
    },
    ...overrides,
  };
}

test("client reads through the injected transport and maps Horizon answers", async () => {
  const client = new CaparraConnect(DEFAULT_CONNECT_CONFIG, fakeTransport());
  assert.equal(await client.escrowCount(), 6);
  const escrow = await client.getEscrow(0);
  assert.equal(escrow.state, "Released");
  const passport = await client.getPassport(0);
  assert.equal(passport.terms.amountDisplay, "5");
  const verified = await client.verifyTransaction("8c".repeat(32));
  assert.equal(verified.found, true);
  assert.equal(verified.successful, true);
  assert.equal(verified.ledger, 6299921);

  const missing = new CaparraConnect(
    DEFAULT_CONNECT_CONFIG,
    fakeTransport({ fetchJson: async () => ({ status: 404, body: null }) }),
  );
  assert.equal((await missing.verifyTransaction("8c".repeat(32))).found, false);
  await assert.rejects(() => client.verifyTransaction("nope"), /64 hexadecimal/);
});

test("unreachable RPC maps to a plain network error, never a raw SDK error", async () => {
  const client = new CaparraConnect(
    DEFAULT_CONNECT_CONFIG,
    fakeTransport({
      simulate: async () => {
        throw new Error("Account not found: GCWACQ");
      },
    }),
  );
  await assert.rejects(() => client.getEscrow(0), /could not be reached/);
  await assert.rejects(() => client.escrowCount(), /could not be reached/);
});

test("prepareIntentXdr refuses a signer the intent does not name", async () => {
  const client = new CaparraConnect(DEFAULT_CONNECT_CONFIG, fakeTransport());
  const intent = client.fundIntent(0, BUYER);
  assert.equal(await client.prepareIntentXdr(intent, BUYER), "unsigned xdr placeholder");
  await assert.rejects(() => client.prepareIntentXdr(intent, SELLER), /must be signed by/);
  await assert.rejects(
    () =>
      client.prepareIntentXdr(
        client.evidenceReferenceIntent({
          escrowId: 0,
          fingerprintHex: "c".repeat(64),
          label: "Receipt",
          submittedBy: SELLER,
        }),
        SELLER,
      ),
    /not a contract call/,
  );
});

test("webhook signatures verify, and tampering, wrong secret, and replay fail", async () => {
  const secret = "test endpoint secret";
  const body = JSON.stringify({ id: "evt_1", type: "escrow.funded", escrowId: 0 });
  const header = await signWebhook(secret, body, NOW);
  assert.deepEqual(await verifyWebhook(secret, body, header, NOW + 60), {
    ok: true,
    timestampUnix: NOW,
  });
  assert.equal((await verifyWebhook(secret, body.replace("0", "1"), header, NOW)).ok, false);
  assert.equal((await verifyWebhook("wrong secret", body, header, NOW)).ok, false);
  const replay = await verifyWebhook(secret, body, header, NOW + 10_000);
  assert.equal(replay.ok, false);
  assert.match(replay.ok ? "" : replay.reason, /replay/);
  assert.equal((await verifyWebhook(secret, body, "garbage", NOW)).ok, false);
});

test("idempotency replays the same request, conflicts on reuse, and expires", async () => {
  const store = new IdempotencyStore<string>(3600);
  let runs = 0;
  const produce = async () => {
    runs += 1;
    return `response ${runs}`;
  };
  const first = await store.execute("key-1", { b: 2, a: 1 }, produce, NOW);
  const retry = await store.execute("key-1", { a: 1, b: 2 }, produce, NOW + 10);
  assert.equal(first.kind, "stored");
  assert.equal(retry.kind, "replayed");
  assert.equal(runs, 1);
  const conflict = await store.execute("key-1", { a: 9 }, produce, NOW + 20);
  assert.equal(conflict.kind, "conflict");
  assert.equal(runs, 1);
  const afterExpiry = await store.execute("key-1", { a: 1, b: 2 }, produce, NOW + 7200);
  assert.equal(afterExpiry.kind, "stored");
  assert.equal(runs, 2);
  assert.equal(canonicalJson({ b: [2, { d: 4, c: 3 }], a: 1 }), '{"a":1,"b":[2,{"c":3,"d":4}]}');
  assert.equal(await requestFingerprint({ a: 1 }), await requestFingerprint({ a: 1 }));
});

test("agent policy gates kinds, signer, asset, amount, and expiry", () => {
  const policy: AgentPolicy = {
    agentId: "seller helper",
    principalAddress: SELLER,
    allowedKinds: ["create", "markShipped", "evidenceReference"],
    allowedTokenContracts: [NATIVE_XLM_SAC_TESTNET],
    maxCreateAmountUnits: "100000000",
    humanApprovalAboveUnits: "50000000",
    expiresAtUnix: NOW + 86_400,
  };
  const create = (amountUnits: string) =>
    buildCreateIntent(
      {
        seller: SELLER,
        arbiter: ARBITER,
        amountUnits,
        shipDeadlineUnix: NOW + 86_400,
        confirmWindowSecs: 86_400,
        feeRecipient: PLATFORM,
        itemRefHex: ITEM_REF,
      },
      DEFAULT_CONNECT_CONFIG,
      NOW,
    );
  assert.deepEqual(evaluateAgentIntent(policy, create("40000000"), NOW), {
    allowed: true,
    requiresHumanApproval: false,
    reasons: [],
  });
  assert.equal(evaluateAgentIntent(policy, create("60000000"), NOW).requiresHumanApproval, true);
  assert.equal(evaluateAgentIntent(policy, create("200000000"), NOW).allowed, false);
  assert.equal(evaluateAgentIntent(policy, buildResolveIntent(0, ARBITER, 5000), NOW).allowed, false);
  assert.equal(evaluateAgentIntent(policy, buildFundIntent(0, BUYER), NOW).allowed, false);
  assert.equal(evaluateAgentIntent(policy, create("40000000"), NOW + 90_000).allowed, false);
});
