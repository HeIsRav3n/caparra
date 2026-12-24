import { useEffect, useState } from "react";
import type { ChainMode, Escrow, EvidenceItem, Role } from "./chain/types";
import { encodeListing } from "./chain/types";
import { eventId } from "./chain/types";
import { config, sellerNet } from "./config";
import { ASSET_REGISTRY } from "./assets";
import { evaluateSignal } from "./signal";
import { track } from "./analytics";

/**
 * The five Caparra systems as interface pieces: Link sharing, Escrow helpers,
 * Deal Passport, Resolve, and Signal. Escrow actions themselves stay in the
 * sale page. Everything here reads real local or chain data only.
 */

export function Logo({ size = 40 }: { size?: number }) {
  return (
    <svg
      className="logo-mark"
      width={size}
      height={size}
      viewBox="0 0 48 48"
      role="img"
      aria-label="Caparra logo, two curved forms around a protected passage"
    >
      <path
        className="logo-form-a"
        d="M27.8 16.2 A11 11 0 1 0 27.8 31.8"
        fill="none"
        strokeWidth="5.4"
        strokeLinecap="round"
      />
      <path
        className="logo-form-b"
        d="M20.2 31.8 A11 11 0 1 0 20.2 16.2"
        fill="none"
        strokeWidth="5.4"
        strokeLinecap="round"
      />
      <circle className="logo-core" cx="24" cy="24" r="2.6" />
    </svg>
  );
}

export function QrCode({ value, label }: { value: string; label: string }) {
  const [src, setSrc] = useState("");
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    import("qrcode")
      .then((mod) =>
        mod.toDataURL(value, { width: 360, margin: 2, errorCorrectionLevel: "M" }),
      )
      .then((url) => {
        if (live) setSrc(url);
      })
      .catch(() => {
        if (live) setFailed(true);
      });
    return () => {
      live = false;
    };
  }, [value]);
  if (failed) return <p className="hint">The QR code could not be drawn here. The link itself still works.</p>;
  if (!src) return <p className="hint" role="status">Drawing the QR code.</p>;
  return <img className="qr-code" src={src} alt={label} width={180} height={180} />;
}

export function SharePanel({ link, escrow }: { link: string; escrow: Escrow }) {
  const [copied, setCopied] = useState(false);
  const text = `Protected deal on Caparra: ${escrow.item} for ${escrow.amount} ${escrow.settlementAsset}. The money stays held by the contract until delivery is confirmed.`;
  const encodedText = encodeURIComponent(text);
  const encodedLink = encodeURIComponent(link);

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      track("link_shared", escrow.mode, escrow.settlementAsset);
    } catch {
      setCopied(false);
    }
  }

  async function nativeShare() {
    track("link_shared", escrow.mode, escrow.settlementAsset);
    try {
      await navigator.share({ title: "Caparra protected deal", text, url: link });
    } catch {
      // The person closed the share sheet. Nothing else to do.
    }
  }

  return (
    <div className="share-panel">
      <div className="share-qr">
        <QrCode value={link} label={`QR code for the buyer link for ${escrow.item}`} />
        <p className="hint">Scan to open the buyer view on another phone.</p>
      </div>
      <div className="share-main">
        <span className="share-label">Buyer link</span>
        <div className="share-link">
          <code>{link}</code>
          <button type="button" className="btn btn-ghost btn-small" onClick={copy}>
            {copied ? "Copied" : "Copy link"}
          </button>
        </div>
        <p className="visually-hidden" role="status" aria-live="polite">
          {copied ? "Buyer link copied." : ""}
        </p>
        <div className="share-intents" aria-label="Share this link">
          {"share" in navigator ? (
            <button type="button" className="btn btn-ghost btn-small" onClick={nativeShare}>
              Share
            </button>
          ) : null}
          <a
            className="btn btn-ghost btn-small"
            href={`https://wa.me/?text=${encodedText}%20${encodedLink}`}
            target="_blank"
            rel="noreferrer"
            onClick={() => track("link_shared", escrow.mode, escrow.settlementAsset)}
          >
            WhatsApp
          </a>
          <a
            className="btn btn-ghost btn-small"
            href={`https://t.me/share/url?url=${encodedLink}&text=${encodedText}`}
            target="_blank"
            rel="noreferrer"
            onClick={() => track("link_shared", escrow.mode, escrow.settlementAsset)}
          >
            Telegram
          </a>
          <a
            className="btn btn-ghost btn-small"
            href={`https://twitter.com/intent/tweet?text=${encodedText}&url=${encodedLink}`}
            target="_blank"
            rel="noreferrer"
            onClick={() => track("link_shared", escrow.mode, escrow.settlementAsset)}
          >
            X
          </a>
          <a
            className="btn btn-ghost btn-small"
            href={`mailto:?subject=${encodeURIComponent("Caparra protected deal")}&body=${encodedText}%0A%0A${encodedLink}`}
            onClick={() => track("link_shared", escrow.mode, escrow.settlementAsset)}
          >
            Email
          </a>
        </div>
        <p className="hint">
          Anyone with this link can fund the deal and become the buyer. Send it only to the person you
          mean to sell to, in the chat where you agreed the sale.
        </p>
      </div>
    </div>
  );
}

