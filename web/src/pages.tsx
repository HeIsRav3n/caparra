import { useState } from "react";
import type { Escrow } from "./chain/types";
import { config } from "./config";
import { AssetRegistryView, SignalPanel, passportId } from "./systems";
import { analyticsCounts, clearAnalytics, loadAnalytics } from "./analytics";
import { ASSET_REGISTRY } from "./assets";
import type { DealPassportData, WriteIntent } from "./connect/types";

/**
 * Public pages and app sections. Plain product surfaces only. Every number
 * shown here is counted from deals stored on this device or read from chain.
 * Nothing is invented for presentation.
 */

export const STATUS_LABEL: Record<Escrow["status"], string> = {
  created: "Waiting for the buyer to fund",
  funded: "Money held safely",
  shipped: "Shipped, waiting for delivery",
  claimable: "Ready for the seller to claim",
  claimed: "Seller has been paid",
  disputed: "Dispute under review",
  resolved: "Arbiter has decided",
  refunded: "Buyer has been refunded",
  cancelled: "Sale cancelled",
};

function PageShell({
  eyebrow,
  title,
  intro,
  children,
}: {
  eyebrow: string;
  title: string;
  intro: string;
  children: React.ReactNode;
}) {
  return (
    <main className="page" id="main" tabIndex={-1}>
      <div className="wrap page-wrap">
        <span className="eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
        <p className="page-sub page-intro">{intro}</p>
        {children}
      </div>
    </main>
  );
}

function DealRows({ escrows, emptyTitle, emptyText }: { escrows: Escrow[]; emptyTitle: string; emptyText: string }) {
  if (escrows.length === 0) {
    return (
      <div className="card empty">
        <h2>{emptyTitle}</h2>
        <p>{emptyText}</p>
        <div className="action-stack empty-actions">
          <a className="btn btn-primary" href="#/create">Create a protected deal</a>
          <a className="btn btn-ghost" href="#/">Explore how it works</a>
        </div>
      </div>
    );
  }
  return (
    <div className="deal-rows">
      {escrows.map((escrow) => (
        <div key={escrow.id} className="sale-row">
          <a
            className="sale-row-main"
            href={`#/s/${escrow.id}/seller`}
            aria-label={`Open ${escrow.item}. ${STATUS_LABEL[escrow.status]}. ${escrow.amount} ${escrow.settlementAsset}.`}
          >
            <span>
              <strong>{escrow.item}</strong>
              <span className="sale-meta">
                {escrow.sellerName} · {STATUS_LABEL[escrow.status]}
              </span>
            </span>
            <span className="sale-amount">
              <strong className="tnum">
                {escrow.amount} {escrow.settlementAsset}
              </strong>
              <span className="sale-meta">
                {escrow.mode === "testnet" ? "Stellar testnet" : "Simulation"}
              </span>
            </span>
          </a>
          <a className="btn btn-ghost btn-small" href={`#/passport/${escrow.id}`}>
            Passport
          </a>
        </div>
      ))}
    </div>
  );
}

export function HowItWorks() {
  return (
    <PageShell
      eyebrow="How it works"
      title="Trust should be programmable"
      intro="Caparra turns one shareable link into a protected transaction. The link carries the terms into any chat, marketplace, or app, and Caparra holds the money safely until the deal settles."
    >
      <div className="steps">
        <article className="step-card">
          <div className="step-num">1</div>
          <h2>Create the protected deal</h2>
          <p>
            The seller names the item, the amount, the settlement asset, and the deadlines. No buyer is
            named in advance, and no registration is needed to create the link.
          </p>
        </article>
        <article className="step-card">
          <div className="step-num">2</div>
          <h2>Share one link</h2>
          <p>
            The link works in the chat where the sale already lives. A QR code carries the same link for
            in person sales. Whoever funds it becomes the buyer.
          </p>
        </article>
        <article className="step-card">
          <div className="step-num">3</div>
          <h2>Your money is held safely</h2>
          <p>
            Funding holds the exact amount safely with Caparra. Neither side can move it
            alone. The seller ships knowing the money is real and set aside.
          </p>
        </article>
        <article className="step-card">
          <div className="step-num">4</div>
          <h2>Delivery settles the deal</h2>
          <p>
            The buyer confirms delivery and the seller is paid, minus the 1 percent fee. A confirmation
            window, an expiry refund, and a bounded dispute path cover the cases where delivery fails.
          </p>
        </article>
      </div>

      <section className="card">
        <h2>Five systems, one link</h2>
        <ul className="plain-list">
          <li><strong>Caparra Link.</strong> Guided creation, an agreement preview, a QR code, and share intents for the chats people already use.</li>
          <li><strong>Caparra Escrow.</strong> Open funding, money held safely, clear deadlines, and proof for every release.</li>
          <li><strong>Deal Passport.</strong> A portable record that separates verified chain facts from claims people submitted.</li>
          <li><strong>Caparra Resolve.</strong> A neutral dispute record with evidence fingerprints, both sides stated, and a 30 day bound on silence.</li>
          <li><strong>Caparra Signal.</strong> Explainable checks from real deal data. No score and no label on any person.</li>
        </ul>
      </section>

      <section className="card">
        <h2>What walletless honestly means here</h2>
        <p>
          Four different claims are often merged into one word, so Caparra states them separately.
        </p>
        <ul className="plain-list">
          <li><strong>No registration to start.</strong> True in this build. A seller creates a link and a buyer funds it with no account and no sign up.</li>
          <li><strong>No connected wallet needed.</strong> True in this build. Demo accounts sign the role calls, and a buyer with a wallet may sign from their own wallet instead.</li>
          <li><strong>No Stellar account needed.</strong> Not true under the hood. Every role acts through a Stellar account. In the demo the browser creates those accounts and friendbot funds them on testnet.</li>
          <li><strong>No wallet at any stage.</strong> Not claimed. The payout lands in a Stellar account, and keeping or spending it after the sale means securing that account. A production claim flow with passkey or smart account recovery is planned and not built yet.</li>
        </ul>
        <p>
          Custody is plain. The contract holds the money while the deal runs. Demo role keys live in
          this browser and only sign the calls the contract allows for that role. Anyone holding a
          claim link or a role key can act as that role until the account is secured, so links are
          bearer instruments and must be shared with care.
        </p>
      </section>
    </PageShell>
  );
}

