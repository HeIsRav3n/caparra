# Caparra deployment

Date: 2026-12-17. Testnet only. The web app is hosted as a Render
static site at https://caparra.onrender.com (first deploy verified
2026-12-17 EST). The repository is private on GitHub and nothing
has been registered or submitted yet. This document is the hosting
record plus the contract deployment record of what runs on testnet.

## What is deployed today

| Piece | State |
|---|---|
| Escrow contract | Live on Stellar testnet: `CBTLGGKIBIBDKZN4ADCEM6GGQMLP65QDN2EL2S42FN4OJ4RDGQZPSYSZ`, wasm sha256 `aad2e4661d9b8e33d36d9678da3a4463b6efba90f9f8263d2f0222bb1582ab1b`, upload tx `fc1321224e5ff195888e6426c327bed6fc6ab29c209b163735a3d77319e1d662`, deploy tx `bf11e830fc4da5402648562e0b002563f7f5272f35ffd774697653dcbb8a3c55`. Record in `contracts/deployment.json` and `contracts/DEPLOYMENT.md` |
| Web app | Hosted: https://caparra.onrender.com (Render free static site, does not sleep; build `npm --prefix web install && npm --prefix web run build`, publish `web/dist`). Verified 2026-12-17 EST: HTTP 200, title "Caparra. Trust that travels with every transaction.", JS/CSS/theme/favicon assets 200. Response headers present: Strict-Transport-Security, X-Content-Type-Options. Header versions of Content-Security-Policy, Referrer-Policy and Permissions-Policy from `render.yaml` were not yet applied by the manually created site (meta tag CSP and referrer policy ship in the page); add them in the Render dashboard Headers section or sync the blueprint. Local route: `npm start` from the repo root |
| Hosted API | Does not exist. Connect is a client library and playground, see `connect-api.md` |
| Mainnet | Nothing. No mainnet contract, no real funds, no claim otherwise |

The contract has no admin, pause, or upgrade function, so redeploying
means a new contract id, a config change in `web/src/config.ts`, a
fresh evidence run, and updated proof tables. The previous deployment
`CBRBXI3HHDYP3UU5IN6BVIXSDFDQB7UUS367AV2AVRU7BQHRWV6L2LX2` remains on
testnet but is superseded because it has no dispute expiry.

## Hosting the web app

The web app is a static Vite build with hash routing. Any static host
works with no rewrites and no server configuration beyond headers.

```bash
npm --prefix web install
npm --prefix web run build
# Publish web/dist/ as the site root.
```

Requirements and notes:

- Serve over HTTPS. Demo role keys live in browser local storage in
  testnet mode, so the origin must be trustworthy and stable. Moving
  origins orphans local deal copies and demo keys by design.
- No environment variables. Contract id, RPC, Horizon, friendbot, and
  explorer URLs are constants in `web/src/config.ts`. No secrets are
  needed to build or host, and none may be added to the bundle.
- Hash routing means deep links such as `#/s/<id>/buyer?c=<escrowId>`
  work from the single `index.html` with no rewrite rules.
- Cache `index.html` briefly or not at all, and cache hashed assets
  under `assets/` immutably. The theme script `theme.js` and logo
  files in `web/public/` are copied to the root and should revalidate.
- The dev server binds host wide on port 5173 for phone testing.
  That is a local development setting, not a production config. Do
  not expose the dev server as the hosted demo.

### Security headers the host must add

The page ships a Content Security Policy and referrer policy as meta
tags. A host must still send real headers, because meta tags cannot
express `frame-ancestors` or HSTS:

```text
Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data:; font-src 'self' data:; connect-src 'self' https://soroban-testnet.stellar.org https://horizon-testnet.stellar.org https://friendbot.stellar.org; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'
Referrer-Policy: no-referrer
X-Content-Type-Options: nosniff
Strict-Transport-Security: max-age=31536000; includeSubDomains
Permissions-Policy: camera=(), microphone=(), geolocation=()
```

If a future build adds a hosted API origin, a stablecoin issuer
endpoint, or analytics, the `connect-src` list and the privacy page
must change in the same release, disclosed before it ships. Analytics
today is local only, see `analytics.md`.

### Verify a hosted deploy before sharing it

1. Open the hosted URL in a private window with no sign in.
2. Walk the guided simulation end to end.
3. Switch to testnet, create a deal, open the buyer link on a second
   device or private window, fund it there, ship, confirm, and open
   the release hash on the explorer.
4. Open the Developer Hub playground and read escrow 0. The passport
   JSON should show Released, 5 XLM, with no warnings.
5. Check both themes at a phone width and a desktop width for
   overflow, and confirm the response headers above are present.
6. Only then print the URL in submission material. A demo URL that
   has not been opened and walked is not printed.

## Contract deployment, for a future redeploy

Toolchain and exact commands live in `contracts/README.md`. In
outline: build the wasm with the Stellar CLI, then
`scripts/evidence/deploy.mjs` uploads it and creates the contract
from a fresh friendbot funded deployer, writing
`contracts/deployment.json`. The deployer recorded there is a public
key only, and the contract grants it no powers. After any redeploy:
update `web/src/config.ts`, rerun `npm run evidence`, refresh the
README proof table and this file, and rerun the Connect integration
test with `CAPARRA_CONNECT_INTEGRATION=1 npm run test:connect`.

Testnet resets happen. If the network resets, the contract and
evidence escrows vanish, and the honest fix is a redeploy plus a
fresh evidence run, with dates stated. Never present pre reset
hashes as currently openable.

## Secrets and environment

- Web build and hosting: no secrets, no environment variables.
- Evidence runner: optional `CAPARRA_CONTRACT_ID` overrides
  `contracts/deployment.json`. Operator convenience, testnet only.
- Evidence and deploy keys are generated per run and discarded.
  Demo role keys are generated in the browser per sale.
- No `.env` files are tracked. A secret pattern scan of the tree and
  full git history found none, see `verification-2.0.md`.
- A future hosted API would need key storage, webhook secrets, and
  rate limit state. None of that exists, and none of it may be
  improvised into the static bundle.

## Rollback

The web app rolls back by republishing the previous `dist/` build.
Local deal copies survive because they live in the browser, keyed to
the origin. The contract cannot roll back and cannot be upgraded.
A contract fix means a new deployment, new links for new deals, and
old escrows finishing under the old contract terms, which remain
readable through Connect by pointing the client config at the old
contract id.
