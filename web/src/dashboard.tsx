/**
 * OverviewDashboard: the Caparra deals overview.
 *
 * Data honesty: every number, bar, segment and dot below is derived only
 * from the `escrows` prop. Percentages are computed from real counts in
 * that list. Testnet and simulation amounts are grouped and shown
 * separately, never added together, and amounts in different settlement
 * assets are never added together either. When there is no data, each
 * panel says so plainly instead of drawing a pretend chart.
 *
 * Class inventory (all styling lives in CSS written against these names):
 *   Page:      dash-page
 *   Head:      dash-head, dash-head-copy, dash-eyebrow, dash-title,
 *              dash-intro, dash-head-meta, dash-cta
 *   KPI row:   dash-kpis, dash-kpi, dash-kpi--active, dash-kpi--awaiting,
 *              dash-kpi--funds, dash-kpi--completed, dash-kpi-label,
 *              dash-kpi-value, dash-kpi-sub, dash-kpi-visual, dash-kpi-note
 *   Sparkline: dash-spark, dash-spark-area, dash-spark-line, dash-spark-dot
 *   Mini bars: dash-minibars, dash-minibar, dash-minibar-label,
 *              dash-minibar-track, dash-minibar-fill, dash-minibar-value,
 *              dash-minibar-fill--shipped, dash-minibar-fill--claimable,
 *              dash-minibar-fill--claimed, dash-minibar-fill--resolved,
 *              dash-minibar-fill--refunded, dash-minibar-fill--disputed
 *   Dot grid:  dash-dots, dash-dot, dash-dot--testnet, dash-dot--simulation,
 *              dash-dots-more
 *   Funds:     dash-funds-list, dash-funds-row, dash-funds-mode,
 *              dash-funds-amount
 *   Attention: dash-attention, dash-attention--alert
 *   Cards:     dash-grid, dash-card, dash-card-head, dash-card-title,
 *              dash-card-sub, dash-card-note
 *   Donut:     dash-donut-wrap, dash-donut, dash-donut-track,
 *              dash-donut-seg, dash-donut-center, dash-donut-total,
 *              dash-donut-caption, dash-legend, dash-legend-item,
 *              dash-legend-dot, dash-legend-label, dash-legend-value,
 *              plus dash-donut-seg--{status} and dash-legend-dot--{status}
 *              where {status} is one of created, funded, shipped,
 *              claimable, claimed, disputed, resolved, refunded, cancelled
 *   Funnel:    dash-funnel, dash-funnel-row, dash-funnel-label,
 *              dash-funnel-track, dash-funnel-fill, dash-funnel-value,
 *              dash-funnel-fill--created, dash-funnel-fill--funded,
 *              dash-funnel-fill--shipped, dash-funnel-fill--confirmed,
 *              dash-funnel-fill--settled
 *   Bars:      dash-bars, dash-bar-row, dash-bar-label, dash-bar-track,
 *              dash-bar-fill, dash-bar-value
 *   Feed:      dash-lower, dash-feed, dash-feed-item, dash-feed-link,
 *              dash-feed-marker, dash-feed-body, dash-feed-label,
 *              dash-feed-deal, dash-feed-detail, dash-feed-time,
 *              plus dash-feed-marker--{status} with the statuses above
 *   Table:     dash-table-wrap, dash-table, dash-table-link, dash-amount,
 *              dash-mode, dash-mode--testnet, dash-mode--simulation,
 *              dash-pill, dash-date, plus dash-pill--{status} with the
 *              statuses above
 *   Empty:     dash-empty, dash-empty-title, dash-empty-text
 */

import type { Escrow, EscrowStatus } from "./chain/types";
import { templateById } from "./templates";

const STATUS_ORDER: EscrowStatus[] = [
  "created",
  "funded",
  "shipped",
  "claimable",
  "claimed",
  "disputed",
  "resolved",
  "refunded",
  "cancelled",
];

const STATUS_LABEL: Record<EscrowStatus, string> = {
  created: "Waiting for funding",
  funded: "Money held",
  shipped: "Shipped",
  claimable: "Ready to claim",
  claimed: "Seller paid",
  disputed: "Dispute under review",
  resolved: "Arbiter decided",
  refunded: "Buyer refunded",
  cancelled: "Cancelled",
};

/** Statuses where money sits in the contract awaiting an outcome. */
const LOCKED_STATUSES: EscrowStatus[] = ["funded", "shipped", "disputed"];

