import { test } from "node:test";
import assert from "node:assert/strict";
import { sep7TxUri, TESTNET_PASSPHRASE } from "../wallet";

const XDR = "AAAAAgAAAAB+abc/def+ghi==";

test("SEP-7 tx URI carries the exact XDR and the testnet passphrase", () => {
  const uri = sep7TxUri(XDR, { msg: "Caparra: fund escrow" });
  assert.ok(uri.startsWith("web+stellar:tx?"));
  const params = new URLSearchParams(uri.slice("web+stellar:tx?".length));
  assert.equal(params.get("xdr"), XDR, "base64 + / = survive encoding");
  assert.equal(params.get("network_passphrase"), TESTNET_PASSPHRASE);
  assert.equal(params.get("msg"), "Caparra: fund escrow");
});

test("spaces are percent-encoded, never as +", () => {
  const uri = sep7TxUri(XDR, { msg: "a b" });
  assert.ok(!/msg=a\+b/.test(uri));
  assert.match(uri, /msg=a%20b/);
  assert.match(uri, /network_passphrase=Test%20SDF%20Network%20%3B%20September%202015/);
});

test("msg is capped at 300 characters, as SEP-7 requires", () => {
  const params = new URLSearchParams(sep7TxUri(XDR, { msg: "x".repeat(400) }).split("?")[1]);
  assert.equal(params.get("msg")?.length, 300);
});

test("rejects anything that is not base64 XDR", () => {
  assert.throws(() => sep7TxUri("not xdr!<script>"), /base64/);
  assert.throws(() => sep7TxUri(""), /base64/);
});
