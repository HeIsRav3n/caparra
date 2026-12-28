/**
 * On-chain proof data. Every hash below is transcribed from the saved
 * evidence outputs (scripts/evidence/last-run.txt and
 * scripts/evidence/fresh-proof-2026-12-22.txt) and was rechecked on
 * Horizon on 2026-12-22: 48 proof transactions across 8 escrows (0 to 7)
 * plus contract upload and deploy, 50 total, all successful. Nothing here is a user, a balance claim or
 * a simulated reference.
 */

export interface ProofStep { label: string; hash: string }
export interface ProofEscrow {
  letter: string;
  id: number;
  title: string;
  amount: string;
  outcome: string;
  assertion: string;
  steps: ProofStep[];
}

export const PROOF_DEPLOY = {
  wasmHash: "aad2e4661d9b8e33d36d9678da3a4463b6efba90f9f8263d2f0222bb1582ab1b",
  uploadTx: "fc1321224e5ff195888e6426c327bed6fc6ab29c209b163735a3d77319e1d662",
  deployTx: "bf11e830fc4da5402648562e0b002563f7f5272f35ffd774697653dcbb8a3c55",
  deployedAt: "2026-12-17",
} as const;

export const EVIDENCE_ESCROWS: ProofEscrow[] = [
  {
    letter: "A", id: 0, title: "Open funding, release", amount: "5 XLM",
    outcome: "Released", assertion: "Seller +4.95 XLM, platform +0.05 XLM fee, asserted to the stroop",
    steps: [
        { label: "create escrow (A: Ankara sneakers, size 43)", hash: "957200be2fe8c14fdcf2e12b830f4ce42ff926cb8c8b55044c2cf7adc51c03ea" },
        { label: "A fund (open link: buyer named nowhere at creation)", hash: "041ec6f82f7c5d42308e5b95c706f5d8517e12429aba65bfc17e9dde2e9d7f63" },
        { label: "A mark_shipped (seller)", hash: "eb1da7fd14dfac437f2cc0fc5670da9df59c46ec6085432df5f9c61d270fd286" },
        { label: "A confirm_release (open-link buyer)", hash: "8c7b9775e0c3db6200f9561ea5766fe1d3c9ba23eb649150ae685bf973c02835" },
    ],
  },
  {
    letter: "B", id: 1, title: "Dispute, arbiter resolve 70/30", amount: "5 XLM",
    outcome: "Resolved", assertion: "Seller +3.5 XLM, buyer +1.5 XLM, no fee on disputes, asserted",
    steps: [
        { label: "create escrow (B: Phone case, buyer says wrong colour)", hash: "86307930179d7f7a3becf8ff00c7d4e7b37d94f68b08142f1f8f3bc300b08373" },
        { label: "B fund (buyer)", hash: "019548265e433464e21846968659c09701c1c21c94be48e4d8be250ab50aa563" },
        { label: "B dispute (buyer)", hash: "e7b15b2c2856f3c1ff2179cbe8bf8fadaa160f851714f43ad83e6f004788b368" },
        { label: "B resolve (arbiter, seller_bps=7000)", hash: "77caa5d3254074383c876e3e961429929df387a4957758c3b646a37bcfa20249" },
    ],
  },
  {
    letter: "C", id: 2, title: "Never shipped, expiry refund", amount: "5 XLM",
    outcome: "Refunded", assertion: "Buyer refunded full 5 XLM, asserted",
    steps: [
        { label: "create escrow (C: Seller never ships)", hash: "ef75aeed0ffaf8f846cad2b9fd763e1d8112e0dad731e3acc198e79696beed7b" },
        { label: "C fund (buyer)", hash: "af45f65e7ab0e234f2ec6958de690c1d2813a4a1f946130c5dadfc71f789dedf" },
        { label: "C refund_expired (permissionless trigger by stranger)", hash: "6b376e18cf6368ef8a9efb05adc17eb99691c78e4129af67d7aff920bbd06e21" },
    ],
  },
  {
    letter: "D", id: 3, title: "Buyer silent, auto release", amount: "5 XLM",
    outcome: "Released", assertion: "Seller +4.95 XLM, platform +0.05 XLM fee, asserted",
    steps: [
        { label: "create escrow (D: Buyer never confirms)", hash: "62397a46bf9f033cedf5edd36850f3521bd9e16988e9a4ea353247bcd1b66cde" },
        { label: "D fund (buyer)", hash: "71624b81b2aa5ad2a12cb931ff9b6a57905e182c856ae712557d897b5f2bd818" },
        { label: "D mark_shipped (seller, 20s confirm window)", hash: "7742715ecc291555c2fd6185ce6a2b185df83b0a2b08b36d164f049a85bd8b4c" },
        { label: "D auto_release (permissionless trigger by stranger)", hash: "c3934689eb77fbc8a0e3138b47d542cd7985d9addaba25fbc8626c332958134c" },
    ],
  },
  {
    letter: "E", id: 4, title: "Pay PAY, settle SETL, substitute asset", amount: "25 SETL",
    outcome: "Released", assertion: "Seller +24.75 SETL, fee +0.25 SETL, asserted. SETL is a substitute, not USDC",
    steps: [
        { label: "E setup: buyer trustlines PAY + SETL", hash: "8327a523874f6f255f5ef9e56be71ee99f3c1106af3c4d65bc6557ce4319a679" },
        { label: "E setup: seller trustlines SETL", hash: "c4c5548a8cb77b9f91c629f0b5d32a6d11743774458bf770d03a85a21154b101" },
        { label: "E setup: platform sends XLM float to market maker", hash: "677dd8de03191a05c641e74c2b5b6fe4c85d12aa315e51bc3c7604491080e1a3" },
        { label: "E setup: market maker trustlines SETL + PAY", hash: "c3c2d17aed070772c05ed1b4c9c9ac80bb005cf384ee21afccade5177b8bdf57" },
        { label: "E setup: issuer issues 100 PAY to buyer, 1000 SETL to market maker", hash: "004fb2161934fb21c62c78a893c341022a3c9a83d64f49a1c1576471984d6a0e" },
        { label: "E setup: market maker offers SETL at 2 PAY per SETL", hash: "82b43cab5a8ad7a57dbeb8cc27ba2d1ea0410075f8a242ef4368c5deedfc68fa" },
        { label: "E path payment: buyer pays PAY, receives exactly 25 SETL", hash: "d80db6c9a992899ddb3861ef80091d474a13ac03e2a8abfdbb87e40e775959d8" },
        { label: "E setup: fee recipient (stranger account) trustlines SETL", hash: "579742bfeef9969f7a0d68d7665159989c919aaa9e45bf9861d1dc90dc48c267" },
        { label: "E setup: deploy SETL Stellar Asset Contract", hash: "74f91e6584fb3a993469db2ed04ed8e7e1059b99736c1a6e1c6ac3d3e5686285" },
        { label: "create escrow (E: Paid in PAY, settled in SETL)", hash: "378363adb16ebb49d9cdaa09ca524d04cab3d2d65996e1c5c9aa35afb2d92ec7" },
        { label: "E fund in SETL (buyer)", hash: "d9217634a9f991c3af4fc9a3ca4832d80ab5cbae0262a00f01d03b49cc4f7bca" },
        { label: "E mark_shipped (seller)", hash: "57ca096799ae5a69fb7065b5319179ffa32c3ffe3adc2b8f5cb0a1ef180b8f01" },
        { label: "E confirm_release (buyer)", hash: "c971005b724d04cdf3d0fe6d72065399b4f53e4ce1459a5af7cfd8fc5801d538" },
    ],
  },
  {
    letter: "F", id: 5, title: "Seller with no wallet, sponsored account", amount: "5 XLM",
    outcome: "Released", assertion: "New seller +4.95 XLM, asserted",
    steps: [
        { label: "F sponsored creation: begin sponsoring + create account (0 XLM) + end sponsoring", hash: "7c64068cc902c3f98bac23e8f21b47e7af6410c87ea7a5e95a8153be5e28e872" },
        { label: "F activation float: platform sends 3 XLM for seller tx fees", hash: "268244fde682df4c297454de7af75428cb2987839c7d53580b9fe7509662890e" },
        { label: "create escrow (F: First sale for a seller with no wallet)", hash: "81af0e720e6bb88bf75909985af13d1017c0731ce1921e9f643e1414b149576b" },
        { label: "F fund (buyer)", hash: "204bbe83d60c70f0499f1125a2b52a9ca668a4355c8ed722e47eed5e27c7bbd7" },
        { label: "F mark_shipped (new seller, first ever tx as source)", hash: "651f7d1daeb4ec8a3fdfe83d5233911aab4573c76a2716431bf0f0fb24a1f24e" },
        { label: "F confirm_release (buyer)", hash: "e50c1ff6d0aecd3b33042c45c66bd2d0c05b7a6d42ca87012d75248f12663222" },
    ],
  },
];

