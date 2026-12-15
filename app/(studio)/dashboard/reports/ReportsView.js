// The Reports page's layout, given the numbers (see page.js and lib/reports.js).
import Link from "next/link";
import { formatDate } from "@/lib/availability";
import { formatPrice } from "@/lib/money";
import { PERIODS } from "@/lib/reports";
import { DEPOSIT_FEE_LABEL } from "@/lib/plans";
import RevenueChart from "./RevenueChart";
import PageHeader from "@/components/dash/PageHeader";
import { ExampleTag } from "@/components/dash/Example";
import { ComeBack, Heatmap, InviteBackList, TopServices } from "./InsightsView";

const money = (cents) => formatPrice(cents).replace(/\.00$/, "");
const TABS = [
  ["revenue", "Revenue"],
  ["clients", "Clients"],
  ["schedule", "Schedule"],
];
const pct = (x) => `${Math.round(x * 100)}%`;

// "+12% vs last month", or nothing when there's nothing to compare with.
function change(now, before, compare) {
  if (!before) return null;
  const diff = (now - before) / before;
  if (Math.abs(diff) < 0.005) return `Same as ${compare}`;
  return `${diff > 0 ? "+" : "\u2212"}${Math.round(Math.abs(diff) * 100)}% vs ${compare}`;
}

