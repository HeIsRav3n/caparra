/**
 * Caparra Watchtower: one monitoring engine, many interfaces.
 *
 * Polls contract state through the shared core and Horizon for
 * transaction settlement, diffs state, and records alerts with
 * history and retry. Watchtower observes only. It has no financial
 * authority and can never release, refund, resolve or sign.
 */
import { formatNotification } from "./telegram.mjs";

const EVENT_BY_STATE = {
  Funded: "funded", Shipped: "shipped", Disputed: "disputed",
  Released: "released", Refunded: "refunded",
};

export class Watchtower {
  constructor({ core, escrowIds = [], maxRetries = 3, baseDelayMs = 250,
    sleep = (ms) => new Promise((r) => setTimeout(r, ms)), now = () => new Date() } = {}) {
    this.core = core;
    this.escrowIds = [...escrowIds];
    this.maxRetries = maxRetries;
    this.baseDelayMs = baseDelayMs;
    this.sleep = sleep;
    this.now = now;
    this.lastState = new Map();
    this.history = [];
    this.failures = [];
  }

  watch(id) {
    if (!this.escrowIds.includes(id)) this.escrowIds.push(id);
    return this.escrowIds;
  }

  async readWithRetry(id) {
    let lastError;
    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try { return await this.core.getTransaction(id); }
      catch (err) {
        lastError = err;
        if (attempt < this.maxRetries) await this.sleep(this.baseDelayMs * 2 ** attempt);
      }
    }
    throw lastError;
  }

  deadlineAlert(escrow) {
    const horizonMs = 24 * 60 * 60 * 1000;
    const nowMs = this.now().getTime();
    for (const [field, label] of [["shipDeadline", "ship"], ["confirmDeadline", "confirm"], ["disputeDeadline", "dispute"]]) {
      const value = escrow[field];
      if (value && Date.parse(value) - nowMs > 0 && Date.parse(value) - nowMs <= horizonMs)
        return { escrowId: escrow.escrowId, type: "deadline", state: escrow.state,
          at: this.now().toISOString(),
          message: formatNotification({ type: "deadline", escrowId: escrow.escrowId }).text,
          detail: `${label} deadline ${value} is inside 24 hours.` };
    }
    return null;
  }

  /** One poll cycle. Returns alerts raised this cycle. */
  async poll() {
    const alerts = [];
    for (const id of this.escrowIds) {
      let escrow;
      try {
        escrow = await this.readWithRetry(id);
      } catch (err) {
        const failure = { escrowId: id, type: "read-failure", at: this.now().toISOString(),
          detail: `State read failed after ${this.maxRetries + 1} attempts: ${err.message}` };
        this.failures.push(failure);
        this.history.push(failure);
        alerts.push(failure);
        continue;
      }
      const previous = this.lastState.get(id);
      if (previous !== undefined && previous !== escrow.state) {
        const type = EVENT_BY_STATE[escrow.state] ?? "state-change";
        const alert = { escrowId: id, type, from: previous, state: escrow.state,
          at: this.now().toISOString(),
          message: formatNotification({ type, escrowId: id, state: escrow.state }).text };
        this.history.push(alert);
        alerts.push(alert);
      }
      this.lastState.set(id, escrow.state);
      const deadline = this.deadlineAlert(escrow);
      if (deadline && !this.history.some((h) => h.type === "deadline" && h.escrowId === id && h.detail === deadline.detail)) {
        this.history.push(deadline);
        alerts.push(deadline);
      }
    }
    return alerts;
  }

  /** Settlement check against Horizon, with the same retry policy. */
  async checkSettlement(hash) {
    let lastError;
    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try { return await this.core.verifyHorizonTransaction(hash); }
      catch (err) {
        lastError = err;
        if (attempt < this.maxRetries) await this.sleep(this.baseDelayMs * 2 ** attempt);
      }
    }
    const failure = { type: "settlement-check-failure", hash, at: this.now().toISOString(),
      detail: lastError.message };
    this.failures.push(failure);
    this.history.push(failure);
    return { found: false, hash, error: lastError.message };
  }

  status() {
    return {
      watching: [...this.escrowIds],
      states: Object.fromEntries(this.lastState),
      alerts: this.history.length,
      failures: this.failures.length,
      authority: "observe-only. Watchtower cannot release, refund, resolve or sign.",
    };
  }
}
