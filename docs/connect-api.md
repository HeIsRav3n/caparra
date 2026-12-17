# Caparra Connect: client, API specification, and status

Date: 2026-12-17. Network: Stellar testnet only. Contract:
`CBTLGGKIBIBDKZN4ADCEM6GGQMLP65QDN2EL2S42FN4OJ4RDGQZPSYSZ`.

**Deviation, stated first.** There is no production backend in this
build: no hosted API server, no API keys, no webhook delivery, no
database. Connect therefore ships as three honest layers:

| Layer | Status |
|---|---|
| Typed TypeScript client in `web/src/connect/` doing real testnet reads and building caller signed write intents | **Implemented and tested** |
| Developer playground in the app Developer Hub (`#/dev`) running that client in the browser | **Implemented**; live read verified through the same client in Node, browser read blocked only by sandbox egress during verification, see `verification-2.0.md` |
| Webhook signature verifier and idempotency store as local reference implementations | **Implemented and tested locally**, nothing delivers webhooks yet |
| Hosted REST API with keys, rate limits, webhook delivery, and agent accounts | **Planned**. This document specifies it so integrators can build against the contract and the client today |

Nothing in Connect holds keys, signs, or submits. Privileged contract
operations are never exposed unauthenticated, because there is no
server to expose them through: every write is an intent that the
authorised account signs, and the contract checks the signer role
again at submission. An agent can prepare intents inside a written
policy and can never bypass contract authorisation.

## SDK architecture

Source: `web/src/connect/`, exported from `index.ts`.

| Module | Contents |
|---|---|
| `types.ts` | Config, chain escrow, passport data, supported asset and policy types, write intent union, `ConnectError` with stable codes |
| `registry.ts` | Supported assets and policies, reusing the same registry the interface renders (`web/src/assets.ts`, truth in `assets.md`) |
| `client.ts` | `CaparraConnect` class, pure intent builders, passport assembly, signed XDR verification, transport seam for tests |
| `webhooks.ts` | Reference HMAC signature signing and verification with replay tolerance |
| `idempotency.ts` | Reference idempotency store with request fingerprinting |
| `agent.ts` | Agent policy model and pure intent evaluation |
| `tests/` | 15 unit tests plus an opt in live testnet read integration test |

Reads simulate read only contract calls through Soroban RPC and read
Horizon for transaction verification. A read source account is used
only as the simulation source and signs nothing. The transport is
injectable, which is how the unit tests run without network.

### Read methods

| Method | Returns | Notes |
|---|---|---|
| `getEscrow(escrowId)` | `ChainEscrow` | Normalised contract record, amounts as decimal strings in smallest units |
| `escrowCount()` | `number` | Total escrows ever created on the contract |
| `getPassport(escrowId, encodedListing?)` | `DealPassportData` | Chain facts, parties, terms, deadlines, asset support flag, warnings first class. Listing words are included only when their hash matches the on chain item reference |
| `supportedAssets()` | `SupportedAsset[]` | Registry with status per asset. Only XLM is tested settlement today |
| `supportedPolicies()` | `SupportedPolicies` | Fee, deadline caps, dispute window and fallback, open funding, admin powers |
| `verifyTransaction(hash)` | `TransactionVerification` | Horizon lookup: found, successful, ledger, source, fee, operation count, explorer link |

An escrow settling outside the registry is flagged with a warning and
`assetSupported: false`, never hidden and never relabelled. The
product link reader is stricter and refuses such escrows outright.

### Write intents

Builders: `createIntent`, `fundIntent`, `markShippedIntent`,
`confirmIntent`, `disputeIntent`, `resolveIntent`,
`expireDisputeIntent`, `refundExpiredIntent`, `cancelIntent`, and
`evidenceReferenceIntent`. Each returns a typed `WriteIntent` naming
the contract function, the signer role, the required signer address
where one exists, JSON safe arguments in contract order, a plain
summary, and warnings. Validation mirrors the contract caps: distinct
seller and arbiter, ship deadline at most 90 days out, confirm window
1 second to 90 days, fee and split between 0 and 10000 basis points,
positive amount, 64 hex character listing hash.

`prepareIntentXdr(intent, sourceAddress)` turns a preparable intent
into unsigned transaction XDR for the required signer to sign in
their own wallet. It refuses a source account the intent does not
name. `verifySignedIntent(intent, signedXdr, sourceAddress)` checks a
signed transaction is exactly the call the intent describes: one
invoke operation, this contract, this function, byte identical
arguments, correct source, signed, no fee bump wrapper. Callers
submit through their own wallet or RPC path after that check.

