# Caparra Watchtower

One monitoring engine, many interfaces (`ecosystem/src/watchtower.mjs`).
Watchtower polls escrow state through the shared core, diffs it,
checks settlement on Horizon, and records alerts with history:
funded, shipped, disputed, released, refunded, deadline inside 24
hours, and read failures after bounded exponential retry.

```js
import { CaparraCore } from "caparra-ecosystem/core";
import { Watchtower } from "caparra-ecosystem/watchtower";

const tower = new Watchtower({ core: new CaparraCore(), escrowIds: [6, 7] });
const alerts = await tower.poll();
console.log(tower.status());
```

Alerts format for Telegram through the same notification formatter
the bot uses, and surface in CLI or MCP reads through core state.
Live scheduling runs every minute inside the Cloudflare Worker.
Watch state lives in KV and is written only on change. Users can
list watches and stop one or all from the bot. Watchtower observes
only: it cannot release, refund, resolve or sign, and a monitoring
failure never blocks the escrow lifecycle. Email delivery and
webhook health checks are planned, not built.
