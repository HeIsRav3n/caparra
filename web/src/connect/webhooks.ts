/**
 * Reference webhook signing and verification for a future hosted Connect
 * API. There is no hosted API and no webhook delivery in this build. This
 * module is the tested local reference implementation of the signature
 * scheme specified in docs/connect-api.md, so an integrator can build and
 * test a receiver today against the exact format.
 *
 * Scheme: the sender signs the string "<unixSeconds>.<rawBody>" with
 * HMAC SHA 256 under the endpoint secret and sends the header
 * "Caparra-Signature: t=<unixSeconds>,v1=<hexSignature>".
 * The receiver recomputes the signature over the raw body bytes, compares
 * in constant time, and rejects timestamps outside a tolerance window,
 * which bounds replay. Receivers must also store event ids and ignore
 * repeats, because delivery is at least once by design.
 */

export interface WebhookEvent {
  /** Unique event id. Receivers deduplicate on this value. */
  id: string;
  type:
    | "escrow.created"
    | "escrow.funded"
    | "escrow.shipped"
    | "escrow.released"
    | "escrow.disputed"
    | "escrow.resolved"
    | "escrow.dispute_expired"
    | "escrow.refunded"
    | "escrow.cancelled";
  /** Unix seconds when the event was created by the sender. */
  createdAt: number;
  contractId: string;
  escrowId: number;
  /** Transaction hash that caused the transition, where one exists. */
  txHash: string | null;
}

export const WEBHOOK_SIGNATURE_HEADER = "Caparra-Signature";
export const DEFAULT_WEBHOOK_TOLERANCE_SECS = 300;

const encoder = new TextEncoder();

const toHex = (bytes: Uint8Array) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

async function hmacHex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(message));
  return toHex(new Uint8Array(signature));
}

/** Sign one webhook body. Returns the full header value. */
export async function signWebhook(
  secret: string,
  rawBody: string,
  timestampUnix: number,
): Promise<string> {
  if (!secret) throw new Error("A webhook secret is required to sign.");
  if (!Number.isSafeInteger(timestampUnix) || timestampUnix <= 0) {
    throw new Error("Webhook timestamp must be a positive Unix time in seconds.");
  }
  const signature = await hmacHex(secret, `${timestampUnix}.${rawBody}`);
  return `t=${timestampUnix},v1=${signature}`;
}

export type WebhookVerification =
  | { ok: true; timestampUnix: number }
  | { ok: false; reason: string };

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Verify one webhook delivery. The body must be the exact raw body string
 * received, never a reserialised object, or the signature will not match.
 */
export async function verifyWebhook(
  secret: string,
  rawBody: string,
  headerValue: string,
  nowUnix: number = Math.floor(Date.now() / 1000),
  toleranceSecs: number = DEFAULT_WEBHOOK_TOLERANCE_SECS,
): Promise<WebhookVerification> {
  if (!secret) return { ok: false, reason: "No webhook secret is configured on the receiver." };
  const parts = new Map<string, string>();
  for (const piece of headerValue.split(",")) {
    const [key, value] = piece.split("=", 2);
    if (key && value) parts.set(key.trim(), value.trim());
  }
  const timestampRaw = parts.get("t");
  const signature = parts.get("v1");
  if (!timestampRaw || !signature) {
    return { ok: false, reason: "Signature header is missing its timestamp or signature." };
  }
  const timestampUnix = Number(timestampRaw);
  if (!Number.isSafeInteger(timestampUnix) || timestampUnix <= 0) {
    return { ok: false, reason: "Signature timestamp is not a valid Unix time." };
  }
  if (Math.abs(nowUnix - timestampUnix) > toleranceSecs) {
    return {
      ok: false,
      reason: "Signature timestamp is outside the tolerance window, so this delivery is treated as a replay or a stale retry.",
    };
  }
  const expected = await hmacHex(secret, `${timestampUnix}.${rawBody}`);
  if (!constantTimeEqual(expected, signature.toLowerCase())) {
    return { ok: false, reason: "Signature does not match the body under this endpoint secret." };
  }
  return { ok: true, timestampUnix };
}