export const FRESH_ESCROWS: ProofEscrow[] = [
  {
    letter: "G", id: 6, title: "Fresh seller with no wallet, 2026-12-22", amount: "5 XLM",
    outcome: "Released", assertion: "Seller +4.95 XLM, platform +0.05 XLM fee, asserted",
    steps: [
        { label: "G sponsored creation: begin sponsoring + create account (0 XLM) + end sponsoring", hash: "3524c391d862b5226e9d5355d3663168deb81c9512eb09d2d43c898ab624780e" },
        { label: "G activation float: platform sends 30 XLM for seller tx fees and escrow entry rent", hash: "61b35e73036795e94f2c85da94b4ea0a5fb1d052610ea3b5fd3f45d152064b9d" },
        { label: "create escrow (G: Fresh seller proof, no wallet, 2026-12-22)", hash: "5184b84bef5b81a2d6535c474c25c5e597efe70efee5f3f6f7e4b3bd83019034" },
        { label: "G fund (buyer, open link)", hash: "de2d1b9777076241af7b7700df4b90a5fb03656cfae388d5ea1580623c192a70" },
        { label: "G mark_shipped (new seller)", hash: "9c5d336d90c6568387e1e430280c6b7337e5aa211aa6c4e01cba3991e16355e0" },
        { label: "G confirm_release (buyer)", hash: "e9002bdc477c2f922655d86437857768d7e15796fdd3db0ad43646aa7a78c3c4" },
    ],
  },
  {
    letter: "H", id: 7, title: "Circle testnet USDC settlement, 2026-12-22", amount: "5 USDC",
    outcome: "Released", assertion: "Seller +4.95 USDC, platform +0.05 USDC fee, asserted",
    steps: [
        { label: "H setup: buyer trustline USDC", hash: "cb9e4f21ca1c90bea736218d0e0bfe3991ec7b3fbcf985cc53cf451b14f0c22c" },
        { label: "H setup: seller trustline USDC", hash: "40fa6248c8e1875629ca03a2d337c7fdb79304c6a492287d3579f3f1b39ee808" },
        { label: "H setup: platform trustline USDC", hash: "8b52feba5f30f714731002479720f9c342f6e7e01edec6c2171ea3793c6c11fb" },
        { label: "H path payment: buyer pays XLM, receives exactly 5 USDC", hash: "0a550dbf4445352a2a9a09d8abda81d5b58090d1a2c61f823f62820ab5795bc8" },
        { label: "create escrow (H: USDC settlement proof 2026-12-22)", hash: "03baf6f16b84b7d56c4a3a5d16db7895f35db32b6643ec4db14170b61f8d1244" },
        { label: "H fund in USDC (buyer)", hash: "be57f82c2924367393fd495c664b0ab22af6c4037290e8e03f82323d20977542" },
        { label: "H mark_shipped (seller)", hash: "ac97fa468db61b40182843040e8c709a208f0ab89f4b0ffd8e488c13ee408cf3" },
        { label: "H confirm_release (buyer)", hash: "9893ecdfa51d6d6de2c1357d333a104d527f802efd01616228f02b808e9c5851" },
    ],
  },
];

export const USDC_TESTNET = {
  issuer: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
  sac: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
  source: "Circle published Stellar testnet issuer, checked 2026-12-22",
} as const;