export function ForBuyers() {
  return (
    <PageShell
      eyebrow="For buyers"
      title="Pay with confidence, release on delivery"
      intro="A Caparra link lets you pay a seller you have never met without sending money into the unknown. Your payment is held safely by Caparra, and it moves only when the deal settles."
    >
      <div className="steps">
        <article className="step-card">
          <div className="step-num">1</div>
          <h2>Check the deal first</h2>
          <p>
            Read the item, the amount, the deadlines, and the dispute policy before funding. The Deal
            Passport and Signal checks show what is verified and what is only claimed.
          </p>
        </article>
        <article className="step-card">
          <div className="step-num">2</div>
          <h2>Fund the hold</h2>
          <p>
            Funding makes you the buyer. The money sits in the contract where the seller can see it and
            neither of you can move it alone. In testnet mode you may also sign from your own wallet.
          </p>
        </article>
        <article className="step-card">
          <div className="step-num">3</div>
          <h2>Confirm what arrived</h2>
          <p>
            Confirm only when the parcel is in your hands and matches the deal. If it never arrives or
            does not match, open a dispute inside the window and record your evidence.
          </p>
        </article>
      </div>
      <section className="card">
        <h2>Your protections, stated plainly</h2>
        <ul className="plain-list">
          <li>The seller cannot take the held money before delivery is confirmed or the confirm window passes.</li>
          <li>If the seller never ships by the deadline, the held money refunds to the buyer.</li>
          <li>A dispute freezes the money. A named arbiter decides, and silence past 30 days triggers a half and half split.</li>
          <li>Caparra cannot verify the parcel contents. Shipping is a seller attestation, and the dispute path is the remedy when it is false.</li>
        </ul>
        <a className="btn btn-primary" href="#/create">Create a protected deal</a>
      </section>
    </PageShell>
  );
}

export function ForSellers() {
  return (
    <PageShell
      eyebrow="For sellers"
      title="Ship only after the money is held"
      intro="Stop choosing between shipping first and losing the sale. Send a Caparra link in the chat where you already sell, and ship when Caparra shows the money held for you."
    >
      <div className="steps">
        <article className="step-card">
          <div className="step-num">1</div>
          <h2>Describe the deal once</h2>
          <p>
            Item, amount, settlement asset, deadlines, and dispute policy. Clear terms protect you in a
            dispute and help the buyer fund with confidence.
          </p>
        </article>
        <article className="step-card">
          <div className="step-num">2</div>
          <h2>Share the link anywhere</h2>
          <p>
            Chat, bio link, marketplace message, or QR code in person. No buyer is named in advance, so
            the same link works for whoever commits first.
          </p>
        </article>
        <article className="step-card">
          <div className="step-num">3</div>
          <h2>Ship, then get paid</h2>
          <p>
            Ship after funding lands, record your tracking evidence, and the payout releases on buyer
            confirmation. Your Deal Passport carries the proof to the next sale.
          </p>
        </article>
      </div>
      <section className="card">
        <h2>Costs and limits, stated plainly</h2>
        <ul className="plain-list">
          <li>The fee is 1 percent of the settlement amount on a confirmed release, taken from your payout.</li>
          <li>No fee applies to a dispute decision, the dispute fallback, or an expiry refund.</li>
          <li>Live demo deals settle in XLM today. USDC is on the way.</li>
          <li>Your payout lands in a Stellar account. Securing that account after the sale is part of keeping the money, and the production claim flow is still planned.</li>
        </ul>
        <a className="btn btn-primary" href="#/create">Create a protected deal</a>
      </section>
    </PageShell>
  );
}