const DAY_MS = 24 * 60 * 60 * 1000;
const SPARK_DAYS = 14;
const MAX_DOTS = 60;
const FEED_LIMIT = 8;
const RECENT_LIMIT = 8;

function plural(count: number, singular: string, pluralForm: string): string {
  return count === 1 ? singular : pluralForm;
}

function formatAmount(value: number): string {
  const rounded = Math.round(value * 1e7) / 1e7;
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 7,
  }).format(rounded);
}

function formatShare(count: number, total: number): string {
  if (total <= 0) return "0%";
  const pct = (count / total) * 100;
  const text = pct % 1 === 0 ? String(pct) : pct.toFixed(1);
  return `${text}%`;
}

function validDate(at: number): Date | null {
  if (!Number.isFinite(at) || at <= 0) return null;
  const date = new Date(at);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatDay(at: number): string {
  const date = validDate(at);
  if (!date) return "Date not recorded";
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

function formatMoment(at: number): string {
  const date = validDate(at);
  if (!date) return "Time not recorded";
  const day = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
  const time = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
  return `${day}, ${time}`;
}

interface MiniBarRow {
  key: string;
  label: string;
  count: number;
}

function MiniBars({ rows, summary }: { rows: MiniBarRow[]; summary: string }) {
  const max = Math.max(0, ...rows.map((row) => row.count));
  return (
    <div className="dash-minibars" role="img" aria-label={summary}>
      {rows.map((row) => (
        <div className="dash-minibar" key={row.key} aria-hidden="true">
          <span className="dash-minibar-label">{row.label}</span>
          <span className="dash-minibar-track">
            <span
              className={`dash-minibar-fill dash-minibar-fill--${row.key}`}
              style={{ width: max > 0 ? `${(row.count / max) * 100}%` : "0%" }}
            />
          </span>
          <span className="dash-minibar-value">{row.count}</span>
        </div>
      ))}
    </div>
  );
}

function EmptyState({ title }: { title: string; text?: string }) {
  return <p className="dash-empty-line">{title}</p>;
}

interface FundsGroup {
  mode: Escrow["mode"];
  asset: string;
  total: number;
  count: number;
}

export interface LiveDealsState {
  status: "loading" | "ready" | "error";
  /** Total escrows on the testnet contract, when read. */
  totalOnChain?: number;
  /** How many live escrows are merged into this dashboard. */
  shown?: number;
  /** When the live snapshot was read, epoch ms. */
  readAt?: number;
  onRetry?: () => void;
}

function dealHref(escrow: Escrow): string {
  const contractId = escrow.chain.contractEscrowId;
  return contractId === undefined
    ? `#/s/${escrow.id}/seller`
    : `#/s/${escrow.id}/seller?c=${contractId}`;
}

export function OverviewDashboard({ escrows, onRunDemo, demoBusy, live }: { escrows: Escrow[]; onRunDemo?: () => void; demoBusy?: boolean; live?: LiveDealsState }) {
  const total = escrows.length;

  const byStatus = Object.fromEntries(
    STATUS_ORDER.map((status) => [status, 0]),
  ) as Record<EscrowStatus, number>;
  for (const escrow of escrows) byStatus[escrow.status] += 1;

  const activeCount =
    byStatus.funded + byStatus.shipped + byStatus.disputed + byStatus.claimable;
  const awaitingCount = byStatus.shipped + byStatus.claimable;
  const completedCount = byStatus.claimed + byStatus.resolved + byStatus.refunded;
  const disputeCount = byStatus.disputed;

  /* Funds locked, grouped by mode and settlement asset so unlike amounts
     are never summed. Testnet groups sort first. */
  const locked = escrows.filter((escrow) => LOCKED_STATUSES.includes(escrow.status));
  const fundsMap = new Map<string, FundsGroup>();
  for (const escrow of locked) {
    if (!Number.isFinite(escrow.amount)) continue;
    const key = `${escrow.mode}|${escrow.settlementAsset}`;
    const group = fundsMap.get(key) ?? {
      mode: escrow.mode,
      asset: escrow.settlementAsset,
      total: 0,
      count: 0,
    };
    group.total += escrow.amount;
    group.count += 1;
    fundsMap.set(key, group);
  }
  const fundsGroups = [...fundsMap.values()].sort((a, b) => {
    if (a.mode !== b.mode) return a.mode === "testnet" ? -1 : 1;
    return a.asset.localeCompare(b.asset);
  });
  const primaryFunds = fundsGroups.find((group) => group.mode === "testnet");
  const otherFunds = fundsGroups.filter((group) => group !== primaryFunds);
  const lockedTestnet = locked.filter((escrow) => escrow.mode === "testnet").length;
  const lockedSimulation = locked.length - lockedTestnet;

  /* Every recorded event across all deals, newest first. */
  const allEvents = escrows
    .flatMap((escrow) =>
      escrow.events
        .filter((event) => validDate(event.at) !== null)
        .map((event) => ({ escrow, event })),
    )
    .sort((a, b) => b.event.at - a.event.at);
  const feed = allEvents.slice(0, FEED_LIMIT);

  /* Sparkline: events per day for the 14 days ending on the latest
     recorded event day. Flat and labelled when there is no activity. */
  const sparkBuckets = new Array<number>(SPARK_DAYS).fill(0);
  let sparkWindowTotal = 0;
  let sparkEndLabel = "";
  const latestEvent = allEvents[0];
  if (latestEvent) {
    const end = new Date(latestEvent.event.at);
    const endDay = new Date(end.getFullYear(), end.getMonth(), end.getDate()).getTime();
    sparkEndLabel = formatDay(endDay);
    for (const { event } of allEvents) {
      const day = new Date(event.at);
      const dayStart = new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime();
      const index = SPARK_DAYS - 1 - Math.round((endDay - dayStart) / DAY_MS);
      if (index >= 0 && index < SPARK_DAYS) {
        sparkBuckets[index] += 1;
        sparkWindowTotal += 1;
      }
    }
  }
  const sparkMax = Math.max(0, ...sparkBuckets);
  const sparkPoints = sparkBuckets.map((count, index) => {
    const x = (index / (SPARK_DAYS - 1)) * 100;
    const y = sparkMax > 0 ? 28 - (count / sparkMax) * 24 : 28;
    return { x, y };
  });
  const sparkLine = sparkPoints.map((p) => `${p.x},${p.y}`).join(" ");
  const sparkArea = `0,32 ${sparkLine} 100,32`;
  const sparkLast = sparkPoints[sparkPoints.length - 1];

  /* Donut segments from status counts, in lifecycle order. */
  const donutRadius = 42;
  const donutCircumference = 2 * Math.PI * donutRadius;
  let donutOffset = 0;
  const donutSegments = STATUS_ORDER.filter((status) => byStatus[status] > 0).map(
    (status) => {
      const share = total > 0 ? byStatus[status] / total : 0;
      const length = share * donutCircumference;
      const segment = {
        status,
        count: byStatus[status],
        dashArray: `${length} ${donutCircumference - length}`,
        dashOffset: donutCircumference * 0.25 - donutOffset,
      };
      donutOffset += length;
      return segment;
    },
  );
  const donutSummary =
    total === 0
      ? "Deal states. No deals yet."
      : `Deal states across ${total} ${plural(total, "deal", "deals")}. ` +
        donutSegments
          .map(
            (segment) =>
              `${STATUS_LABEL[segment.status]} ${segment.count}, ${formatShare(segment.count, total)}`,
          )
          .join(". ") +
        ".";

  /* Lifecycle funnel: how many deals reached each stage, read from the
     current status and from recorded event labels. A deal that settled
     by refund may never have been claimable, so the last bar can be
     wider than the one before it. That is stated under the chart. */
  const hasEvent = (escrow: Escrow, pattern: RegExp) =>
    escrow.events.some((event) => pattern.test(event.label));
  const funnel = [
    { key: "created", label: "Created", count: total },
    {
      key: "funded",
      label: "Funded",
      count: escrows.filter(
        (escrow) =>
          ["funded", "shipped", "claimable", "claimed", "disputed", "resolved", "refunded"].includes(
            escrow.status,
          ) || hasEvent(escrow, /funded|paid in DEMO/i),
      ).length,
    },
    {
      key: "shipped",
      label: "Shipped",
      count: escrows.filter(
        (escrow) =>
          ["shipped", "claimable", "claimed"].includes(escrow.status) ||
          hasEvent(escrow, /shipped/i),
      ).length,
    },
    {
      key: "confirmed",
      label: "Confirmed or claimable",
      count: escrows.filter(
        (escrow) =>
          ["claimable", "claimed"].includes(escrow.status) ||
          hasEvent(escrow, /confirmed delivery|released to the seller/i),
      ).length,
    },
    {
      key: "settled",
      label: "Settled",
      count: escrows.filter(
        (escrow) =>
          ["claimed", "resolved", "refunded"].includes(escrow.status) ||
          hasEvent(escrow, /claimed the money|refunded the buyer/i),
      ).length,
    },
  ];

  /* Template mix from terms.templateId. A missing or unknown template id
     lands in the Untemplated bucket rather than borrowing a name. */
  const templateCounts = new Map<string, number>();
  for (const escrow of escrows) {
    const templateId = escrow.terms?.templateId;
    const template = templateId ? templateById(templateId) : null;
    const name =
      template && template.id === templateId ? template.name : "Untemplated";
    templateCounts.set(name, (templateCounts.get(name) ?? 0) + 1);
  }
  const templateRows = [...templateCounts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      if (a.name === "Untemplated") return 1;
      if (b.name === "Untemplated") return -1;
      return a.name.localeCompare(b.name);
    });
  const templateMax = Math.max(0, ...templateRows.map((row) => row.count));

  /* Live chain deals carry no invented creation date, so recency falls
     back to their latest recorded event (the live read) and contract id. */
  const recentKey = (escrow: Escrow) => {
    const created = validDate(escrow.createdAt)?.getTime() ?? 0;
    const latestEventAt = Math.max(0, ...escrow.events.map((event) => validDate(event.at)?.getTime() ?? 0));
    return Math.max(created, latestEventAt) * 1000 + (escrow.chain.contractEscrowId ?? 0);
  };
  const recent = [...escrows]
    .sort((a, b) => recentKey(b) - recentKey(a))
    .slice(0, RECENT_LIMIT);

  const liveLine =
    live?.status === "ready"
      ? `Live deals · ${live.totalOnChain ?? 0} ${plural(live.totalOnChain ?? 0, "deal", "deals")} in total` +
        ((live.totalOnChain ?? 0) > (live.shown ?? 0)
          ? `, newest ${live.shown ?? 0} shown`
          : "") +
        (live.readAt ? ` · read ${formatMoment(live.readAt)}` : "")
      : live?.status === "loading"
        ? "Loading live deals…"
        : null;

  return (
    <main className="dash-page" id="main" tabIndex={-1}>
      <header className="dash-head">
        <div className="dash-head-copy">
          <span className="dash-eyebrow">Overview</span>
          <h1 className="dash-title">Your deals at a glance</h1>
          
          <p className="dash-head-meta">{live?.status === "loading" && total === 0 ? "Reading live deals from Stellar testnet" : `${total} ${plural(total, "deal", "deals")} · ${activeCount} active · ${disputeCount} in dispute`}</p>
          {liveLine && <p className="dash-live-line" role="status">{liveLine}</p>}
          {live?.status === "error" && (
            <p className="dash-live-error" role="alert">
              Live deals could not load. Showing deals from this device.{" "}
              {live.onRetry && (
                <button type="button" className="dash-retry" onClick={live.onRetry}>
                  Retry
                </button>
              )}
            </p>
          )}
        </div>
        <div className="dash-head-actions">
          {onRunDemo && (
            <button type="button" className="btn btn-primary" onClick={onRunDemo} disabled={demoBusy}>
              {demoBusy ? "Running demo…" : "▶ Run a demo deal"}
            </button>
          )}
          <a className="btn btn-ghost" href="#/create">Create deal</a>
        </div>
      </header>

      {live?.status === "loading" && total === 0 ? (
        <section className="dash-kpis dash-skeleton" aria-label="Loading live deals" aria-busy="true">
          {[0, 1, 2, 3].map((slot) => (
            <div className="dash-kpi dash-skeleton-card" key={slot} aria-hidden="true">
              <span className="dash-skeleton-bar dash-skeleton-bar--label" />
              <span className="dash-skeleton-bar dash-skeleton-bar--value" />
              <span className="dash-skeleton-bar" />
            </div>
          ))}
        </section>
      ) : null}

      <section
        className="dash-kpis"
        aria-label="Deal summary"
        hidden={live?.status === "loading" && total === 0}
      >
        <article className="dash-kpi dash-kpi--active">
          <h2 className="dash-kpi-label">Active escrows</h2>
          <p className="dash-kpi-value">{activeCount}</p>
          <p className="dash-kpi-sub">{byStatus.funded} funded · {byStatus.shipped} shipped</p>
          <div className="dash-kpi-visual">
            <svg
              className="dash-spark"
              viewBox="0 0 100 32"
              preserveAspectRatio="none"
              role="img"
              aria-label={
                latestEvent
                  ? `Events per day for ${SPARK_DAYS} days ending ${sparkEndLabel}. Daily counts: ${sparkBuckets.join(", ")}.`
                  : "Events per day. No activity yet."
              }
            >
              <polygon className="dash-spark-area" points={sparkArea} />
              <polyline className="dash-spark-line" points={sparkLine} fill="none" />
              <circle className="dash-spark-dot" cx={sparkLast.x} cy={sparkLast.y} r="2" />
            </svg>
            
          </div>
        </article>

        <article className="dash-kpi dash-kpi--awaiting">
          <h2 className="dash-kpi-label">Awaiting confirmation or claim</h2>
          <p className="dash-kpi-value">{awaitingCount}</p>
          <p className="dash-kpi-sub">{byStatus.shipped} shipped · {byStatus.claimable} claimable</p>
          <div className="dash-kpi-visual">
            <MiniBars
              rows={[
                { key: "shipped", label: "Shipped", count: byStatus.shipped },
                { key: "claimable", label: "Claimable", count: byStatus.claimable },
              ]}
              summary={`Awaiting action. Shipped ${byStatus.shipped}. Claimable ${byStatus.claimable}.`}
            />
            
          </div>
        </article>

        <article className="dash-kpi dash-kpi--funds">
          <h2 className="dash-kpi-label">Funds locked</h2>
          <p className="dash-kpi-value">
            {primaryFunds
              ? `${formatAmount(primaryFunds.total)} ${primaryFunds.asset}`
              : "0 XLM"}
          </p>
          <p className="dash-kpi-sub">
            {primaryFunds
              ? `Live testnet across ${primaryFunds.count} ${plural(primaryFunds.count, "deal", "deals")}.`
              : "No live funds locked. Practice stays secondary below."}
          </p>
          {otherFunds.length > 0 && (
            <ul className="dash-funds-list">
              {otherFunds.map((group) => (
                <li className="dash-funds-row" key={`${group.mode}|${group.asset}`}>
                  <span className="dash-funds-mode">
                    {group.mode === "testnet" ? "Live demo" : "Practice"},{" "}
                    {group.count} {plural(group.count, "deal", "deals")}
                  </span>
                  <span className="dash-funds-amount">
                    {formatAmount(group.total)} {group.asset}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <div className="dash-kpi-visual">
            {locked.length > 0 ? (
              <div
                className="dash-dots"
                role="img"
                aria-label={`Locked deals by mode. ${lockedTestnet} on Stellar testnet. ${lockedSimulation} in simulation.`}
              >
                {locked.slice(0, MAX_DOTS).map((escrow) => (
                  <span
                    key={escrow.id}
                    aria-hidden="true"
                    className={`dash-dot dash-dot--${escrow.mode}`}
                  />
                ))}
                {locked.length > MAX_DOTS && (
                  <span className="dash-dots-more" aria-hidden="true">
                    +{locked.length - MAX_DOTS} more
                  </span>
                )}
              </div>
             ) : null}
            <p className="dash-kpi-note">{lockedTestnet} live · {lockedSimulation} practice</p>
          </div>
        </article>

        <article className="dash-kpi dash-kpi--completed">
          <h2 className="dash-kpi-label">Completed</h2>
          <p className="dash-kpi-value">{completedCount}</p>
          <p className="dash-kpi-sub">{byStatus.claimed} paid · {byStatus.refunded} refunded</p>
          <div className="dash-kpi-visual">
            <MiniBars
              rows={[
                { key: "claimed", label: "Claimed", count: byStatus.claimed },
                { key: "resolved", label: "Resolved", count: byStatus.resolved },
                { key: "refunded", label: "Refunded", count: byStatus.refunded },
                { key: "disputed", label: "Disputed", count: byStatus.disputed },
              ]}
              summary={`Completed deals. Claimed ${byStatus.claimed}. Resolved ${byStatus.resolved}. Refunded ${byStatus.refunded}. Disputed ${byStatus.disputed}.`}
            />
            <p
              className={
                disputeCount > 0 ? "dash-attention dash-attention--alert" : "dash-attention"
              }
            >
              {disputeCount > 0
                ? `${disputeCount} ${plural(disputeCount, "dispute needs", "disputes need")} attention.`
                : "No disputes need attention."}
            </p>

          </div>
        </article>
      </section>

      <section className="dash-grid" aria-label="Deal charts">
        <article className="dash-card" aria-labelledby="dash-donut-title">
          <div className="dash-card-head">
            <h2 className="dash-card-title" id="dash-donut-title">
              Deal states
            </h2>
          </div>
          {total === 0 ? (
            <EmptyState
              title={live?.status === "loading" ? "Loading live deals…" : "No deals yet. Run a demo deal."}
              text="Create a protected deal and its state will appear here."
            />
          ) : (
            <div className="dash-donut-wrap">
              <svg
                className="dash-donut"
                viewBox="0 0 120 120"
                role="img"
                aria-label={donutSummary}
              >
                <circle
                  className="dash-donut-track"
                  cx="60"
                  cy="60"
                  r={donutRadius}
                  fill="none"
                  strokeWidth="14"
                />
                {donutSegments.map((segment) => (
                  <circle
                    key={segment.status}
                    className={`dash-donut-seg dash-donut-seg--${segment.status}`}
                    cx="60"
                    cy="60"
                    r={donutRadius}
                    fill="none"
                    strokeWidth="14"
                    strokeDasharray={segment.dashArray}
                    strokeDashoffset={segment.dashOffset}
                  />
                ))}
              </svg>
              <div className="dash-donut-center" aria-hidden="true">
                <span className="dash-donut-total">{total}</span>
                <span className="dash-donut-caption">
                  {plural(total, "deal", "deals")}
                </span>
              </div>
              <ul className="dash-legend">
                {donutSegments.map((segment) => (
                  <li className="dash-legend-item" key={segment.status}>
                    <span
                      aria-hidden="true"
                      className={`dash-legend-dot dash-legend-dot--${segment.status}`}
                    />
                    <span className="dash-legend-label">{STATUS_LABEL[segment.status]}</span>
                    <span className="dash-legend-value">
                      {segment.count} · {formatShare(segment.count, total)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </article>

        <article className="dash-card" aria-labelledby="dash-funnel-title">
          <div className="dash-card-head">
            <h2 className="dash-card-title" id="dash-funnel-title">
              Deal lifecycle
            </h2>
          </div>
          {total === 0 ? (
            <EmptyState
              title={live?.status === "loading" ? "Loading live deals…" : "No lifecycle yet. Run a demo deal."}
              text="Stages fill in as deals are funded, shipped and settled."
            />
          ) : (
            <>
              <div
                className="dash-funnel"
                role="img"
                aria-label={
                  "Deal lifecycle. " +
                  funnel
                    .map(
                      (stage) =>
                        `${stage.label} ${stage.count} of ${total}, ${formatShare(stage.count, total)}`,
                    )
                    .join(". ") +
                  "."
                }
              >
                {funnel.map((stage) => (
                  <div className="dash-funnel-row" key={stage.key} aria-hidden="true">
                    <span className="dash-funnel-label">{stage.label}</span>
                    <span className="dash-funnel-track">
                      <span
                        className={`dash-funnel-fill dash-funnel-fill--${stage.key}`}
                        style={{ width: `${total > 0 ? (stage.count / total) * 100 : 0}%` }}
                      />
                    </span>
                    <span className="dash-funnel-value">
                      {stage.count} · {formatShare(stage.count, total)}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </article>

        <article className="dash-card" aria-labelledby="dash-templates-title">
          <div className="dash-card-head">
            <h2 className="dash-card-title" id="dash-templates-title">
              Template mix
            </h2>
          </div>
          {total === 0 ? (
            <EmptyState
              title={live?.status === "loading" ? "Loading live deals…" : "No templates yet. Run a demo deal."}
              text="Deals created from a template will be counted here."
            />
          ) : (
            <div
              className="dash-bars"
              role="img"
              aria-label={
                "Template mix. " +
                templateRows
                  .map(
                    (row) =>
                      `${row.name} ${row.count} of ${total}, ${formatShare(row.count, total)}`,
                  )
                  .join(". ") +
                "."
              }
            >
              {templateRows.map((row) => (
                <div className="dash-bar-row" key={row.name} aria-hidden="true">
                  <span className="dash-bar-label">{row.name}</span>
                  <span className="dash-bar-track">
                    <span
                      className="dash-bar-fill"
                      style={{
                        width: templateMax > 0 ? `${(row.count / templateMax) * 100}%` : "0%",
                      }}
                    />
                  </span>
                  <span className="dash-bar-value">
                    {row.count} · {formatShare(row.count, total)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </article>
      </section>

      <section className="dash-lower" aria-label="Activity and recent deals">
        <article className="dash-card" aria-labelledby="dash-feed-title">
          <div className="dash-card-head">
            <h2 className="dash-card-title" id="dash-feed-title">
              Latest activity
            </h2>
          </div>
          {feed.length === 0 ? (
            <EmptyState
              title={live?.status === "loading" ? "Loading live deals…" : "No activity yet. Run a demo deal."}
              text={
                total === 0
                  ? "Create a protected deal and its first event will land here."
                  : "These deals have no recorded events yet."
              }
            />
          ) : (
            <ul className="dash-feed">
              {feed.map(({ escrow, event }) => (
                <li className="dash-feed-item" key={`${escrow.id}|${event.id}`}>
                  <a
                    className="dash-feed-link"
                    href={dealHref(escrow)}
                    aria-label={`${event.label}. ${escrow.item}. ${formatMoment(event.at)}.`}
                  >
                    <span
                      aria-hidden="true"
                      className={`dash-feed-marker dash-feed-marker--${escrow.status}`}
                    />
                    <span className="dash-feed-body">
                      <span className="dash-feed-label">{event.label}</span>
                      <span className="dash-feed-deal">{escrow.item}</span>
                      {event.detail && (
                        <span className="dash-feed-detail">{event.detail}</span>
                      )}
                    </span>
                    <time
                      className="dash-feed-time"
                      dateTime={new Date(event.at).toISOString()}
                    >
                      {formatMoment(event.at)}
                    </time>
                  </a>
                </li>
              ))}
            </ul>
          )}
        </article>

        <article className="dash-card" aria-labelledby="dash-recent-title">
          <div className="dash-card-head">
            <h2 className="dash-card-title" id="dash-recent-title">
              Recent deals
            </h2>
          </div>
          {recent.length === 0 ? (
            <EmptyState
              title={live?.status === "loading" ? "Loading live deals…" : "No deals yet. Run a demo deal."}
              text="Create a protected deal and it will be listed here."
            />
          ) : (
            <div className="dash-table-wrap">
              <table className="dash-table">
                <caption>
                  {recent.length} most recent {plural(recent.length, "deal", "deals")} of{" "}
                  {total} counted here.
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Item</th>
                    <th scope="col">Seller</th>
                    <th scope="col">Amount</th>
                    <th scope="col">Mode</th>
                    <th scope="col">Status</th>
                    <th scope="col">Created</th>
                  </tr>
                </thead>
                <tbody>
                  {recent.map((escrow) => (
                    <tr key={escrow.id}>
                      <th scope="row">
                        <a
                          className="dash-table-link"
                          href={dealHref(escrow)}
                          aria-label={`Open ${escrow.item}. ${STATUS_LABEL[escrow.status]}.`}
                        >
                          {escrow.item}
                        </a>
                      </th>
                      <td>{escrow.sellerName || "Seller not named"}</td>
                      <td className="dash-amount">
                        {Number.isFinite(escrow.amount)
                          ? `${formatAmount(escrow.amount)} ${escrow.settlementAsset}`
                          : "Amount not recorded"}
                      </td>
                      <td>
                        <span className={`dash-mode dash-mode--${escrow.mode}`}>
                          {escrow.mode === "testnet" ? "Live demo" : "Practice"}
                        </span>
                      </td>
                      <td>
                        <span className={`dash-pill dash-pill--${escrow.status}`}>
                          {STATUS_LABEL[escrow.status]}
                        </span>
                      </td>
                      <td>
                        {validDate(escrow.createdAt) ? (
                          <time
                            className="dash-date"
                            dateTime={new Date(escrow.createdAt).toISOString()}
                          >
                            {formatDay(escrow.createdAt)}
                          </time>
                        ) : (
                          <span className="dash-date">Date not recorded</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </article>
      </section>
    </main>
  );
}
