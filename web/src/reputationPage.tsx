import { useMemo, useState } from "react";
import type { Escrow } from "./chain/types";
import { config } from "./config";
import { OUTCOME_LABEL, buildProfiles, profileFor, sellerKey } from "./reputation";
import type { Outcome, ReputationProfile } from "./reputation";

function short(key: string): string {
  return key.startsWith("sim:") ? "Practice profile" : `${key.slice(0, 6)}…${key.slice(-4)}`;
}

function rate(p: ReputationProfile): string {
  return p.completionRate === null ? "No closed deals yet" : `${Math.round(p.completionRate * 100)} percent completed`;
}

const SHOWN: Outcome[] = ["completed", "resolved", "refunded", "disputed", "open"];

function ProfileCard({ profile, expanded }: { profile: ReputationProfile; expanded?: boolean }) {
  const settled = Object.entries(profile.settled);
  return (
    <article className="card rep-card">
      <div className="panel-head">
        <div>
          <h3 className="rep-name">{profile.label}</h3>
          {profile.verified ? (
            <a className="mono rep-key" href={`${config.explorerAccountBase}${profile.key}`} target="_blank" rel="noreferrer">{short(profile.key)}</a>
          ) : (
            <span className="rep-key">{short(profile.key)}</span>
          )}
        </div>
        <span className={profile.verified ? "mode-badge testnet" : "mode-badge"}>
          {profile.verified ? "Verified on chain" : "Practice, this device"}
        </span>
      </div>
      <p className="rep-rate"><strong>{rate(profile)}</strong> · {profile.deals.length} deal{profile.deals.length === 1 ? "" : "s"}
        {profile.roles.seller ? ` · seller in ${profile.roles.seller}` : ""}
        {profile.roles.buyer ? ` · buyer in ${profile.roles.buyer}` : ""}
        {profile.roles.arbiter ? ` · arbiter in ${profile.roles.arbiter}` : ""}
      </p>
      <div className="rep-outcomes" role="list" aria-label="Outcomes">
        {SHOWN.map((o) => (
          <div role="listitem" key={o} className={`rep-outcome ${o}`}>
            <strong className="tnum">{profile.outcomes[o]}</strong>
            <span>{OUTCOME_LABEL[o]}</span>
          </div>
        ))}
      </div>
      {settled.length ? (
        <p className="hint">Settled through Caparra: {settled.map(([a, v]) => `${v} ${a}`).join(", ")}.</p>
      ) : null}
      {expanded ? (
        <ul className="rep-deals">
          {profile.deals.map((d) => (
            <li key={`${d.id}-${d.role}`}>
              <span>{d.item}</span>
              <span>{d.role}</span>
              <span>{OUTCOME_LABEL[d.outcome]}</span>
              <span className="tnum">{d.amount} {d.asset}</span>
              {d.contractEscrowId !== undefined ? <a href={`#/verify?c=${d.contractEscrowId}`}>Verify</a> : <span />}
            </li>
          ))}
        </ul>
      ) : null}
    </article>
  );
}

/** Compact profile of the seller, shown on a deal before anyone funds it. */
export function SellerReputation({ escrow, all }: { escrow: Escrow; all: Escrow[] }) {
  const profile = useMemo(() => profileFor(all, sellerKey(escrow)), [all, escrow]);
  if (!profile) return null;
  return (
    <section className="card" aria-label="Seller reputation">
      <div className="panel-head">
        <h2>Seller reputation</h2>
        <a href="#/reputation" className="btn btn-ghost btn-small">All profiles</a>
      </div>
      <p className="role-intro">
        Built only from deals this seller took part in{profile.verified ? ", read from the contract" : " on this device"}.
        It updates the moment an outcome lands. No score, no reviews, nothing invented.
      </p>
      <ProfileCard profile={profile} />
    </section>
  );
}

export function ReputationPage({ escrows, liveReady }: { escrows: Escrow[]; liveReady: boolean }) {
  const profiles = useMemo(() => buildProfiles(escrows), [escrows]);
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const shown = q ? profiles.filter((p) => `${p.label} ${p.key}`.toLowerCase().includes(q)) : profiles;
  const verified = shown.filter((p) => p.verified);
  const practice = shown.filter((p) => !p.verified);

  return (
    <main className="page" id="main" tabIndex={-1}>
      <div className="wrap page-wrap">
        <span className="eyebrow">Reputation</span>
        <h1>Trust profiles from verified outcomes</h1>
        <p className="page-sub page-intro">
          Every profile is a count of what actually happened in deals: completed, resolved, refunded,
          or still open. Testnet profiles are read from the escrow contract and link to the explorer.
          There is no score on any person, an open dispute is never counted as guilt, and practice
          deals on this device are kept apart.
        </p>
        <div className="field">
          <label htmlFor="repSearch">Find a profile</label>
          <input id="repSearch" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name or Stellar address" />
        </div>
        {!liveReady ? <p className="hint"><span className="spinner" aria-hidden="true" /> Reading testnet deals from the contract…</p> : null}

        <h2 className="rep-section">Verified on chain <span className="hint">({verified.length})</span></h2>
        {verified.length === 0 ? (
          <p className="hint">{liveReady ? "No testnet profiles match." : "Loading."}</p>
        ) : (
          <div className="rep-grid">{verified.map((p) => <ProfileCard key={p.key} profile={p} expanded />)}</div>
        )}

        {practice.length ? (
          <>
            <h2 className="rep-section">Practice profiles on this device <span className="hint">({practice.length})</span></h2>
            <div className="rep-grid">{practice.map((p) => <ProfileCard key={p.key} profile={p} expanded />)}</div>
          </>
        ) : null}
      </div>
    </main>
  );
}
