import { useCallback, useEffect, useState } from "react";
import { config } from "./config";
import { EVIDENCE_ESCROWS, FRESH_ESCROWS, PROOF_DEPLOY, USDC_TESTNET } from "./proof";
import type { ProofEscrow } from "./proof";
import type { DealPassportData } from "./connect/types";

/**
 * Judge proof surface and integration demo store. Every hash is from the
 * saved evidence outputs in the repository. The live panel reads the
 * deployed testnet contract in the browser; if the read fails it says
 * so and the saved hashes remain checkable on the explorer.
 */

function short(hash: string): string {
  return `${hash.slice(0, 10)}…${hash.slice(-6)}`;
}

function TxLink({ hash }: { hash: string }) {
  return (
    <a href={`${config.explorerTxBase}${hash}`} target="_blank" rel="noreferrer" className="mono">
      {short(hash)}
    </a>
  );
}

function EscrowProof({ escrow, open }: { escrow: ProofEscrow; open?: boolean }) {
  return (
    <details className="proof-escrow" open={open}>
      <summary>
        <span>
          <strong>
            {escrow.letter} · Escrow {escrow.id}: {escrow.title}
          </strong>
          <span className="proof-escrow-meta">
            {escrow.amount} · {escrow.outcome} · {escrow.steps.length} transactions
          </span>
        </span>
      </summary>
      <p className="proof-assertion">{escrow.assertion}</p>
      <ol className="proof-steps">
        {escrow.steps.map((step) => (
          <li key={step.hash}>
            <span>{step.label}</span>
            <TxLink hash={step.hash} />
          </li>
        ))}
      </ol>
    </details>
  );
}

interface LiveRead {
  passport: DealPassportData;
  count: number;
  readAt: string;
}

function useLiveEscrow(escrowId: number, auto: boolean) {
  const [live, setLive] = useState<LiveRead | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const run = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      const { CaparraConnect } = await import("./connect/client");
      const client = new CaparraConnect();
      const [passport, count] = await Promise.all([
        client.getPassport(escrowId),
        client.escrowCount(),
      ]);
      setLive({ passport, count, readAt: new Date().toLocaleTimeString() });
    } catch (caught) {
      setLive(null);
      setError(
        caught instanceof Error
          ? `Live testnet read did not complete: ${caught.message} The saved hashes below still open on the explorer.`
          : "Live testnet read did not complete. The saved hashes below still open on the explorer.",
      );
    } finally {
      setBusy(false);
    }
  }, [escrowId]);
  useEffect(() => {
    if (auto) void run();
  }, [auto, run]);
  return { live, error, busy, run };
}

function LivePanel({ escrowId, auto, heading }: { escrowId: number; auto: boolean; heading: string }) {
  const { live, error, busy, run } = useLiveEscrow(escrowId, auto);
  return (
    <section className="card" aria-label={heading}>
      <div className="panel-head">
        <h2>{heading}</h2>
        <span className="mode-badge testnet">Live Stellar testnet read</span>
      </div>
      {busy ? (
        <p role="status">
          <span className="spinner" aria-hidden="true" /> Reading escrow {escrowId} from the contract…
        </p>
      ) : null}
      {error ? (
        <div className="error-box" role="alert">
          {error}{" "}
          <button type="button" className="btn btn-ghost btn-small" onClick={() => void run()}>
            Retry the live read
          </button>
        </div>
      ) : null}
      {live ? (
        <dl className="fact-list">
          <div>
            <dt>Escrow {escrowId} state</dt>
            <dd>
              {live.passport.state} · {live.passport.terms.amountDisplay ?? live.passport.terms.amountUnits}{" "}
              {live.passport.terms.assetCode ?? "units"} · fee {live.passport.terms.feeBps / 100} percent
            </dd>
          </div>
          <div>
            <dt>Seller</dt>
            <dd className="mono">{live.passport.parties.seller}</dd>
          </div>
          <div>
            <dt>Buyer</dt>
            <dd className="mono">{live.passport.parties.buyer ?? "none yet, open link"}</dd>
          </div>
          <div>
            <dt>Escrows on contract</dt>
            <dd>
              {live.count} total at read time {live.readAt}. Evidence escrows are 0 to 5, fresh proof
              escrows are 6 and 7, later judge deals add more.
            </dd>
          </div>
          {live.passport.warnings.length ? (
            <div>
              <dt>Reader warnings</dt>
              <dd>{live.passport.warnings.join(" ")}</dd>
            </div>
          ) : null}
        </dl>
      ) : null}
      {!live && !busy && !error ? (
        <button type="button" className="btn btn-primary" onClick={() => void run()}>
          Read escrow {escrowId} from testnet
        </button>
      ) : null}
    </section>
  );
}

