// Admin → Workflows: the live status strip above the diagrams
// (app/(studio)/dashboard/admin/workflows). Pure helpers, no database here.
//
// AGENT_SCHEDULES is the one place the scheduled agents' times live (from
// docs/diagrams/workflows.html and system-map.html). If a schedule changes,
// change it here and in the diagrams.
//   kind "daily":   every day at hour:minute
//   kind "weekly":  on the listed weekdays (0 = Sunday … 6 = Saturday)
//   kind "monthly": on day-of-month `day`
// All times are wall-clock in SCHEDULE_TZ. graceMinutes: how long after the
// scheduled time a report may take to arrive before it counts as late.

export const SCHEDULE_TZ = "America/Chicago";

export const AGENT_SCHEDULES = [
  {
    key: "autopilot",
    label: "Nightly autopilot",
    when: "every night, 2:23 am",
    rule: { kind: "daily", hour: 2, minute: 23 },
    graceMinutes: 180,
    // Its reports are ops_reports, shown on Control Room → Health.
    href: "/dashboard/admin/control",
    linkText: "Control Room",
  },
  {
    key: "chief_of_staff",
    label: "Chief of staff",
    when: "Mondays, 7:43 am",
    rule: { kind: "weekly", days: [1], hour: 7, minute: 43 },
    graceMinutes: 180,
    href: "/dashboard/admin/briefings?agent=chief_of_staff",
    linkText: "Briefings",
  },
  {
    key: "marketing",
    label: "Marketing & sales",
    when: "Tue & Fri, 1:47 pm",
    rule: { kind: "weekly", days: [2, 5], hour: 13, minute: 47 },
    graceMinutes: 180,
    href: "/dashboard/admin/briefings?agent=marketing",
    linkText: "Briefings",
  },
  {
    key: "growth",
    label: "Growth strategist",
    when: "1st of the month, 7:21 am",
    rule: { kind: "monthly", day: 1, hour: 7, minute: 21 },
    graceMinutes: 180,
    href: "/dashboard/admin/briefings?agent=growth",
    linkText: "Briefings",
  },
];

// The every-minute job counts as running if pg_cron last ran it within this.
export const MINUTE_JOB_LATE_MINUTES = 5;

const MINUTE = 60000;
const DAY = 86400000;

// The wall-clock date and time of an instant in a time zone.
export function zonedParts(ms, tz = SCHEDULE_TZ) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
  }).formatToParts(new Date(ms));
  const get = (t) => Number(parts.find((p) => p.type === t)?.value);
  return { year: get("year"), month: get("month"), day: get("day"), hour: get("hour"), minute: get("minute"), second: get("second") };
}

// Minutes the zone is ahead of UTC at an instant (Chicago: -360 or -300).
function offsetMinutes(ms, tz) {
  const p = zonedParts(ms, tz);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return Math.round((asUtc - Math.floor(ms / 1000) * 1000) / MINUTE);
}

// The instant a wall-clock time happens in a time zone. A time skipped by
// the spring-forward change resolves to just after it; a repeated autumn
// time resolves to its first occurrence.
export function zonedTimeToUtc(year, month, day, hour, minute, tz = SCHEDULE_TZ) {
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  const first = guess - offsetMinutes(guess, tz) * MINUTE;
  const second = guess - offsetMinutes(first, tz) * MINUTE;
  const real = [first, second].filter((c) => {
    const p = zonedParts(c, tz);
    return p.hour === hour && p.minute === minute;
  });
  return real.length ? Math.min(...real) : Math.max(first, second);
}

function matchesDay(rule, y, m, d) {
  if (rule.kind === "daily") return true;
  if (rule.kind === "weekly") return rule.days.includes(new Date(Date.UTC(y, m - 1, d)).getUTCDay());
  if (rule.kind === "monthly") return d === rule.day;
  return false;
}

