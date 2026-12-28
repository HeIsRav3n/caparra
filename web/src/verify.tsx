import { useEffect, useState } from "react";
import { config } from "./config";
import { EVIDENCE_ESCROWS, FRESH_ESCROWS } from "./proof";
import type { DealPassportData } from "./connect/types";

/**
 * Caparra Verify and Proof of Commerce.
 * Public, read only. Anyone with a transaction reference can check what
 * was agreed, what happened, and how money settled, without seeing
 * private evidence. A matching hash proves evidence matches the recorded
 * commitment. It does not prove the original claim was true.
 */

const ALL = [...EVIDENCE_ESCROWS, ...FRESH_ESCROWS];

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function VerifyPage() {
  const params = new URLSearchParams(window.location.hash.split("?")[1] ?? "");
  const initial = params.get("c");
  const [ref, setRef] = useState(initial && /^\d{1,15}$/.test(initial) ? initial : "6");
  const [live, setLive] = useState<DealPassportData | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [qr, setQr] = useState("");
  const [evidenceText, setEvidenceText] = useState("");
  const [expectedHash, setExpectedHash] = useState("");
  const [hashResult, setHashResult] = useState("");

  const id = /^\d{1,15}$/.test(ref.trim()) ? Number(ref.trim()) : null;
  const proof = id === null ? undefined : ALL.find((e) => e.id === id);
  const verifyLink = `${window.location.origin}${window.location.pathname}#/verify?c=${id ?? ""}`;

  useEffect(() => {
    let cancelled = false;
    import("qrcode")
      .then((mod) => mod.default.toDataURL(verifyLink, { width: 112, margin: 1 }))
      .then((url) => { if (!cancelled) setQr(url); })
      .catch(() => { if (!cancelled) setQr(""); });
    return () => { cancelled = true; };
  }, [verifyLink]);

  async function readLive() {
    if (id === null) { setError("Enter a numeric transaction reference, for example 6."); return; }
    setBusy(true); setError("");
    try {
      const { CaparraConnect } = await import("./connect/client");
      setLive(await new CaparraConnect().getPassport(id));
    } catch (caught) {
      setLive(null);
      setError(caught instanceof Error
        ? `Live testnet read did not complete: ${caught.message} Saved proof below still opens on the explorer.`
        : "Live testnet read did not complete. Saved proof below still opens on the explorer.");
    } finally { setBusy(false); }
  }

  async function checkHash() {
    const actual = await sha256Hex(evidenceText);
    const expected = expectedHash.trim().toLowerCase();
    setHashResult(expected
      ? actual === expected
        ? `Match. SHA 256 ${actual} equals the recorded commitment. This proves the evidence matches what was committed, not that the claim inside it was true.`
        : `No match. This evidence hashes to ${actual}, which differs from the recorded commitment.`
      : `SHA 256 of this evidence: ${actual}. Paste a recorded commitment to compare.`);
  }

  const released = ALL.filter((e) => e.outcome === "Released").length;
  const resolved = ALL.filter((e) => e.outcome === "Resolved").length;
  const refunded = ALL.filter((e) => e.outcome === "Refunded").length;

  return (
    <main className="page" id="main" tabIndex={-1}>
      <div className="wrap page-wrap verify-page">
        <span className="eyebrow">Caparra Verify · Proof of Commerce</span>
        <h1>Verify a transaction anyone can check</h1>
        <p className="page-sub page-intro">
          Nobody goes first. Everything is proven. Screenshots can lie. Caparra proves the deal. Enter a transaction reference or scan the code.
          See what was agreed, what happened, and how the money settled, read live from
          Stellar testnet. Private evidence never appears here.
        </p>

        <section className="card">
          <div className="panel-head"><h2>Transaction reference</h2><span className="mode-badge testnet">Testnet · read only</span></div>
          <label htmlFor="verify-ref">Escrow reference</label>
          <div className="action-stack">
            <input id="verify-ref" inputMode="numeric" value={ref} onChange={(e) => setRef(e.target.value)} aria-describedby="verify-help" />
            <button type="button" className="btn btn-primary" onClick={() => void readLive()} disabled={busy}>
              {busy ? "Reading contract…" : "Verify on chain"}
            </button>
          </div>
          <p id="verify-help" className="hero-note">Proof references 0 to 7 carry a full evidence timeline below. Later judge deals verify live by reference.</p>
          {error ? <div className="error-box" role="alert">{error}</div> : null}
          {live ? (
            <dl className="fact-list">
              <div><dt>State</dt><dd>{live.state} · {live.terms.amountDisplay ?? live.terms.amountUnits} {live.terms.assetCode ?? "units"} · fee {live.terms.feeBps / 100} percent</dd></div>
              <div><dt>Seller</dt><dd className="mono">{live.parties.seller}</dd></div>
              <div><dt>Buyer</dt><dd className="mono">{live.parties.buyer ?? "none yet, open link"}</dd></div>
              <div><dt>Contract</dt><dd className="mono"><a href={`${config.explorerContractBase}${config.contractId}`} target="_blank" rel="noreferrer">{config.contractId}</a></dd></div>
              {live.warnings.length ? <div><dt>Reader warnings</dt><dd>{live.warnings.join(" ")}</dd></div> : null}
            </dl>
          ) : null}
          {qr ? <figure className="verify-qr"><img src={qr} alt={`QR code for Caparra Verify reference ${id ?? ""}`} width={112} height={112} /><figcaption className="hero-note">Scan to verify reference {id ?? "—"} · <span className="mono">{verifyLink}</span></figcaption></figure> : null}
        </section>

        <section className="card">
          <h2>Proof of Commerce timeline</h2>
          {proof ? (
            <>
              <p><strong>Escrow {proof.id}: {proof.title}</strong> · {proof.amount} · {proof.outcome}. {proof.assertion}.</p>
              <ol className="proof-steps">
                {proof.steps.map((step) => (
                  <li key={step.hash}><span>{step.label}</span>
                    <a className="mono" href={`${config.explorerTxBase}${step.hash}`} target="_blank" rel="noreferrer">{step.hash.slice(0, 10)}…{step.hash.slice(-6)}</a>
                  </li>
                ))}
              </ol>
            </>
          ) : <p>No saved timeline for this reference. Use Verify on chain for its live state, parties, amount and settlement terms.</p>}
          <p className="hero-note">Hash integrity, source authenticity and actual fulfilment are three different things. Caparra shows each separately and never claims a hash proves delivery.</p>
        </section>

        <section className="card">
          <h2>Check evidence against its commitment</h2>
          <p>Paste evidence text held off chain and the hash recorded for it. Checking happens in your browser. Nothing is uploaded.</p>
          <label htmlFor="evidence-text">Evidence text</label>
          <textarea id="evidence-text" value={evidenceText} onChange={(e) => setEvidenceText(e.target.value)} rows={4} />
          <label htmlFor="expected-hash">Recorded SHA 256 commitment</label>
          <input id="expected-hash" className="mono" value={expectedHash} onChange={(e) => setExpectedHash(e.target.value)} placeholder="64 hex characters" />
          <button type="button" className="btn btn-ghost" onClick={() => void checkHash()}>Check hash</button>
          {hashResult ? <p role="status">{hashResult}</p> : null}
        </section>

        <section className="card">
          <h2>Reputation from real records only</h2>
          <p>Derived from the {ALL.length} proof escrows on this contract, never reviews or invented scores: {released} released, {resolved} dispute resolved, {refunded} refunded on expiry, 48 proof transactions rechecked on Horizon 2026-12-22. An open dispute is shown as open, never as guilt. No users or volume are claimed beyond these records.</p>
          <div className="action-stack">
            <a className="btn btn-primary" href="#/proof">Full proof, all 48 transactions</a>
            <a className="btn btn-ghost" href="#/signal">Intelligence indicators, explained</a>
            <a className="btn btn-ghost" href="#/milestones">Milestones, honestly scoped</a>
          </div>
          <p className="hero-note">Intelligence organises evidence and explains risk. It never decides a dispute, releases, refunds or labels a person. Humans sign. The contract decides. Milestones guide evidence and confirmation today; settlement is one contract release, partial milestone payout is planned, not built.</p>
        </section>
      </div>
    </main>
  );
}