export function ProofPage() {
  return (
    <main className="page" id="main" tabIndex={-1}>
      <div className="wrap page-wrap">
        <span className="eyebrow">Proof, not promises</span>
        <h1>Real testnet deals, checkable in one click</h1>
        <p className="page-sub page-intro">
          She will not pay first. You will not ship first. One link holds the money until delivery.
          Below is the contract, every evidence transaction, the 1 percent fee asserted to the
          stroop, and a live read of escrow 0. Testnet only. No real money yet.
        </p>

        <LivePanel escrowId={0} auto heading="Escrow 0, read live from the contract" />

        <section className="card">
          <h2>Contract</h2>
          <dl className="fact-list">
            <div>
              <dt>Contract id</dt>
              <dd className="mono">
                <a href={`${config.explorerContractBase}${config.contractId}`} target="_blank" rel="noreferrer">
                  {config.contractId}
                </a>
              </dd>
            </div>
            <div>
              <dt>Deployed</dt>
              <dd>
                {PROOF_DEPLOY.deployedAt} on Stellar testnet · upload <TxLink hash={PROOF_DEPLOY.uploadTx} /> ·
                deploy <TxLink hash={PROOF_DEPLOY.deployTx} />
              </dd>
            </div>
            <div>
              <dt>Wasm sha256</dt>
              <dd className="mono">{PROOF_DEPLOY.wasmHash}</dd>
            </div>
            <div>
              <dt>Fee proof</dt>
              <dd>
                1 percent on release, asserted exactly: 5 XLM pays seller 4.95 and platform 0.05
                (escrows 0, 3, 5, 6); 25 SETL pays 24.75 and 0.25 (escrow 4); 5 USDC pays 4.95 and
                0.05 (escrow 7). No fee on dispute resolve or expiry refund (escrows 1, 2).
              </dd>
            </div>
            <div>
              <dt>Assets, honestly</dt>
              <dd>
                XLM settlement tested in the web app. DEMO and PAY/SETL are labelled stand-ins.
                Circle testnet USDC settlement is now scripted and proven in escrow 7 (issuer{" "}
                <span className="mono">{USDC_TESTNET.issuer}</span>, SAC{" "}
                <span className="mono">{USDC_TESTNET.sac}</span>), but the web app still pins
                settlement to XLM and refuses other tokens in a sale link. Testnet USDC has no real
                value and testnet DEX liquidity is thin.
              </dd>
            </div>
          </dl>
        </section>

        <section className="card">
          <h2>Evidence run: escrows 0 to 5, 34 of the 48 proof transactions</h2>
          <p>
            Saved output in <span className="mono">scripts/evidence/last-run.txt</span>, rerunnable
            with <span className="mono">npm run evidence</span>. Together with the 14 fresh proof
            transactions below that is 8 escrows and 48 proof transactions. All 48 hashes, plus
            upload and deploy (50 total), were rechecked successful on Horizon on 2026-12-22.
          </p>
          {EVIDENCE_ESCROWS.map((escrow, index) => (
            <EscrowProof key={escrow.id} escrow={escrow} open={index === 0} />
          ))}
        </section>

        <section className="card">
          <h2>Fresh proof, 2026-12-22: no-wallet claim and USDC</h2>
          <p>
            Saved output in <span className="mono">scripts/evidence/fresh-proof-2026-12-22.txt</span>,
            rerunnable with <span className="mono">node scripts/evidence/fresh-proof.mjs</span>.
            Escrow 6 is a seller who started with no wallet and 0 XLM: sponsored account, ships,
            paid 4.95 XLM. Escrow 7 settles in Circle testnet USDC after a path payment into
            exactly 5 USDC.
          </p>
          {FRESH_ESCROWS.map((escrow) => (
            <EscrowProof key={escrow.id} escrow={escrow} open />
          ))}
        </section>

        <section className="card">
          <h2>Bounds a judge should know</h2>
          <ul className="plain-list">
            <li>
              <strong>Demo keys.</strong> Seller, buyer and arbiter demo keys are generated in the
              browser and kept in local storage so the loop runs with no wallet. They sign only the
              role calls the contract authorises, on testnet, with friendbot funds. A compromised
              device can act as those roles. Production signing belongs in wallets and smart
              accounts.
            </li>
            <li>
              <strong>Claim link.</strong> The claim step now needs an explicit confirmation and
              supports an optional one-time claim code, stored only as a hash with a 30 day expiry.
              That guards a shared device, not compromised browser storage. A passkey claim flow is
              planned, not built.
            </li>
            <li>
              <strong>Contract TTL.</strong> On 2026-12-22 the deployed contract was found
              unwritable: remaining instance and code TTL had fallen under the contract threshold,
              so writes quoted a rent fee above the transaction fee cap. TTL was extended in
              increments with friendbot testnet funds (
              <span className="mono">scripts/evidence/extend-ttl.mjs</span>) to 260,000 ledgers
              remaining. Reads were never affected. A production deploy needs smaller TTL steps.
            </li>
            <li>
              <strong>No users yet.</strong> No fabricated users, balances or trust scores. Market
              evidence and limits sit in the repository docs.
            </li>
          </ul>
          <div className="action-stack">
            <a className="btn btn-primary" href="#/store-demo">
              See the integration demo store
            </a>
            <a className="btn btn-ghost" href="#/overview">
              Open the live overview
            </a>
          </div>
        </section>
      </div>
    </main>
  );
}