export function Developers() {
  return (
    <PageShell
      eyebrow="Developers"
      title="Open escrow infrastructure on Stellar"
      intro="The escrow contract is open and composable. Anyone can create, fund, and inspect a deal, and every transition emits a typed event. A typed Connect client ships in the repository today. The hosted API is planned and is not live yet."
    >
      <section className="card">
        <h2>What exists today</h2>
        <dl className="fact-list">
          <div>
            <dt>Network</dt>
            <dd>Stellar testnet</dd>
          </div>
          <div>
            <dt>Contract</dt>
            <dd className="mono">
              <a href={`${config.explorerContractBase}${config.contractId}`} target="_blank" rel="noreferrer">
                {config.contractId}
              </a>
            </dd>
          </div>
          <div>
            <dt>Functions</dt>
            <dd className="mono">
              create, fund, mark shipped, confirm release, auto release, dispute, resolve, expire
              dispute, refund expired, cancel, get escrow, escrow count
            </dd>
          </div>
          <div>
            <dt>Admin powers</dt>
            <dd>None. No admin key, no pause, no upgrade function. Terms are fixed at creation.</dd>
          </div>
          <div>
            <dt>Events</dt>
            <dd>One typed event per transition, with the escrow id as topic.</dd>
          </div>
        </dl>
      </section>
      <section className="card">
        <h2>Caparra Connect, in the repository</h2>
        <p>
          A typed TypeScript client ships in the repository. It reads real escrow state, passport
          data, the asset registry, and transaction proof from Stellar testnet, and it builds write
          intents that the authorised account signs in their own wallet. The client holds no keys and
          submits nothing. Webhook signature checking and idempotency ship as tested local reference
          code for a future hosted API.
        </p>
        <p>
          The hosted API itself, with API keys, webhook delivery, and rate limits, is planned and is
          not live. This page will keep saying so until it ships. The Developer Hub playground runs
          the client against testnet in your browser.
        </p>
        <a className="btn btn-ghost" href="#/dev">Open the Developer Hub playground</a>
      </section>
    </PageShell>
  );
}

export function SecurityPage() {
  return (
    <PageShell
      eyebrow="Security"
      title="Bounded trust, stated in the open"
      intro="Caparra is a testnet build. No real money moves here, and the contract has had an internal review, not an independent audit. This page states what is enforced, what is trusted, and what is still owed."
    >
      <section className="card">
        <h2>Enforced by the contract</h2>
        <ul className="plain-list">
          <li>Every role call checks the stored role and requires that account signature.</li>
          <li>Funding verifies the contract balance rose by exactly the deal amount.</li>
          <li>Terms are fixed at creation. The buyer is set once, at funding.</li>
          <li>Every funded state has a deadline exit, including a dispute the arbiter ignores.</li>
          <li>There is no admin key, no pause, and no upgrade path to abuse.</li>
        </ul>
      </section>
      <section className="card">
        <h2>Trusted, and named</h2>
        <ul className="plain-list">
          <li>The arbiter decides disputed splits fairly inside 30 days. In this demo the arbiter key is generated on the seller device, so the demo proves the contract bounds, not arbiter independence.</li>
          <li>The settlement asset is the genuine asset the buyer believes it is. The web app pins testnet settlement to native XLM and refuses links that settle in anything else.</li>
          <li>Shipping is a seller attestation. There is no delivery oracle, and the dispute path is the remedy.</li>
          <li>Demo role keys live in this browser. A compromised device or page can act as those roles. Production signing belongs in wallets and smart accounts, not a web page.</li>
        </ul>
      </section>
      <section className="card">
        <h2>Before real funds</h2>
        <p>
          An independent external audit, arbiter independence with production signing, a claim flow
          that is not a bearer key, tested stablecoin settlement with trustlines, a hosted deployment
          with full security headers, and legal review per market. None of these are claimed done.
        </p>
      </section>
    </PageShell>
  );
}

export function AssetsPage() {
  return (
    <PageShell
      eyebrow="Supported assets"
      title="Only tested assets are supported"
      intro="The contract can custody a Stellar asset the seller chose, and product support is narrower than contract capability. This registry is the product truth. XLM is the one tested settlement asset today."
    >
      <AssetRegistryView />
    </PageShell>
  );
}

const FAQ: Array<[string, string]> = [
  [
    "Do I need an account or a wallet to start?",
    "No registration and no connected wallet are needed to create or fund a deal in this build. Under the hood every role acts through a Stellar account. The demo creates those accounts in the browser, and a buyer may sign from their own testnet wallet instead. Keeping a payout after the sale means securing the account it landed in.",
  ],
  [
    "Who holds the money while the deal runs?",
    "Caparra holds it safely. Neither buyer nor seller can move it alone. It releases on delivery confirmation, on the confirm window passing, on an arbiter decision, on the dispute fallback, or as an expiry refund.",
  ],
  [
    "What happens if the seller never ships?",
    "If the shipping deadline passes with no shipment marked, the held money refunds to the buyer. Ship only after funding, and fund only after reading the terms.",
  ],
  [
    "What happens if the arbiter never decides?",
    "The arbiter has 30 days from the dispute opening. After that the money splits the held money half and half with no fee. Silence cannot freeze the money forever.",
  ],
  [
    "Which assets can settle a deal?",
    "XLM is supported today. USDC and EURC are on the way. The supported currencies page states each one clearly.",
  ],
  [
    "What does Caparra cost?",
    "The fee is 1 percent of the settlement amount on a confirmed release, taken from the seller payout. No fee applies to a dispute decision, the dispute fallback, or an expiry refund. Network fees are paid by the account signing each transaction.",
  ],
  [
    "Is this real money?",
    "No. This is a demo build. Demo funds have no real value, and practice deals are always clearly labelled.",
  ],
  [
    "Does Caparra score sellers or buyers?",
    "No. Signal runs explainable checks on deal data and states the source of each check. There is no trust score and no label on any person. The Deal Passport separates verified facts from submitted claims so readers can judge directly.",
  ],
];

