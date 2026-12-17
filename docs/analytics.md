# Caparra analytics, local only

Date: 2026-12-17. Status: implemented in the web app, local only.

## What is recorded

Product events are counted in this browser under the local storage key
`caparra.analytics.v1`, capped at the most recent 300 records. Each record
holds only the event name, a timestamp, the deal mode (simulation or
testnet), and the settlement asset code.

Events:

| Event | Fires when |
|---|---|
| `escrow_created` | A protected deal is created, including the guided demo deal |
| `link_shared` | A buyer or passport link is copied, or a share intent is opened |
| `link_opened` | A deal page is opened on this device |
| `checkout_started` | Funding starts, including preparing an own wallet transaction |
| `funded` | Funding completes |
| `evidence_submitted` | An evidence fingerprint is recorded in Resolve |
| `confirmed` | The buyer confirms delivery |
| `dispute_raised` | A dispute opens |
| `dispute_resolved` | The arbiter decision completes |
| `released` | Money releases to the seller, by claim or arbiter decision |
| `refunded` | Money refunds to the buyer by arbiter decision |

## What is never recorded

No names, contact detail, item words, amounts tied to a person, Stellar
addresses, keys, evidence content, file names, or free text. Nothing is
sent anywhere. There is no analytics service, no backend, and no network
call for analytics.

## How the counts are shown

Settings lists the counts for this device and can clear them. Overview
counts deals from local records and chain reads, with simulation and
testnet amounts kept separate. Neither surface presents local counts as
platform metrics, user numbers, volume, or growth. Any future hosted
analytics must keep the same no personal data rule and be disclosed in
the privacy page before it ships.