export function StoreDemoPage() {
  const [copied, setCopied] = useState(false);
  const origin = `${window.location.origin}${window.location.pathname}`;
  const dealLink = `${origin}#/s/chain-6/buyer?c=6`;
  const proofLink = `${origin}#/proof`;
  const snippet = `<!-- Caparra protected checkout: link or embed. Testnet demo. -->
<a href="${dealLink}">Pay protected with Caparra</a>
<iframe src="${proofLink}" title="Caparra proof" width="100%" height="640" loading="lazy"></iframe>`;
  const shareText = encodeURIComponent(
    `Protected deal on Caparra. The money is held until delivery, and anyone with the link can fund it: ${dealLink}`,
  );
  async function copySnippet() {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }
  return (
    <main className="page" id="main" tabIndex={-1}>
      <div className="wrap page-wrap">
        <span className="eyebrow">Integration demo</span>
        <h1>A demo store with protected checkout</h1>
        <p className="page-sub page-intro">
          This is a labelled integration example, not a real shop and not a real customer. It shows
          how a store or a chat seller adds Caparra: one protected link, a live testnet read of the
          deal behind it, and an embed snippet.
        </p>

        <section className="card store-demo-card">
          <div>
            <span className="mode-badge">Demo store</span>
            <h2>Handmade woven tote bag</h2>
            <p>
              Sold through a shop chat. Instead of asking the buyer to pay first, the seller sends a
              Caparra link. The buyer funds it, the contract holds the money, the seller ships, and
              delivery confirmation releases it minus the 1 percent fee.
            </p>
            <div className="breakdown breakdown-flat">
              <div className="row"><span>Price held in escrow</span><span>5 XLM</span></div>
              <div className="row"><span>Seller receives on delivery</span><span>4.95 XLM</span></div>
              <div className="row"><span>Fee on release</span><span>0.05 XLM</span></div>
            </div>
            <div className="action-stack">
              <a className="btn btn-primary" href="#/s/chain-6/buyer?c=6">
                Open the protected deal link
              </a>
              <a className="btn btn-ghost" href="#/create">
                Create a protected link for your store
              </a>
            </div>
            <p className="hero-note">
              The deal behind this card is escrow 6, the fresh no-wallet seller proof from
              2026-12-22, already released. Create a new link to run the loop yourself.
            </p>
          </div>
        </section>

        <LivePanel escrowId={6} auto={false} heading="The store deal, read live from testnet" />

        <section className="card">
          <h2>Share it in chat</h2>
          <p>The sale already lives in chat. The protected link travels with it.</p>
          <div className="action-stack">
            <a
              className="btn btn-ghost"
              href={`https://wa.me/?text=${shareText}`}
              target="_blank"
              rel="noreferrer"
            >
              Share on WhatsApp
            </a>
            <a
              className="btn btn-ghost"
              href={`https://t.me/share/url?url=${encodeURIComponent(dealLink)}&text=${shareText}`}
              target="_blank"
              rel="noreferrer"
            >
              Share on Telegram
            </a>
          </div>
        </section>

        <section className="card">
          <h2>Embed snippet</h2>
          <p>
            A store can link the protected checkout or embed the proof surface. The hosted API is
            planned and not live; the typed Connect client in the repository reads the same escrow
            today, as the live panel above just did.
          </p>
          <pre className="code-block" tabIndex={0}>{snippet}</pre>
          <button type="button" className="btn btn-ghost" onClick={() => void copySnippet()}>
            {copied ? "Copied" : "Copy embed snippet"}
          </button>
        </section>
      </div>
    </main>
  );
}
