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
}: {
  onJudgeDemo: (mode: ChainMode) => void;
  judgeBusy: boolean;
  judgeError: string;
}) {
  const [mode, setMode] = useState<ChainMode>("testnet");
  return (
    <main id="main" tabIndex={-1}>
      <section className="hero">
        <div className="wrap hero-grid">
          <div className="hero-copy">
            <span className="eyebrow">Open escrow link for social commerce</span>
            <h1>She will not pay first. You will not ship first.</h1>
            <p className="hero-sub">
              One Caparra link holds the money until delivery. No shared app, bank, country or wallet to start. Agents read and prepare. Humans sign. Contract decides.
            </p>
            <div className="hero-actions">
              <a className="btn btn-primary" href="#/create">
                Create a protected deal
              </a>
              <a className="btn btn-ghost" href="#/proof">
                See a real testnet deal
              </a>
            </div>
            <p className="hero-note">
              Testnet demo. No real money yet.
            </p>
            <ul className="proof-strip">
              <li>
                <span className="proof-tick" aria-hidden="true">✓</span>
                <span><strong>8 evidence escrows.</strong> <a href="#/proof">Proof table with every hash</a>, including fresh no-wallet escrow 6 and USDC escrow 7.</span>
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
          <h2>One link replaces the trust argument</h2>
          <p className="section-sub">
            Buyers fear paying first. Sellers fear shipping first. Escrow products exist, and each one
            tends to lock the deal to one app, one country, or one currency. Caparra carries the
            protection inside the link itself, into the chat where the sale already lives, anywhere in
            the world.
          </p>
          <div className="steps">
            <article className="step-card">
              <div className="step-num">1</div>
              <h3>Seller creates the deal</h3>
              <p>Item, amount, settlement asset, deadlines, and dispute policy, previewed as one agreement before the link exists.</p>
            </article>
            <article className="step-card">
              <div className="step-num">2</div>
              <h3>Buyer funds the hold</h3>
              <p>Anyone with the link can fund it and become the buyer. The exact amount is held safely, visible to both sides.</p>
            </article>
            <article className="step-card">
              <div className="step-num">3</div>
              <h3>Delivery settles it</h3>
              <p>The buyer confirms and the seller is paid. Deadlines, an expiry refund, and Resolve cover the sales that go wrong.</p>
            </article>
          </div>
        </div>
      </section>

      <section className="section section-flush">
        <div className="wrap">
          <h2>Five systems around every deal</h2>
          <p className="section-sub">
            Each system does one job and states its limits. Together they let trust travel with the
            transaction instead of staying locked inside one platform.
          </p>
          <div className="system-grid">
            <article className="step-card">
              <h3>Caparra Link</h3>
              <p>Guided creation, an agreement preview, a QR code, and share intents for chat, social, and email.</p>
              <a href="#/create">Create a link</a>
            </article>
            <article className="step-card">
              <h3>Caparra Escrow</h3>
              <p>Open funding with money held safely, clear deadlines, and proof for every release.</p>
              <a href="#/how">See the flow</a>
            </article>
            <article className="step-card">
              <h3>Deal Passport</h3>
              <p>A portable record with state history, evidence fingerprints, and a verification link.</p>
              <a href="#/passport">Open passports</a>
            </article>
            <article className="step-card">
              <h3>Caparra Resolve</h3>
              <p>A neutral dispute record. Both sides stated, evidence fingerprinted, silence bounded at 30 days.</p>
              <a href="#/disputes">Open Resolve</a>
            </article>
            <article className="step-card">
              <h3>Caparra Signal</h3>
              <p>Explainable checks from real deal data. No score, no label, every source stated.</p>
              <a href="#/signal">Read Signal</a>
            </article>
            <article className="step-card">
              <h3>Caparra Connect</h3>
              <p>Tools for developers to add protected deals to their own products.</p>
              <a href="#/developers">For developers</a>
            </article>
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
              <h2>Walk the whole loop in about two minutes</h2>
              <p className="judge-copy">
                We set up a deal for you. Maya in Jakarta is selling a handmade tote bag through her
                shop chat. You play the buyer, then the seller, then the arbiter if you open a dispute.
                Nothing to install and no wallet to connect.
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
              <button type="button" className="btn btn-primary" disabled={judgeBusy} onClick={() => onJudgeDemo(mode)}>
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

export function CreateSale({ onCreate }: { onCreate: (escrow: Escrow) => void }) {
  const [step, setStep] = useState(0);
  const [templateId, setTemplateId] = useState("social-commerce");
  const [mode, setMode] = useState<ChainMode>("testnet");
  const [item, setItem] = useState("");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [asset, setAsset] = useState("XLM");
  const [sellerName, setSellerName] = useState("");
  const [sellerCity, setSellerCity] = useState("");
  const [sellerContact, setSellerContact] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [shipDays, setShipDays] = useState(7);
  const [confirmDays, setConfirmDays] = useState(3);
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
