import { useState } from "react";
import type { Escrow } from "./chain/types";
import { DEAL_TEMPLATES, templateById } from "./templates";
import { AGENTS, checkAgentAction, loadAudit, recordAudit } from "./agents";
import type { AgentGrant, AuditEntry } from "./agents";
import { STATUS_LABEL } from "./pages";

/** Transaction Observatory: visual state driven only by the real deal. */
export function Observatory({ escrow }: { escrow: Escrow }) {
  const funded = ["funded", "shipped", "claimable", "claimed", "disputed", "resolved"].includes(escrow.status);
  const settled = escrow.status === "claimed" || escrow.status === "resolved";
  const paused = escrow.status === "disputed";
  const refunded = escrow.status === "refunded";
  const centre = paused
    ? "Paused in dispute"
    : settled
      ? "Settled and confirmed"
      : refunded
        ? "Refunded in full"
        : funded
          ? "Funds secured"
          : escrow.status === "cancelled"
            ? "Cancelled"
            : "Waiting to fund";
  const milestones = escrow.terms?.milestones ?? templateById(escrow.terms?.templateId).milestones;
  return (
    <div className="card observatory" aria-label={`Transaction observatory. ${centre}.`}>
      <h2>Transaction Observatory</h2>
      <p className="role-intro">
        Live from this deal record. Nothing here is decorative activity: every node reflects the
        current state, evidence count and timeline.
      </p>
      <div className={`observatory-stage${paused ? " paused" : ""}${settled ? " settled" : ""}`}>
        <div className="obs-node">
          <span className="obs-role">Buyer</span>
          <strong>{escrow.buyerName || "Whoever funds the link"}</strong>
          <span>{funded ? "Funded the hold" : "Not funded yet"}</span>
        </div>
        <div className="obs-link" aria-hidden="true"><span className={funded ? "obs-pulse on" : "obs-pulse"} /></div>
        <div className="obs-core">
          <span className="obs-role">Escrow</span>
          <strong className="tnum">{escrow.amount} {escrow.settlementAsset}</strong>
          <span>{centre}</span>
        </div>
        <div className="obs-link" aria-hidden="true"><span className={settled ? "obs-pulse on" : "obs-pulse"} /></div>
        <div className="obs-node">
          <span className="obs-role">Seller</span>
          <strong>{escrow.sellerName}</strong>
          <span>{escrow.status === "shipped" ? "Shipped" : settled ? "Paid" : "Waiting"}</span>
        </div>
      </div>
      <dl className="fact-list">
        <div><dt>State</dt><dd>{STATUS_LABEL[escrow.status]}</dd></div>
        <div><dt>Template</dt><dd>{templateById(escrow.terms?.templateId).name}</dd></div>
        <div><dt>Evidence references</dt><dd>{(escrow.evidence ?? []).length} recorded, files stay off chain</dd></div>
        <div><dt>Timeline events</dt><dd>{escrow.events.length}</dd></div>
        <div><dt>Dispute</dt><dd>{paused ? "Open. Normal settlement is frozen." : "None open"}</dd></div>
      </dl>
      <h3>Milestones</h3>
      <ol className="milestone-list">
        {milestones.map((m, i) => (
          <li key={m.label}>
            <span className="progress-dot" aria-hidden="true">{i + 1}</span>
            <div><strong>{m.label}</strong><p>{m.detail}</p></div>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function TemplatesSection() {
  return (
    <section className="section section-flush">
      <div className="wrap">
        <h2>One infrastructure, every kind of deal</h2>
        <p className="section-sub">
          Templates shape terms, milestones and evidence expectations. Settlement always runs through
          the same protected contract, so a rental deposit and a supplier order carry the same proof.
        </p>
        <div className="system-grid">
          {DEAL_TEMPLATES.map((t) => (
            <article className="step-card" key={t.id}>
              <h3>{t.name}</h3>
              <p><strong>{t.audience}.</strong> {t.summary}</p>
              <a href={`#/create?template=${t.id}&shipDays=${t.shipDays}&confirmDays=${t.confirmDays}&source=templates`}>Start with this template</a>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

export function MilestonesPage({ escrows }: { escrows: Escrow[] }) {
  return (
    <main className="page" id="main" tabIndex={-1}>
      <div className="wrap">
        <span className="eyebrow">Milestones</span>
        <h1>Milestones across your deals</h1>
        <p className="page-sub">Checkpoints come from the template each deal was created with. They guide evidence and confirmation; the contract state machine decides settlement.</p>
        {escrows.length === 0 ? (
          <div className="card empty"><h2>No deals yet</h2><p>Create a protected deal and its milestones will appear here.</p>
          <a className="btn btn-primary" href="#/create">Create a protected deal</a></div>
        ) : (
          <div className="system-grid">
            {escrows.map((e) => (
              <article className="step-card" key={e.id}>
                <h3>{e.item}</h3>
                <p>{templateById(e.terms?.templateId).name} · {STATUS_LABEL[e.status]}</p>
                <ol className="milestone-list compact">
                  {(e.terms?.milestones ?? templateById(e.terms?.templateId).milestones).map((m) => (
                    <li key={m.label}><div><strong>{m.label}</strong><p>{m.detail}</p></div></li>
                  ))}
                </ol>
              </article>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}

export function AgentCentre() {
  const [agentId, setAgentId] = useState("deal");
  const [operation, setOperation] = useState("prepare-draft");
  const [amount, setAmount] = useState("25");
  const [maxAmount, setMaxAmount] = useState("100");
  const [approvalAbove, setApprovalAbove] = useState("50");
  const [revoked, setRevoked] = useState(false);
  const [result, setResult] = useState("");
  const [audit, setAudit] = useState<AuditEntry[]>(() => loadAudit());

  function runCheck() {
    const grant: AgentGrant = {
      agentId, principal: "You", allowedOperations: ["prepare-draft", "policy-check", "prepare-transaction", "organise-evidence"],
      approvedAssets: ["XLM"], approvedCounterparties: [],
      maxAmount: Number(maxAmount) || 0, approvalAbove: Number(approvalAbove) || 0,
      expiresAt: Date.now() + 7 * 24 * 3600 * 1000, revoked,
    };
    const check = checkAgentAction(grant, { operation, asset: "XLM", amount: Number(amount) || 0 });
    const outcome = check.allowed
      ? check.requiresApproval ? "Allowed, human approval required before signing." : "Allowed inside the grant."
      : `Denied. ${check.reasons.join(" ")}`;
    setResult(outcome);
    setAudit(recordAudit({ at: Date.now(), agentId, action: operation, outcome }));
  }

  return (
    <main className="page" id="main" tabIndex={-1}>
      <div className="wrap">
        <span className="eyebrow">Agent Centre</span>
        <h1>Intelligence agents, on a short leash</h1>
        <p className="page-sub">
          Agents prepare, check and organise inside a written grant: spending limit, approved assets
          and counterparties, allowed operations, expiry and revocation. They never hold keys, never
          sign, never decide disputes, and never bypass the contract. This centre runs the real
          permission check locally; a hosted agent service is planned and labelled planned.
        </p>
        <div className="system-grid">
          {AGENTS.map((a) => (
            <article className="step-card" key={a.id}>
              <h3>{a.name}</h3>
              <p>{a.job}</p>
              <p><strong>May:</strong> {a.may.join(". ")}.</p>
              <p><strong>Never:</strong> {a.mayNever.join(". ")}.</p>
            </article>
          ))}
        </div>
        <div className="card">
          <h2>Test a grant</h2>
          <div className="field-row">
            <div className="field"><label htmlFor="agentPick">Agent</label>
              <select id="agentPick" value={agentId} onChange={(e) => setAgentId(e.target.value)}>
                {AGENTS.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select></div>
            <div className="field"><label htmlFor="agentOp">Operation</label>
              <select id="agentOp" value={operation} onChange={(e) => setOperation(e.target.value)}>
                <option value="prepare-draft">Prepare a draft</option>
                <option value="policy-check">Run a policy check</option>
                <option value="prepare-transaction">Prepare a transaction for signing</option>
                <option value="organise-evidence">Organise evidence</option>
                <option value="resolve-dispute">Decide a dispute</option>
                <option value="release-funds">Release funds</option>
              </select></div>
          </div>
          <div className="field-row">
            <div className="field"><label htmlFor="agentAmount">Amount, XLM</label>
              <input id="agentAmount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
            <div className="field"><label htmlFor="agentMax">Grant maximum, XLM</label>
              <input id="agentMax" inputMode="decimal" value={maxAmount} onChange={(e) => setMaxAmount(e.target.value)} /></div>
            <div className="field"><label htmlFor="agentApproval">Approval above, XLM</label>
              <input id="agentApproval" inputMode="decimal" value={approvalAbove} onChange={(e) => setApprovalAbove(e.target.value)} /></div>
          </div>
          <label className="check-line">
            <input type="checkbox" checked={revoked} onChange={(e) => setRevoked(e.target.checked)} />
            Grant revoked
          </label>
          <button type="button" className="btn btn-primary" onClick={runCheck}>Run the permission check</button>
          {result ? <div className="notice-box" role="status">{result}</div> : null}
          <h3>Audit history on this device</h3>
          {audit.length === 0 ? <p className="role-intro">No agent actions recorded yet.</p> : (
            <ul className="audit-list">
              {audit.slice(0, 8).map((entry, i) => (
                <li key={`${entry.at}-${i}`}>{new Date(entry.at).toLocaleString()} · {entry.agentId} · {entry.action} · {entry.outcome}</li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </main>
  );
}

export function NoticesPage() {
  return (
    <main className="page" id="main" tabIndex={-1}>
      <div className="narrow">
        <span className="eyebrow">Legal</span>
        <h1>Third party notices</h1>
        <p className="page-sub">
          Caparra is built with open source software. Each library keeps its own licence, and this
          page names them without claiming any of their marks.
        </p>
        <div className="card">
          <dl className="fact-list">
            <div><dt>React and React DOM</dt><dd>MIT licence, Meta Platforms and contributors.</dd></div>
            <div><dt>Vite and TypeScript</dt><dd>MIT and Apache 2.0 licences.</dd></div>
            <div><dt>Three.js</dt><dd>MIT licence, Three.js contributors.</dd></div>
            <div><dt>Stellar SDK for JavaScript</dt><dd>Apache 2.0 licence, Stellar Development Foundation.</dd></div>
            <div><dt>Soroban SDK</dt><dd>Apache 2.0 licence, Stellar Development Foundation.</dd></div>
            <div><dt>Sora, Geist and IBM Plex Mono fonts</dt><dd>SIL Open Font Licence 1.1, self hosted.</dd></div>
            <div><dt>QR code generation</dt><dd>MIT licence.</dd></div>
          </dl>
          <p className="role-intro">
            No trademark, registration, licence to operate, regulatory approval or independent
            security certification is claimed for Caparra. The contract has had an internal security
            review, published in the repository, and that is not an independent audit.
          </p>
        </div>
      </div>
    </main>
  );
}
