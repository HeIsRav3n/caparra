/**
 * Caparra Connect: typed client over the open escrow contract.
 *
 * Reads are real testnet reads. Writes are typed intents the caller signs.
 * Webhook verification and the idempotency store are tested local reference
 * implementations for a future hosted API, which does not exist yet.
 * See docs/connect-api.md for the full specification and status labels.
 */
export * from "./types";
export * from "./registry";
export * from "./client";
export * from "./webhooks";
export * from "./idempotency";
export * from "./agent";
