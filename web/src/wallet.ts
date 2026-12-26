/**
 * Own-wallet signing over Stellar standards.
 *
 * Freighter: the official @stellar/freighter-api library, loaded only
 * when used. The extension never injects a global, so the library is
 * the only way to talk to it.
 *
 * SEP-7: a `web+stellar:tx` URI that any SEP-7 wallet can open or scan.
 * The wallet shows the exact transaction, signs it, and submits it to
 * the network itself. The deal page re-reads the contract, so the new
 * state shows up without pasting anything back.
 */

export const TESTNET_PASSPHRASE = "Test SDF Network ; September 2015";

/** SEP-7 caps msg at 300 characters. */
const SEP7_MSG_MAX = 300;

export function sep7TxUri(xdr: string, opts: { msg?: string; networkPassphrase?: string; originDomain?: string } = {}): string {
  if (!/^[A-Za-z0-9+/=]+$/.test(xdr) || xdr.length < 20) throw new Error("The transaction is not valid base64 XDR.");
  const params = new URLSearchParams();
  params.set("xdr", xdr);
  params.set("network_passphrase", opts.networkPassphrase ?? TESTNET_PASSPHRASE);
  if (opts.msg) params.set("msg", opts.msg.slice(0, SEP7_MSG_MAX));
  if (opts.originDomain) params.set("origin_domain", opts.originDomain);
  // URLSearchParams encodes spaces as "+", which SEP-7 wallets would read
  // as a literal plus. Percent-encode instead.
  return `web+stellar:tx?${params.toString().replace(/\+/g, "%20")}`;
}

type FreighterResult<T> = T & { error?: { message?: string } | string };

function freighterError(err: FreighterResult<object>["error"]): string | null {
  if (!err) return null;
  return typeof err === "string" ? err : err.message ?? "Freighter refused the request.";
}

async function freighter() {
  const mod = await import("@stellar/freighter-api");
  const api = mod.default ?? mod;
  const connected = (await api.isConnected()) as FreighterResult<{ isConnected: boolean }>;
  if (!connected.isConnected) throw new Error("Freighter is not installed in this browser. Install it from freighter.app, or use the SEP-7 link or QR code with a mobile wallet.");
  return api;
}

/** Ask Freighter for access and return the selected account address. */
export async function freighterAddress(): Promise<string> {
  const api = await freighter();
  const res = (await api.requestAccess()) as FreighterResult<{ address: string }>;
  const err = freighterError(res.error);
  if (err || !res.address) throw new Error(err ?? "Freighter did not share an address.");
  return res.address;
}

/** Sign on testnet with Freighter and return the signed XDR. */
export async function freighterSign(xdr: string, address: string): Promise<string> {
  const api = await freighter();
  const network = (await api.getNetworkDetails()) as FreighterResult<{ networkPassphrase?: string }>;
  if (network.networkPassphrase && network.networkPassphrase !== TESTNET_PASSPHRASE)
    throw new Error("Freighter is set to a different network. Switch it to Testnet, then sign again.");
  const res = (await api.signTransaction(xdr, { networkPassphrase: TESTNET_PASSPHRASE, address })) as FreighterResult<{ signedTxXdr: string }>;
  const err = freighterError(res.error);
  if (err || !res.signedTxXdr) throw new Error(err ?? "Freighter signing did not complete.");
  return res.signedTxXdr;
}