export function FaqPage() {
  return (
    <PageShell
      eyebrow="FAQ"
      title="Straight answers"
      intro="The questions buyers and sellers ask before trusting a link with a real sale, answered with the limits included."
    >
      <div className="faq-list">
        {FAQ.map(([question, answer]) => (
          <details key={question} className="card faq-item">
            <summary>{question}</summary>
            <p>{answer}</p>
          </details>
        ))}
      </div>
    </PageShell>
  );
}

export function TermsPage() {
  return (
    <PageShell
      eyebrow="Terms"
      title="Terms for this testnet build"
      intro="Caparra is a hackathon build running on Stellar testnet and in local simulation. These plain terms describe this build only. They are not a production service agreement."
    >
      <section className="card prose">
        <h2>What this build is</h2>
        <p>
          A shareable escrow link for a sale agreed anywhere. The seller creates a link naming no
          buyer. Whoever funds it becomes the buyer. A Soroban contract holds the settlement asset
          until delivery confirmation, a deadline, or a dispute decision settles the deal.
        </p>
        <h2>Testnet only</h2>
        <p>
          Testnet assets have no real value. Simulation money is pretend and labelled. Nothing in this
          build custodies real funds, and no production service is offered yet.
        </p>
        <h2>Roles and trust</h2>
        <p>
          A named arbiter decides disputes inside 30 days, after which the contract splits the held
          money half and half. In this demo the arbiter key is generated on the seller device. Links
          and role keys are bearer instruments until accounts are secured, so share them only with the
          person you mean to deal with.
        </p>
        <h2>Fees</h2>
        <p>
          One percent of the settlement amount on a confirmed release, taken from the seller payout.
          No fee on a dispute decision, the dispute fallback, or an expiry refund.
        </p>
        <h2>Your responsibility</h2>
        <p>
          Read the terms, the asset registry status, and the Signal checks before funding. Caparra
          cannot verify parcel contents, and listing words are claims by the seller even when their
          hash matches the chain.
        </p>
      </section>
    </PageShell>
  );
}

export function PrivacyPage() {
  return (
    <PageShell
      eyebrow="Privacy"
      title="Your data stays on your device"
      intro="This build has no backend, no accounts system, and no tracking service. Deals, evidence fingerprints, and local analytics live in this browser."
    >
      <section className="card prose">
        <h2>What stays local</h2>
        <p>
          Deal records, demo role keys, dispute statements, evidence fingerprints, theme choice, and
          analytics counts are stored in local storage in this browser. Evidence files themselves
          never upload. Only a fingerprint, a label, and a time are recorded.
        </p>
        <h2>What goes on chain</h2>
        <p>
          In testnet mode the contract stores the amount, the parties as Stellar accounts, deadlines,
          fee terms, state, and a hash of the listing words. The listing words themselves ride in the
          share link, so anyone with the link can read them. Do not put private detail in a listing.
        </p>
        <h2>Analytics</h2>
        <p>
          Product events such as a deal created or a link shared are counted locally with the mode and
          asset code only. No names, contact detail, item words, addresses, or free text are recorded,
          and nothing is sent anywhere. Settings shows and clears these counts.
        </p>
        <h2>Network calls</h2>
        <p>
          The page talks to Stellar testnet services for contract reads, transactions, and demo
          account funding, and to the explorer when you open a proof link. A listing photo loads from
          the address the seller provided.
        </p>
      </section>
    </PageShell>
  );
}

export function ContactPage() {
  return (
    <PageShell
      eyebrow="Contact"
      title="Reach the builders"
      intro="Caparra is a hackathon build and no public support inbox is published yet. This page states the honest routes that exist today rather than inventing one."
    >
      <section className="card prose">
        <h2>For a deal in progress</h2>
        <p>
          Use the chat where you agreed the sale, and the seller contact shown on the deal where the
          seller provided one. The Deal Passport link gives both sides the same record to talk from.
        </p>
        <h2>For builders</h2>
        <p>
          The contract, its functions, and its events are public on Stellar testnet. The Developer Hub
          lists the facts needed to inspect or compose with it today.
        </p>
        <a className="btn btn-ghost" href="#/dev">Open the Developer Hub</a>
        <h2>What is not claimed</h2>
        <p>
          There is no support desk, no response time promise, and no production service behind this
          build yet. A contact channel will be published here when one exists.
        </p>
      </section>
    </PageShell>
  );
}