// Scheduled run times around `ms`: the latest at or before it, or the
// earliest after it. Searches up to 70 days, enough for a monthly rule.
function scan(rule, ms, tz, dir) {
  const start = zonedParts(ms, tz);
  const base = Date.UTC(start.year, start.month - 1, start.day);
  for (let i = 0; i <= 70; i++) {
    const day = new Date(base + dir * i * DAY);
    const y = day.getUTCFullYear(), m = day.getUTCMonth() + 1, d = day.getUTCDate();
    if (!matchesDay(rule, y, m, d)) continue;
    const at = zonedTimeToUtc(y, m, d, rule.hour, rule.minute, tz);
    if (dir < 0 ? at <= ms : at > ms) return at;
  }
  return null;
}

export const previousRun = (rule, ms, tz = SCHEDULE_TZ) => scan(rule, ms, tz, -1);
export const nextRun = (rule, ms, tz = SCHEDULE_TZ) => scan(rule, ms, tz, 1);

const toMs = (v) => {
  if (v == null || v === "") return null;
  const t = typeof v === "number" ? v : Date.parse(v);
  return Number.isFinite(t) ? t : null;
};

// On schedule / Late / No report yet for one agent.
//   state "ok":   its last report came from (or after) the latest run that
//                 should have finished by now.
//   state "late": that run's report hasn't arrived.
//   state "none": no report at all.
// A report up to an hour before the scheduled time still counts for that run
// (scheduled tasks can start a little early).
export function agentState(schedule, lastReportAt, now = Date.now(), tz = SCHEDULE_TZ) {
  const last = toMs(lastReportAt);
  const grace = (schedule.graceMinutes ?? 180) * MINUTE;
  const due = previousRun(schedule.rule, now - grace, tz);
  const next = nextRun(schedule.rule, now, tz);
  if (last == null) return { state: "none", word: "No report yet", due, next };
  const onTime = due == null || last >= due - 60 * MINUTE;
  return { state: onTime ? "ok" : "late", word: onTime ? "On schedule" : "Late", due, next, last };
}

// The every-minute job, from ops_stats().job (pg_cron's own run records):
// { last_run, runs_1h, failed_1h } or null when pg_cron isn't readable.
// calls is ops_stats().calls (what the site answered): { ok_1h, bad_1h }.
export function minuteJobState(job, calls, now = Date.now()) {
  const last = toMs(job?.last_run);
  if (last == null) return { state: "none", word: "No run record available" };
  const ageMin = Math.max(0, Math.round((now - last) / MINUTE));
  if (ageMin > MINUTE_JOB_LATE_MINUTES) return { state: "late", word: "Late", last, ageMin };
  const failed = (Number(job?.failed_1h) || 0) + (Number(calls?.bad_1h) || 0);
  return failed > 0 ? { state: "warn", word: "Running, with failures", last, ageMin, failed } : { state: "ok", word: "Running", last, ageMin, failed: 0 };
}

// "just now", "12 min ago", "5 hr ago", "3 days ago".
export function ago(v, now = Date.now()) {
  const t = toMs(v);
  if (t == null) return "never";
  const mins = Math.round((now - t) / MINUTE);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 48) return `${hours} hr ago`;
  return `${Math.round(hours / 24)} days ago`;
}

// A short one-line headline from a report: its title, or the first line of
// its body, trimmed to `max` characters.
export function headline(text, max = 140) {
  const line = String(text || "")
    .split("\n")
    .map((s) => s.replace(/^[#>*\-\s]+/, "").trim())
    .find(Boolean) || "";
  return line.length > max ? `${line.slice(0, max - 1).trimEnd()}…` : line;
}

// The newest of several timestamps (ignores empty ones), with its label.
export function newest(entries) {
  let best = null;
  for (const e of entries || []) {
    const t = toMs(e?.at);
    if (t != null && (!best || t > best.ms)) best = { ...e, ms: t };
  }
  return best;
}
