import { useEffect, useState } from "react";
import { EVIDENCE_ESCROWS, FRESH_ESCROWS } from "./proof";
import { loadLiveDeals } from "./store";
import { outcomeOf, type Outcome } from "./reputation";

const TELEGRAM_SCRIPT = "https://telegram.org/js/telegram-web-app.js";

/** Load Telegram's WebApp script only on this route, only once. */
function loadTelegramScript(): Promise<void> {
  if ((window as unknown as { Telegram?: unknown }).Telegram) return Promise.resolve();
  return new Promise((resolve) => {
    const el = document.createElement("script");
    el.src = TELEGRAM_SCRIPT;
    el.async = true;
    el.onload = () => resolve();
    el.onerror = () => resolve();
    document.head.appendChild(el);
  });
}

type LiveCounts = { total: number } & Record<Outcome, number>;

/**
 * Caparra Telegram Mini App.
 *
 * Rich transaction workflows inside Telegram, reusing the same web
 * surfaces: Create, Overview, Verify, Disputes. Identity shown here
 * comes from Telegram WebApp initData and is labelled unverified in
 * the browser: the hosted server must validate initData HMAC and
 * auth_date before trusting it (ecosystem/src/telegram.mjs carries
 * that validation with tests). Financial state is never taken from
 * the client; Verify reads the contract live.
 */

interface TelegramWebApp {
  initData?: string;
  initDataUnsafe?: { user?: { id?: number; first_name?: string; username?: string } };
  ready?: () => void;
  expand?: () => void;
}

const ALL = [...EVIDENCE_ESCROWS, ...FRESH_ESCROWS];

export function TelegramMiniApp() {
  const [identity, setIdentity] = useState("Opened outside Telegram. Identity not supplied.");
  const [ref, setRef] = useState("6");
  const [live, setLive] = useState<LiveCounts | null>(null);
  const [liveFailed, setLiveFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    loadLiveDeals()
      .then((r) => {
        if (!alive) return;
        const c: LiveCounts = { total: r.totalOnChain, completed: 0, resolved: 0, refunded: 0, disputed: 0, open: 0, cancelled: 0 };
        for (const e of r.escrows) c[outcomeOf(e.status)] += 1;
        setLive(c);
      })
      .catch(() => alive && setLiveFailed(true));
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    loadTelegramScript().then(() => {
    const webApp = (window as unknown as { Telegram?: { WebApp?: TelegramWebApp } }).Telegram?.WebApp;
    if (webApp) {
      webApp.ready?.();
      webApp.expand?.();
      const user = webApp.initDataUnsafe?.user;
      setIdentity(user
        ? `Telegram user ${user.first_name ?? user.username ?? user.id} (unverified in browser; server validation required before account actions).`
        : "Opened inside Telegram without a user payload. Server validation required before account actions.");
    }
    });
  }, []);

  const released = ALL.filter((e) => e.outcome === "Released").length;
  const validRef = /^\d{1,15}$/.test(ref.trim());

  return (
    <main className="page" id="main" tabIndex={-1}>
      <div className="wrap page-wrap telegram-page">
        <span className="eyebrow">Caparra Mini App · Telegram</span>
        <h1>Protected deals, inside the chat</h1>
        <p className="page-sub page-intro">
          One trust layer, every platform. Create a protected deal, verify a
          transaction anyone can check, and follow disputes without leaving
          the conversation. Drafts move no money; a human reviews and signs.
        </p>
        <p className="hero-note" role="status">{identity}</p>

        <section className="card">
          <div className="panel-head"><h2>Quick actions</h2><span className="mode-badge testnet">Testnet</span></div>
          <div className="telegram-actions">
            <a className="btn btn-primary" href="#/create">Create protected deal</a>
            <a className="btn btn-ghost" href="#/overview">Transaction dashboard</a>
            <a className="btn btn-ghost" href="#/disputes">Dispute centre</a>
            <a className="btn btn-ghost" href="#/sales">My transactions</a>
          </div>
        </section>

        <section className="card">
          <h2>Verify a transaction</h2>
          <label htmlFor="telegram-ref">Escrow reference</label>
          <div className="action-stack">
            <input id="telegram-ref" inputMode="numeric" value={ref}
              onChange={(e) => setRef(e.target.value)} />
            <a className="btn btn-primary" aria-disabled={!validRef}
              href={validRef ? `#/verify?c=${ref.trim()}` : "#/telegram"}>
              Open Verify
            </a>
          </div>
          <p className="hero-note">
            Proof references 0 to 7 carry a full Proof of Commerce timeline.
            Later deals verify live from the contract.
          </p>
        </section>

        <section className="card">
          <h2>Reputation from real records</h2>
          {live ? (
            <p>
              <strong>Live from the contract:</strong> {live.total} escrows, {live.completed} completed,{" "}
              {live.resolved} resolved by an arbiter, {live.refunded} refunded,{" "}
              {live.open + live.disputed} in progress.
              No reviews or scores are invented, and an open dispute is never shown as guilt.
            </p>
          ) : (
            <p>
              {liveFailed ? "Live read unavailable. Saved proof records: " : "Reading the contract… Saved proof records: "}
              {ALL.length} escrows, {released} released,{" "}
              {ALL.filter((e) => e.outcome === "Resolved").length} dispute resolved,{" "}
              {ALL.filter((e) => e.outcome === "Refunded").length} refunded on expiry.
            </p>
          )}
          <div className="action-stack">
            <a className="btn btn-ghost" href="#/proof">Full proof, all 48 transactions</a>
            <a className="btn btn-ghost" href="#/verify?c=6">Verify escrow 6</a>
          </div>
          <p className="hero-note">
            In the bot: /recent and /status read the contract live, /watch sends
            a message when a deal changes, /create and /dispute prepare drafts.
            Never send a wallet key or seed phrase in chat.
          </p>
        </section>
      </div>
    </main>
  );
}