`evidenceReferenceIntent` is deliberately not preparable. The
contract has no evidence store, so the intent is the typed record a
hosted API would accept and attach to the passport: escrow id, SHA 256
fingerprint, label, submitter. The file itself never uploads. Status:
**Partial** until the hosted API exists.

### Example integration

```ts
import { CaparraConnect } from "./connect/client";

const client = new CaparraConnect();

// Read a deal before showing it to a buyer.
const passport = await client.getPassport(0);
if (passport.warnings.length > 0) {
  // Show the warnings. Do not fund past them silently.
}
console.log(passport.state, passport.terms.amountDisplay, passport.terms.assetCode);

// Build a fund intent for the buyer account. Nothing moves yet.
const intent = client.fundIntent(0, buyerAddress);
const unsignedXdr = await client.prepareIntentXdr(intent, buyerAddress);
// The buyer signs unsignedXdr in their own wallet.
// Before submitting the signed result, verify it matches the intent:
client.verifySignedIntent(intent, signedXdr, buyerAddress);

// Prove a step afterwards.
const proof = await client.verifyTransaction(txHash);
console.log(proof.successful, proof.explorerUrl);
```

## Planned hosted API specification

The endpoints below are a specification, not a live service. They map
one to one onto client methods so a hosted deployment changes
transport, not semantics. Base path when built: `/v1`. All responses
are JSON. Amounts are decimal strings in smallest units. Times are
ISO 8601 UTC in responses and Unix seconds where the contract speaks
Unix seconds, named per field.

| Endpoint | Auth | Maps to | Notes |
|---|---|---|---|
| `GET /v1/escrows/{id}` | Public read, rate limited | `getEscrow` | Chain facts only |
| `GET /v1/escrows/{id}/passport` | Public read, rate limited | `getPassport` | Optional `listing` query parameter, words shown only on hash match |
| `GET /v1/escrows/count` | Public read, rate limited | `escrowCount` | |
| `GET /v1/assets` | Public read | `supportedAssets` | Registry is the product truth |
| `GET /v1/policies` | Public read | `supportedPolicies` | |
| `GET /v1/transactions/{hash}` | Public read, rate limited | `verifyTransaction` | |
| `POST /v1/intents` | API key | Intent builders | Body names the kind and fields. Returns the intent plus unsigned XDR when a source account is supplied. Never signs, never submits |
| `POST /v1/escrows/{id}/evidence` | API key plus submitter signature over the fingerprint | `evidenceReferenceIntent` | Stores the reference only, never the file |
| `POST /v1/webhooks` | API key | Webhook registration | Returns the endpoint secret once |
| `GET /v1/webhooks`, `DELETE /v1/webhooks/{id}` | API key | Webhook management | |

There is deliberately no endpoint that submits a transaction, holds a
key, resolves a dispute, or moves money. A hosted API that could do
those things would become a custodian and a single point of
compromise. The contract authorisation model stays the only
authorisation model.

### Authentication model

- Public reads need no key. They expose only what the chain already
  exposes, and they are rate limited per IP.
- Writes that create server state (intents with XDR preparation,
  evidence references, webhook registration) need an API key sent as
  `Authorization: Bearer <key>`. Keys are scoped (`intents:write`,
  `evidence:write`, `webhooks:write`), shown once at creation, stored
  hashed, and revocable. A key identifies an integrator account. It
  never authorises a contract call.
- Contract calls are authorised only by the signer account signature,
  checked by the contract. An API key, an agent policy, and a webhook
  secret each authorise strictly less than a signer, never more.
- Evidence submission additionally requires the submitter account to
  sign the fingerprint, so a stolen API key cannot attach evidence in
  someone else name.

### Rate limiting

Planned limits, enforced per API key and per IP for public reads,
with `429` responses carrying `Retry-After`:

| Surface | Limit |
|---|---|
| Public reads | 120 requests per minute per IP |
| Intent creation | 60 requests per minute per key |
| Evidence references | 30 requests per minute per key |
| Webhook registration | 10 requests per minute per key |

Reads are also cacheable: passport and escrow responses carry the
ledger they were read at, so an integrator can poll politely instead
of hammering RPC through the API.

### Validation

The server validates exactly what the client builders validate, then
the contract validates again at submission. Addresses must be 56
character Stellar addresses of the right kind, amounts positive
decimal strings, deadlines inside contract caps, fee and split inside
0 to 10000 basis points, hashes 64 hex characters, labels bounded,
unknown fields rejected rather than ignored. Validation failures
return `422` with per field errors. Nothing is silently coerced,
clamped, or defaulted where money terms are concerned, except the
documented standard fee default on create, which the response echoes
back in full.

