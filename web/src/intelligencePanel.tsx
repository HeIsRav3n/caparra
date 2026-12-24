import { useMemo, useState } from "react";
import type { Escrow } from "./chain/types";
import { config } from "./config";
import { analyzeDeal } from "./intelligence";
import type { Severity } from "./intelligence";

const SEVERITY_LABEL: Record<Severity, string> = { high: "Conflict", medium: "Gap", info: "Note" };

export function IntelligencePanel({ escrow }: { escrow: Escrow }) {
  const analysis = useMemo(() => analyzeDeal(escrow), [escrow]);
  const [showTimeline, setShowTimeline] = useState(false);
  const [copied, setCopied] = useState(false);
  const counts = {
    high: analysis.findings.filter((f) => f.severity === "high").length,
    medium: analysis.findings.filter((f) => f.severity === "medium").length,
  };

  return (
    <section className="card intel" aria-label="Caparra Intelligence evidence review">
      <div className="panel-head">
        <h2>Caparra Intelligence</h2>
        <span className={analysis.needsHumanReview ? "status-pill red" : "status-pill green"}>
          {analysis.needsHumanReview ? "Needs human review" : "No review needed"}
        </span>
      </div>
      <p className="role-intro">
        Evidence review for this deal: one timeline, missing documents, conflicting details and a
        neutral summary. It recommends and explains. It never releases, refunds or decides.
      </p>

      <div className="intel-stats" role="list" aria-label="Review totals">
        <div role="listitem"><strong className="tnum">{counts.high}</strong><span>Conflicts</span></div>
        <div role="listitem"><strong className="tnum">{counts.medium}</strong><span>Gaps</span></div>
        <div role="listitem"><strong className="tnum">{analysis.missing.length}</strong><span>Missing documents</span></div>
        <div role="listitem"><strong className="tnum">{analysis.timeline.length}</strong><span>Timeline entries</span></div>
      </div>

      <h3 className="intel-h">Dispute summary</h3>
      <p className="intel-summary">{analysis.summary}</p>
      <button
        type="button"
        className="btn btn-ghost btn-small"
        onClick={async () => {
          try { await navigator.clipboard.writeText(analysis.summary); setCopied(true); } catch { setCopied(false); }
        }}
      >
        {copied ? "Summary copied" : "Copy summary for the arbiter"}
      </button>

      {analysis.reviewReasons.length ? (
        <>
          <h3 className="intel-h">Why a human should review this</h3>
          <ul className="intel-reasons">
            {analysis.reviewReasons.map((r) => <li key={r}>{r}</li>)}
          </ul>
        </>
      ) : null}

      <h3 className="intel-h">Findings</h3>
      {analysis.findings.length === 0 ? (
        <p className="hint">Nothing to flag in the records so far.</p>
      ) : (
        <ul className="intel-findings">
          {analysis.findings.map((f, i) => (
            <li key={`${f.title}-${i}`} className={`intel-finding ${f.severity}`}>
              <span className="intel-sev">{SEVERITY_LABEL[f.severity]}</span>
              <div>
                <strong>{f.title}</strong>
                <p>{f.explanation}</p>
                <span className="intel-basis">Based on: {f.basis}</span>
              </div>
            </li>
          ))}
        </ul>
      )}

      {analysis.questions.length ? (
        <>
          <h3 className="intel-h">Ask before deciding</h3>
          <ol className="intel-reasons">
            {analysis.questions.map((q) => <li key={q}>{q}</li>)}
          </ol>
        </>
      ) : null}

      {analysis.extracted.tracking.length || analysis.extracted.dates.length || analysis.extracted.amounts.length ? (
        <>
          <h3 className="intel-h">Details read from the evidence</h3>
          <div className="breakdown breakdown-flat">
            {analysis.extracted.tracking.map((t, i) => (
              <div className="row" key={`t${i}`}><span>Tracking, {t.where}</span><span className="mono">{t.value}</span></div>
            ))}
            {analysis.extracted.dates.map((d, i) => (
              <div className="row" key={`d${i}`}><span>Date, {d.where}</span><span>{d.text}</span></div>
            ))}
            {analysis.extracted.amounts.map((a, i) => (
              <div className="row" key={`a${i}`}><span>Amount, {a.where}</span><span className="tnum">{a.value} {a.asset ?? ""}</span></div>
            ))}
          </div>
        </>
      ) : null}

      <button type="button" className="btn btn-ghost btn-block" aria-expanded={showTimeline} onClick={() => setShowTimeline(!showTimeline)}>
        {showTimeline ? "Hide the full timeline" : `Show the full timeline (${analysis.timeline.length})`}
      </button>
      {showTimeline ? (
        <ol className="intel-timeline">
          {analysis.timeline.map((t, i) => (
            <li key={`${t.at}-${i}`} className={t.source}>
              <span className="intel-src">{t.source === "chain" ? "On chain" : t.source === "evidence" ? "Evidence" : "Claim"}</span>
              <div>
                <strong>{t.label}</strong>
                <p>{t.detail}</p>
                <time dateTime={new Date(t.at).toISOString()}>{new Date(t.at).toLocaleString()}</time>
                {t.txHash ? (
                  <a href={`${config.explorerTxBase}${t.txHash}`} target="_blank" rel="noreferrer">
                    {t.txHash.slice(0, 10)}…
                  </a>
                ) : null}
              </div>
            </li>
          ))}
        </ol>
      ) : null}

      <div className="notice-box intel-boundary">
        <strong>Humans decide.</strong> {analysis.boundary} The analysis runs in your browser from
        the records on this deal, with no data sent anywhere, so anyone gets the same result.
      </div>
    </section>
  );
}