export function Overview({ escrows }: { escrows: Escrow[] }) {
  const held = escrows.filter((escrow) => ["funded", "shipped", "disputed"].includes(escrow.status));
  const heldTestnet = held.filter((escrow) => escrow.mode === "testnet");
  const heldSimulation = held.filter((escrow) => escrow.mode === "simulation");
  const sum = (list: Escrow[]) => list.reduce((total, escrow) => total + escrow.amount, 0);
  const disputes = escrows.filter((escrow) => escrow.status === "disputed");
  const completed = escrows.filter((escrow) => ["claimed", "resolved", "refunded"].includes(escrow.status));
  const waiting = escrows.filter((escrow) => escrow.status === "created");
  const recent = [...escrows].slice(0, 5);

  return (
    <PageShell
      eyebrow="Overview"
      title="Your deals at a glance"
      intro="Counted only from deals stored on this device and read from chain. Simulation and testnet amounts are never added together, and nothing here is a platform metric."
    >
      {escrows.length === 0 ? (
        <div className="card empty">
          <h2>No deals on this device yet</h2>
          <p>Create a protected deal, or run the guided demo from the home page to walk the full loop.</p>
          <div className="action-stack empty-actions">
            <a className="btn btn-primary" href="#/create">Create a protected deal</a>
            <a className="btn btn-ghost" href="#/">Run the guided demo</a>
          </div>
        </div>
      ) : (
        <>
          <div className="metric-grid">
            <div className="card metric">
              <span className="metric-value tnum">{escrows.length}</span>
              <span className="metric-label">Deals on this device</span>
            </div>
            <div className="card metric">
              <span className="metric-value tnum">{waiting.length}</span>
              <span className="metric-label">Waiting for funding</span>
            </div>
            <div className="card metric">
              <span className="metric-value tnum">{sum(heldTestnet)} XLM</span>
              <span className="metric-label">Held on testnet across {heldTestnet.length} deals</span>
            </div>
            <div className="card metric">
              <span className="metric-value tnum">{sum(heldSimulation)}</span>
              <span className="metric-label">Held in simulation across {heldSimulation.length} deals, pretend money</span>
            </div>
            <div className="card metric">
              <span className="metric-value tnum">{disputes.length}</span>
              <span className="metric-label">Open disputes</span>
            </div>
            <div className="card metric">
              <span className="metric-value tnum">{completed.length}</span>
              <span className="metric-label">Settled deals</span>
            </div>
          </div>
          <h2 className="section-title">Recent deals</h2>
          <DealRows escrows={recent} emptyTitle="No deals yet" emptyText="Create your first protected deal." />
        </>
      )}
    </PageShell>
  );
}

export function MyTransactions({ escrows }: { escrows: Escrow[] }) {
  return (
    <PageShell
      eyebrow="My Transactions"
      title="Every deal on this device"
      intro="Deals created here and deals opened from a shared link. Testnet deals read their state from the contract, so a link opened after action on another device shows the chain state."
    >
      <DealRows
        escrows={escrows}
        emptyTitle="No transactions yet"
        emptyText="Create a protected deal, or open a Caparra link someone sent you."
      />
    </PageShell>
  );
}

export function ReceivedDeals({ escrows }: { escrows: Escrow[] }) {
  const received = escrows.filter((escrow) => escrow.remote || escrow.paidWith);
  return (
    <PageShell
      eyebrow="Received Deals"
      title="Deals sent to you"
      intro="Deals opened from a shared link on this device, plus deals you funded here. A testnet link carries the contract escrow id, so it opens with real terms on any device."
    >
      <DealRows
        escrows={received}
        emptyTitle="No received deals yet"
        emptyText="Open a Caparra link from a seller and the deal will appear here with its passport."
      />
    </PageShell>
  );
}

export function PassportIndex({ escrows }: { escrows: Escrow[] }) {
  return (
    <PageShell
      eyebrow="Deal Passport"
      title="A record that travels with the deal"
      intro="Each passport separates verified chain facts from claims people submitted, carries the state history and evidence fingerprints, and offers a copyable verification link with no keys inside."
    >
      {escrows.length === 0 ? (
        <div className="card empty">
          <h2>No passports yet</h2>
          <p>Create or open a deal and its passport is issued with it.</p>
          <div className="action-stack empty-actions">
            <a className="btn btn-primary" href="#/create">Create a protected deal</a>
          </div>
        </div>
      ) : (
        <div className="deal-rows">
          {escrows.map((escrow) => (
            <a key={escrow.id} className="sale-row sale-row-main" href={`#/passport/${escrow.id}`}>
              <span>
                <strong>{escrow.item}</strong>
                <span className="sale-meta mono">Passport {passportId(escrow)}</span>
              </span>
              <span className="sale-amount">
                <strong className="tnum">
                  {escrow.amount} {escrow.settlementAsset}
                </strong>
                <span className="sale-meta">{STATUS_LABEL[escrow.status]}</span>
              </span>
            </a>
          ))}
        </div>
      )}
    </PageShell>
  );
}

