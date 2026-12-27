import { Component, Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { ChainMode, Escrow, Role } from "./chain/types";
import { config, sellerNet } from "./config";
import { track } from "./analytics";
import { DealPassport, Logo, ResolveCentre, SharePanel, SignalPanel, escrowPath, passportLink, saleLink } from "./systems";
import { CreateSale, Landing } from "./landing";
import type { CreateDraft } from "./landing";
import { AgentCentre, MilestonesPage, NoticesPage, Observatory } from "./expansion";
import { checkClaim, claimCodeStatus, setClaimCode } from "./claimGuard";
import { IntelligencePanel } from "./intelligencePanel";
import { runScenarios } from "./demoScenarios";
import { ReputationPage, SellerReputation } from "./reputationPage";
import type { LiveDealsState } from "./dashboard";
import type { ChainIndexResult } from "./chain/types";
import {
  AssetsPage,
  ContactPage,
  DeveloperHub,
  Developers,
  DisputesPage,
  FaqPage,
  ForBuyers,
  ForSellers,
  HowItWorks,
  MyTransactions,
  Notifications,
  PassportIndex,
  PrivacyPage,
  ReceivedDeals,
  SecurityPage,
  SignalPage,
  SettingsPage,
  STATUS_LABEL,
  TermsPage,
} from "./pages";
import {
  claimEscrow,
  confirmEscrow,
  createEscrow,
  disputeEscrow,
  fundEscrow,
  loadEscrows,
  loadLiveDeals,
  mergeDeals,
  prepareWalletTx,
  quotePayAmount,
  readRemoteEscrow,
  resolveEscrow,
  saveEscrows,
  shipEscrow,
  submitWalletTx,
  syncEscrowStatus,
} from "./store";
import { freighterAddress, freighterSign, sep7TxUri } from "./wallet";

// Route pages that only some visitors open load on demand, so the
// landing page and a shared deal link do not download them.
const OverviewDashboard = lazy(() => import("./dashboard").then((m) => ({ default: m.OverviewDashboard })));
const ProofPage = lazy(() => import("./proofPage").then((m) => ({ default: m.ProofPage })));
const StoreDemoPage = lazy(() => import("./proofPage").then((m) => ({ default: m.StoreDemoPage })));
const VerifyPage = lazy(() => import("./verify").then((m) => ({ default: m.VerifyPage })));
const TelegramMiniApp = lazy(() => import("./telegram").then((m) => ({ default: m.TelegramMiniApp })));

function PageFallback() {
  return (
    <main className="page" id="main" tabIndex={-1} aria-busy="true">
      <div className="narrow">
        <div className="skeleton" aria-hidden="true">
          <div className="skeleton-bar short" />
          <div className="skeleton-bar mid" />
          <div className="skeleton-bar tall" />
        </div>
      </div>
    </main>
  );
}

/* Routing: hash based so a sale link works from any static host with no server rewrites. */

type PageName =
  | "how"
  | "buyers"
  | "sellers"
  | "developers"
  | "security"
  | "assets"
  | "faq"
  | "terms"
  | "privacy"
  | "contact"
  | "overview"
  | "received"
  | "disputes"
  | "signal"
  | "dev"
  | "notifications"
  | "settings"
  | "milestones"
  | "agents"
  | "proof"
  | "verify"
  | "telegram"
  | "store-demo"
  | "notices"
  | "reputation";

type DealAction = "fund" | "ship" | "confirm" | "claim" | "cancel" | "refund" | "resolve" | "dispute" | "evidence" | "intelligence";
type Route =
  | { name: "landing"; demo?: "scenarios" }
  | { name: "create"; draft?: CreateDraft }
  | { name: "sales" }
  | { name: "page"; page: PageName }
  | { name: "passport"; id?: string; contractEscrowId?: number; metadata?: string }
  | { name: "escrow"; id: string; role: Role; contractEscrowId?: number; metadata?: string; action?: DealAction; disputeReason?: string; disputeCategory?: string };

const PAGE_ROUTES: Record<string, PageName> = {
  how: "how",
  buyers: "buyers",
  sellers: "sellers",
  developers: "developers",
  security: "security",
  assets: "assets",
  faq: "faq",
  terms: "terms",
  privacy: "privacy",
  contact: "contact",
  overview: "overview",
  received: "received",
  disputes: "disputes",
  signal: "signal",
  dev: "dev",
  notifications: "notifications",
  settings: "settings",
  milestones: "milestones",
  agents: "agents",
  proof: "proof",
  verify: "verify",
  telegram: "telegram",
  "store-demo": "store-demo",
  notices: "notices",
  reputation: "reputation",
};

function parseRoute(): Route {
  const raw = window.location.hash.replace(/^#\/?/, "");
  const [pathPart, queryPart] = raw.split("?");
  const parts = pathPart.split("/").filter(Boolean);
  if (parts[0] === "create") {
    const params = new URLSearchParams(queryPart ?? "");
    const days = (key: string) => {
      const value = Number(params.get(key));
      return Number.isInteger(value) && value >= 1 && value <= 90 ? value : undefined;
    };
    const amount = params.get("amount") ?? undefined;
    return {
      name: "create",
      draft: {
        templateId: params.get("template") ?? undefined,
        item: (params.get("item") ?? "").slice(0, 160) || undefined,
        amount: amount && /^\d+(\.\d{1,7})?$/.test(amount) ? amount : undefined,
        asset: ["XLM", "USDC", "EURC", "DEMO"].includes(params.get("asset") ?? "") ? params.get("asset") as string : undefined,
        shipDays: days("shipDays"),
        confirmDays: days("confirmDays"),
        source: params.get("source") ?? undefined,
      },
    };
  }
  if (parts[0] === "sales") return { name: "sales" };
  if (parts[0] === "passport") {
    const params = new URLSearchParams(queryPart ?? "");
    const c = params.get("c");
    const contractEscrowId = c !== null && /^\d{1,15}$/.test(c) ? Number(c) : undefined;
    return { name: "passport", id: parts[1], contractEscrowId, metadata: params.get("m") ?? undefined };
  }
  if (parts[0] && PAGE_ROUTES[parts[0]]) return { name: "page", page: PAGE_ROUTES[parts[0]] };
  if (parts[0] === "s" && parts[1]) {
    const role: Role = parts[2] === "seller" || parts[2] === "arbiter" ? parts[2] : "buyer";
    // Testnet links carry the contract escrow id (?c=12) so any device can
    // read the sale from chain, even with no local data.
    const params = new URLSearchParams(queryPart ?? "");
    const c = params.get("c");
    const contractEscrowId = c !== null && /^\d{1,15}$/.test(c) ? Number(c) : undefined;
    // Listing words ride in the link (m=...) so a fresh device shows the
    // real sale. They are checked against the on chain hash on read.
    const metadata = params.get("m") ?? undefined;
    const actions: DealAction[] = ["fund", "ship", "confirm", "claim", "cancel", "refund", "resolve", "dispute", "evidence", "intelligence"];
    const actionValue = params.get("action") as DealAction | null;
    const categories = ["Item never arrived", "Item does not match the description", "Item arrived damaged", "Buyer will not confirm delivery", "Wrong amount or asset", "Something else"];
    const category = params.get("category") ?? undefined;
    return {
      name: "escrow", id: parts[1], role, contractEscrowId, metadata,
      action: actionValue && actions.includes(actionValue) ? actionValue : undefined,
      disputeReason: (params.get("reason") ?? "").slice(0, 1000) || undefined,
      disputeCategory: category && categories.includes(category) ? category : undefined,
    };
  }
  const params = new URLSearchParams(queryPart ?? "");
  return { name: "landing", demo: params.get("demo") === "scenarios" ? "scenarios" : undefined };
}

function go(path: string) {
  window.location.hash = path;
}



function statusClass(status: Escrow["status"]): string {
  if (status === "claimed" || status === "claimable") return "status-pill green";
  if (status === "disputed" || status === "refunded") return "status-pill red";
  return "status-pill";
}

type Theme = "light" | "dark";

function ThemeToggle({ theme, onToggle }: { theme: Theme; onToggle: () => void }) {
  const next = theme === "light" ? "dark" : "light";
  return (
    <button
      type="button"
      className="theme-toggle"
      onClick={onToggle}
      aria-pressed={theme === "dark"}
      aria-label={`Switch to ${next} mode`}
      title={`Switch to ${next} mode`}
    >
      {theme === "light" ? (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
          <circle cx="12" cy="12" r="4.2" />
          <path d="M12 2.5v2.6M12 18.9v2.6M2.5 12h2.6M18.9 12h2.6M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M19.1 4.9l-1.8 1.8M6.7 17.3l-1.8 1.8" />
        </svg>
      )}
      <span className="theme-toggle-text">{next === "dark" ? "Switch to dark" : "Switch to light"}</span>
    </button>
  );
}

function Header({
  route,
  theme,
  onToggleTheme,
}: {
  route: Route;
  theme: Theme;
  onToggleTheme: () => void;
}) {
  const page = route.name === "page" ? route.page : route.name;
  const publicLinks: Array<[string, string, string]> = [
    ["#/how", "How it works", "how"],
    ["#/buyers", "For buyers", "buyers"],
    ["#/sellers", "For sellers", "sellers"],
    ["#/developers", "Developers", "developers"],
    ["#/security", "Security", "security"],
    ["#/assets", "Assets", "assets"],
  ];
  return (
    <header className="header">
      <div className="wrap header-inner">
        <a className="logo" href="#/" aria-label="Caparra home">
          <Logo />
          <span>
            <span className="logo-name">Caparra</span>
            <span className="logo-tag">Trust should be programmable</span>
          </span>
        </a>
        <nav className="header-nav" aria-label="Main">
          {publicLinks.map(([href, label, key]) => (
            <a key={key} href={href} aria-current={page === key ? "page" : undefined}>
              {label}
            </a>
          ))}
          <ThemeToggle theme={theme} onToggle={onToggleTheme} />
          <a href="#/create" className="btn btn-primary btn-small">
            Create a deal
          </a>
        </nav>
      </div>
    </header>
  );
}


/* App shell: grouped sidebar and command bar, after the reference
   dashboards. Public pages keep the marketing header. */

const SIDE_GROUPS: Array<{ label: string; links: Array<[string, string, string, string]> }> = [
  { label: "Deals", links: [
    ["#/overview", "Overview", "overview", "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"],
    ["#/create", "Create Deal", "create", "M12 5v14M5 12h14"],
    ["#/sales", "My Transactions", "sales", "M4 7h16M4 12h16M4 17h10"],
    ["#/received", "Received Deals", "received", "M12 3v12m0 0 4-4m-4 4-4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"],
  ]},
  { label: "Trust", links: [
    ["#/passport", "Deal Passport", "passport", "M6 3h9l4 4v14H6zM9 12h7M9 16h5"],
    ["#/reputation", "Reputation", "reputation", "M12 2l2.9 6.3 6.9.7-5.2 4.6 1.5 6.8L12 17l-6.1 3.4 1.5-6.8L2.2 9l6.9-.7z"],
    ["#/disputes", "Disputes", "disputes", "M12 3v18M7 21h10M5 7h14M5 7l-3 7a3 3 0 0 0 6 0zM19 7l-3 7a3 3 0 0 0 6 0z"],
  ]},
  { label: "Build", links: [
    ["#/dev", "Developer Hub", "dev", "m8 8-4 4 4 4m8-8 4 4-4 4"],
    ["#/proof", "Proof", "proof", "M7 3h7l5 5v13H7zM14 3v5h5M9.5 14.5l2 2 4-4"],
    ["#/telegram", "Telegram App", "telegram", "M21 4 3 11l6 2 2 6 3-4 5 4z"],
    ["#/verify", "Verify", "verify", "M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7zM9 12l2 2 4-4"],
    ["#/store-demo", "Demo Store", "store-demo", "M4 7h16l-1.5 9h-13zM8 7a4 4 0 0 1 8 0"],
    ["#/agents", "Agent Centre", "agents", "M12 4V2M8 8h8a3 3 0 0 1 3 3v5a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3v-5a3 3 0 0 1 3-3zM9.5 13h.01M14.5 13h.01M2 13v2M22 13v2"],
    ["#/settings", "Settings", "settings", "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7-3a7 7 0 0 0-.1-1.2l2-1.5-2-3.4-2.3 1a7 7 0 0 0-2-1.2L14.2 3h-4l-.4 2.7a7 7 0 0 0-2 1.2l-2.3-1-2 3.4 2 1.5A7 7 0 0 0 5.4 12c0 .4 0 .8.1 1.2l-2 1.5 2 3.4 2.3-1a7 7 0 0 0 2 1.2l.4 2.7h4l.4-2.7a7 7 0 0 0 2-1.2l2.3 1 2-3.4-2-1.5c.1-.4.1-.8.1-1.2Z"],
  ]},
];

const APP_PAGES = new Set(["overview","received","disputes","signal","dev","notifications","settings","milestones","agents","proof","verify","telegram","store-demo","reputation"]);

function isAppRoute(route: Route): boolean {
  return route.name === "create" || route.name === "sales" || route.name === "passport" ||
    route.name === "escrow" || (route.name === "page" && APP_PAGES.has(route.page));
}

function SideIcon({ d }: { d: string }) {
  return (
    <svg className="side-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

function Sidebar({ route }: { route: Route }) {
  const page = route.name === "page" ? route.page : route.name;
  return (
    <aside className="sidebar">
      <a className="sidebar-brand" href="#/" aria-label="Caparra home">
        <Logo />
        <span>
          <span className="logo-name">Caparra</span>
          <span className="logo-tag">Trust should be programmable</span>
        </span>
      </a>
      <nav aria-label="App">
        {SIDE_GROUPS.map((group) => (
          <div className="side-group" key={group.label}>
            <span className="side-group-label">{group.label}</span>
            {group.links.map(([href, label, key, d]) => (
              <a key={key} href={href} className={page === key ? "side-link active" : "side-link"} aria-current={page === key ? "page" : undefined}>
                <SideIcon d={d} />
                {label}
              </a>
            ))}
          </div>
        ))}
      </nav>
      <div className="sidebar-foot">
        <a href="#/create" className="btn btn-primary btn-block">Create a deal</a>
        <p>Testnet demo. No real money yet.</p>
      </div>
    </aside>
  );
}

function Topbar({ escrows, theme, onToggleTheme }: { escrows: Escrow[]; theme: Theme; onToggleTheme: () => void }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const q = query.trim().toLowerCase();
  const results = q
    ? escrows.filter((e) => [e.item, e.sellerName, e.settlementAsset, STATUS_LABEL[e.status]].join(" ").toLowerCase().includes(q)).slice(0, 6)
    : [];
  return (
    <div className="topbar">
      <a className="topbar-brand" href="#/" aria-label="Caparra home"><Logo size={30} /><span className="logo-name">Caparra</span></a>
      <div className="topbar-search">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        <input
          type="search"
          value={query}
          placeholder="Search deals, sellers, assets"
          aria-label="Search deals"
          onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onBlur={() => window.setTimeout(() => setOpen(false), 160)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && results[0]) { go(escrowPath(results[0], "seller")); setOpen(false); }
            if (e.key === "Escape") setOpen(false);
          }}
        />
        {open && q ? (
          <div className="search-results" role="listbox" aria-label="Search results">
            {results.length === 0 ? (
              <p className="search-empty">No deals on this device match that search.</p>
            ) : results.map((e) => (
              <a key={e.id} href={`#${escrowPath(e, "seller")}`} role="option" aria-selected="false">
                <strong>{e.item}</strong>
                <span>{e.sellerName} · {e.amount} {e.settlementAsset} · {STATUS_LABEL[e.status]}</span>
              </a>
            ))}
          </div>
        ) : null}
      </div>
      <div className="topbar-actions">
        <a href="#/notifications" className="topbar-icon" aria-label="Notifications">
          <SideIcon d="M6 16v-5a6 6 0 1 1 12 0v5l1.5 3h-15zM10 21a2.2 2.2 0 0 0 4 0" />
        </a>
        <ThemeToggle theme={theme} onToggle={onToggleTheme} />
        <a href="#/create" className="btn btn-primary btn-small topbar-create">Create a deal</a>
      </div>
    </div>
  );
}

function MobileNav({ route }: { route: Route }) {
  const page = route.name === "page" ? route.page : route.name;
  const links: Array<[string, string, string, string]> = [
    ["#/overview", "Overview", "overview", SIDE_GROUPS[0].links[0][3]],
    ["#/sales", "Deals", "sales", SIDE_GROUPS[0].links[2][3]],
    ["#/create", "Create", "create", SIDE_GROUPS[0].links[1][3]],
    ["#/passport", "Passport", "passport", SIDE_GROUPS[1].links[0][3]],
    ["#/settings", "Settings", "settings", SIDE_GROUPS[2].links.find((l) => l[2] === "settings")![3]],
  ];
  return (
    <nav className="mobile-nav" aria-label="App">
      {links.map(([href, label, key, d]) => (
        <a key={key} href={href} className={page === key ? "active" : ""} aria-current={page === key ? "page" : undefined}>
          <SideIcon d={d} />
          <span>{label}</span>
        </a>
      ))}
    </nav>
  );
}

function SiteFooter() {
  return (
    <footer className="footer">
      <div className="wrap footer-grid">
        <div>
          <div className="footer-brand">
            <Logo size={34} /> Caparra
          </div>
          <p>
            Programmable trust infrastructure for online commerce, powered by Stellar. Testnet demo, no real money yet.
          </p>
          <p>Escrow, Proof of Commerce, dispute resolution, AI intelligence, reputation and Connect, in one core.</p>
          <p>© {new Date().getFullYear()} Caparra. All rights reserved.</p>
        </div>
        <nav aria-label="Product">
          <h2>Product</h2>
          <a href="#/how">How it works</a>
          <a href="#/buyers">For buyers</a>
          <a href="#/sellers">For sellers</a>
          <a href="#/assets">Supported assets</a>
          <a href="#/faq">FAQ</a>
        </nav>
        <nav aria-label="Trust">
          <h2>Trust</h2>
          <a href="#/security">Security</a>
          <a href="#/developers">Developers</a>
          <a href="#/proof">Proof</a>
          <a href="#/contact">Contact</a>
        </nav>
        <nav aria-label="Legal">
          <h2>Legal</h2>
          <a href="#/privacy">Privacy Policy</a>
          <a href="#/terms">Terms of Service</a>
          <a href="#/notices">Third party notices</a>
        </nav>
        <nav aria-label="App">
          <h2>App</h2>
          <a href="#/overview">Overview</a>
          <a href="#/create">Create</a>
          <a href="#/sales">My Transactions</a>
          <a href="#/passport">Deal Passport</a>
          <a href="#/disputes">Disputes</a>
          <a href="#/proof">Proof</a>
          <a href="#/store-demo">Demo Store</a>
        </nav>
      </div>
    </footer>
  );
}

function pendingSteps(escrow: Escrow): string[] {
  switch (escrow.status) {
    case "created":
      return ["Buyer funds the escrow", "Seller ships the item", "Buyer confirms delivery", "Seller claims the money"];
    case "funded":
      return ["Seller ships the item", "Buyer confirms delivery", "Seller claims the money"];
    case "shipped":
      return ["Buyer confirms delivery", "Seller claims the money"];
    case "claimable":
      return ["Seller claims the money"];
    case "disputed":
      return ["Arbiter reviews and decides"];
    default:
      return [];
  }
}

function Timeline({ escrow }: { escrow: Escrow }) {
  return (
    <div className="card">
      <h2 className="timeline-title">Sale timeline</h2>
      <ol className="timeline">
        {escrow.events.map((event) => (
          <li key={event.id}>
            <span className="dot" aria-hidden="true" />
            <div className="label">{event.label}</div>
            <p className="detail">{event.detail}</p>
            <div className="when"><time dateTime={new Date(event.at).toISOString()}>{new Date(event.at).toLocaleString()}</time></div>
            {event.txHash ? (
              <div className="tx-line">
                Testnet transaction{" "}
                <a href={`${config.explorerTxBase}${event.txHash}`} target="_blank" rel="noreferrer">
                  {event.txHash.slice(0, 12)}…{event.txHash.slice(-8)}
                </a>{" "}
                on the Stellar explorer
              </div>
            ) : null}
            {event.simulatedRef ? (
              <div className="tx-line sim-ref">Simulated reference {event.simulatedRef.slice(0, 18)}… This is not a real transaction.</div>
            ) : null}
          </li>
        ))}
        {pendingSteps(escrow).map((step, index) => (
          <li key={step}>
            <span className={index === 0 ? "dot current" : "dot pending"} aria-hidden="true" />
            <div className="label pending">{step}</div>
            <p className="detail">{index === 0 ? "Next step." : "Still to come."}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}

function WalletPanel({
  escrow,
  action,
  buyerName,
  update,
}: {
  escrow: Escrow;
  action: "fund" | "confirm";
  buyerName: string;
  update: (next: Escrow) => void;
}) {
  const [open, setOpen] = useState(false);
  const [address, setAddress] = useState(escrow.chain.buyerAddress ?? "");
  const [xdr, setXdr] = useState("");
  const [signed, setSigned] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  async function prepare() {
    track("checkout_started", escrow.mode, escrow.settlementAsset);
    setBusy("prepare");
    setError("");
    try {
      setXdr(await prepareWalletTx(escrow, action, address.trim()));
    } catch (err) {
      setError(err instanceof Error ? err.message : "The transaction could not be prepared. Check the address and that the account exists on testnet.");
    } finally {
      setBusy("");
    }
  }

  const [sep7Qr, setSep7Qr] = useState("");
  const sep7 = useMemo(() => {
    if (!xdr) return "";
    try {
      return sep7TxUri(xdr, {
        msg: action === "fund"
          ? `Caparra: fund escrow for ${escrow.item}, ${escrow.amount} XLM held by the contract until delivery.`
          : `Caparra: confirm delivery of ${escrow.item} and release the escrow to the seller.`,
      });
    } catch {
      return "";
    }
  }, [xdr, action, escrow.item, escrow.amount]);
  useEffect(() => {
    if (!sep7) { setSep7Qr(""); return; }
    let alive = true;
    import("qrcode")
      .then((mod) => mod.default.toDataURL(sep7, { width: 480, margin: 1, errorCorrectionLevel: "L" }))
      .then((url) => { if (alive) setSep7Qr(url); })
      .catch(() => { if (alive) setSep7Qr(""); });
    return () => { alive = false; };
  }, [sep7]);

  async function useFreighterAddress() {
    setBusy("address");
    setError("");
    try {
      setAddress(await freighterAddress());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Freighter did not share an address.");
    } finally {
      setBusy("");
    }
  }

  async function signWithFreighter() {
    setBusy("sign");
    setError("");
    try {
      setSigned(await freighterSign(xdr, address.trim()));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Freighter signing did not complete.");
    } finally {
      setBusy("");
    }
  }

  async function submit() {
    setBusy("submit");
    setError("");
    try {
      update(await submitWalletTx(escrow, action, signed.trim(), address.trim(), buyerName));
      track(action === "fund" ? "funded" : "confirmed", escrow.mode, escrow.settlementAsset);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The signed transaction did not go through. Prepare a fresh one and sign again.");
    } finally {
      setBusy("");
    }
  }

  if (!open) {
    return (
      <button type="button" className="btn btn-ghost btn-block wallet-open" onClick={() => setOpen(true)} aria-expanded={false}>
        {action === "fund" ? "Or fund from your own testnet wallet" : "Confirm from your own wallet"}
      </button>
    );
  }
  return (
    <div className="panel-divider">
      <h3 className="panel-title">{action === "fund" ? "Fund from your own wallet" : "Confirm from your own wallet"}</h3>
      <p className="role-intro">
        Paste your Stellar testnet address. We prepare the exact contract transaction, you sign it in
        Freighter or any Stellar wallet, then paste the signed transaction back. Your keys never touch
        this page. {action === "fund" ? `You need at least ${escrow.amount} XLM on testnet.` : ""}
      </p>
      {error ? <div className="error-box" role="alert">{error}</div> : null}
      <div className="field">
        <label htmlFor={`walletAddress-${action}`}>Your testnet address</label>
        <input id={`walletAddress-${action}`} value={address} onChange={(e) => setAddress(e.target.value)} placeholder="G..." autoComplete="off" spellCheck={false} />
      </div>
      <button type="button" className="btn btn-ghost btn-block" disabled={busy !== ""} onClick={useFreighterAddress}>
        {busy === "address" ? <span className="spinner" aria-hidden="true" /> : null}
        Use my Freighter address
      </button>
      <button type="button" className="btn btn-ghost btn-block" disabled={busy !== "" || address.trim().length < 10} onClick={prepare}>
        {busy === "prepare" ? <span className="spinner" aria-hidden="true" /> : null}
        {busy === "prepare" ? "Preparing the transaction" : "Prepare the transaction to sign"}
      </button>
      {xdr ? (
        <>
          <div className="field field-spaced">
            <label htmlFor={`walletXdr-${action}`}>Transaction to sign</label>
            <textarea id={`walletXdr-${action}`} value={xdr} readOnly rows={4} />
          </div>
          <div className="action-stack">
            <button type="button" className="btn btn-ghost btn-block" onClick={async () => { try { await navigator.clipboard.writeText(xdr); setCopied(true); } catch { setCopied(false); } }}>
              {copied ? "Copied" : "Copy transaction"}
            </button>
            <button type="button" className="btn btn-ghost btn-block" disabled={busy !== ""} onClick={signWithFreighter}>
              {busy === "sign" ? <span className="spinner" aria-hidden="true" /> : null}
              Sign with Freighter
            </button>
          </div>
          {sep7 ? (
            <div className="sep7-box">
              <h4 className="panel-title">Or sign on your phone</h4>
              <p className="role-intro">
                Scan with a Stellar wallet that supports SEP-7, or open the link on this device. Your
                wallet shows the exact transaction, signs it and submits it. This page updates from
                the chain on its own, so there is nothing to paste back.
              </p>
              <div className="sep7-row">
                {sep7Qr ? <img className="sep7-qr" src={sep7Qr} width={240} height={240} alt="QR code of the SEP-7 transaction link for a mobile Stellar wallet" /> : null}
                <a className="btn btn-ghost" href={sep7}>Open in wallet app</a>
              </div>
            </div>
          ) : null}
          <div className="field field-spaced">
            <label htmlFor={`walletSigned-${action}`}>Signed transaction</label>
            <textarea id={`walletSigned-${action}`} value={signed} onChange={(e) => setSigned(e.target.value)} rows={4} placeholder="Paste the signed transaction from your wallet" />
          </div>
          <button type="button" className="btn btn-primary btn-block" disabled={busy !== "" || signed.trim().length < 20} onClick={submit}>
            {busy === "submit" ? <span className="spinner" aria-hidden="true" /> : null}
            {busy === "submit" ? "Submitting" : action === "fund" ? "Submit and fund the escrow" : "Submit and release the money"}
          </button>
        </>
      ) : null}
    </div>
  );
}

const PROGRESS_STEPS = ["Fund", "Ship", "Confirm", "Claim"] as const;

function progressIndex(status: Escrow["status"]): number {
  switch (status) {
    case "created": return 0;
    case "funded": return 1;
    case "shipped": return 2;
    case "claimable": return 3;
    case "claimed": return 4;
    default: return -1;
  }
}

function SaleProgress({ escrow }: { escrow: Escrow }) {
  const current = progressIndex(escrow.status);
  if (current < 0) return null;
  const note =
    escrow.status === "claimed"
      ? "Sale complete. The seller has been paid."
      : `Step ${current + 1} of 4. ${STATUS_LABEL[escrow.status]}.`;
  return (
    <div>
      <ol className="progress" aria-label={`Sale progress. ${note}`}>
        {PROGRESS_STEPS.map((step, index) => (
          <li key={step} className={index < current ? "done" : index === current ? "current" : ""} aria-current={index === current ? "step" : undefined}>
            <span className="progress-dot" aria-hidden="true">{index < current ? "✓" : index + 1}</span>
            {step}
          </li>
        ))}
      </ol>
      <p className="progress-note">{note}</p>
    </div>
  );
}

function EscrowPage({ escrow, role, update, allDeals, action, disputeReason: initialDisputeReason, disputeCategory: initialDisputeCategory }: { escrow: Escrow; role: Role; update: (next: Escrow) => void; allDeals: Escrow[]; action?: DealAction; disputeReason?: string; disputeCategory?: string }) {
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [payAsset, setPayAsset] = useState(escrow.mode === "testnet" ? "XLM" : escrow.settlementAsset);
  const [buyerName, setBuyerName] = useState("");
  const [showDispute, setShowDispute] = useState(action === "dispute");
  const [disputeReason, setDisputeReason] = useState(initialDisputeReason ?? "");
  const [disputeCategory, setDisputeCategory] = useState(initialDisputeCategory ?? "Item never arrived");
  const [imageFailed, setImageFailed] = useState(false);
  const [claimConfirmed, setClaimConfirmed] = useState(false);
  const [claimCodeInput, setClaimCodeInput] = useState("");
  const [newClaimCode, setNewClaimCode] = useState("");

  const payAmount = useMemo(
    () =>
      escrow.mode === "testnet"
        ? payAsset === "DEMO"
          ? escrow.amount * 2
          : escrow.amount
        : quotePayAmount(escrow.amount, escrow.settlementAsset, payAsset),
    [escrow.amount, escrow.mode, escrow.settlementAsset, payAsset],
  );

  async function run(label: string, action: () => Promise<Escrow>) {
    setBusy(label);
    setError("");
    if (label === "fund") track("checkout_started", escrow.mode, escrow.settlementAsset);
    try {
      const next = await action();
      update(next);
      if (label === "fund") track("funded", escrow.mode, escrow.settlementAsset);
      if (label === "confirm") track("confirmed", escrow.mode, escrow.settlementAsset);
      if (label === "dispute") track("dispute_raised", escrow.mode, escrow.settlementAsset);
      if (label === "release") {
        track("dispute_resolved", escrow.mode, escrow.settlementAsset);
        track("released", escrow.mode, escrow.settlementAsset);
      }
      if (label === "refund") {
        track("dispute_resolved", escrow.mode, escrow.settlementAsset);
        track("refunded", escrow.mode, escrow.settlementAsset);
      }
      if (label === "claim") track("released", escrow.mode, escrow.settlementAsset);
      setShowDispute(false);
      setDisputeReason("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "That step did not go through. Check your connection and try again.");
    } finally {
      setBusy("");
    }
  }


  const openedRef = useRef("");
  useEffect(() => {
    if (openedRef.current === escrow.id) return;
    openedRef.current = escrow.id;
    track("link_opened", escrow.mode, escrow.settlementAsset);
  }, [escrow.id, escrow.mode, escrow.settlementAsset]);

  useEffect(() => {
    if (!action) return;
    const target = document.querySelector(`[data-deal-action="${action}"]`);
    target?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [action, escrow.status]);

  const initial = escrow.sellerName.trim().charAt(0).toUpperCase() || "C";

  const heldLabel: Record<Escrow["status"], string> = {
    created: "Waiting to fund",
    funded: "Held safely",
    shipped: "Held safely",
    claimable: "Ready to claim",
    claimed: "Paid out",
    disputed: "Locked in dispute",
    resolved: "Decided",
    refunded: "Refunded",
    cancelled: "Cancelled",
  };
  const heldNote: Record<Escrow["status"], string> = {
    created: "No money is held yet. Funding this link locks the amount in the contract, where neither side can move it alone.",
    funded: "The contract holds this money now. It releases only when delivery is confirmed, or when the arbiter decides a dispute.",
    shipped: "The contract still holds this money while the parcel travels. Delivery confirmation is what releases it.",
    claimable: "Delivery is confirmed and the contract has released the money for the seller to claim.",
    claimed: "This sale is settled. The seller claimed the payout and the timeline carries the proof.",
    disputed: "A dispute froze this money in the contract. Only the arbiter decision can move it now.",
    resolved: "The arbiter decided and the contract paid out exactly as ruled.",
    refunded: "The held money went back to the buyer in full.",
    cancelled: "This link was cancelled before funding. No money ever moved.",
  };
  const latestTx = [...escrow.events].reverse().find((event) => event.txHash);
  const latestSim = [...escrow.events].reverse().find((event) => event.simulatedRef);

  // Testnet sales read their status back from the contract, so a link
  // opened after action on another device shows the chain state, not a
  // stale local copy. Local claimed stays claimed once the seller secured
  // the wallet here.
  // The poll reads the latest escrow through a ref, so an interval tick
  // never writes back a stale copy over evidence or events added since.
  const latestRef = useRef(escrow);
  latestRef.current = escrow;
  useEffect(() => {
    if (escrow.mode !== "testnet") return;
    let live = true;
    const check = () => {
      const current = latestRef.current;
      syncEscrowStatus(current)
        .then((chainStatus) => {
          const now = latestRef.current;
          if (!live || !chainStatus || chainStatus === now.status) return;
          if (now.status === "claimed" && chainStatus === "claimable") return;
          update({ ...now, status: chainStatus });
        })
        .catch(() => {
          // A failed read keeps the local state. The next tick tries again.
        });
    };
    check();
    // A seller watching the page sees the funding land without reloading.
    const timer = window.setInterval(check, 15000);
    return () => {
      live = false;
      window.clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [escrow.id, escrow.mode, escrow.status, role]);

  return (
    <main className="page" id="main" tabIndex={-1}>
      <div className="narrow">
        <div className="escrow-head">
          <span className={statusClass(escrow.status)}>{STATUS_LABEL[escrow.status]}</span>
          <span className={escrow.mode === "testnet" ? "mode-badge testnet" : "mode-badge"}>
            {escrow.mode === "testnet" ? "Stellar testnet" : "Simulation"}
          </span>
        </div>
        <h1>{escrow.item}</h1>
        {escrow.description ? <p className="page-sub escrow-desc">{escrow.description}</p> : null}
        {escrow.imageUrl && !imageFailed ? (
          <img className="escrow-photo" src={escrow.imageUrl} alt={escrow.item} loading="lazy" referrerPolicy="no-referrer" onError={() => setImageFailed(true)} />
        ) : null}
        <SaleProgress escrow={escrow} />
        {escrow.remote && escrow.metadataVerified === false ? (
          <div className="error-box" role="alert">
            Warning: the listing words in this link do not match the original listing. The amount and
            parties below come from the contract and are safe to trust. The item words may have been tampered
            with, so check with the seller before funding.
          </div>
        ) : null}
        {escrow.remote && escrow.metadataVerified ? (
          <div className="success-box">
            Listing verified: the words in this link match the original listing. Amount,
            parties and state are read from the contract itself.
          </div>
        ) : null}

        {escrow.mode === "simulation" ? (
          <div className="notice-box">
            Practice deal. The money here is pretend and clearly labelled.
          </div>
        ) : (
          <div className="success-box">
            Live demo deal. Caparra holds the money safely, every step is recorded with proof you can check,
            and anyone with this link can fund it. Demo funds have no real value.
          </div>
        )}
        {error ? <div className="error-box" role="alert">{error}</div> : null}
        {action ? (
          <div className="notice-box" role="status">
            <strong>Opened from Telegram for {action}.</strong> Review the live deal first. Nothing signs or moves until you press the step yourself. Freighter and SEP 7 stay available where wallet signing applies.
            {action === "cancel" ? " Cancel is not a live web step yet, so this page shows the deal state only." : ""}
          </div>
        ) : null}

        <div className="card">
          <div className="held-row">
            <div className="held-badge">
              <span className="held-label">{heldLabel[escrow.status]}</span>
              <span className="held-amount">{escrow.amount} {escrow.settlementAsset}</span>
            </div>
            <p className="held-note"><strong>{STATUS_LABEL[escrow.status]}.</strong> {heldNote[escrow.status]}</p>
          </div>
          <div className="seller-line">
            <span className="avatar" aria-hidden="true">{initial}</span>
            <div>
              <strong className="seller-name">{escrow.sellerName}</strong>
              <p className="seller-meta">
                Seller{escrow.sellerCity ? ` in ${escrow.sellerCity}` : ""}
                {escrow.sellerContact ? ` · ${escrow.sellerContact}` : ""}
              </p>
            </div>
          </div>
          <div className="breakdown">
            <div className="row"><span>Item price</span><span>{escrow.amount} {escrow.settlementAsset}</span></div>
            {escrow.mode === "testnet" ? (
              <>
                <div className="row"><span>Escrow protection fee, 1 percent</span><span>{Math.round((escrow.amount - sellerNet(escrow.amount)) * 10000) / 10000} {escrow.settlementAsset}</span></div>
                <div className="row"><span>Seller receives on delivery</span><span>{sellerNet(escrow.amount)} {escrow.settlementAsset}</span></div>
              </>
            ) : (
              <>
                <div className="row"><span>Escrow protection</span><span>Included</span></div>
                <div className="row"><span>Seller receives on delivery</span><span>{escrow.amount} {escrow.settlementAsset}</span></div>
              </>
            )}
            {escrow.paidWith ? (
              <div className="row"><span>Buyer paid</span><span>{escrow.paidAmount} {escrow.paidWith}</span></div>
            ) : null}
            <div className="row total"><span>Protected by Caparra</span><span>{escrow.amount} {escrow.settlementAsset}</span></div>
          </div>
          <div className="proof-line">
            {latestTx?.txHash ? (
              <>
                <span className="proof-label">Proof hash</span> ·{" "}
                <a href={`${config.explorerTxBase}${latestTx.txHash}`} target="_blank" rel="noreferrer">
                  {latestTx.txHash.slice(0, 12)}…{latestTx.txHash.slice(-8)}
                </a>{" "}
                · Check it on the explorer in a minute
              </>
            ) : latestSim?.simulatedRef ? (
              <>
                <span className="proof-label">Simulated reference</span> · {latestSim.simulatedRef.slice(0, 18)}… · Not a real transaction
              </>
            ) : (
              <>
                <span className="proof-label">Proof hash</span> · It appears here after the first step, ready to check on the explorer
              </>
            )}
          </div>
        </div>

        <div className="role-tabs" role="group" aria-label="Choose whose view to open">
          {(["buyer", "seller", "arbiter"] as Role[]).map((r) => (
            <button key={r} type="button" aria-pressed={role === r} className={role === r ? "active" : ""} onClick={() => go(escrowPath(escrow, r))}>
              {r === "buyer" ? "Buyer view" : r === "seller" ? "Seller view" : "Arbiter view"}
            </button>
          ))}
        </div>

        <div className="card">
          {role === "buyer" ? (
            <>
              <h2>Buyer view</h2>
              {escrow.status === "created" ? (
                <>
                  <p className="role-intro">
                    Your money is held safely by Caparra, not sent straight to {escrow.sellerName}. No buyer was named when
                    this link was made: funding it makes you the buyer. The seller ships once the money shows as held, and it only
                    releases when you confirm the item arrived. If it never arrives, you can open a dispute.
                  </p>
                  <div className="field">
                    <label htmlFor="buyerName">Your name</label>
                    <input id="buyerName" value={buyerName} onChange={(e) => setBuyerName(e.target.value)} placeholder="Your name" autoComplete="name" />
                  </div>
                  <span className="field-label" id="payWithLabel">Pay with</span>
                  <div className={escrow.mode === "testnet" ? "asset-picker two" : "asset-picker"} role="radiogroup" aria-labelledby="payWithLabel">
                    {(escrow.mode === "testnet" ? ["XLM", "DEMO"] : ["USDC", "XLM", "EURC"]).map((asset) => {
                      const quoted =
                        escrow.mode === "testnet"
                          ? asset === "DEMO"
                            ? escrow.amount * 2
                            : escrow.amount
                          : quotePayAmount(escrow.amount, escrow.settlementAsset, asset);
                      return (
                        <button key={asset} type="button" role="radio" aria-checked={payAsset === asset} aria-label={`Pay with ${asset}, ${quoted} ${asset}`} className={payAsset === asset ? "asset-option selected" : "asset-option"} onClick={() => setPayAsset(asset)}>
                          <strong>{asset}</strong>
                          <span>{quoted} {asset}</span>
                        </button>
                      );
                    })}
                  </div>
                  <p className="role-intro">
                    {escrow.mode === "testnet"
                      ? payAsset === "DEMO"
                        ? `You pay ${payAmount} DEMO, a demo currency. It converts into exactly ${escrow.amount} XLM, then the deal is funded.`
                        : "Pay in XLM, or pay with DEMO to watch another currency convert into the exact amount."
                      : payAsset === escrow.settlementAsset
                        ? `You pay ${payAmount} ${payAsset} and the seller receives the same on delivery. Quotes in practice mode are illustrative.`
                        : `You pay ${payAmount} ${payAsset}. It converts on the way in, so the seller still receives ${escrow.amount} ${escrow.settlementAsset}. Quotes in practice mode are illustrative.`}
                  </p>
                  <div className="notice-box">
                    <strong>Before you fund.</strong>{" "}
                    {escrow.terms?.disputePolicy ??
                      "A named arbiter reviews both sides and decides inside 30 days. If the arbiter stays silent, the contract splits the held money half and half."}{" "}
                    The arbiter can only split this held amount between you and the seller. Software
                    never decides a dispute.
                  </div>
                  <button data-deal-action="fund" type="button" className="btn btn-primary btn-block" disabled={busy !== ""} onClick={() => run("fund", () => fundEscrow(escrow, payAsset, payAmount, buyerName.trim()))}>
                    {busy === "fund" ? <span className="spinner" aria-hidden="true" /> : null}
                    {busy === "fund" ? "Funding the escrow" : `Fund the escrow with ${payAmount} ${payAsset}`}
                  </button>
                  {escrow.mode === "testnet" ? (
                    <WalletPanel escrow={escrow} action="fund" buyerName={buyerName.trim()} update={update} />
                  ) : null}
                </>
              ) : null}
              {escrow.status === "funded" ? (
                <div className="waiting">
                  <div className="big" aria-hidden="true">✓</div>
                  <p><strong>Your money is held safely.</strong></p>
                  <p>{escrow.sellerName} can see it and will ship. Nothing releases until you confirm delivery.</p>
                </div>
              ) : null}
              {escrow.status === "shipped" ? (
                <>
                  <p className="role-intro">
                    {escrow.sellerName} marked your item shipped. When the parcel is in your hands and it is what you
                    ordered, confirm delivery and the seller's money becomes claimable.
                  </p>
                  {escrow.mode !== "testnet" || escrow.chain.buyerSecret ? (
                    <button data-deal-action="confirm" type="button" className="btn btn-primary btn-block" disabled={busy !== ""} onClick={() => run("confirm", () => confirmEscrow(escrow))}>
                      {busy === "confirm" ? <span className="spinner" aria-hidden="true" /> : null}
                      {busy === "confirm" ? "Confirming delivery" : "I received it. Release the money"}
                    </button>
                  ) : null}
                  {escrow.mode === "testnet" && !escrow.chain.buyerSecret ? (
                    <WalletPanel escrow={escrow} action="confirm" buyerName="" update={update} />
                  ) : null}
                </>
              ) : null}
              {escrow.status === "claimable" ? (
                <div className="waiting">
                  <div className="big" aria-hidden="true">✓</div>
                  <p><strong>Delivery confirmed.</strong></p>
                  <p>The money is ready for {escrow.sellerName} to claim from the seller view.</p>
                </div>
              ) : null}
              {escrow.status === "claimed" ? (
                <div className="waiting">
                  <div className="big" aria-hidden="true">✓</div>
                  <p><strong>Sale complete.</strong></p>
                  <p>{escrow.sellerName} claimed the payout. Enjoy your purchase.</p>
                </div>
              ) : null}
              {escrow.status === "disputed" ? (
                <div className="waiting">
                  <p><strong>Your dispute is with the arbiter.</strong></p>
                  <p>The money stays locked while the evidence is reviewed. Open the arbiter view to see the decision step.</p>
                </div>
              ) : null}
              {escrow.status === "refunded" ? (
                <div className="waiting">
                  <div className="big" aria-hidden="true">✓</div>
                  <p><strong>You were refunded.</strong></p>
                  <p>The arbiter sent {escrow.amount} {escrow.settlementAsset} back to you.</p>
                </div>
              ) : null}
            </>
          ) : null}

          {role === "seller" ? (
            <>
              <h2>Seller view</h2>
              {escrow.status === "created" ? (
                <>
                  <p className="role-intro">
                    Share the buyer link in your chat. Anyone who opens it can fund the sale, on any device. Ship only
                    after this page shows the money held. That is the whole point of Caparra.
                  </p>
                  <SharePanel link={saleLink(escrow, "buyer")} escrow={escrow} />
                  <div className="waiting"><p>Waiting for a buyer to fund the escrow. The link works on any device.</p></div>
                </>
              ) : null}
              {escrow.status === "funded" ? (
                <>
                  <p className="role-intro">
                    The buyer funded the escrow. {escrow.amount} {escrow.settlementAsset} is set aside for you and
                    releases when the buyer confirms delivery. Ship now, then mark it here so the buyer knows it is coming.
                  </p>
                  <button data-deal-action="ship" type="button" className="btn btn-primary btn-block" disabled={busy !== ""} onClick={() => run("ship", () => shipEscrow(escrow))}>
                    {busy === "ship" ? <span className="spinner" aria-hidden="true" /> : null}
                    {busy === "ship" ? "Marking as shipped" : "I have shipped the item"}
                  </button>
                </>
              ) : null}
              {escrow.status === "shipped" ? (
                <div className="waiting">
                  <p><strong>Shipped.</strong></p>
                  <p>Your money releases as soon as the buyer confirms the parcel arrived.</p>
                </div>
              ) : null}
              {escrow.status === "claimable" ? (
                <>
                  <p className="role-intro">
                    Delivery is confirmed and the contract has released your money. You never needed a wallet to make
                    this sale. Claiming secures the wallet the link created for you.
                  </p>
                  <div className="field">
                    <label>
                      <input type="checkbox" checked={claimConfirmed} onChange={(e) => setClaimConfirmed(e.target.checked)} />{" "}
                      I am the seller and the payout wallet from this link is mine.
                    </label>
                  </div>
                  {escrow.chain.claimCodeHash && !escrow.chain.claimCodeUsedAt ? (
                    <div className="field">
                      <label htmlFor="claimCode">Claim code</label>
                      <input id="claimCode" type="password" autoComplete="one-time-code" value={claimCodeInput} onChange={(e) => setClaimCodeInput(e.target.value)} placeholder="The code you set for this sale" />
                    </div>
                  ) : null}
                  <p className="role-intro">{claimCodeStatus(escrow.chain)}</p>
                  <button data-deal-action="claim" type="button" className="btn btn-gold btn-block" disabled={busy !== ""} onClick={() => run("claim", async () => {
                    const check = await checkClaim(escrow.chain, escrow.id, { confirmed: claimConfirmed, code: claimCodeInput });
                    if (!check.ok) throw new Error(check.reason);
                    const claimed = await claimEscrow(escrow);
                    return check.consumeCode
                      ? { ...claimed, chain: { ...claimed.chain, claimCodeUsedAt: Date.now() } }
                      : claimed;
                  })}>
                    {busy === "claim" ? <span className="spinner" aria-hidden="true" /> : null}
                    {busy === "claim" ? "Securing your wallet" : `Claim ${escrow.mode === "testnet" ? sellerNet(escrow.amount) : escrow.amount} ${escrow.settlementAsset}`}
                  </button>
                  <p className="role-intro role-intro-spaced">
                    {escrow.mode === "testnet"
                      ? "On testnet the payout already landed in that wallet when the buyer confirmed. The claim step reads the balance back from Horizon so you can see it."
                      : "In simulation the wallet and the payment are pretend and labelled as simulated."}
                  </p>
                </>
              ) : null}
              {escrow.status === "claimed" ? (
                <>
                  <div className="waiting">
                    <div className="big" aria-hidden="true">✓</div>
                    <p><strong>You have been paid.</strong></p>
                    <p>{escrow.mode === "testnet" ? sellerNet(escrow.amount) : escrow.amount} {escrow.settlementAsset} landed in the wallet created from your claim link.</p>
                  </div>
                  {escrow.chain.sellerAddress ? (
                    <div className="address-box">
                      <span className="k">Your new wallet address</span>
                      {escrow.mode === "testnet" ? (
                        <a href={`${config.explorerAccountBase}${escrow.chain.sellerAddress}`} target="_blank" rel="noreferrer">{escrow.chain.sellerAddress}</a>
                      ) : (
                        <span>{escrow.chain.sellerAddress} (simulated)</span>
                      )}
                    </div>
                  ) : null}
                </>
              ) : null}
              {escrow.status === "disputed" ? (
                <div className="waiting">
                  <p><strong>A dispute is open.</strong></p>
                  <p>The money stays locked while the arbiter reviews. Keep your delivery evidence ready.</p>
                </div>
              ) : null}
              {escrow.status === "refunded" ? (
                <div className="waiting">
                  <p><strong>This sale was refunded.</strong></p>
                  <p>The arbiter sent the held money back to the buyer.</p>
                </div>
              ) : null}
            </>
          ) : null}

          {role === "seller" && ["created", "funded", "shipped", "claimable"].includes(escrow.status) && !escrow.chain.claimCodeHash ? (
            <div className="panel-divider">
              <h3>Protect this claim</h3>
              <p className="role-intro">
                Set a one-time claim code. Only its hash is stored, it expires in 30 days, and it is
                asked for once at claim. It guards a shared device. It does not protect compromised
                browser storage, where the demo seller key lives on testnet.
              </p>
              <div className="field">
                <label htmlFor="newClaimCode">New claim code, at least 6 characters</label>
                <input id="newClaimCode" type="password" autoComplete="new-password" value={newClaimCode} onChange={(e) => setNewClaimCode(e.target.value)} placeholder="Keep it somewhere only you can reach" />
              </div>
              <button type="button" className="btn btn-ghost btn-block" disabled={busy !== ""} onClick={() => run("claim-code", async () => {
                const guard = await setClaimCode(escrow.id, newClaimCode);
                setNewClaimCode("");
                return { ...escrow, chain: { ...escrow.chain, ...guard } };
              })}>
                Set claim code
              </button>
            </div>
          ) : null}

          {role === "arbiter" ? (
            <>
              <h2>Arbiter view</h2>
              {escrow.status === "disputed" ? (
                <>
                  <p className="role-intro">
                    A dispute was opened by the {escrow.disputeBy ?? "buyer"}. The held money cannot move until you
                    decide, within 30 days. If the arbiter stays silent past that, the contract splits the money
                    half and half automatically, so a dispute can never freeze funds forever. In this demo the
                    arbiter key was generated on the seller device, so the demo proves the contract bounds, not
                    arbiter independence. In production the arbiter is a named, accountable person or panel
                    signing from their own device, and that trust is stated openly.
                  </p>
                  <div className="notice-box">
                    <strong>Reason given:</strong> {escrow.disputeReason || "No reason was recorded."}
                  </div>
                  <div className="breakdown breakdown-flat">
                    <div className="row"><span>Item</span><span>{escrow.item}</span></div>
                    <div className="row"><span>Seller</span><span>{escrow.sellerName}{escrow.sellerCity ? `, ${escrow.sellerCity}` : ""}</span></div>
                    <div className="row"><span>Held amount</span><span>{escrow.amount} {escrow.settlementAsset}</span></div>
                  </div>
                  <div className="action-stack">
                    <button data-deal-action="resolve" type="button" className="btn btn-primary btn-block" disabled={busy !== ""} onClick={() => run("release", () => resolveEscrow(escrow, "release"))}>
                      {busy === "release" ? <span className="spinner" aria-hidden="true" /> : null}
                      {busy === "release" ? "Releasing to the seller" : "Release to the seller"}
                    </button>
                    <button data-deal-action="refund" type="button" className="btn btn-danger btn-block" disabled={busy !== ""} onClick={() => run("refund", () => resolveEscrow(escrow, "refund"))}>
                      {busy === "refund" ? <span className="spinner" aria-hidden="true" /> : null}
                      {busy === "refund" ? "Refunding the buyer" : "Refund the buyer"}
                    </button>
                  </div>
                </>
              ) : escrow.status === "resolved" || escrow.status === "refunded" ? (
                <div className="waiting">
                  <p><strong>This dispute is decided.</strong></p>
                  <p>
                    {escrow.status === "refunded"
                      ? `The held ${escrow.amount} ${escrow.settlementAsset} went back to the buyer.`
                      : "The contract paid out exactly as ruled. The timeline and the explorer carry the proof."}
                  </p>
                </div>
              ) : (
                <div className="waiting">
                  <p><strong>No dispute on this sale.</strong></p>
                  <p>
                    The arbiter only steps in when the buyer or seller opens a dispute after funding. Until then the
                    money follows the normal path: fund, ship, confirm, claim.
                  </p>
                </div>
              )}
            </>
          ) : null}

          {(escrow.status === "resolved" || escrow.status === "cancelled") && role !== "arbiter" ? (
            <div className="waiting">
              <p><strong>{escrow.status === "resolved" ? "The arbiter has decided." : "This sale was cancelled."}</strong></p>
              <p>{escrow.status === "resolved" ? "The contract paid out exactly as the arbiter ruled. The timeline and the explorer carry the proof." : "The link was cancelled before funding. No money moved."}</p>
            </div>
          ) : null}

          {(role === "buyer" || role === "seller") && (escrow.status === "funded" || escrow.status === "shipped") ? (
            <div className="panel-divider" data-deal-action="dispute">
              {!showDispute ? (
                <button type="button" className="btn btn-danger btn-block" onClick={() => setShowDispute(true)}>
                  Something is wrong. Open a dispute
                </button>
              ) : (
                <>
                  <div className="field">
                    <label htmlFor="disputeCategory">Dispute category</label>
                    <select id="disputeCategory" value={disputeCategory} onChange={(e) => setDisputeCategory(e.target.value)}>
                      <option>Item never arrived</option>
                      <option>Item does not match the description</option>
                      <option>Item arrived damaged</option>
                      <option>Buyer will not confirm delivery</option>
                      <option>Wrong amount or asset</option>
                      <option>Something else</option>
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="disputeReason">What happened?</label>
                    <textarea
                      id="disputeReason"
                      value={disputeReason}
                      onChange={(e) => setDisputeReason(e.target.value)}
                      placeholder={role === "buyer" ? "The parcel never arrived, or the item is not what was described." : "The buyer received the item but will not confirm delivery."}
                      aria-describedby="disputeHint"
                    />
                    <p className="hint" id="disputeHint">The arbiter reads this with the deal timeline and the evidence in Resolve. The money stays locked until a decision is made, and if the arbiter does not decide within 30 days the contract splits it half and half with no fee.</p>
                  </div>
                  <div className="action-stack">
                    <button
                      type="button"
                      className="btn btn-danger btn-block"
                      disabled={busy !== "" || disputeReason.trim().length < 8}
                      onClick={() => run("dispute", () => disputeEscrow(escrow, role, disputeReason.trim(), disputeCategory))}
                    >
                      {busy === "dispute" ? <span className="spinner" aria-hidden="true" /> : null}
                      {busy === "dispute" ? "Opening the dispute" : "Open the dispute"}
                    </button>
                    <button type="button" className="btn btn-ghost btn-block" onClick={() => setShowDispute(false)}>
                      Keep the sale going
                    </button>
                  </div>
                </>
              )}
            </div>
          ) : null}
        </div>

        {escrow.status === "disputed" || escrow.status === "resolved" || (escrow.evidence ?? []).length > 0 ? (
          <div data-deal-action="evidence"><ResolveCentre escrow={escrow} role={role} onUpdate={update} /></div>
        ) : null}
        {escrow.status !== "created" && escrow.status !== "cancelled" ? <div data-deal-action="intelligence"><IntelligencePanel escrow={escrow} /></div> : null}
        <SellerReputation escrow={escrow} all={allDeals} />
        <Observatory escrow={escrow} />
        <SignalPanel escrow={escrow} />
        <DealPassport escrow={escrow} verificationLink={passportLink(escrow)} />
        <Timeline escrow={escrow} />
      </div>
    </main>
  );
}

class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="page" id="main" tabIndex={-1}>
        <div className="narrow">
          <div className="card empty">
            <div className="empty-medallion" aria-hidden="true">C</div>
            <h2>This page hit a snag</h2>
            <p>Your deals are saved in this browser. Reload the page to pick up where you left off.</p>
            <div className="action-stack empty-actions">
              <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>Reload the page</button>
              <a className="btn btn-ghost" href="#/">Back to the home page</a>
            </div>
          </div>
        </div>
      </main>
    );
  }
}

export default function App() {
  const [route, setRoute] = useState<Route>(() => parseRoute());
  const [theme, setTheme] = useState<Theme>(() =>
    document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light",
  );

  const applyTheme = useCallback((next: Theme, persist: boolean) => {
    const root = document.documentElement;
    root.classList.add("theming");
    root.setAttribute("data-theme", next);
    root.style.colorScheme = next;
    root.style.backgroundColor = next === "dark" ? "#080a10" : "#faf6ee";
    document.getElementById("theme-color")?.setAttribute("content", next === "dark" ? "#080a10" : "#faf6ee");
    if (persist) {
      try {
        window.localStorage.setItem("caparra-theme", next);
      } catch {
        // Storage can be unavailable in some webviews. The toggle still works for this visit.
      }
    }
    setTheme(next);
    window.setTimeout(() => root.classList.remove("theming"), 380);
  }, []);

  const toggleTheme = useCallback(() => {
    applyTheme(theme === "light" ? "dark" : "light", true);
  }, [applyTheme, theme]);

  // Until the person picks a theme, follow the device preference live.
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = (event: MediaQueryListEvent) => {
      let saved: string | null = null;
      try {
        saved = window.localStorage.getItem("caparra-theme");
      } catch {
        saved = null;
      }
      if (saved !== "light" && saved !== "dark") applyTheme(event.matches ? "dark" : "light", false);
    };
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [applyTheme]);
  const [escrows, setEscrows] = useState<Escrow[]>(() => loadEscrows());
  const [judgeBusy, setJudgeBusy] = useState(false);
  const [judgeError, setJudgeError] = useState("");
  const [remoteState, setRemoteState] = useState<{ key: string; status: "loading" | "error"; message?: string } | null>(null);

  useEffect(() => {
    const onHash = () => {
      setRoute(parseRoute());
      window.scrollTo({ top: 0 });
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    saveEscrows(escrows);
  }, [escrows]);

  const firstRoute = useRef(true);
  useEffect(() => {
    window.scrollTo({ top: 0 });
    if (firstRoute.current) {
      firstRoute.current = false;
      return;
    }
    document.getElementById("main")?.focus({ preventScroll: true });
  }, [route]);

  // Shared testnet link on a fresh device: read the sale from chain once.
  useEffect(() => {
    if ((route.name !== "escrow" && route.name !== "passport") || route.contractEscrowId === undefined || !route.id) return;
    if (escrows.some((e) => e.id === route.id)) return;
    const key = `${route.id}:${route.contractEscrowId}`;
    if (remoteState?.key === key) return;
    setRemoteState({ key, status: "loading" });
    readRemoteEscrow(route.contractEscrowId, route.metadata)
      .then((remote) => upsert({ ...remote, id: route.id as string }))
      .catch((err) =>
        setRemoteState({
          key,
          status: "error",
          message: err instanceof Error ? err.message : "The sale could not be read from chain.",
        }),
      );
    // remoteState is a dependency so "Try reading it again" (which clears
    // it) starts a fresh read; the key check above stops repeat reads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route, escrows, remoteState]);

  const upsert = useCallback((escrow: Escrow) => {
    setEscrows((prev) => {
      const rest = prev.filter((e) => e.id !== escrow.id);
      return [escrow, ...rest];
    });
  }, []);

  const [demoBusy, setDemoBusy] = useState(false);

  // Live testnet deals for the dashboard: read from chain when the
  // overview opens, so a fresh visitor sees real state, not zeros.
  // Device deals stay the source for listing words and timelines;
  // mergeDeals dedupes by contract escrow id.
  const [liveIndex, setLiveIndex] = useState<ChainIndexResult | null>(null);
  const [liveStatus, setLiveStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const loadLive = useCallback((force = false, silent = false) => {
    if (!silent) setLiveStatus("loading");
    loadLiveDeals(force)
      .then((result) => {
        setLiveIndex(result);
        setLiveStatus("ready");
      })
      // A failed background refresh keeps the last good read on screen.
      .catch(() => { if (!silent) setLiveStatus("error"); });
  }, []);
  const onOverview = route.name === "page" && (route.page === "overview" || route.page === "reputation");
  useEffect(() => {
    if (onOverview && liveStatus === "idle") loadLive();
  }, [onOverview, liveStatus, loadLive]);
  // Inside the app shell, warm the live read once the browser is idle, so
  // the overview is usually ready before it is opened. Public pages and
  // shared deal links never pay for it.
  const inApp = isAppRoute(route);
  useEffect(() => {
    if (!inApp || liveStatus !== "idle") return;
    // Safari has no requestIdleCallback; a short timeout stands in.
    const hasIdle = typeof window.requestIdleCallback === "function";
    const handle = hasIdle ? window.requestIdleCallback(() => loadLive()) : window.setTimeout(() => loadLive(), 1500);
    return () => {
      if (hasIdle) window.cancelIdleCallback(handle);
      else window.clearTimeout(handle);
    };
  }, [inApp, liveStatus, loadLive]);
  // Keep chain data live: refresh quietly every 30 seconds while the tab
  // is visible, and straight away when the visitor comes back to it.
  const liveReadAt = liveIndex?.readAt;
  useEffect(() => {
    if (!inApp || liveStatus !== "ready") return;
    const STALE_MS = 30_000;
    const refreshIfStale = () => {
      if (document.visibilityState !== "visible") return;
      if (!liveReadAt || Date.now() - liveReadAt >= STALE_MS) loadLive(true, true);
    };
    const timer = window.setInterval(refreshIfStale, STALE_MS);
    document.addEventListener("visibilitychange", refreshIfStale);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshIfStale);
    };
  }, [inApp, liveStatus, liveReadAt, loadLive]);
  const dashboardEscrows = useMemo(
    () => mergeDeals(escrows, liveIndex?.escrows ?? []),
    [escrows, liveIndex],
  );
  const liveState: LiveDealsState = {
    status: liveStatus === "idle" ? "loading" : liveStatus,
    totalOnChain: liveIndex?.totalOnChain,
    shown: liveIndex?.escrows.length,
    readAt: liveIndex?.readAt,
    onRetry: () => loadLive(true),
  };

  async function runDemoDeals() {
    if (demoBusy) return;
    setDemoBusy(true);
    try {
      const seeds = [
        { item: "Demo · Woven tote bag", amount: 45, sellerName: "Maya (demo seller)", stage: "shipped" },
        { item: "Demo · Logo design pack", amount: 120, sellerName: "Jonas (demo seller)", stage: "claimable" },
        { item: "Demo · Sneakers, size 42", amount: 80, sellerName: "Aisha (demo seller)", stage: "claimed" },
      ] as const;
      await Promise.all(seeds.map(async (seed) => {
        let e = await createEscrow({
          item: seed.item,
          description: "Labelled simulation demo deal. No real money moves.",
          amount: seed.amount, settlementAsset: "USDC",
          sellerName: seed.sellerName, sellerCity: "Demo", sellerContact: "Demo chat",
          terms: { shipDays: 7, confirmDays: 3, disputePolicy: "Demo dispute policy. A named arbiter decides inside 30 days." },
        }, "simulation");
        e = await fundEscrow(e, "USDC", seed.amount, "Demo buyer");
        e = await shipEscrow(e);
        if (seed.stage !== "shipped") e = await confirmEscrow(e);
        if (seed.stage === "claimed") e = await claimEscrow(e);
        upsert(e);
      }));
      const { completed, disputed } = await runScenarios();
      upsert(completed);
      upsert(disputed);
    } catch { /* demo seeding is best effort; dashboard stays honest */ }
    finally { setDemoBusy(false); }
  }

  const [scenarioBusy, setScenarioBusy] = useState(false);
  async function openScenarios() {
    if (scenarioBusy) return;
    setScenarioBusy(true);
    try {
      const { completed, disputed } = await runScenarios();
      upsert(completed);
      upsert(disputed);
      track("escrow_created", "simulation", "USDC");
      go(escrowPath(disputed, "arbiter"));
    } finally {
      setScenarioBusy(false);
    }
  }

  const scenarioLinkOpened = useRef(false);
  useEffect(() => {
    if (route.name !== "landing" || route.demo !== "scenarios" || scenarioLinkOpened.current) return;
    scenarioLinkOpened.current = true;
    void openScenarios();
    // openScenarios is stable enough for this one shot deep link.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route]);

  async function judgeDemo(mode: ChainMode) {
    setJudgeBusy(true);
    setJudgeError("");
    try {
      const escrow = await createEscrow(
        {
          item: "Handmade woven tote bag",
          description: "Handwoven tote with leather handles, made in Jakarta and sold through a TikTok shop. Delivery by courier, usually two to three days.",
          amount: mode === "testnet" ? 25 : 45,
          settlementAsset: mode === "testnet" ? "XLM" : "USDC",
          sellerName: "Maya Prasetyo",
          sellerCity: "Jakarta",
          sellerContact: "TikTok shop chat where you agreed the sale",
          terms: {
            shipDays: 7,
            confirmDays: 3,
            disputePolicy:
              "A named arbiter reviews both sides and decides inside 30 days. If the arbiter stays silent, the contract splits the held money half and half.",
          },
        },
        mode,
      );
      track("escrow_created", mode, escrow.settlementAsset);
      upsert(escrow);
      go(escrowPath(escrow, "buyer"));
    } catch (err) {
      setJudgeError(err instanceof Error ? err.message : "The demo sale could not be created. Try simulation mode, or try testnet again in a few seconds.");
    } finally {
      setJudgeBusy(false);
    }
  }


  function remoteBody(id: string, contractEscrowId: number) {
    const key = `${id}:${contractEscrowId}`;
    return (
      <main className="page" id="main" tabIndex={-1}>
        <div className="narrow">
          <div className="card empty">
            {remoteState?.key === key && remoteState.status === "error" ? (
              <>
                <h2>That deal could not be read from chain</h2>
                <p>{remoteState.message}</p>
                <div className="action-stack empty-actions">
                  <button type="button" className="btn btn-primary" onClick={() => setRemoteState(null)}>
                    Try reading it again
                  </button>
                  <a className="btn btn-ghost" href="#/">Run the guided demo</a>
                </div>
              </>
            ) : (
              <div role="status" aria-live="polite">
                <h2>Reading this deal from the contract</h2>
                <p>
                  <span className="spinner" aria-hidden="true" /> This device has no local copy, so
                  the terms and state are being read straight from Stellar testnet.
                </p>
                <div className="skeleton" aria-hidden="true">
                  <div className="skeleton-bar short" />
                  <div className="skeleton-bar mid" />
                  <div className="skeleton-bar tall" />
                  <div className="skeleton-bar" />
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
    );
  }

  function notOnDeviceBody() {
    return (
      <main className="page" id="main" tabIndex={-1}>
        <div className="narrow">
          <div className="card empty">
            <h2>This deal link is not on this device</h2>
            <p>
              Simulation deals live in the browser that created them. Testnet links carry the
              contract escrow id and open on any device. Create a fresh deal here and the full loop
              works end to end.
            </p>
            <div className="action-stack empty-actions">
              <a className="btn btn-primary" href="#/create">Create a protected deal</a>
              <a className="btn btn-ghost" href="#/">Run the guided demo</a>
            </div>
          </div>
        </div>
      </main>
    );
  }

  function pageBody(page: PageName) {
    switch (page) {
      case "how": return <HowItWorks />;
      case "buyers": return <ForBuyers />;
      case "sellers": return <ForSellers />;
      case "developers": return <Developers />;
      case "security": return <SecurityPage />;
      case "assets": return <AssetsPage />;
      case "faq": return <FaqPage />;
      case "terms": return <TermsPage />;
      case "privacy": return <PrivacyPage />;
      case "contact": return <ContactPage />;
      case "overview": return <OverviewDashboard escrows={dashboardEscrows} onRunDemo={runDemoDeals} demoBusy={demoBusy} live={liveState} />;
      case "received": return <ReceivedDeals escrows={escrows} />;
      case "disputes": return <DisputesPage escrows={escrows} />;
      case "signal": return <SignalPage escrows={escrows} />;
      case "dev": return <DeveloperHub />;
      case "notifications": return <Notifications escrows={escrows} />;
      case "milestones": return <MilestonesPage escrows={escrows} />;
      case "agents": return <AgentCentre />;
      case "proof": return <ProofPage />;
      case "verify": return <VerifyPage />;
      case "telegram": return <TelegramMiniApp />;
      case "store-demo": return <StoreDemoPage />;
      case "notices": return <NoticesPage />;
      case "reputation": return <ReputationPage escrows={dashboardEscrows} liveReady={liveStatus === "ready" || liveStatus === "error"} />;
      case "settings":
        return (
          <SettingsPage
            theme={theme}
            onToggleTheme={toggleTheme}
            onClearLocal={() => setEscrows([])}
          />
        );
    }
  }

  let body: React.ReactNode;
  if (route.name === "create") {
    body = <CreateSale key={JSON.stringify(route.draft ?? {})} onCreate={upsert} initial={route.draft} />;
  } else if (route.name === "sales") {
    body = <MyTransactions escrows={escrows} />;
  } else if (route.name === "passport" && !route.id) {
    body = <PassportIndex escrows={escrows} />;
  } else if (route.name === "passport") {
    const escrow = escrows.find((e) => e.id === route.id);
    if (escrow) {
      body = (
        <main className="page" id="main" tabIndex={-1}>
          <div className="narrow">
            <DealPassport escrow={escrow} verificationLink={passportLink(escrow)} />
            <Observatory escrow={escrow} />
            <SignalPanel escrow={escrow} />
            <div className="action-stack">
              <a className="btn btn-primary btn-block" href={`#${escrowPath(escrow, "buyer")}`}>
                Open the buyer view
              </a>
              <a className="btn btn-ghost btn-block" href={`#${escrowPath(escrow, "seller")}`}>
                Open the seller view
              </a>
            </div>
          </div>
        </main>
      );
    } else if (route.contractEscrowId !== undefined) {
      body = remoteBody(route.id ?? "", route.contractEscrowId);
    } else {
      body = notOnDeviceBody();
    }
  } else if (route.name === "page") {
    body = pageBody(route.page);
  } else if (route.name === "escrow") {
    const escrow = escrows.find((e) => e.id === route.id);
    if (escrow) {
      body = <EscrowPage key={`${escrow.id}:${route.action ?? ""}:${route.disputeReason ?? ""}`} escrow={escrow} role={route.role} update={upsert} allDeals={dashboardEscrows} action={route.action} disputeReason={route.disputeReason} disputeCategory={route.disputeCategory} />;
    } else if (route.contractEscrowId !== undefined) {
      body = remoteBody(route.id, route.contractEscrowId);
    } else {
      body = notOnDeviceBody();
    }
  } else {
    body = <Landing onJudgeDemo={judgeDemo} judgeBusy={judgeBusy} judgeError={judgeError} onScenarios={openScenarios} scenarioBusy={scenarioBusy} />;
  }

  return (
    <ErrorBoundary>
      <a
        className="skip-link"
        href="#main"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById("main")?.focus();
        }}
      >
        Skip to the main content
      </a>
      {isAppRoute(route) ? (
        <div className="shell">
          <Sidebar route={route} />
          <div className="shell-main">
            <Topbar escrows={escrows} theme={theme} onToggleTheme={toggleTheme} />
            <Suspense fallback={<PageFallback />}>{body}</Suspense>
          </div>
          <MobileNav route={route} />
        </div>
      ) : (
        <>
          <Header route={route} theme={theme} onToggleTheme={toggleTheme} />
          <Suspense fallback={<PageFallback />}>{body}</Suspense>
          <SiteFooter />
        </>
      )}
    </ErrorBoundary>
  );
}
