# Caparra CLI

Install from this repository (no registry publish yet):

```sh
cd ecosystem && npm install
node src/cli.mjs --help
# or link the bin: npm link, then `caparra --help`
```

Commands:

```sh
caparra init --name "My Shop"
caparra auth status
caparra transaction create --item "Laptop" --amount 500 --template social-commerce --ship-days 7 --confirm-days 3 --confirm
caparra transaction inspect 6
caparra transaction verify 6
caparra transaction count
caparra dispute list
caparra dispute prepare 6 --reason "Wrong colour delivered" --confirm
caparra evidence verify --text "tracking 123" --hash <sha256>
caparra reputation inspect
caparra analytics
caparra assets
caparra templates
```

Add `--json` to any command for automation. `--confirm` is required
for prepare commands and means a human reviewed the exact terms;
preparation still creates nothing on chain and moves no money. The
draft returns the Caparra create link where a human signs.

Auth honesty: hosted Caparra accounts and API keys are planned, not
built. `init` and `auth login` record a local profile in
`~/.caparra/config.json` (mode 0600, override with `CAPARRA_HOME`).
No password, token or wallet key is asked for, stored or logged.

Nobody goes first. Everything is proven. Screenshots can lie. Caparra proves the deal. CLI reads and prepares only. A human signs in Caparra.
