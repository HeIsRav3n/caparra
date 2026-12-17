# Caparra web

Frontend for Caparra. Trust that travels with every transaction. Create a
protected transaction, share one link, and let Stellar secure the
settlement. Built for Stellar Hacks Full Orbit. Testnet only in this
build, with a labelled local simulation beside it.

## How to run

```bash
cd web
npm install
npm run dev
```

Open the printed local URL. No environment variables and no setup.
`npm run build` type checks and builds to `dist/`. `npm run preview`
serves the build.

## Modes

Simulation runs the full loop in the browser with pretend money and
labelled references. Testnet mode calls the deployed Soroban escrow
contract `CBTLGGKIBIBDKZN4ADCEM6GGQMLP65QDN2EL2S42FN4OJ4RDGQZPSYSZ`
for create, fund, ship, confirm, dispute, and resolve. Demo role
accounts are created in the browser and funded by friendbot. A buyer may
instead sign funding or confirmation from their own testnet wallet by
pasting a signed transaction, which the page verifies against the exact
prepared call before submitting.

Testnet links carry the contract escrow id and listing words, so they
open on any device. Terms and state are read from chain, listing words
are checked against the on chain hash, and a chain escrow settling in a
non XLM token or carrying a non standard fee is refused. Open funding
means whoever funds the link becomes the buyer. DEMO path payment
funding converts a seeded stand in asset into exactly the XLM settlement
amount before funding.

## Layout

Hash routing throughout, so links work from any static host. Public
pages cover how it works, buyers, sellers, developers, security, assets,
FAQ, terms, privacy, and contact. App sections cover overview, create,
transactions, received deals, Deal Passport, disputes, Signal, the
Developer Hub, notifications, and settings. The five systems, identity,
3D core, and verification record are documented in
`../docs/frontend-2.0.md`. Asset truth lives in `../docs/assets.md` and
local analytics in `../docs/analytics.md`.

The Stellar SDK loads on demand with testnet mode, and Three.js loads
lazily with the hero only. Fonts are self hosted through Fontsource.