### Idempotency

Every `POST` accepts an `Idempotency-Key` header, 1 to 255
characters, scoped to the authenticated account. The server
fingerprints the canonical request body with SHA 256. A retry with
the same key and the same body returns the stored response without
running twice. The same key with a different body returns `409`
`idempotency_conflict`. Records are retained for 24 hours. The local
reference implementation in `idempotency.ts` implements these
semantics in memory and is unit tested for replay, conflict, expiry,
and field order independence. Production needs durable shared storage
behind the same interface. Status: **Partial**, semantics implemented
and tested locally, hosted enforcement planned.

### Webhooks

Event types mirror the contract events: `escrow.created`,
`escrow.funded`, `escrow.shipped`, `escrow.released`,
`escrow.disputed`, `escrow.resolved`, `escrow.dispute_expired`,
`escrow.refunded`, `escrow.cancelled`. Each delivery body carries a
unique event `id`, `type`, `createdAt` Unix seconds, `contractId`,
`escrowId`, and the causing `txHash` where one exists.

Delivery is at least once with exponential backoff, so receivers must
deduplicate on the event id and must treat the chain, read back
through the passport endpoint, as the source of truth after any
webhook. A webhook is a prompt to re-read, never proof by itself.

Signature scheme, implemented and tested in `webhooks.ts`: the sender
signs the string `<unixSeconds>.<rawBody>` with HMAC SHA 256 under
the endpoint secret and sends
`Caparra-Signature: t=<unixSeconds>,v1=<hexSignature>`. The receiver
recomputes over the exact raw body bytes, compares in constant time,
and rejects timestamps more than 300 seconds from receiver time,
which bounds replay. Receivers rotate secrets by accepting the old
and new secret during a short overlap window. Status: **Partial**,
verifier implemented and tested locally, delivery planned.

```ts
import { verifyWebhook } from "./connect/webhooks";

// rawBody must be the exact bytes received, never a reserialised object.
const result = await verifyWebhook(endpointSecret, rawBody, signatureHeader);
if (!result.ok) {
  // Reject. result.reason says why in plain words.
}
```

### Error standards

Errors share one shape:

```json
{
  "error": {
    "code": "invalid_deadline",
    "message": "Ship deadline can be at most 90 days out.",
    "field": "shipDeadlineUnix"
  }
}
```

Codes are stable strings, messages are plain sentences a person can
act on, and HTTP status follows meaning: `400` malformed request,
`401` missing or bad key, `403` key without the needed scope, `404`
unknown escrow or transaction, `409` idempotency conflict, `422`
validation failure, `429` rate limited, `502` chain read unavailable,
`500` everything else, with no internals leaked. The client mirrors
this with `ConnectError.code` values such as `invalid_address`,
`invalid_amount`, `invalid_deadline`, `invalid_fee`, `invalid_split`,
`escrow_not_found`, `network_unavailable`, `signer_mismatch`,
`xdr_mismatch`, and `agent_policy_denied`.

## Agent ready policy model

An agent may prepare intents for a principal inside a written
`AgentPolicy`: agent id, principal address, allowed intent kinds,
allowed settlement asset contracts, a maximum create amount, a human
approval threshold, and an expiry. `evaluateAgentIntent` is pure and
unit tested. Rules that no policy can widen:

- Dispute resolution is never delegable. The named arbiter decides.
- An intent requiring a signer other than the principal is denied.
- Creates outside the supported asset registry are denied, even if a
  policy lists the asset contract.
- Funding always requires human approval, because it spends the
  principal money on terms someone else set. The human reads the
  passport, warnings included, before signing.
- Creates above the approval threshold require human approval.
- An expired policy authorises nothing.

The policy is a gate before signing, never a substitute for contract
authorisation. The principal still signs, and the contract still
checks the role. There is no hosted agent service, no agent account
system, and no autonomous spending in this build. Status:
**Implemented and tested** as a local model, hosted agent identity
**Planned**.

## What Connect deliberately does not do

- Hold, generate, or transmit secret keys.
- Sign or submit transactions.
- Expose any privileged contract operation, because the contract has
  none and the API must not invent one.
- Score people, rate sellers, or label anyone. Signal indicators and
  passport warnings describe deal data with stated sources.
- Claim assets beyond the registry. USDC settlement is planned and
  not tested, and the client says so wherever it lists assets.