export function DisputesPage({ escrows }: { escrows: Escrow[] }) {
  const disputes = escrows.filter((escrow) =>
    ["disputed", "resolved"].includes(escrow.status),
  );
  return (
    <PageShell
      eyebrow="Disputes"
      title="Caparra Resolve, in one place"
      intro="Open a deal to state your side, record evidence fingerprints, and read the other side in the same neutral record. A named arbiter decides inside 30 days, then the contract fallback splits the money half and half."
    >
      <DealRows
        escrows={disputes}
        emptyTitle="No disputes on this device"
        emptyText="When a dispute opens on a deal here, it appears in this list with its deadline and record."
      />
      <section className="card">
        <h2>How Resolve works</h2>
        <div className="steps">
          <article className="step-card">
            <div className="step-num">1</div>
            <h3>Money freezes</h3>
            <p>Opening a dispute locks the held amount in the contract. Neither side can move it while the case is open.</p>
          </article>
          <article className="step-card">
            <div className="step-num">2</div>
            <h3>Evidence is organised</h3>
            <p>Both sides state their case. Evidence is fingerprinted, and Intelligence builds the timeline and flags gaps. It never decides.</p>
          </article>
          <article className="step-card">
            <div className="step-num">3</div>
            <h3>A human decides</h3>
            <p>The named arbiter decides inside 30 days and can only split the held amount. Silence past 30 days splits it half and half.</p>
          </article>
        </div>
        <div className="action-stack empty-actions">
          <a className="btn btn-primary" href="#/verify?c=6">Verify a real deal</a>
          <a className="btn btn-ghost" href="#/proof">See the proof table</a>
          <a className="btn btn-ghost" href="https://t.me/iCaparra_bot" target="_blank" rel="noreferrer">Open @iCaparra_bot</a>
        </div>
      </section>
    </PageShell>
  );
}

export function SignalPage({ escrows }: { escrows: Escrow[] }) {
  return (
    <PageShell
      eyebrow="Signal"
      title="Explainable checks, never a score"
      intro="Signal reads deal terms, the link metadata check, evidence on this device, and the asset registry. Every check states why it fired and where the data came from."
    >
      {escrows.length === 0 ? (
        <div className="card empty">
          <h2>Nothing to check yet</h2>
          <p>Create or open a deal and Signal will read its real terms.</p>
          <div className="action-stack empty-actions">
            <a className="btn btn-primary" href="#/create">Create a protected deal</a>
          </div>
        </div>
      ) : (
        escrows.map((escrow) => (
          <div key={escrow.id}>
            <h2 className="section-title">{escrow.item}</h2>
            <SignalPanel escrow={escrow} />
          </div>
        ))
      )}
    </PageShell>
  );
}

/**
 * Developer playground. Runs the typed Connect client in the browser
 * against Stellar testnet. Reads only: nothing is signed, submitted, or
 * simulated here, and the panel says so. The client loads on demand so
 * the Stellar SDK stays out of the first paint.
 */
