import { Suspense, lazy, useState } from "react";
import type { ChainMode, Escrow } from "./chain/types";
import { createEscrow } from "./store";
import { sellerNet } from "./config";
import { ModePicker, SharePanel, escrowPath, passportLink, saleLink } from "./systems";
import { track } from "./analytics";
import { TemplatesSection } from "./expansion";
import { DEAL_TEMPLATES, templateById } from "./templates";

const HeroCore = lazy(() => import("./HeroCore"));

function go(path: string) {
  window.location.hash = path;
}

export function Landing({
  onJudgeDemo,
  judgeBusy,
  judgeError,
  onScenarios,
  scenarioBusy,
}: {
  onJudgeDemo: (mode: ChainMode) => void;
  judgeBusy: boolean;
  judgeError: string;
  onScenarios: () => void;
  scenarioBusy: boolean;
}) {
  const [mode, setMode] = useState<ChainMode>("testnet");
  return (
    <main id="main" tabIndex={-1}>
      <section className="hero">
        <div className="wrap hero-grid">
          <div className="hero-copy">
            <span className="eyebrow">Programmable trust infrastructure · Powered by Stellar</span>
            <h1>Nobody goes first. Everything is proven.</h1>
            <p className="hero-sub">
              Screenshots can lie. Caparra proves the deal. Trust should be programmable: the money waits in a Stellar smart contract until the goods arrive, and every step is on chain for anyone to check.
            </p>
            <div className="hero-actions">
              <a className="btn btn-primary" href="#/create">
                Create a protected deal
              </a>
              <a className="btn btn-ghost" href="#/proof">
                See a real testnet deal
              </a>
              <a className="btn btn-ghost" href="https://t.me/iCaparra_bot" target="_blank" rel="noreferrer">
                Telegram bot @iCaparra_bot
              </a>
            </div>
            <p className="hero-note">
              Testnet demo. No real money yet.
            </p>
            <ul className="proof-strip">
              <li>
                <span className="proof-tick" aria-hidden="true">✓</span>
                <span><strong>8 evidence escrows.</strong> <a href="#/proof">Proof table with every hash</a>, including fresh escrow 6, seller with no wallet and USDC escrow 7.</span>
              </li>
              <li>
                <span className="proof-tick" aria-hidden="true">✓</span>
                <span><strong>48 transactions.</strong> Every proof step confirmed on Horizon, release and 1 percent fee proven by hash.</span>
              </li>
              <li>
                <span className="proof-tick" aria-hidden="true">✓</span>
                <span><strong>36 contract tests.</strong> Bounded agents prepare. They never sign, release or decide.</span>
              </li>
            </ul>
          </div>
          <div className="hero-visual">
            <Suspense
              fallback={
                <div className="hero-core hero-core-loading" role="status" aria-label="Loading the escrow core visual" />
              }
            >
              <HeroCore />
            </Suspense>
            <div className="glass-card hero-flow" aria-label="Example protected transaction flow">
              <div className="row">
                <span className="item-name">Handmade woven tote bag</span>
                <span className="status-pill green">Money held</span>
              </div>
              <p className="link-note">
                Illustrative example. Maya in Jakarta sent one link in her shop chat. The buyer funded
                it, so Maya can ship knowing the money is set aside for her.
              </p>
              <ol className="flow-track" aria-label="Example progress. Link created and funded. Ship, confirm, and payout still to come.">
                <li className="done">Link</li>
                <li className="done">Funded</li>
                <li>Ship</li>
                <li>Confirm</li>
                <li>Payout</li>
              </ol>
              <div className="breakdown breakdown-flat">
                <div className="row"><span>Held safely by Caparra</span><span className="tnum">25 XLM</span></div>
                <div className="row"><span>Seller receives on delivery</span><span className="tnum">24.75 XLM</span></div>
                <div className="row"><span>Fee on release</span><span className="tnum">1 percent</span></div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <span className="eyebrow">The problem</span>
          <h2>She will not pay first. You will not ship first.</h2>
          <p className="section-sub">
            Every online deal between strangers hits the same standoff. Escrow products exist, and each
            one locks the deal to one app, one country or one currency. Caparra makes the protection
            programmable: one core that any link, website, app or authorised AI agent can call, with
            Stellar holding the money and settling it.
          </p>
          <div className="steps">
            <article className="step-card">
              <div className="step-num">1</div>
              <h3>Agree and fund</h3>
              <p>The seller creates the deal. Anyone with the link funds it and becomes the buyer. The money waits in a Soroban contract, visible to both sides.</p>
            </article>
            <article className="step-card">
              <div className="step-num">2</div>
              <h3>Fulfil and prove</h3>
              <p>The seller ships and submits evidence. Every step lands in the Proof of Commerce record, with on chain facts kept apart from submitted claims.</p>
            </article>
            <article className="step-card">
              <div className="step-num">3</div>
              <h3>Settle or resolve</h3>
              <p>Confirmation releases the money. A dispute gets an AI evidence review and a human decision, and the outcome updates both sides' reputation.</p>
            </article>
          </div>
        </div>
      </section>

      <section className="section section-flush">
        <div className="wrap">
          <span className="eyebrow">What Caparra does</span>
          <h2>Six layers of programmable trust</h2>
          <p className="section-sub">
            One transaction engine, one source of truth. Each layer does one job, states its limits,
            and can be checked on chain or in the open source code.
          </p>
          <div className="system-grid">
            <article className="step-card">
              <h3>1. Escrow</h3>
              <p>Holds payment in a Soroban contract until the agreed conditions are met. Deadlines, refunds and release are enforced by code.</p>
              <a href="#/how">See the flow</a>
            </article>
            <article className="step-card">
              <h3>2. Proof of Commerce</h3>
              <p>A verifiable record of every transaction, from agreement to delivery and settlement, with each step linked to the Stellar explorer.</p>
              <a href="#/verify">Verify a deal</a>
            </article>
            <article className="step-card">
              <h3>3. Dispute Resolution</h3>
              <p>A structured way to resolve disagreements. Both sides stated, evidence fingerprinted, a bounded arbiter, and silence capped at 30 days.</p>
              <a href="#/disputes">Open Resolve</a>
            </article>
            <article className="step-card">
              <h3>4. AI Intelligence</h3>
              <p>Reviews evidence, builds the timeline, flags missing documents and conflicting details, and writes the dispute summary. Humans decide.</p>
              <a href="#/disputes">See it on a dispute</a>
            </article>
            <article className="step-card">
              <h3>5. Reputation</h3>
              <p>Trust profiles built only from completed transactions and verified outcomes. No score on a person, every number traceable.</p>
              <a href="#/reputation">Open reputation</a>
            </article>
            <article className="step-card">
              <h3>6. Connect</h3>
              <p>The same core through shareable links, a typed API client, Telegram, a CLI and MCP for authorised AI agents.</p>
              <a href="#/developers">For developers</a>
            </article>
          </div>
        </div>
      </section>

      <section className="section section-flush">
        <div className="wrap">
          <div className="trust-band">
            <span className="eyebrow">Infrastructure, not an app</span>
            <h2>One core. Every interface.</h2>
            <p className="section-sub">
              A buyer pays an Instagram seller through a link. A business takes protected payments on its
              website. A developer adds escrow to an app. An AI agent arranges a deal with proper
              authorisation. All of them call the same Caparra core, and Stellar settles every one.
            </p>
            <div className="trust-grid">
              <div>
                <h3>People</h3>
                <p>The web app and shareable links. Create, fund, prove and resolve a deal with no app to install and no wallet to start.</p>
              </div>
              <div>
                <h3>Developers and businesses</h3>
                <p>A typed Connect client, a CLI and Telegram tools over one shared core. Real testnet reads, prepared actions, explicit confirmation.</p>
              </div>
              <div>
                <h3>AI agents</h3>
                <p>An MCP server where agents read every deal and prepare every action inside a written grant. They never sign, release or decide.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <TemplatesSection />

      <section className="section section-flush">
        <div className="wrap">
          <div className="trust-band">
            <h2>Honest about wallets, assets, and trust</h2>
            <div className="trust-grid">
              <div>
                <h3>No wallet to start, stated precisely</h3>
                <p>No registration and no connected wallet are needed to begin. Every role still acts through a Stellar account, and keeping a payout means securing the account it lands in.</p>
              </div>
              <div>
                <h3>Only tested assets are supported</h3>
                <p>XLM is supported today, with more currencies on the way. Every supported currency is listed openly.</p>
              </div>
              <div>
                <h3>The arbiter is trusted, and bounded</h3>
                <p>A named arbiter decides disputes and can only split the held amount. Silence past 30 days triggers the half and half fallback.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="section section-flush" id="judge">
        <div className="wrap">
          <div className="judge-band">
            <div>
              <span className="eyebrow">Guided demo</span>
              <h2>Two scenarios. One infrastructure.</h2>
              <p className="judge-copy">
                A buyer wants a 500 USDC laptop from an Instagram seller. In the first deal it is funded,
                dispatch is proven, delivery is confirmed, the contract settles and the seller&apos;s
                reputation updates. In the second the buyer disputes delivery, and Caparra Intelligence
                lays out the evidence, flags what does not add up, and hands the case to a human arbiter.
              </p>
              <ol className="role-chips" aria-label="The three roles you will play">
                <li><span className="chip-num" aria-hidden="true">1</span> Buyer funds</li>
                <li><span className="chip-num" aria-hidden="true">2</span> Seller ships and claims</li>
                <li><span className="chip-num" aria-hidden="true">3</span> Arbiter decides disputes</li>
              </ol>
            </div>
            <ModePicker mode={mode} setMode={setMode} />
            {judgeError ? (
              <div className="error-box" role="alert">{judgeError}</div>
            ) : null}
            <div>
              <button type="button" className="btn btn-primary" disabled={scenarioBusy} onClick={onScenarios}>
                {scenarioBusy ? <span className="spinner" aria-hidden="true" /> : null}
                {scenarioBusy ? "Setting up both scenarios" : "Run both scenarios"}
              </button>
              <p className="hero-note">
                Opens the disputed deal in the arbiter view. The completed deal is in My Transactions.
                Labelled practice money.
              </p>
            </div>
            <div>
              <p className="hero-note">Or walk one deal yourself, on the live testnet or in practice mode.</p>
              <button type="button" className="btn btn-ghost" disabled={judgeBusy} onClick={() => onJudgeDemo(mode)}>
                {judgeBusy ? <span className="spinner" aria-hidden="true" /> : null}
                {judgeBusy
                  ? "Setting up your demo deal"
                  : mode === "testnet"
                    ? "Start a live demo deal"
                    : "Start the simulation"}
              </button>
              <p className="hero-note">
                {mode === "testnet"
                  ? "Live demo creates a real protected deal on the Stellar network with demo funds. It can take a few seconds and no real money moves."
                  : "Practice mode uses pretend money, clearly labelled. Switch to the live demo any time to see it work for real."}
              </p>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}

const CREATE_STEPS = ["Details", "Parties", "Asset and amount", "Deadlines and dispute policy", "Review"] as const;

export interface CreateDraft {
  templateId?: string; item?: string; amount?: string; asset?: string;
  shipDays?: number; confirmDays?: number; source?: string;
}

export function CreateSale({ onCreate, initial }: { onCreate: (escrow: Escrow) => void; initial?: CreateDraft }) {
  const initialTemplate = templateById(initial?.templateId);
  const [step, setStep] = useState(0);
  const [templateId, setTemplateId] = useState(initialTemplate.id);
  const [mode, setMode] = useState<ChainMode>("testnet");
  const [item, setItem] = useState(initial?.item ?? "");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState(initial?.amount ?? "");
  const [asset, setAsset] = useState(initial?.asset === "DEMO" ? "XLM" : (initial?.asset ?? "XLM"));
  const [sellerName, setSellerName] = useState("");
  const [sellerCity, setSellerCity] = useState("");
  const [sellerContact, setSellerContact] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [shipDays, setShipDays] = useState(initial?.shipDays ?? initialTemplate.shipDays);
  const [confirmDays, setConfirmDays] = useState(initial?.confirmDays ?? initialTemplate.confirmDays);
  const [disputePolicy, setDisputePolicy] = useState(
    "A named arbiter reviews both sides and decides inside 30 days. If the arbiter stays silent, the contract splits the held money half and half.",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState<Escrow | null>(null);
  const [copied, setCopied] = useState("");

  const value = Number(amount);
  const settlement = mode === "testnet" ? "XLM" : asset;

  function validateStep(current: number): string {
    if (current === 0 && !item.trim()) return "Give the item a name your buyer will recognise.";
    if (current === 0 && imageUrl.trim() && !/^https:\/\/[^\s]+$/.test(imageUrl.trim()))
      return "The photo link must start with https:// so buyers only load it over a secure connection.";
    if (current === 1 && !sellerName.trim()) return "Add your name so the buyer knows who they are paying.";
    if (current === 2 && !/^\d+(\.\d+)?$/.test(amount.trim())) return "Enter the amount as a plain number, like 45 or 12.50.";
    if (current === 2 && (!Number.isFinite(value) || value <= 0)) return "Enter an amount above zero.";
    if (current === 2 && (amount.trim().split(".")[1]?.length ?? 0) > (mode === "testnet" ? 7 : 2))
      return mode === "testnet" ? "XLM amounts can have at most 7 decimal places." : "Use at most 2 decimal places.";
    if (current === 2 && mode === "testnet" && value > 500)
      return "Live demo deals are capped at 500 XLM.";
    if (current === 3 && (!Number.isInteger(shipDays) || shipDays < 1 || shipDays > 90)) return "The shipping window must be a whole number of days between 1 and 90.";
    if (current === 3 && (!Number.isInteger(confirmDays) || confirmDays < 1 || confirmDays > 90)) return "The confirmation window must be between 1 and 90 days.";
    if (current === 3 && disputePolicy.trim().length < 20)
      return "State the dispute policy in plain words the buyer can read before funding.";
    return "";
  }

  function next() {
    const problem = validateStep(step);
    setError(problem);
    if (!problem) setStep(Math.min(step + 1, CREATE_STEPS.length - 1));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    // Enter in a field on an earlier step submits the form implicitly.
    // Treat that as Continue, never as creating the deal early.
    if (step < CREATE_STEPS.length - 1) {
      next();
      return;
    }
    if (busy) return;
    for (let index = 0; index < CREATE_STEPS.length - 1; index += 1) {
      const problem = validateStep(index);
      if (problem) {
        setError(problem);
        setStep(index);
        return;
      }
    }
    setError("");
    setBusy(true);
    try {
      const escrow = await createEscrow(
        {
          item: item.trim(),
          description: description.trim(),
          amount: value,
          settlementAsset: asset,
          sellerName: sellerName.trim(),
          sellerCity: sellerCity.trim(),
          sellerContact: sellerContact.trim(),
          imageUrl: imageUrl.trim() || undefined,
          terms: { shipDays, confirmDays, disputePolicy: disputePolicy.trim(), templateId, milestones: templateById(templateId).milestones },
        },
        mode,
      );
      track("escrow_created", mode, escrow.settlementAsset);
      onCreate(escrow);
      setCreated(escrow);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong while creating the link. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function copy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
      if (created) track("link_shared", created.mode, created.settlementAsset);
    } catch {
      setCopied("");
    }
  }

  if (created) {
    return (
      <main className="page" id="main" tabIndex={-1}>
        <div className="narrow">
          <span className="status-pill green">Protected deal ready</span>
          <h1 className="created-title">Send this link to your buyer</h1>
          <p className="page-sub">
            {created.item} for {created.amount} {created.settlementAsset}. Anyone with the buyer link
            can fund it, on any device, then you ship.{" "}
            {created.mode === "testnet"
              ? "The link opens the same deal wherever it is shared."
              : "Practice deals live in this browser."}
          </p>
          <div className="card">
            <SharePanel link={saleLink(created, "buyer")} escrow={created} />
            <span className="share-label">Your seller link</span>
            <div className="share-link">
              <code>{saleLink(created, "seller")}</code>
              <button type="button" className="btn btn-ghost btn-small" onClick={() => copy(saleLink(created, "seller"), "seller")}>
                {copied === "seller" ? "Copied" : "Copy"}
              </button>
            </div>
            <span className="share-label">Deal Passport verification link</span>
            <div className="share-link">
              <code>{passportLink(created)}</code>
              <button type="button" className="btn btn-ghost btn-small" onClick={() => copy(passportLink(created), "passport")}>
                {copied === "passport" ? "Copied" : "Copy"}
              </button>
            </div>
            <p className="visually-hidden" role="status" aria-live="polite">
              {copied ? "Link copied." : ""}
            </p>
            <div className="action-stack">
              <button type="button" className="btn btn-primary btn-block" onClick={() => go(escrowPath(created, "buyer"))}>
                Open the buyer view
              </button>
              <button type="button" className="btn btn-ghost btn-block" onClick={() => go(escrowPath(created, "seller"))}>
                Open my seller view
              </button>
              <a className="btn btn-ghost btn-block" href={`#/passport/${created.id}`}>
                Open the Deal Passport
              </a>
            </div>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="page" id="main" tabIndex={-1}>
      <div className="narrow">
        <span className="eyebrow">Caparra Link</span>
        <h1>Create a protected deal</h1>
        <p className="page-sub">
          Five short steps, then one link for the chat where you already sell. Your buyer funds it,
          you ship, and delivery releases your money.
        </p>
        {initial?.source === "telegram" ? (
          <div className="notice-box" role="status">
            <strong>Draft from Telegram.</strong> Nobody goes first. Everything is proven. Review every term before creating. Nothing was created or signed in the bot.
          </div>
        ) : null}
        <ol className="create-steps" aria-label="Create progress">
          {CREATE_STEPS.map((label, index) => (
            <li
              key={label}
              className={index === step ? "current" : index < step ? "done" : ""}
              aria-current={index === step ? "step" : undefined}
            >
              <span className="progress-dot" aria-hidden="true">
                {index < step ? "✓" : index + 1}
              </span>
              {label}
            </li>
          ))}
        </ol>
        {error ? (
          <div className="error-box" role="alert">{error}</div>
        ) : null}
        <form className="card" onSubmit={submit}>
          {step === 0 ? (
            <>
              <h2>Details</h2>
              <div className="field">
                <label htmlFor="template">Deal template</label>
                <select id="template" value={templateId} aria-describedby="templateHint" onChange={(e) => {
                  const t = templateById(e.target.value);
                  setTemplateId(t.id); setShipDays(t.shipDays); setConfirmDays(t.confirmDays);
                }}>
                  {DEAL_TEMPLATES.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
                <p className="hint" id="templateHint">{templateById(templateId).summary} Milestones: {templateById(templateId).milestones.map((m) => m.label).join(", ")}.</p>
              </div>
              <div className="field">
                <label htmlFor="item">What are you selling?</label>
                <input id="item" value={item} onChange={(e) => setItem(e.target.value)} placeholder={templateById(templateId).itemPlaceholder} autoComplete="off" required />
              </div>
              <div className="field">
                <label htmlFor="description">Details for the buyer</label>
                <textarea id="description" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Size, colour, condition, delivery area, and anything else the buyer should know before paying." />
                <p className="hint">Clear terms protect both sides if a dispute opens. Signal flags thin descriptions.</p>
              </div>
              <div className="field">
                <label htmlFor="imageUrl">Photo link, optional</label>
                <input id="imageUrl" value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} placeholder="https://example.com/tote.jpg" inputMode="url" autoComplete="url" aria-describedby="imageHint" />
                <p className="hint" id="imageHint">Shown to the buyer from the link itself. The listing words are hashed on chain, so a tampered link is flagged.</p>
              </div>
            </>
          ) : null}

          {step === 1 ? (
            <>
              <h2>Parties</h2>
              <p className="role-intro">
                No buyer is named here. Whoever funds the link becomes the buyer. Your name and contact
                help the buyer check the deal is real before funding.
              </p>
              <div className="field-row">
                <div className="field">
                  <label htmlFor="sellerName">Your name</label>
                  <input id="sellerName" value={sellerName} onChange={(e) => setSellerName(e.target.value)} placeholder="Maya Prasetyo" autoComplete="name" required />
                </div>
                <div className="field">
                  <label htmlFor="sellerCity">Your city</label>
                  <input id="sellerCity" value={sellerCity} onChange={(e) => setSellerCity(e.target.value)} placeholder="Jakarta" autoComplete="address-level2" />
                </div>
              </div>
              <div className="field">
                <label htmlFor="sellerContact">How the buyer reaches you</label>
                <input id="sellerContact" value={sellerContact} onChange={(e) => setSellerContact(e.target.value)} placeholder="Shop chat where you agreed the sale" aria-describedby="contactHint" />
                <p className="hint" id="contactHint">Shown to the buyer so they can ask questions before funding. Anyone with the link can read it, so keep private detail out.</p>
              </div>
            </>
          ) : null}

          {step === 2 ? (
            <>
              <h2>Asset and amount</h2>
              <div className="field-row">
                <div className="field">
                  <label htmlFor="amount">Amount</label>
                  <input id="amount" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="45" inputMode="decimal" required aria-describedby="amountHint" />
                  <p className="hint" id="amountHint">{mode === "testnet" ? "Live demo deals settle in XLM." : "This is the amount held for you until delivery."}</p>
                </div>
                <div className="field">
                  <label htmlFor="asset">You receive</label>
                  <select id="asset" value={mode === "testnet" ? "XLM" : asset} disabled={mode === "testnet"} onChange={(e) => setAsset(e.target.value)} aria-describedby="assetHint">
                    <option value="USDC">USDC, practice only today</option>
                    <option value="XLM">XLM, Stellar lumens</option>
                    <option value="EURC">EURC, practice only</option>
                  </select>
                  <p className="hint" id="assetHint">The buyer can pay in a different asset where a conversion path exists. See supported currencies for details.</p>
                </div>
              </div>
              <div className="field">
                <span className="field-label" id="modeLabel">How should this deal run?</span>
                <ModePicker mode={mode} setMode={setMode} />
              </div>
              {Number.isFinite(value) && value > 0 ? (
                <div className="breakdown">
                  <div className="row"><span>Held safely by Caparra</span><span className="tnum">{value} {settlement}</span></div>
                  <div className="row"><span>Fee on confirmed release</span><span className="tnum">1 percent</span></div>
                  <div className="row total"><span>You receive on delivery</span><span className="tnum">{mode === "testnet" ? sellerNet(value) : value} {settlement}</span></div>
                </div>
              ) : null}
            </>
          ) : null}

          {step === 3 ? (
            <>
              <h2>Deadlines and dispute policy</h2>
              <div className="field-row">
                <div className="field">
                  <label htmlFor="shipDays">Ship within, days</label>
                  <input id="shipDays" type="number" min={1} max={90} value={shipDays} onChange={(e) => setShipDays(Number(e.target.value))} aria-describedby="shipHint" />
                  <p className="hint" id="shipHint">If this passes with no shipment marked, the buyer can be refunded. Maximum is 90 days.</p>
                </div>
                <div className="field">
                  <label htmlFor="confirmDays">Confirm window, days</label>
                  <input id="confirmDays" type="number" min={1} max={90} value={confirmDays} onChange={(e) => setConfirmDays(Number(e.target.value))} aria-describedby="confirmHint" />
                  <p className="hint" id="confirmHint">After shipping, the buyer has this long to confirm or dispute before the money can release on its own.</p>
                </div>
              </div>
              <div className="field">
                <label htmlFor="disputePolicy">Dispute policy the buyer reads before funding</label>
                <textarea id="disputePolicy" value={disputePolicy} onChange={(e) => setDisputePolicy(e.target.value)} />
              </div>
              <div className="notice-box">
                <strong>Disclosed before funding.</strong> A dispute freezes the held money. The arbiter
                has 30 days to decide and can only split this amount between buyer and seller. Silence
                past 30 days the money is split half and half with no
                fee. Software never decides a dispute.
              </div>
            </>
          ) : null}

          {step === 4 ? (
            <>
              <h2>Review the agreement</h2>
              <div className="agreement-preview" aria-label="Agreement preview">
                <p>
                  <strong>{sellerName || "Seller"}</strong>
                  {sellerCity ? ` in ${sellerCity}` : ""} will sell{" "}
                  <strong>{item || "the item"}</strong> for{" "}
                  <strong className="tnum">{amount || "0"} {settlement}</strong>. The buyer is whoever
                  funds the link. Caparra holds the full amount until delivery is confirmed.
                </p>
                {description ? <p>{description}</p> : null}
                <dl className="fact-list">
                  <div><dt>Mode</dt><dd>{mode === "testnet" ? "Live demo, real network, no real money" : "Practice, pretend money, clearly labelled"}</dd></div>
                  <div><dt>Seller receives</dt><dd className="tnum">{Number.isFinite(value) ? (mode === "testnet" ? sellerNet(value) : value) : 0} {settlement} on confirmed delivery</dd></div>
                  <div><dt>Ship within</dt><dd>{shipDays} days</dd></div>
                  <div><dt>Confirm window</dt><dd>{confirmDays} days after shipping</dd></div>
                  <div><dt>Dispute policy</dt><dd>{disputePolicy}</dd></div>
                  <div><dt>Buyer contact route</dt><dd>{sellerContact || "Not stated. Signal will flag this for the buyer."}</dd></div>
                </dl>
                <p className="hint">
                  These terms are locked in at creation and the listing words are
                  hashed, so a later edit to the link is flagged. Terms cannot change after creation.
                </p>
              </div>
            </>
          ) : null}

          <div className="action-stack create-actions">
            {step < CREATE_STEPS.length - 1 ? (
              <button key="continue" type="button" className="btn btn-primary btn-block" onClick={next}>
                Continue to {CREATE_STEPS[step + 1]}
              </button>
            ) : (
              <button key="submit" type="submit" className="btn btn-primary btn-block" disabled={busy}>
                {busy ? <span className="spinner" aria-hidden="true" /> : null}
                {busy
                  ? mode === "testnet"
                    ? "Creating your protected deal"
                    : "Creating your link"
                  : "Create the protected deal link"}
              </button>
            )}
            {step > 0 ? (
              <button type="button" className="btn btn-ghost btn-block" onClick={() => setStep(step - 1)}>
                Back to {CREATE_STEPS[step - 1]}
              </button>
            ) : null}
          </div>
        </form>
      </div>
    </main>
  );
}
