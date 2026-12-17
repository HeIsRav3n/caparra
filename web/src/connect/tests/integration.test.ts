import assert from "node:assert/strict";
import { test } from "node:test";
import { CaparraConnect } from "../client";
import { testnetAdapter } from "../../chain/testnet";

/**
 * Read integration against Stellar testnet. Runs only when
 * CAPARRA_CONNECT_INTEGRATION=1, because it needs network access to the
 * Soroban RPC and Horizon testnet services. It reads only. It signs
 * nothing and submits nothing. Escrow 0 and the release hash come from
 * the saved evidence run in scripts/evidence/last-run.txt.
 */
const enabled = process.env.CAPARRA_CONNECT_INTEGRATION === "1";

test(
  "testnet reads: escrow count, escrow 0 passport, release transaction",
  { skip: enabled ? false : "Set CAPARRA_CONNECT_INTEGRATION=1 to run testnet read integration." },
  async () => {
    const client = new CaparraConnect();
    const count = await client.escrowCount();
    assert.ok(count >= 6, `expected at least the 6 evidence escrows, read ${count}`);

    const passport = await client.getPassport(0);
    assert.equal(passport.state, "Released");
    assert.equal(passport.terms.amountDisplay, "5");
    assert.equal(passport.terms.assetCode, "XLM");
    assert.equal(passport.terms.assetSupported, true);
    assert.equal(passport.terms.feeBps, 100);

    const dispute = await client.getPassport(1);
    assert.equal(dispute.state, "Resolved");

    // Expiry evidence on chain: escrow 2 refunded after the ship
    // deadline, escrow 3 released by the confirm window timeout.
    assert.equal((await client.getPassport(2)).state, "Refunded");
    assert.equal((await client.getPassport(3)).state, "Released");

    // Unsupported asset evidence: escrow 4 settles in the SETL stand in.
    // The passport flags it, and the product link reader refuses it.
    const foreign = await client.getPassport(4);
    assert.equal(foreign.terms.assetSupported, false);
    assert.match(foreign.warnings.join(" "), /not in the supported registry/);
    await assert.rejects(() => testnetAdapter.readChain!(4), /different asset/);
    const standard = await testnetAdapter.readChain!(0);
    assert.equal(standard.status, "claimable");
    assert.equal(standard.amount, 5);

    const release = await client.verifyTransaction(
      "8c7b9775e0c3db6200f9561ea5766fe1d3c9ba23eb649150ae685bf973c02835",
    );
    assert.equal(release.found, true);
    assert.equal(release.successful, true);
  },
);
