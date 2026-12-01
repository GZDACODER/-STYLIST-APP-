// Admin → Workflows, the page itself (page.js does the login check and the
// reads). Top: a live status strip, read fresh on every load. Below: the
// two diagrams from docs/diagrams/ as tabs.
//
// status = {
//   agents:   [{ key, read: true|false, at, title }]   one per AGENT_SCHEDULES
//   minute:   { read, job, calls }                     ops_stats().job / .calls
//   errors:   { read, count, latest }                  error_alerts
//   payments: { read, latest: { kind, at } | null }    newest Stripe payment recorded
// }
// read: false means that read failed; the card says "Not available".
import Link from "next/link";
import PageHeader from "@/components/dash/PageHeader";
import ControlTabs from "../control/ControlTabs";
import DiagramTabs from "./DiagramTabs";
import { AGENT_SCHEDULES, SCHEDULE_TZ, agentState, minuteJobState, ago, headline } from "@/lib/workflowStatus";

const when = (v) =>
  new Date(v).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: SCHEDULE_TZ });
const day = (v) => new Date(v).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: SCHEDULE_TZ });

// Dot colours reuse the Control Room's: ok (green), warn, fail, idle (grey).
const DOT = { ok: "ok", late: "warn", warn: "warn", fail: "fail", none: "idle", na: "idle" };

function Card({ label, state, word, value, lines = [], href, linkText }) {
  const dot = DOT[state] || "idle";
  return (
    <li className={`home-card cr-tile wf-card is-${dot}`}>
      <span className="cr-tile-head">
        <span className={`cr-dot ${dot}`} aria-hidden="true" />
        <span className="db-label">{label}</span>
        <span className={`cr-word ${dot}`}>{word}</span>
      </span>
      <strong className="wf-value">{value}</strong>
      {lines.filter(Boolean).map((l, i) => (
        <span key={i} className="muted small-text wf-line">
          {l}
        </span>
      ))}
      {href && (
        <Link href={href} className="wf-link small-text">
          {linkText}
          <span className="visually-hidden"> for {label}</span> →
        </Link>
      )}
    </li>
  );
}

const NA = { state: "na", word: "Not available", value: "Not available" };

export default function WorkflowsView({ status, now = Date.now() }) {
  const byKey = Object.fromEntries((status?.agents || []).map((a) => [a.key, a]));

  const agentCards = AGENT_SCHEDULES.map((s) => {
    const r = byKey[s.key];
    const base = { key: s.key, label: s.label, href: s.href, linkText: `Open ${s.linkText}` };
    if (!r || !r.read) return { ...base, ...NA, lines: [`Runs ${s.when} (Central)`] };
    const st = agentState(s, r.at, now);
    return {
      ...base,
      state: st.state,
      word: st.word,
      value: r.at ? `${when(r.at)}` : "No report yet",
      lines: [
        r.at ? `${ago(r.at, now)}${r.title ? ` · ${headline(r.title)}` : ""}` : null,
        `Runs ${s.when} (Central)${st.next ? ` · next ${day(st.next)}` : ""}`,
      ],
    };
  });

  const m = status?.minute;
  const mj = m?.read ? minuteJobState(m.job, m.calls, now) : null;
  const minuteCard = !m?.read
    ? { ...NA, lines: ["Reminders, waitlist offers and emails"] }
    : mj.state === "none"
      ? {
          state: "none",
          word: "No record",
          value: "No run record available",
          lines: ["The database's timer history (pg_cron) wasn't readable, or it hasn't run in the last day."],
        }
      : {
          state: mj.state,
          word: mj.word,
          value: ago(mj.last, now),
          lines: [
            `Last run ${when(mj.last)} (from the database timer's own history)`,
            m.calls?.ok_1h != null
              ? `${m.calls.ok_1h} of 60 calls answered this hour${mj.failed ? ` · ${mj.failed} failed` : ""}`
              : m.job?.runs_1h != null
                ? `${m.job.runs_1h} runs this hour${mj.failed ? ` · ${mj.failed} failed` : ""}`
                : null,
          ],
        };

  const e = status?.errors;
  const errorCard = !e?.read
    ? NA
    : {
        state: e.count > 0 ? "warn" : "ok",
        word: e.count > 0 ? "Look at it" : "Quiet",
        value: `${e.count} in 24 hours`,
        lines: e.latest
          ? [`Latest: ${e.latest.source} · ${ago(e.latest.last_seen, now)}`, headline(e.latest.message, 120)]
          : ["No errors recorded."],
      };

  const p = status?.payments;
  const payCard = !p?.read
    ? NA
    : p.latest
      ? { state: "ok", word: "Recorded", value: when(p.latest.at), lines: [`${p.latest.kind} · ${ago(p.latest.at, now)}`, "The newest payment the Stripe webhook recorded", p.partial ? "Some payment records weren't readable" : null] }
      : { state: "none", word: "None yet", value: "No payments recorded yet", lines: ["Deposits, payment links and gift cards", p.partial ? "Some payment records weren't readable" : null] };

  return (
    <>
      <PageHeader eyebrow="Control Room" title="Workflows" subtitle={`How Clientele runs. Status checked ${when(now)} Central · refresh to check again`} />

      <ControlTabs active="workflows" />

      <section className="wf-status" aria-labelledby="wf-status-h">
        <h2 id="wf-status-h" className="db-label">Live status</h2>
        <ul className="wf-grid">
          {agentCards.map((c) => (
            <Card {...c} key={c.key} />
          ))}
          <Card label="Every-minute job" {...minuteCard} href="/dashboard/admin/control" linkText="Open Control Room" />
          <Card label="App errors" {...errorCard} href="/dashboard/admin/errors" linkText="Open Errors" />
          <Card label="Payments (Stripe)" {...payCard} />
        </ul>
      </section>

      <DiagramTabs />
    </>
  );
}
