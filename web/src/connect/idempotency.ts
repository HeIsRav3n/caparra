/**
 * Reference idempotency store for a future hosted Connect API.
 *
 * There is no hosted API in this build. This is the tested local reference
 * implementation of the semantics specified in docs/connect-api.md: a
 * client sends an Idempotency-Key with each write request, the server
 * fingerprints the request body, and a retry with the same key and the
 * same body returns the stored response instead of running twice. The
 * same key with a different body is a conflict and must be rejected.
 * Records expire after a retention window. A production deployment needs
 * durable shared storage behind this same interface, plus the key scoped
 * to the authenticated account. This in memory store is for local
 * development and tests only, and it says so.
 */

export interface IdempotencyRecord<T> {
  key: string;
  fingerprint: string;
  response: T;
  storedAtUnix: number;
}

export type IdempotencyOutcome<T> =
  | { kind: "stored"; response: T }
  | { kind: "replayed"; response: T }
  | { kind: "conflict" };

const encoder = new TextEncoder();

const toHex = (bytes: Uint8Array) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

/** Canonical JSON with sorted object keys, so field order never changes the fingerprint. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(",")}}`;
}

export async function requestFingerprint(body: unknown): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(canonicalJson(body)));
  return toHex(new Uint8Array(digest));
}

export class IdempotencyStore<T> {
  private readonly records = new Map<string, IdempotencyRecord<T>>();
  private readonly retentionSecs: number;

  constructor(retentionSecs: number = 24 * 3600) {
    if (!Number.isSafeInteger(retentionSecs) || retentionSecs <= 0) {
      throw new Error("Retention must be a positive number of seconds.");
    }
    this.retentionSecs = retentionSecs;
  }

  /**
   * Run `produce` at most once per key and fingerprint inside the
   * retention window. A retry returns the first response. Reusing the key
   * for a different request is reported as a conflict and runs nothing.
   */
  async execute(
    key: string,
    body: unknown,
    produce: () => Promise<T>,
    nowUnix: number = Math.floor(Date.now() / 1000),
  ): Promise<IdempotencyOutcome<T>> {
    if (!key || key.length > 255) {
      throw new Error("Idempotency key must be between 1 and 255 characters.");
    }
    this.prune(nowUnix);
    const fingerprint = await requestFingerprint(body);
    const existing = this.records.get(key);
    if (existing) {
      if (existing.fingerprint !== fingerprint) return { kind: "conflict" };
      return { kind: "replayed", response: existing.response };
    }
    const response = await produce();
    this.records.set(key, { key, fingerprint, response, storedAtUnix: nowUnix });
    return { kind: "stored", response };
  }

  prune(nowUnix: number = Math.floor(Date.now() / 1000)): void {
    for (const [key, record] of this.records) {
      if (nowUnix - record.storedAtUnix > this.retentionSecs) this.records.delete(key);
    }
  }

  get size(): number {
    return this.records.size;
  }
}