export function SignalPanel({ escrow, compact = false }: { escrow: Escrow; compact?: boolean }) {
  const indicators = evaluateSignal(escrow);
  return (
    <section className="card signal-panel" aria-label={`Caparra Signal for ${escrow.item}`}>
      <div className="panel-head">
        <h2>Caparra Signal</h2>
        <span className="mode-badge">Explainable checks</span>
      </div>
      <p className="role-intro">
        Signal reads the terms, the link check, the evidence on this device, and the asset registry.
        It never scores a person and never labels anyone. Each check says why it fired and where the
        data came from.
      </p>
      {indicators.length === 0 ? (
        <p className="hint">No checks fired for this deal on this device.</p>
      ) : (
        <ul className="signal-list">
          {indicators.map((indicator) => (
            <li key={indicator.id} className={`signal-item ${indicator.level}`}>
              <span className="signal-dot" aria-hidden="true" />
              <div>
                <strong>{indicator.title}</strong>
                {!compact ? <p>{indicator.why}</p> : null}
                <p className="signal-source">Source: {indicator.source}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function passportId(escrow: Escrow): string {
  const chainPart =
    escrow.mode === "testnet" && escrow.chain.contractEscrowId !== undefined
      ? String(escrow.chain.contractEscrowId)
      : "SIM";
  return `CAP ${escrow.id.toUpperCase()} ${chainPart}`;
}

function shortRef(value: string | undefined): string {
  if (!value) return "Not recorded";
  return value.length > 18 ? `${value.slice(0, 10)}…${value.slice(-6)}` : value;
}

export function DealPassport({
  escrow,
  verificationLink,
}: {
  escrow: Escrow;
  verificationLink: string;
}) {
  const [copied, setCopied] = useState(false);
  const funding = escrow.events.find((event) => /funded/i.test(event.label));
  const payout = [...escrow.events]
    .reverse()
    .find((event) => /released|claimed|refunded|decided|resolved/i.test(event.label));
  const disputeEvent = escrow.events.find((event) => /dispute opened/i.test(event.label));
  const testnet = escrow.mode === "testnet";

  async function copy() {
    try {
      await navigator.clipboard.writeText(verificationLink);
      setCopied(true);
      track("link_shared", escrow.mode, escrow.settlementAsset);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section className="passport" aria-label={`Deal Passport for ${escrow.item}`}>
      <div className="passport-head">
        <div>
          <span className="eyebrow">Deal Passport</span>
          <h2>{escrow.item}</h2>
          <p className="passport-id">
            Passport <span className="mono">{passportId(escrow)}</span>
          </p>
        </div>
        <span className={testnet ? "mode-badge testnet" : "mode-badge"}>
          {testnet ? "Stellar testnet" : "Simulation"}
        </span>
      </div>

      <div className="passport-grid">
        <div className="passport-block verified">
          <h3>{testnet ? "Verified record" : "Practice record"}</h3>
          <p className="hint">
            {testnet
              ? "Facts read from the contract or carried by its transactions. Anyone can check them on the explorer."
              : "This deal ran in simulation with pretend money. There are no chain facts to verify, and every reference below is labelled simulated."}
          </p>
          <dl className="fact-list">
            <div><dt>Network</dt><dd>{testnet ? "Stellar testnet" : "Local simulation"}</dd></div>
            <div>
              <dt>Contract</dt>
              <dd className="mono">
                {testnet ? (
                  <a href={`${config.explorerContractBase}${config.contractId}`} target="_blank" rel="noreferrer">
                    {shortRef(config.contractId)}
                  </a>
                ) : (
                  "None, simulation"
                )}
              </dd>
            </div>
            <div>
              <dt>Contract escrow</dt>
              <dd className="mono">
                {testnet && escrow.chain.contractEscrowId !== undefined
                  ? escrow.chain.contractEscrowId
                  : "Not applicable"}
              </dd>
            </div>
            <div><dt>Amount held</dt><dd className="tnum">{escrow.amount} {escrow.settlementAsset}</dd></div>
            <div>
              <dt>Seller receives on release</dt>
              <dd className="tnum">
                {testnet ? sellerNet(escrow.amount) : escrow.amount} {escrow.settlementAsset}
              </dd>
            </div>
            <div><dt>Current state</dt><dd>{escrow.status}</dd></div>
            <div>
              <dt>Listing words check</dt>
              <dd>
                {escrow.remote
                  ? escrow.metadataVerified
                    ? "Match the original listing"
                    : "Do not match the original listing"
                  : testnet
                    ? "Locked in at creation"
                    : "Local words only"}
              </dd>
            </div>
            <div>
              <dt>Funding reference</dt>
              <dd className="mono">
                {funding?.txHash ? (
                  <a href={`${config.explorerTxBase}${funding.txHash}`} target="_blank" rel="noreferrer">
                    {shortRef(funding.txHash)}
                  </a>
                ) : funding?.simulatedRef ? (
                  `Simulated ${shortRef(funding.simulatedRef)}`
                ) : (
                  "Not funded yet"
                )}
              </dd>
            </div>
            <div>
              <dt>Payout or refund reference</dt>
              <dd className="mono">
                {payout?.txHash ? (
                  <a href={`${config.explorerTxBase}${payout.txHash}`} target="_blank" rel="noreferrer">
                    {shortRef(payout.txHash)}
                  </a>
                ) : payout?.simulatedRef ? (
                  `Simulated ${shortRef(payout.simulatedRef)}`
                ) : (
                  "Not settled yet"
                )}
              </dd>
            </div>
            <div><dt>Seller account</dt><dd className="mono">{shortRef(escrow.chain.sellerAddress)}</dd></div>
            <div><dt>Buyer account</dt><dd className="mono">{shortRef(escrow.chain.buyerAddress)}</dd></div>
            <div><dt>Arbiter account</dt><dd className="mono">{shortRef(escrow.chain.arbiterAddress)}</dd></div>
          </dl>
        </div>

        <div className="passport-block claims">
          <h3>Submitted by people</h3>
          <p className="hint">
            Words a person typed. The contract can prove these words were committed, never that they
            are true. Read them as claims, not facts.
          </p>
          <dl className="fact-list">
            <div><dt>Seller name</dt><dd>{escrow.sellerName || "Not stated"}</dd></div>
            <div><dt>Seller city</dt><dd>{escrow.sellerCity || "Not stated"}</dd></div>
            <div><dt>Seller contact</dt><dd>{escrow.sellerContact || "Not stated"}</dd></div>
            <div><dt>Buyer name</dt><dd>{escrow.buyerName || "Open link, buyer set at funding"}</dd></div>
            <div><dt>Description</dt><dd>{escrow.description || "Not stated"}</dd></div>
            <div>
              <dt>Deadlines chosen</dt>
              <dd>
                {escrow.terms
                  ? `Ship within ${escrow.terms.shipDays} days. Confirm window ${escrow.terms.confirmDays} days.`
                  : "Standard windows, ship in 7 days, confirm in 3 days."}
              </dd>
            </div>
            <div>
              <dt>Dispute policy</dt>
              <dd>
                {escrow.terms?.disputePolicy ??
                  "A named arbiter decides inside 30 days, then the contract splits the money half and half."}
              </dd>
            </div>
            {escrow.disputeReason ? (
              <div>
                <dt>Dispute claim</dt>
                <dd>
                  {escrow.disputeCategory ? `${escrow.disputeCategory}. ` : ""}
                  {escrow.disputeReason}
                  {disputeEvent ? ` Opened ${new Date(disputeEvent.at).toLocaleString()}.` : ""}
                </dd>
              </div>
            ) : null}
            {escrow.disputeResponse ? (
              <div><dt>Other party answer</dt><dd>{escrow.disputeResponse}</dd></div>
            ) : null}
          </dl>
        </div>
      </div>

      <div className="passport-block">
        <h3>State history</h3>
        <ol className="timeline">
          {escrow.events.map((event) => (
            <li key={event.id}>
              <span className="dot" aria-hidden="true" />
              <div className="label">{event.label}</div>
              <p className="detail">{event.detail}</p>
              <div className="when">
                <time dateTime={new Date(event.at).toISOString()}>
                  {new Date(event.at).toLocaleString()}
                </time>
              </div>
              {event.txHash ? (
                <div className="tx-line">
                  Testnet transaction{" "}
                  <a href={`${config.explorerTxBase}${event.txHash}`} target="_blank" rel="noreferrer">
                    {shortRef(event.txHash)}
                  </a>
                </div>
              ) : null}
              {event.simulatedRef ? (
                <div className="tx-line sim-ref">
                  Simulated reference {shortRef(event.simulatedRef)}. Not a real transaction.
                </div>
              ) : null}
            </li>
          ))}
        </ol>
        {(escrow.evidence ?? []).length > 0 ? (
          <>
            <h3>Evidence fingerprints</h3>
            <ul className="evidence-list">
              {(escrow.evidence ?? []).map((item) => (
                <li key={item.id}>
                  <strong>{item.label}</strong> by the {item.by},{" "}
                  {new Date(item.at).toLocaleString()}
                  <span className="mono evidence-hash">SHA 256 {item.hash}</span>
                  {item.note ? <span>{item.note}</span> : null}
                </li>
              ))}
            </ul>
            <p className="hint">
              A fingerprint proves a file or note existed in this exact form when it was recorded. It
              does not prove the claim inside it is true.
            </p>
          </>
        ) : null}
      </div>

      <div className="passport-block">
        <h3>Verification link</h3>
        <p className="hint">
          This public view carries no keys and no private contact detail beyond what the seller put in
          the listing. On testnet it reads terms and state from the contract on any device.
        </p>
        <div className="share-link">
          <code>{verificationLink}</code>
          <button type="button" className="btn btn-ghost btn-small" onClick={copy}>
            {copied ? "Copied" : "Copy link"}
          </button>
        </div>
        <p className="visually-hidden" role="status" aria-live="polite">
          {copied ? "Verification link copied." : ""}
        </p>
      </div>
    </section>
  );
}

async function sha256Hex(data: ArrayBuffer | string): Promise<string> {
  const bytes = typeof data === "string" ? new TextEncoder().encode(data) : new Uint8Array(data);
  const digest = await crypto.subtle.digest("SHA-256", bytes as BufferSource);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export function ResolveCentre({
  escrow,
  role,
  onUpdate,
}: {
  escrow: Escrow;
  role: Role;
  onUpdate: (next: Escrow) => void;
}) {
  const [label, setLabel] = useState("");
  const [note, setNote] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [response, setResponse] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");

  const disputeDeadline = escrow.disputeOpenedAt
    ? new Date(escrow.disputeOpenedAt + 30 * 24 * 3600 * 1000)
    : null;
  const canRespond =
    escrow.status === "disputed" && role !== "arbiter" && escrow.disputeBy !== role;

  async function addEvidence(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setSaved("");
    if (!label.trim()) return setError("Give the evidence a short label first.");
    if (!file && note.trim().length < 4) {
      return setError("Add a note or choose a file so there is something to fingerprint.");
    }
    setBusy(true);
    try {
      const hash = file ? await sha256Hex(await file.arrayBuffer()) : await sha256Hex(note.trim());
      const item: EvidenceItem = {
        id: eventId(),
        label: label.trim(),
        hash,
        note: note.trim(),
        by: role,
        at: Date.now(),
        fileName: file?.name,
        fileSize: file?.size,
      };
      onUpdate({ ...escrow, evidence: [...(escrow.evidence ?? []), item] });
      track("evidence_submitted", escrow.mode, escrow.settlementAsset);
      setLabel("");
      setNote("");
      setFile(null);
      setSaved("Evidence fingerprint recorded on this device and added to the Deal Passport.");
    } catch {
      setError("The fingerprint could not be computed in this browser. Try a smaller file or a note.");
    } finally {
      setBusy(false);
    }
  }

  function saveResponse(event: React.FormEvent) {
    event.preventDefault();
    if (response.trim().length < 8) return;
    onUpdate({ ...escrow, disputeResponse: response.trim(), disputeResponseBy: role });
    setResponse("");
    setSaved("Your answer is recorded on this device and shown in the Deal Passport.");
  }

  return (
    <section className="card resolve-centre" aria-label="Caparra Resolve dispute centre">
      <div className="panel-head">
        <h2>Caparra Resolve</h2>
        <span className="mode-badge">Neutral record</span>
      </div>
      <p className="role-intro">
        Resolve keeps both sides in one record. A named arbiter decides. Software never decides a
        dispute, and no automated system weighs the evidence. The arbiter can only split this held
        amount between buyer and seller. The arbiter cannot take the money, change the terms, or move
        any other deal.
      </p>
      <div className="notice-box">
        <strong>The deadline is part of the deal.</strong> If the arbiter does not decide within 30
        days of the dispute opening, anyone can trigger the contract fallback and the held money
        splits half and half, with no fee. That rule is disclosed here and before funding, so silence
        can never freeze the money forever.
        {disputeDeadline ? (
          <>
            {" "}
            This dispute opened {new Date(escrow.disputeOpenedAt ?? 0).toLocaleString()}, so the
            fallback opens after {disputeDeadline.toLocaleString()} on the contract clock.
          </>
        ) : null}
      </div>

      <div className="resolve-sides">
        <div className="resolve-side">
          <h3>Buyer side</h3>
          {escrow.disputeBy === "buyer" ? (
            <p>
              <strong>{escrow.disputeCategory ?? "Dispute"}</strong>
              <br />
              {escrow.disputeReason}
            </p>
          ) : escrow.disputeResponseBy === "buyer" ? (
            <p>{escrow.disputeResponse}</p>
          ) : (
            <p className="hint">No buyer statement recorded on this device yet.</p>
          )}
        </div>
        <div className="resolve-side">
          <h3>Seller side</h3>
          {escrow.disputeBy === "seller" ? (
            <p>
              <strong>{escrow.disputeCategory ?? "Dispute"}</strong>
              <br />
              {escrow.disputeReason}
            </p>
          ) : escrow.disputeResponseBy === "seller" ? (
            <p>{escrow.disputeResponse}</p>
          ) : (
            <p className="hint">No seller statement recorded on this device yet.</p>
          )}
        </div>
      </div>

      {canRespond && !escrow.disputeResponse ? (
        <form onSubmit={saveResponse} className="resolve-form">
          <div className="field">
            <label htmlFor="disputeResponse">Your answer to the dispute</label>
            <textarea
              id="disputeResponse"
              value={response}
              onChange={(event) => setResponse(event.target.value)}
              placeholder="State what happened from your side, with dates and tracking detail where you have them."
            />
            <p className="hint">
              Recorded on this device and shown in the passport. In this build the answer is not sent
              on chain, so share it with the arbiter in your chat as well.
            </p>
          </div>
          <button type="submit" className="btn btn-ghost btn-block" disabled={response.trim().length < 8}>
            Record my answer
          </button>
        </form>
      ) : null}

      <form onSubmit={addEvidence} className="resolve-form">
        <h3>Add evidence</h3>
        <p className="hint">
          The file stays on your device. Caparra records only its SHA 256 fingerprint, the label, and
          the time, so the exact file can be proven later without uploading it here.
        </p>
        {error ? (
          <div className="error-box" role="alert">
            {error}
          </div>
        ) : null}
        {saved ? (
          <div className="success-box" role="status">
            {saved}
          </div>
        ) : null}
        <div className="field">
          <label htmlFor="evidenceLabel">Evidence label</label>
          <input
            id="evidenceLabel"
            value={label}
            onChange={(event) => setLabel(event.target.value)}
            placeholder="Courier receipt, chat screenshot, parcel photo"
          />
        </div>
        <div className="field">
          <label htmlFor="evidenceNote">Note</label>
          <textarea
            id="evidenceNote"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="What this shows, and when it happened."
          />
        </div>
        <div className="field">
          <label htmlFor="evidenceFile">File, optional</label>
          <input
            id="evidenceFile"
            type="file"
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
          />
        </div>
        <button type="submit" className="btn btn-ghost btn-block" disabled={busy}>
          {busy ? <span className="spinner" aria-hidden="true" /> : null}
          {busy ? "Fingerprinting" : "Record evidence fingerprint"}
        </button>
      </form>

      {(escrow.evidence ?? []).length > 0 ? (
        <ul className="evidence-list">
          {(escrow.evidence ?? []).map((item) => (
            <li key={item.id}>
              <strong>{item.label}</strong> by the {item.by},{" "}
              {new Date(item.at).toLocaleString()}
              <span className="mono evidence-hash">SHA 256 {item.hash}</span>
              {item.note ? <span>{item.note}</span> : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="hint">No evidence recorded on this device for this deal yet.</p>
      )}
    </section>
  );
}

export function AssetRegistryView() {
  return (
    <div className="asset-registry">
      {ASSET_REGISTRY.map((asset) => (
        <article key={asset.code} className="card asset-card">
          <div className="panel-head">
            <h3>{asset.code}</h3>
            <span className={`asset-status ${asset.status}`}>{asset.statusLabel}</span>
          </div>
          <p className="asset-role">{asset.role}</p>
          <p>{asset.detail}</p>
        </article>
      ))}
      <p className="hint">
        Conversion happens before funding, never inside the contract. The buyer converts into the
        exact settlement amount, then funds, so contract accounting stays exact. The fee is 1 percent
        of the settlement amount on a confirmed release, taken from the seller payout. No fee applies
        to a dispute decision, the dispute fallback, or an expiry refund.
      </p>
    </div>
  );
}

export function saleQuery(escrow: Escrow): string {
  if (escrow.mode !== "testnet" || escrow.chain.contractEscrowId === undefined) return "";
  return `?c=${escrow.chain.contractEscrowId}&m=${encodeListing(escrow)}`;
}

export function saleLink(escrow: Escrow, role: Role): string {
  return `${window.location.origin}${window.location.pathname}#/s/${escrow.id}/${role}${saleQuery(escrow)}`;
}

export function escrowPath(escrow: Escrow, role: Role): string {
  return `/s/${escrow.id}/${role}${saleQuery(escrow)}`;
}

export function passportLink(escrow: Escrow): string {
  return `${window.location.origin}${window.location.pathname}#/passport/${escrow.id}${saleQuery(escrow)}`;
}

export function ModePicker({ mode, setMode }: { mode: ChainMode; setMode: (m: ChainMode) => void }) {
  return (
    <div className="mode-picker" role="radiogroup" aria-label="Choose how this deal runs">
      <button type="button" className={mode === "testnet" ? "mode-option selected" : "mode-option"} onClick={() => setMode("testnet")} aria-checked={mode === "testnet"} role="radio">
        <span className="mode-radio" aria-hidden="true" />
        <span>
          <strong>Stellar testnet, real transactions</strong>
          <span className="mode-desc">The deal runs on the deployed Soroban escrow contract. Demo accounts are funded by friendbot, every step is a real testnet transaction with an explorer link, and no real money moves.</span>
        </span>
      </button>
      <button type="button" className={mode === "simulation" ? "mode-option selected" : "mode-option"} onClick={() => setMode("simulation")} aria-checked={mode === "simulation"} role="radio">
        <span className="mode-radio" aria-hidden="true" />
        <span>
          <strong>Simulation, instant</strong>
          <span className="mode-desc">The full loop in your browser with pretend money. Every reference is labelled as simulated. Practice only, secondary to the real testnet deals.</span>
        </span>
      </button>
    </div>
  );
}
