/**
 * Claim guard: a confirm step plus an optional one-time claim code.
 *
 * Honest scope. On testnet the payout already lands in the seller wallet
 * when the buyer confirms; the claim step reads the balance back and
 * secures the wallet on this device. The bearer risk in this build is
 * the demo seller key in browser storage, not the claim button. This
 * guard therefore does two narrower things: it stops an accidental or
 * shared-device claim with an explicit confirmation, and it lets the
 * seller set a claim code (only its SHA-256 hash is stored, with a
 * 30 day expiry) that must be entered once to claim. It does not
 * protect a compromised device or browser storage. Production claim
 * belongs in a passkey or smart account flow, which is planned, not
 * built.
 */

export const CLAIM_CODE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export interface ClaimGuardState {
  claimCodeHash?: string;
  claimCodeExpiresAt?: number;
  claimCodeUsedAt?: number;
}

export async function hashClaimCode(code: string, escrowId: string): Promise<string> {
  const bytes = new TextEncoder().encode(`caparra-claim:${escrowId}:${code.trim()}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function setClaimCode(
  escrowId: string,
  code: string,
  now = Date.now(),
): Promise<ClaimGuardState> {
  if (code.trim().length < 6) {
    throw new Error("Use a claim code of at least 6 characters. Keep it somewhere only you can reach.");
  }
  return {
    claimCodeHash: await hashClaimCode(code, escrowId),
    claimCodeExpiresAt: now + CLAIM_CODE_TTL_MS,
    claimCodeUsedAt: undefined,
  };
}

export type ClaimCheck =
  | { ok: true; consumeCode: boolean }
  | { ok: false; reason: string };

/**
 * Decide whether a claim may proceed. Confirmation is always required.
 * A set, unexpired, unused code must match; a correct code is consumed
 * (one-time). An expired code no longer gates the claim, and the caller
 * must surface that the protection lapsed rather than pretend it held.
 */
export async function checkClaim(
  guard: ClaimGuardState,
  escrowId: string,
  input: { confirmed: boolean; code: string },
  now = Date.now(),
): Promise<ClaimCheck> {
  if (!input.confirmed) {
    return { ok: false, reason: "Confirm this is your sale and your payout wallet before claiming." };
  }
  if (!guard.claimCodeHash || guard.claimCodeUsedAt) return { ok: true, consumeCode: false };
  if (guard.claimCodeExpiresAt !== undefined && now > guard.claimCodeExpiresAt) {
    return { ok: true, consumeCode: false };
  }
  if (!input.code.trim()) {
    return { ok: false, reason: "Enter the claim code you set for this sale." };
  }
  const hash = await hashClaimCode(input.code, escrowId);
  if (hash !== guard.claimCodeHash) {
    return { ok: false, reason: "That claim code does not match this sale." };
  }
  return { ok: true, consumeCode: true };
}

export function claimCodeStatus(guard: ClaimGuardState, now = Date.now()): string {
  if (!guard.claimCodeHash) return "No claim code set. Anyone with this device can tap claim.";
  if (guard.claimCodeUsedAt) return "Claim code already used once. It cannot be used again.";
  if (guard.claimCodeExpiresAt !== undefined && now > guard.claimCodeExpiresAt) {
    return "Claim code expired after 30 days and no longer gates this claim.";
  }
  return "Claim code set. It will be asked for once, at claim, and then consumed.";
}
