/**
 * Local only product analytics.
 *
 * Events stay in this browser in local storage. Nothing is sent anywhere.
 * No names, contact details, item words, addresses, keys, amounts tied to a
 * person, or free text are recorded. Only the event name, the mode, the
 * settlement asset code, and a timestamp are kept, so the counts in Settings
 * and Overview describe this device only and are never presented as platform
 * metrics. See docs/analytics.md.
 */

export type AnalyticsEvent =
  | "escrow_created"
  | "link_shared"
  | "link_opened"
  | "checkout_started"
  | "funded"
  | "evidence_submitted"
  | "confirmed"
  | "dispute_raised"
  | "dispute_resolved"
  | "released"
  | "refunded";

export interface AnalyticsRecord {
  event: AnalyticsEvent;
  at: number;
  mode?: "simulation" | "testnet";
  asset?: string;
}

const KEY = "caparra.analytics.v1";
const MAX_RECORDS = 300;

export function track(event: AnalyticsEvent, mode?: "simulation" | "testnet", asset?: string): void {
  try {
    const records = loadAnalytics();
    records.push({ event, at: Date.now(), mode, asset });
    window.localStorage.setItem(KEY, JSON.stringify(records.slice(-MAX_RECORDS)));
  } catch {
    // Storage can be unavailable. Analytics must never block a money step.
  }
}

export function loadAnalytics(): AnalyticsRecord[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as AnalyticsRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function clearAnalytics(): void {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // Nothing to clear when storage is unavailable.
  }
}

export function analyticsCounts(): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const record of loadAnalytics()) {
    counts[record.event] = (counts[record.event] ?? 0) + 1;
  }
  return counts;
}
