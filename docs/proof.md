# Caparra proof table

Contract `CBTLGGKIBIBDKZN4ADCEM6GGQMLP65QDN2EL2S42FN4OJ4RDGQZPSYSZ`
([explorer](https://stellar.expert/explorer/testnet/contract/CBTLGGKIBIBDKZN4ADCEM6GGQMLP65QDN2EL2S42FN4OJ4RDGQZPSYSZ))
on Stellar testnet. Upload tx [fc132122](https://stellar.expert/explorer/testnet/tx/fc1321224e5ff195888e6426c327bed6fc6ab29c209b163735a3d77319e1d662),
deploy tx [bf11e830](https://stellar.expert/explorer/testnet/tx/bf11e830fc4da5402648562e0b002563f7f5272f35ffd774697653dcbb8a3c55),
wasm sha256 `aad2e4661d9b8e33d36d9678da3a4463b6efba90f9f8263d2f0222bb1582ab1b`.

8 evidence escrows in total (0 to 7) and 48 proof transactions: escrows 0 to 5
(34 transactions, `scripts/evidence/last-run.txt`) plus fresh proof escrows 6 and 7
from 2026-12-22 (14 transactions, `scripts/evidence/fresh-proof-2026-12-22.txt`).
All 48 proof hashes plus contract upload and deploy (50 total) were rechecked
successful on Horizon on 2026-12-28. The contract holds 11 escrows in total; escrows 8 to 10 were created through the app after the evidence run and sit in Created state. The in-app version is the
Proof page (`#/proof`), one click from the landing hero, with a live read of escrow 0.
Fee: 1 percent on release only, asserted to the stroop in escrows 0, 3, 4, 5, 6 and 7.
No fee on dispute resolve or expiry refund (escrows 1 and 2).

## A · Escrow 0: Open funding, release

| Field | Value |
|---|---|
| Amount | 5 XLM |
| Outcome | Released |
| Assertion | Seller +4.95 XLM, platform +0.05 XLM fee asserted |

| Step | Transaction |
|---|---|
| create escrow (A: Ankara sneakers, size 43) | [957200be2f…](https://stellar.expert/explorer/testnet/tx/957200be2fe8c14fdcf2e12b830f4ce42ff926cb8c8b55044c2cf7adc51c03ea) |
| A fund (open link: buyer named nowhere at creation) | [041ec6f82f…](https://stellar.expert/explorer/testnet/tx/041ec6f82f7c5d42308e5b95c706f5d8517e12429aba65bfc17e9dde2e9d7f63) |
| A mark_shipped (seller) | [eb1da7fd14…](https://stellar.expert/explorer/testnet/tx/eb1da7fd14dfac437f2cc0fc5670da9df59c46ec6085432df5f9c61d270fd286) |
| A confirm_release (open-link buyer) | [8c7b9775e0…](https://stellar.expert/explorer/testnet/tx/8c7b9775e0c3db6200f9561ea5766fe1d3c9ba23eb649150ae685bf973c02835) |

## B · Escrow 1: Dispute, arbiter resolve 70/30

| Field | Value |
|---|---|
| Amount | 5 XLM |
| Outcome | Resolved |
| Assertion | Seller +3.5, buyer +1.5, no fee, asserted |

| Step | Transaction |
|---|---|
| create escrow (B: Phone case, buyer says wrong colour) | [8630793017…](https://stellar.expert/explorer/testnet/tx/86307930179d7f7a3becf8ff00c7d4e7b37d94f68b08142f1f8f3bc300b08373) |
| B fund (buyer) | [019548265e…](https://stellar.expert/explorer/testnet/tx/019548265e433464e21846968659c09701c1c21c94be48e4d8be250ab50aa563) |
| B dispute (buyer) | [e7b15b2c28…](https://stellar.expert/explorer/testnet/tx/e7b15b2c2856f3c1ff2179cbe8bf8fadaa160f851714f43ad83e6f004788b368) |
| B resolve (arbiter, seller_bps=7000) | [77caa5d325…](https://stellar.expert/explorer/testnet/tx/77caa5d3254074383c876e3e961429929df387a4957758c3b646a37bcfa20249) |

## C · Escrow 2: Never shipped, expiry refund

| Field | Value |
|---|---|
| Amount | 5 XLM |
| Outcome | Refunded |
| Assertion | Buyer refunded full 5 XLM, asserted |

| Step | Transaction |
|---|---|
| create escrow (C: Seller never ships) | [ef75aeed0f…](https://stellar.expert/explorer/testnet/tx/ef75aeed0ffaf8f846cad2b9fd763e1d8112e0dad731e3acc198e79696beed7b) |
| C fund (buyer) | [af45f65e7a…](https://stellar.expert/explorer/testnet/tx/af45f65e7ab0e234f2ec6958de690c1d2813a4a1f946130c5dadfc71f789dedf) |
| C refund_expired (permissionless trigger by stranger) | [6b376e18cf…](https://stellar.expert/explorer/testnet/tx/6b376e18cf6368ef8a9efb05adc17eb99691c78e4129af67d7aff920bbd06e21) |

## D · Escrow 3: Buyer silent, auto release

| Field | Value |
|---|---|
| Amount | 5 XLM |
| Outcome | Released |
| Assertion | Seller +4.95, platform +0.05 fee, asserted |

| Step | Transaction |
|---|---|
| create escrow (D: Buyer never confirms) | [62397a46bf…](https://stellar.expert/explorer/testnet/tx/62397a46bf9f033cedf5edd36850f3521bd9e16988e9a4ea353247bcd1b66cde) |
| D fund (buyer) | [71624b81b2…](https://stellar.expert/explorer/testnet/tx/71624b81b2aa5ad2a12cb931ff9b6a57905e182c856ae712557d897b5f2bd818) |
| D mark_shipped (seller, 20s confirm window) | [7742715ecc…](https://stellar.expert/explorer/testnet/tx/7742715ecc291555c2fd6185ce6a2b185df83b0a2b08b36d164f049a85bd8b4c) |
| D auto_release (permissionless trigger by stranger) | [c3934689eb…](https://stellar.expert/explorer/testnet/tx/c3934689eb77fbc8a0e3138b47d542cd7985d9addaba25fbc8626c332958134c) |

## E · Escrow 4: Pay PAY, settle SETL stand-in

| Field | Value |
|---|---|
| Amount | 25 SETL |
| Outcome | Released |
| Assertion | Seller +24.75 SETL, fee +0.25, asserted. SETL is not USDC |

| Step | Transaction |
|---|---|
| E setup: buyer trustlines PAY + SETL | [8327a52387…](https://stellar.expert/explorer/testnet/tx/8327a523874f6f255f5ef9e56be71ee99f3c1106af3c4d65bc6557ce4319a679) |
| E setup: seller trustlines SETL | [c4c5548a8c…](https://stellar.expert/explorer/testnet/tx/c4c5548a8cb77b9f91c629f0b5d32a6d11743774458bf770d03a85a21154b101) |
| E setup: platform sends XLM float to market maker | [677dd8de03…](https://stellar.expert/explorer/testnet/tx/677dd8de03191a05c641e74c2b5b6fe4c85d12aa315e51bc3c7604491080e1a3) |
| E setup: market maker trustlines SETL + PAY | [c3c2d17aed…](https://stellar.expert/explorer/testnet/tx/c3c2d17aed070772c05ed1b4c9c9ac80bb005cf384ee21afccade5177b8bdf57) |
| E setup: issuer issues 100 PAY to buyer, 1000 SETL to market maker | [004fb21619…](https://stellar.expert/explorer/testnet/tx/004fb2161934fb21c62c78a893c341022a3c9a83d64f49a1c1576471984d6a0e) |
| E setup: market maker offers SETL at 2 PAY per SETL | [82b43cab5a…](https://stellar.expert/explorer/testnet/tx/82b43cab5a8ad7a57dbeb8cc27ba2d1ea0410075f8a242ef4368c5deedfc68fa) |
| E path payment: buyer pays PAY, receives exactly 25 SETL | [d80db6c9a9…](https://stellar.expert/explorer/testnet/tx/d80db6c9a992899ddb3861ef80091d474a13ac03e2a8abfdbb87e40e775959d8) |
| E setup: fee recipient (stranger account) trustlines SETL | [579742bfee…](https://stellar.expert/explorer/testnet/tx/579742bfeef9969f7a0d68d7665159989c919aaa9e45bf9861d1dc90dc48c267) |
| E setup: deploy SETL Stellar Asset Contract | [74f91e6584…](https://stellar.expert/explorer/testnet/tx/74f91e6584fb3a993469db2ed04ed8e7e1059b99736c1a6e1c6ac3d3e5686285) |
| create escrow (E: Paid in PAY, settled in SETL) | [378363adb1…](https://stellar.expert/explorer/testnet/tx/378363adb16ebb49d9cdaa09ca524d04cab3d2d65996e1c5c9aa35afb2d92ec7) |
| E fund in SETL (buyer) | [d9217634a9…](https://stellar.expert/explorer/testnet/tx/d9217634a9f991c3af4fc9a3ca4832d80ab5cbae0262a00f01d03b49cc4f7bca) |
| E mark_shipped (seller) | [57ca096799…](https://stellar.expert/explorer/testnet/tx/57ca096799ae5a69fb7065b5319179ffa32c3ffe3adc2b8f5cb0a1ef180b8f01) |
| E confirm_release (buyer) | [c971005b72…](https://stellar.expert/explorer/testnet/tx/c971005b724d04cdf3d0fe6d72065399b4f53e4ce1459a5af7cfd8fc5801d538) |

## F · Escrow 5: No-wallet seller, sponsored account

| Field | Value |
|---|---|
| Amount | 5 XLM |
| Outcome | Released |
| Assertion | New seller +4.95 XLM, asserted |

| Step | Transaction |
|---|---|
| F sponsored creation: begin sponsoring + create account (0 XLM) + end sponsoring | [7c64068cc9…](https://stellar.expert/explorer/testnet/tx/7c64068cc902c3f98bac23e8f21b47e7af6410c87ea7a5e95a8153be5e28e872) |
| F activation float: platform sends 3 XLM for seller tx fees | [268244fde6…](https://stellar.expert/explorer/testnet/tx/268244fde682df4c297454de7af75428cb2987839c7d53580b9fe7509662890e) |
| create escrow (F: First sale for a no-wallet seller) | [81af0e720e…](https://stellar.expert/explorer/testnet/tx/81af0e720e6bb88bf75909985af13d1017c0731ce1921e9f643e1414b149576b) |
| F fund (buyer) | [204bbe83d6…](https://stellar.expert/explorer/testnet/tx/204bbe83d60c70f0499f1125a2b52a9ca668a4355c8ed722e47eed5e27c7bbd7) |
| F mark_shipped (new seller, first ever tx as source) | [651f7d1dae…](https://stellar.expert/explorer/testnet/tx/651f7d1daeb4ec8a3fdfe83d5233911aab4573c76a2716431bf0f0fb24a1f24e) |
| F confirm_release (buyer) | [e50c1ff6d0…](https://stellar.expert/explorer/testnet/tx/e50c1ff6d0aecd3b33042c45c66bd2d0c05b7a6d42ca87012d75248f12663222) |

## G · Escrow 6: Fresh no-wallet seller, 2026-12-22

| Field | Value |
|---|---|
| Amount | 5 XLM |
| Outcome | Released |
| Assertion | Seller +4.95, platform +0.05 fee, asserted |

| Step | Transaction |
|---|---|
| G sponsored creation: begin sponsoring + create account (0 XLM) + end sponsoring | [3524c391d8…](https://stellar.expert/explorer/testnet/tx/3524c391d862b5226e9d5355d3663168deb81c9512eb09d2d43c898ab624780e) |
| G activation float: platform sends 30 XLM for seller tx fees and escrow entry rent | [61b35e7303…](https://stellar.expert/explorer/testnet/tx/61b35e73036795e94f2c85da94b4ea0a5fb1d052610ea3b5fd3f45d152064b9d) |
| create escrow (G: Fresh no-wallet seller proof 2026-12-22) | [5184b84bef…](https://stellar.expert/explorer/testnet/tx/5184b84bef5b81a2d6535c474c25c5e597efe70efee5f3f6f7e4b3bd83019034) |
| G fund (buyer, open link) | [de2d1b9777…](https://stellar.expert/explorer/testnet/tx/de2d1b9777076241af7b7700df4b90a5fb03656cfae388d5ea1580623c192a70) |
| G mark_shipped (new seller) | [9c5d336d90…](https://stellar.expert/explorer/testnet/tx/9c5d336d90c6568387e1e430280c6b7337e5aa211aa6c4e01cba3991e16355e0) |
| G confirm_release (buyer) | [e9002bdc47…](https://stellar.expert/explorer/testnet/tx/e9002bdc477c2f922655d86437857768d7e15796fdd3db0ad43646aa7a78c3c4) |

## H · Escrow 7: Circle testnet USDC settlement, 2026-12-22

| Field | Value |
|---|---|
| Amount | 5 USDC |
| Outcome | Released |
| Assertion | Seller +4.95 USDC, platform +0.05 fee, asserted |

| Step | Transaction |
|---|---|
| H setup: buyer trustline USDC | [cb9e4f21ca…](https://stellar.expert/explorer/testnet/tx/cb9e4f21ca1c90bea736218d0e0bfe3991ec7b3fbcf985cc53cf451b14f0c22c) |
| H setup: seller trustline USDC | [40fa6248c8…](https://stellar.expert/explorer/testnet/tx/40fa6248c8e1875629ca03a2d337c7fdb79304c6a492287d3579f3f1b39ee808) |
| H setup: platform trustline USDC | [8b52feba5f…](https://stellar.expert/explorer/testnet/tx/8b52feba5f30f714731002479720f9c342f6e7e01edec6c2171ea3793c6c11fb) |
| H path payment: buyer pays XLM, receives exactly 5 USDC | [0a550dbf44…](https://stellar.expert/explorer/testnet/tx/0a550dbf4445352a2a9a09d8abda81d5b58090d1a2c61f823f62820ab5795bc8) |
| create escrow (H: USDC settlement proof 2026-12-22) | [03baf6f16b…](https://stellar.expert/explorer/testnet/tx/03baf6f16b84b7d56c4a3a5d16db7895f35db32b6643ec4db14170b61f8d1244) |
| H fund in USDC (buyer) | [be57f82c29…](https://stellar.expert/explorer/testnet/tx/be57f82c2924367393fd495c664b0ab22af6c4037290e8e03f82323d20977542) |
| H mark_shipped (seller) | [ac97fa468d…](https://stellar.expert/explorer/testnet/tx/ac97fa468db61b40182843040e8c709a208f0ab89f4b0ffd8e488c13ee408cf3) |
| H confirm_release (buyer) | [9893ecdfa5…](https://stellar.expert/explorer/testnet/tx/9893ecdfa51d6d6de2c1357d333a104d527f802efd01616228f02b808e9c5851) |

## Bounds

- Testnet only. No real money, no users claimed, unaudited.
- USDC: Circle testnet issuer `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`,
  SAC `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA`, checked against Circle
  published testnet issuer on 2026-12-22 and derived in the fresh proof script before any
  step ran. Scripted settlement proven in escrow 7. The web app still pins settlement to
  XLM. Testnet USDC has no real value and testnet DEX liquidity is thin.
- DEMO and PAY/SETL are labelled stand-ins, never presented as USDC.
- Demo role keys live in browser storage on testnet. The claim step needs explicit
  confirmation and supports an optional one-time claim code stored only as a hash with a
  30 day expiry. That guards a shared device, not compromised storage. Passkey claim is
  planned, not built.
- Contract TTL: on 2026-12-22 remaining instance and code TTL had fallen under the
  contract 100,000 ledger threshold, so writes quoted a rent fee above the transaction
  fee cap and failed at prepare. TTL was extended in increments to 260,000 ledgers
  remaining with friendbot testnet funds; see `scripts/evidence/extend-ttl.mjs` and
  `scripts/evidence/extend-ttl-2026-12-22.txt`. Rerun before remaining TTL falls under
  100,000 again. Reads were never affected.

<!-- build 4865 4973 5261 7633 6e -->