export default function ReportsView({ tab = "revenue", insight = null, period, range, today, s: thisPeriod, before, series, topRegulars = [], feedback = null, example = false }) {
  const s = thisPeriod;
  const regShare = s.revenueCents ? s.regular.cents / s.revenueCents : null;
  const avg = (g) => (g.visits ? money(Math.round(g.cents / g.visits)) : "—");
  const label = PERIODS.find((p) => p.value === period).label;
  const through = range.to > today ? ` (to ${formatDate(today).replace(/^\w+, /, "")})` : "";

  const tiles = [
    { label: "Revenue", value: money(s.revenueCents), note: change(s.revenueCents, before.revenueCents, range.compare) },
    { label: "Visits", value: String(s.visits), note: change(s.visits, before.visits, range.compare) },
    {
      label: "No-show rate",
      value: s.noShowRate == null ? "—" : pct(s.noShowRate),
      note: s.noShows ? `${s.noShows} no-show${s.noShows === 1 ? "" : "s"}` : "No no-shows",
    },
    {
      label: "Deposits collected",
      value: money(s.depositsCents),
      note: s.depositsCount ? `${s.depositsCount} paid` : "None paid",
    },
  ];

  return (
    <>
      <PageHeader
        guide="reports"
        title="Insights"
        subtitle={
          <>
            {label}: {formatDate(range.from)} – {formatDate(range.to)}
            {through}. Revenue is the service price of visits that went ahead (not no-shows). Tips, cash and payouts
            are in <a href="/dashboard/money">Money</a>.
          </>
        }
      />
      {example && (
        <p className="examples-note">
          <ExampleTag /> This is an example report from a sample month of bookings, so you can see what you&apos;ll
          get. Your real numbers replace it after your first booking.
        </p>
      )}
      <section className="card">
        <div className="rp-head">
          <nav className="filter-chips rp-periods" aria-label="Period">
            {PERIODS.map((p) => (
              <Link
                key={p.value}
                href={`/dashboard/reports?${p.value === "this_month" ? "" : `period=${p.value}&`}tab=${tab}`}
                className={p.value === period ? "chip active" : "chip"}
                aria-current={p.value === period ? "page" : undefined}
                scroll={false}
              >
                {p.label}
              </Link>
            ))}
          </nav>
        </div>
        <div className="rp-tiles">
          {tiles.map((t) => (
            <div key={t.label} className="rp-tile">
              <span className="db-label">{t.label}</span>
              <strong className="rp-value">{t.value}</strong>
              {t.note && <span className="muted small-text">{t.note}</span>}
            </div>
          ))}
        </div>

        {s.aheadVisits > 0 && (
          <p className="muted small-text">
            Booked ahead in this period: {s.aheadVisits} more {s.aheadVisits === 1 ? "visit" : "visits"} (
            {money(s.aheadCents)}).
          </p>
        )}
      </section>

      <nav className="cr-tabs page-tabs" aria-label="Insights">
        {TABS.map(([k, l]) => (
          <Link
            key={k}
            href={`/dashboard/reports?${period === "this_month" ? "" : `period=${period}&`}tab=${k}`}
            className={tab === k ? "cr-tab active" : "cr-tab"}
            scroll={false}
          >
            {l}
          </Link>
        ))}
      </nav>

      {tab === "revenue" && (
        <div className="stack-cols in-cards">
          <div className="stack-col">
      <section className="card">
        <h2>Revenue by {range.buckets === "month" ? "month" : "week"}</h2>
        <p className="muted small-text">Split by who the client is: Regulars, or New (everyone else).</p>
        <RevenueChart series={series} from={range.from} kind={range.buckets} />
      </section>
          {insight && <TopServices x={insight.x} />}
          </div>
          <div className="stack-col">
      <section className="card">
        <h2>Regulars vs new clients</h2>
        <p className="muted small-text">
          {regShare == null
            ? "No visits in this period yet."
            : `Regulars brought in ${pct(regShare)} of revenue.`}{" "}
          {s.newClients > 0 && `${s.newClients} new ${s.newClients === 1 ? "client" : "clients"} added.`}
        </p>
        <div className="table-wrap">
          <table className="rp-table rp-stack">
            <thead>
              <tr>
                <th scope="col">Clients</th>
                <th scope="col">Visits</th>
                <th scope="col">Revenue</th>
                <th scope="col">Per visit</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">
                  <i className="rp-key regular" aria-hidden="true" /> Regulars
                </th>
                <td data-label="Visits">{s.regular.visits}</td>
                <td data-label="Revenue">{money(s.regular.cents)}</td>
                <td data-label="Per visit">{avg(s.regular)}</td>
              </tr>
              <tr>
                <th scope="row">
                  <i className="rp-key new" aria-hidden="true" /> New
                </th>
                <td data-label="Visits">{s.newer.visits}</td>
                <td data-label="Revenue">{money(s.newer.cents)}</td>
                <td data-label="Per visit">{avg(s.newer)}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="muted small-text">Regulars are the clients who are Regulars now.</p>
      </section>
      <section className="card">
        <h2>Deposits</h2>
        <div className="table-wrap">
          <table className="rp-table">
            <tbody>
              <tr><th scope="row">Collected</th><td>{money(s.depositsCents)}</td></tr>
              <tr><th scope="row">Stripe card fee ({DEPOSIT_FEE_LABEL} each)</th><td>−{money(s.feesCents)}</td></tr>
              <tr className="rp-total"><th scope="row">To your Stripe account</th><td>{money(s.depositsCents - s.feesCents)}</td></tr>
              <tr><th scope="row">Kept from cancellations</th><td>{money(s.keptCents)}{s.keptCount ? ` (${s.keptCount})` : ""}</td></tr>
              {s.refundedCents > 0 && (
                <tr><th scope="row">Refunded</th><td>{money(s.refundedCents)}</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="muted small-text">Counted on the day each deposit was paid. Stripe&apos;s own fees aren&apos;t included.</p>
      </section>
          </div>
        </div>
      )}

      {tab === "clients" && (
        <div className="stack-cols in-cards">
          <div className="stack-col">
          {insight && <ComeBack x={insight.x} compare={range.compare} />}
          {insight && <InviteBackList x={insight.x} invitedRecently={insight.invitedRecently} emailOf={insight.emailOf} />}
          </div>
          <div className="stack-col">
      <section className="card">
        <h2>Top regulars</h2>
        {topRegulars.length === 0 ? (
          <p className="muted">No visits from Regulars in this period yet.</p>
        ) : (
          <ol className="rp-top">
            {topRegulars.map((r, i) => (
              <li key={`${r.name}-${i}`}>
                <span className="rp-top-name">{r.name}</span>
                <span className="muted small-text">
                  {r.visits} {r.visits === 1 ? "visit" : "visits"}, {money(r.cents)}
                </span>
              </li>
            ))}
          </ol>
        )}
      </section>
      {feedback && (
        <section className="card">
          <h2>Client feedback</h2>
          {feedback.count === 0 ? (
            <p className="muted">
              No ratings this period yet. Clients get a one-tap &quot;How was it?&quot; after each visit; only you see
              their answers.
            </p>
          ) : (
            <>
              <p>
                <strong className="rp-stars">{"★".repeat(Math.round(feedback.average))}</strong> {feedback.average.toFixed(1)}{" "}
                average from {feedback.count} {feedback.count === 1 ? "rating" : "ratings"}. Only you see these.
              </p>
              <ul className="rp-feedback">
                {feedback.recent.map((f, i) => (
                  <li key={i}>
                    <span className="rp-stars">{"★".repeat(f.rating)}</span>{" "}
                    <strong>{f.booking?.client_name || "A client"}</strong>
                    {f.booking?.service_name && <span className="muted small-text">, {f.booking.service_name}</span>}
                    {f.comment && <p className="visit-note-text">{f.comment}</p>}
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}
          </div>
        </div>
      )}

      {tab === "schedule" && (
        <div className="stack-cols in-cards">
          <div className="stack-col">
      <section className="card">
        <h2>Bookings</h2>
        <div className="table-wrap">
          <table className="rp-table">
            <tbody>
              <tr><th scope="row">Visits that went ahead</th><td>{s.visits}</td></tr>
              <tr><th scope="row">No-shows</th><td>{s.noShows}</td></tr>
              <tr><th scope="row">Someone else came</th><td>{s.replaced}</td></tr>
              <tr><th scope="row">Cancelled</th><td>{s.cancelled}</td></tr>
              <tr><th scope="row">Moved by clients</th><td>{s.moved}</td></tr>
              <tr>
                <th scope="row">Not marked yet</th>
                <td>
                  {s.unmarked}
                  {s.unmarked > 0 && (
                    <>
                      {". "}
                      <Link href="/dashboard/wrapup">Wrap up</Link>
                    </>
                  )}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        {s.unmarked > 0 && (
          <p className="muted small-text">Visits not marked yet count as having gone ahead.</p>
        )}
      </section>
          </div>
          <div className="stack-col">
          {insight && <Heatmap x={insight.x} />}
          </div>
        </div>
      )}
    </>
  );
}