function ConnectPlayground() {
  const [escrowIdText, setEscrowIdText] = useState("0");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [passport, setPassport] = useState<DealPassportData | null>(null);
  const [intent, setIntent] = useState<WriteIntent | null>(null);
  const [count, setCount] = useState<number | null>(null);

  async function runRead() {
    const escrowId = Number(escrowIdText);
    if (!Number.isSafeInteger(escrowId) || escrowId < 0 || escrowIdText.trim() === "") {
      setError("Escrow id must be a whole number of zero or more. Escrow 0 is the first evidence deal.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const { CaparraConnect } = await import("./connect/client");
      const client = new CaparraConnect();
      const [passportData, escrowCount] = await Promise.all([
        client.getPassport(escrowId),
        client.escrowCount(),
      ]);
      setPassport(passportData);
      setCount(escrowCount);
      setIntent(
        passportData.parties.buyer
          ? client.confirmIntent(escrowId, passportData.parties.buyer)
          : null,
      );
    } catch (caught) {
      setPassport(null);
      setIntent(null);
      setError(
        caught instanceof Error
          ? `The testnet read did not complete. ${caught.message} Nothing was signed or submitted.`
          : "The testnet read did not complete. Check your connection and try again. Nothing was signed or submitted.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card" aria-label="Caparra Connect playground">
      <div className="panel-head">
        <h2>Connect playground</h2>
        <span className="mode-badge testnet">Live Stellar testnet read</span>
      </div>
      <p>
        This runs the typed Connect client from the repository, in your browser, against the deployed
        testnet contract. It is a real read, not a simulation, and it signs and submits nothing.
        Escrow 0 is the first deal from the saved evidence run, released for 5 XLM.
      </p>
      <h3>Example request</h3>
      <pre className="code-block" tabIndex={0}>{`import { CaparraConnect } from "./connect/client";

const client = new CaparraConnect();
const passport = await client.getPassport(${escrowIdText.trim() || "0"});
const count = await client.escrowCount();`}</pre>
      <div className="playground-form">
        <div className="field playground-field">
          <label htmlFor="playground-escrow-id">Escrow id on the testnet contract</label>
          <input
            id="playground-escrow-id"
            inputMode="numeric"
            value={escrowIdText}
            onChange={(event) => setEscrowIdText(event.target.value)}
          />
        </div>
        <button type="button" className="btn btn-primary" onClick={runRead} disabled={busy}>
          {busy ? "Reading from testnet" : "Read escrow from testnet"}
        </button>
      </div>
      {error ? (
        <div className="error-box" role="alert">
          {error}
        </div>
      ) : null}
      {passport ? (
        <div aria-live="polite">
          <h3>Response, read from chain just now</h3>
          <p>
            Escrow {passport.escrowId} is {passport.state}
            {passport.terms.amountDisplay
              ? ` for ${passport.terms.amountDisplay} ${passport.terms.assetCode ?? ""}`
              : ""}
            . The contract holds {count} escrows in total. Passport data below is assembled from
            contract facts only.
          </p>
          {passport.warnings.length > 0 ? (
            <div className="notice-box" role="note">
              {passport.warnings.map((warning) => (
                <p key={warning}>{warning}</p>
              ))}
            </div>
          ) : null}
          <pre className="code-block code-block-tall" tabIndex={0}>
            {JSON.stringify(passport, null, 2)}
          </pre>
          {intent ? (
            <>
              <h3>Example write intent, built locally and never submitted</h3>
              <p>
                A write intent describes the exact contract call and the account that must sign it.
                This example names the buyer of record for this escrow. Building it moved no money,
                and the contract would check the signer again at submission.
              </p>
              <pre className="code-block" tabIndex={0}>
                {JSON.stringify(intent, null, 2)}
              </pre>
            </>
          ) : null}
        </div>
      ) : (
        <p className="hint">
          No response yet. Run the read and the passport JSON from chain appears here, with any
          warnings stated before the data.
        </p>
      )}
      <h3>Supported assets, from the registry</h3>
      <ul className="plain-list">
        {ASSET_REGISTRY.map((asset) => (
          <li key={asset.code}>
            <strong>{asset.code}</strong>. {asset.statusLabel}. {asset.role}.
          </li>
        ))}
      </ul>
      <p className="hint">
        Simulation assets never settle on chain. Only XLM is a tested settlement asset today, and
        the client flags any escrow settling outside the registry instead of hiding it.
      </p>
    </section>
  );
}

export function DeveloperHub() {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(config.contractId);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }
  return (
    <PageShell
      eyebrow="Developer Hub"
      title="Build on the open contract"
      intro="The contract is live on Stellar testnet and composable today. The typed Connect client ships in the repository and runs in the playground below. The hosted API is planned and is not live yet."
    >
      <section className="card">
        <h2>Contract facts</h2>
        <dl className="fact-list">
          <div><dt>Network</dt><dd>Stellar testnet</dd></div>
          <div>
            <dt>Contract id</dt>
            <dd className="mono wrap-anywhere">{config.contractId}</dd>
          </div>
          <div><dt>Fee</dt><dd>100 basis points on a confirmed release</dd></div>
          <div><dt>Settlement pinned in this app</dt><dd>Native XLM, tested. Other assets are refused by the link reader and flagged by the client.</dd></div>
          <div><dt>Admin powers</dt><dd>None. No pause, no upgrade, no fee skim beyond the stated terms.</dd></div>
          <div><dt>Proof table</dt><dd>8 evidence escrows (0 to 7) and 48 proof transactions, including fresh escrow 6, seller with no wallet and USDC escrow 7 from 2026-12-22, every hash linked. <a href="#/proof">Open the proof page</a></dd></div>
          <div><dt>USDC testnet</dt><dd>Circle testnet USDC settlement scripted and proven in escrow 7. The web app still pins settlement to XLM. Testnet USDC has no real value.</dd></div>
          <div><dt>Contract TTL</dt><dd>Instance and code TTL extended 2026-12-22 to 260,000 ledgers remaining after writes quoted a rent fee above the fee cap. Rerun scripts/evidence/extend-ttl.mjs before remaining TTL falls under 100,000.</dd></div>
        </dl>
        <div className="action-stack">
          <button type="button" className="btn btn-ghost" onClick={copy}>
            {copied ? "Copied" : "Copy contract id"}
          </button>
          <a
            className="btn btn-ghost"
            href={`${config.explorerContractBase}${config.contractId}`}
            target="_blank"
            rel="noreferrer"
          >
            Open on the explorer
          </a>
        </div>
        <p className="visually-hidden" role="status" aria-live="polite">
          {copied ? "Contract id copied." : ""}
        </p>
      </section>
      <ConnectPlayground />
      <section className="card">
        <h2>Interface</h2>
        <ul className="plain-list mono">
          <li>create, fund, mark shipped, confirm release, auto release</li>
          <li>dispute, resolve, expire dispute, refund expired, cancel</li>
          <li>get escrow, escrow count</li>
        </ul>
        <p>
          Events fire on every transition with the escrow id as topic, so an indexer or an agent can
          follow deal state without trusting this page. Direct contract users must verify the
          settlement asset contract is the genuine asset, because the escrow proves the exact amount
          arrived, not that the asset has value.
        </p>
      </section>
      <section className="card">
        <h2>Connect status, stated plainly</h2>
        <ul className="plain-list">
          <li><strong>Implemented and tested.</strong> Typed client reads, passport assembly, asset registry, transaction verification, write intents, unsigned transaction preparation, and signed transaction checking.</li>
          <li><strong>Reference code, tested locally.</strong> Webhook signature verification with replay bounds, and an idempotency store. Both wait for a hosted API to deliver anything.</li>
          <li><strong>Planned.</strong> Hosted API with keys, webhook delivery, rate limits, and agent accounts. Planned means not built, and this hub will keep saying so until each piece ships.</li>
        </ul>
        <a className="btn btn-ghost" href="#/developers">Read the developer overview</a>
      </section>
    </PageShell>
  );
}

export function Notifications({ escrows }: { escrows: Escrow[] }) {
  const items = escrows
    .flatMap((escrow) =>
      escrow.events.map((event) => ({ escrow, event })),
    )
    .sort((a, b) => b.event.at - a.event.at)
    .slice(0, 40);
  return (
    <PageShell
      eyebrow="Notifications"
      title="Local deal events"
      intro="Built only from deal events stored on this device. There is no push service and no server watching your deals in this build, so a deal funded elsewhere appears when you open its link here."
    >
      {items.length === 0 ? (
        <div className="card empty">
          <h2>Nothing yet</h2>
          <p>Create or open a deal and its events will appear here in order.</p>
          <div className="action-stack empty-actions">
            <a className="btn btn-primary" href="#/create">Create a protected deal</a>
          </div>
        </div>
      ) : (
        <ol className="notification-list">
          {items.map(({ escrow, event }) => (
            <li key={`${escrow.id}-${event.id}`} className="card notification">
              <div>
                <strong>{event.label}</strong>
                <p>{event.detail}</p>
                <p className="sale-meta">
                  {escrow.item} · {new Date(event.at).toLocaleString()} ·{" "}
                  {escrow.mode === "testnet" ? "Stellar testnet" : "Simulation"}
                </p>
              </div>
              <a className="btn btn-ghost btn-small" href={`#/s/${escrow.id}/seller`}>
                Open deal
              </a>
            </li>
          ))}
        </ol>
      )}
    </PageShell>
  );
}

export function SettingsPage({
  theme,
  onToggleTheme,
  onClearLocal,
}: {
  theme: "light" | "dark";
  onToggleTheme: () => void;
  onClearLocal: () => void;
}) {
  const [counts, setCounts] = useState(() => analyticsCounts());
  const [confirmClear, setConfirmClear] = useState(false);
  const total = loadAnalytics().length;
  return (
    <PageShell
      eyebrow="Settings"
      title="This device, your choices"
      intro="Theme, local analytics, and local deal copies. Nothing here changes chain state, and removing a local copy never moves money."
    >
      <section className="card">
        <h2>Appearance</h2>
        <p>
          Current theme is {theme === "dark" ? "obsidian dark" : "warm ivory light"}. Your choice is
          saved on this device and restored on the next visit. Until you choose, the device preference
          decides.
        </p>
        <button type="button" className="btn btn-ghost" onClick={onToggleTheme} aria-pressed={theme === "dark"}>
          Switch to {theme === "dark" ? "light" : "dark"} mode
        </button>
      </section>
      <section className="card">
        <h2>Local analytics</h2>
        <p>
          {total} events counted on this device. Only the event name, mode, asset code, and time are
          kept. Nothing is sent anywhere, and these counts are never presented as platform metrics.
        </p>
        {Object.keys(counts).length > 0 ? (
          <ul className="plain-list">
            {Object.entries(counts).map(([event, count]) => (
              <li key={event}>
                <span className="mono">{event}</span>: <span className="tnum">{count}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="hint">No events counted yet.</p>
        )}
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => {
            clearAnalytics();
            setCounts({});
          }}
        >
          Clear local analytics
        </button>
      </section>
      <section className="card">
        <h2>Local deal copies</h2>
        <p>
          Deals and demo role keys live in this browser. Removing them clears this device view.
          Testnet deals still exist on chain and can be read again from their links, but demo role
          keys removed here cannot be recovered.
        </p>
        {!confirmClear ? (
          <button type="button" className="btn btn-danger" onClick={() => setConfirmClear(true)}>
            Remove local deal copies
          </button>
        ) : (
          <div className="action-stack">
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                onClearLocal();
                setConfirmClear(false);
              }}
            >
              Yes, remove local copies and demo keys
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setConfirmClear(false)}>
              Keep them
            </button>
          </div>
        )}
      </section>
    </PageShell>
  );
}
