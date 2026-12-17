# Caparra asset registry

Date: 2026-12-17. The explicit list of what Caparra settles in, pays
with, and merely shows in simulation. **No universal crypto claim**:
an asset is supported only when it appears below as tested. The
contract itself is asset-agnostic (it custodies whatever Stellar
Asset Contract address the seller chose at creation), but product
support is narrower than contract capability, and this file is the
product truth.

## Registry

| Asset | Role | Status | Issuer / contract | Decimals | Trustline | Funding | Payout |
|---|---|---|---|---|---|---|---|
| XLM (native) | Settlement in web testnet mode and evidence A to D, F | **Tested** on Stellar testnet | Native asset; SAC `CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC` on testnet | 7 (stroops) | None needed for native | Buyer demo account (friendbot) or buyer own wallet signs `fund` | Contract pays seller minus 1% fee, or split/refund, in XLM |
| DEMO | Buyer pay-with asset in web testnet mode | **Tested as a stand-in only** | Issued fresh per sale by a throwaway issuer account created in the browser; no canonical issuer | 7 | Buyer and market maker open trustlines during the flow | Issuer mints DEMO to the buyer; a seeded offer (2 DEMO = 1 XLM) lets a path-payment strict-receive deliver exactly the XLM settlement amount, then `fund` runs | Never paid out; leftover DEMO is worthless testnet residue |
| PAY / SETL | Evidence step E only | **Tested as stand-ins only** | Issued by the evidence platform account per run | 7 | Opened by evidence accounts | Path payment PAY to SETL at exact received amount, then escrow settles in SETL | Seller paid in SETL in the evidence run |
| USDC | Intended production settlement | **Planned, not tested** | No issuer or SAC address is wired anywhere in code; do not quote one from memory | 7 on Stellar when wired | Required for issued assets; not implemented in UI | Not implemented | Not implemented |
| EURC | Simulation picker only | **Simulation only** | None | n/a | n/a | Illustrative quote only | Pretend |
| USDC / XLM (simulation) | Simulation settlement choices | **Simulation only** | None | n/a | n/a | Pretend money, illustrative quotes | Pretend |

## Conversion honesty

- Conversion happens **before** funding, never inside the contract.
  The buyer converts into the exact settlement amount with a classic
  `PathPaymentStrictReceive`, then funds. The contract only ever
  custodies and accounts the settlement asset, which keeps its
  accounting exact.
- The tested conversions (DEMO to XLM in the UI, PAY to SETL in
  evidence) use **self-seeded liquidity at a fixed rate**. They prove
  the mechanism (exact received amount, then fund) and nothing about
  production liquidity, spread, or slippage. The UI path payment caps
  send amount at 105% of the seeded cost; a production flow needs a
  real quote, a slippage bound the buyer approves, and a failure path
  that leaves the buyer whole.
- Simulation quotes (`web/src/store.ts`: USDC 1, XLM 6.4, EURC 0.92)
  are illustrative constants, labelled as such in the UI. They are
  not market data and must never be presented as rates.
- Fees: 100 bps (1%) of the settlement amount on release, taken from
  the seller payout, floor-rounded to the stroop. No fee on dispute
  resolution, dispute expiry fallback, or expiry refund. Network fees
  are paid by whichever account signs each transaction (demo accounts
  in the judge flow, the buyer in the own-wallet flow).

## Rules this registry enforces

1. The web UI settles testnet sales in XLM only, and since Caparra 2.0
   refuses to display or fund a chain escrow whose token is not the
   native XLM SAC or whose fee is not the configured 100 bps. A link
   cannot quietly re-denominate a sale.
2. USDC (or any issued asset) becomes supported only after it is
   wired with its real issuer/SAC, trustline handling for buyer and
   seller, and an end-to-end testnet run recorded in evidence. Until
   then every surface must say planned.
3. Any-asset language means: buyer pays with an asset that has a
   Stellar path into the settlement asset, converted before funding.
   It never means the contract accepts arbitrary tokens at face value,
   and the buyer must still verify the settlement SAC is the genuine
   asset (the contract proves the exact amount arrived, not that the
   asset has value).
