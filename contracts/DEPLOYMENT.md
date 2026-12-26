# Caparra escrow deployment (Stellar testnet)

Machine-readable copy: [`deployment.json`](deployment.json) in this directory
(the evidence runner reads the contract id from there).

| Field | Value |
|---|---|
| Network | Stellar testnet (`Test SDF Network ; September 2015`) |
| RPC | `https://soroban-testnet.stellar.org` |
| Contract ID | `CBTLGGKIBIBDKZN4ADCEM6GGQMLP65QDN2EL2S42FN4OJ4RDGQZPSYSZ` |
| Contract explorer | https://stellar.expert/explorer/testnet/contract/CBTLGGKIBIBDKZN4ADCEM6GGQMLP65QDN2EL2S42FN4OJ4RDGQZPSYSZ |
| Wasm hash (sha256) | `aad2e4661d9b8e33d36d9678da3a4463b6efba90f9f8263d2f0222bb1582ab1b` |
| Wasm size | 16,863 bytes (optimized) |
| Upload tx | `fc1321224e5ff195888e6426c327bed6fc6ab29c209b163735a3d77319e1d662` |
| Upload explorer | https://stellar.expert/explorer/testnet/tx/fc1321224e5ff195888e6426c327bed6fc6ab29c209b163735a3d77319e1d662 |
| Deploy (create contract) tx | `bf11e830fc4da5402648562e0b002563f7f5272f35ffd774697653dcbb8a3c55` |
| Deploy explorer | https://stellar.expert/explorer/testnet/tx/bf11e830fc4da5402648562e0b002563f7f5272f35ffd774697653dcbb8a3c55 |
| Deployer (public key only) | `GDQKAEBM5HKOS4CR6EHEDAT266DSFIQCW4TG32HYGEN7WBTGNS3ZCKQ5` |
| Deployed at | 2026-12-17T16:00:05.632Z |
| ABI | Open funding: `create` names no buyer; `fund` sets the buyer (seller/arbiter cannot fund). Quality pass: 90-day ship/confirm caps, dispute windows close at their deadlines, funding verifies the exact balance delta (`TransferMismatch`), token/fee recipient cannot be the contract itself. Caparra 2.0 (2026-12-17, security audit H1): bounded disputes, `expire_dispute` 50/50 fallback after a 30-day arbiter window, TTL extension raised to about 60 days; supersedes `CBRBXI3HHDYP3UU5IN6BVIXSDFDQB7UUS367AV2AVRU7BQHRWV6L2LX2`, which has no dispute expiry |
| Settlement SAC used in evidence A-D/F | native XLM SAC `CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC` |

## How it was deployed

The wasm was built with the Stellar CLI (see `README.md` in this directory
for exact toolchain versions). The upload + create-contract transactions were
submitted with `scripts/evidence/deploy.mjs` (Node, `@stellar/stellar-sdk`),
because in the build sandbox `stellar contract deploy` could not connect to
the testnet RPC through the egress proxy (`error: client error (Connect)`)
while Node could. The script generates a fresh friendbot-funded deployer per
run, so no secret key is stored anywhere for this deployment; the deployer
keypair was discarded after the run. A separate CLI identity
(`caparra-deployer`) exists only in the builder's `~/.config/stellar/`,
outside this repo, and was not used for the final deployment.

Rerun the whole thing (new contract id, rewrites `deployment.json`):

```bash
cd contracts/escrow && stellar contract build --manifest-path Cargo.toml
cd ../../scripts/evidence && npm install && node deploy.mjs
```

Testnet only. Nothing here touches mainnet.

## Mainnet owner-only proof

Not a public launch: the contract has had no independent audit.

```
cd scripts/evidence && npm install
node mainnet-proof.mjs address   # prints the deployer; send it 15 XLM
node mainnet-proof.mjs run       # upload + create + one 1 XLM deal to Released
node mainnet-proof.mjs sweep     # merge the buyer and arbiter accounts back
```

The script refuses to run unless the wasm sha256 equals the testnet
deployment, checks that the RPC really is mainnet, and caps the deal at
1 XLM. Keys stay in the git-ignored `scripts/evidence/.mainnet-keys.json`.
`REHEARSE=1` runs the identical flow on testnet first. The 2026-12-26
rehearsal confirmed all 9 transactions and cost about 0.03 XLM in fees.
Results land in `contracts/deployment.mainnet.json`.
