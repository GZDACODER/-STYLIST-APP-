// Retention (roadmap phase 2): each client's "usual gap" between visits,
// when they're next due, who has gone quiet, and the Monday client list.
// Plain functions, no imports and no database calls, so the dashboard, the
// every-minute job and `npm test` all use exactly the same rules.
//
// The rules, in plain words:
//  * A visit counts when it's confirmed, has ended (or at least started),
//    and wasn't a no-show or "someone else came". The same rule as Insights.
//  * Usual gap: the pro's own number for this client if they set one.
//    Otherwise the middle (median) gap between the client's past visits,
//    once they've been at least twice. Otherwise the usual gap of other
//    clients whose last visit was the same service. Otherwise the trade's
//    usual (a barber's 2 weeks), else 6 weeks. The card says which.
//  * Due date: last visit + usual gap. "Due on <date>" before it, "Due now"
//    for the first week, then "Overdue by X days".
//  * A client with a visit booked is never due.
//  * Gone quiet: no visit for twice their usual gap and at least 90 days.
//    After 400 days they drop off every list (the same cut-off Insights used).

export const DEFAULT_GAP_DAYS = 42;
export const MIN_GAP_DAYS = 7;
export const MAX_GAP_DAYS = 365;
// The pro can set 1 to 104 weeks on a card.
export const MAX_SET_GAP_DAYS = 728;
// "Due now" lasts a week; after that it's "Overdue by X days".
export const DUE_GRACE_DAYS = 7;
export const QUIET_MIN_DAYS = 90;
export const FORGET_AFTER_DAYS = 400;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// Plain "YYYY-MM-DD" dates, worked out in UTC so time zones can't shift them.
const utc = (date) => {
  const [y, m, d] = String(date).slice(0, 10).split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};
export const addDays = (date, n) => new Date(utc(date) + n * 86400000).toISOString().slice(0, 10);
export const daysBetween = (from, to) => Math.round((utc(to) - utc(from)) / 86400000);

// "Dec 3" (or "Dec 3, 2025" when it isn't this year).
export function shortDate(date, today = null) {
  if (!/^\d{4}-\d{2}-\d{2}/.test(String(date || ""))) return "";
  const [y, m, d] = String(date).slice(0, 10).split("-").map(Number);
  const year = today && String(today).slice(0, 4) !== String(y) ? `, ${y}` : "";
  return `${MONTHS[m - 1]} ${d}${year}`;
}

// "Tue, Jan 5"
export function dayDate(date) {
  if (!/^\d{4}-\d{2}-\d{2}/.test(String(date || ""))) return "";
  return `${WEEKDAYS[new Date(utc(date)).getUTCDay()]}, ${shortDate(date)}`;
}

// "6 weeks", "10 days", "1 week".
export function gapWords(days) {
  const n = Number(days) || 0;
  if (n >= 14 && n % 7 === 0) return `${n / 7} weeks`;
  if (n === 7) return "1 week";
  return `${n} ${n === 1 ? "day" : "days"}`;
}

// A visit that happened: confirmed, started by `now` ("YYYY-MM-DDTHH:MM",
// the pro's local clock), and not a no-show or a visit someone else took.
export const visitHappened = (b, now) =>
  b.status === "confirmed" &&
  `${b.booking_date}T${String(b.start_time || "00:00").slice(0, 5)}` <= now &&
  b.outcome !== "no_show" &&
  b.outcome !== "replaced";

// A booking still to come.
export const visitAhead = (b, now) =>
  b.status === "confirmed" && !b.outcome && `${b.booking_date}T${String(b.start_time || "00:00").slice(0, 5)}` > now;

// The middle gap (in days) between a list of visit dates, or null with fewer
// than two different days. Two middles: their average, rounded.
export function medianGap(dates) {
  const days = [...new Set((dates || []).map((d) => String(d).slice(0, 10)))].sort();
  if (days.length < 2) return null;
  const gaps = [];
  for (let i = 1; i < days.length; i += 1) gaps.push(daysBetween(days[i - 1], days[i]));
  gaps.sort((a, b) => a - b);
  const mid = Math.floor(gaps.length / 2);
  const m = gaps.length % 2 ? gaps[mid] : Math.round((gaps[mid - 1] + gaps[mid]) / 2);
  return Math.min(MAX_GAP_DAYS, Math.max(MIN_GAP_DAYS, m));
}

// A gap the pro typed (days), or null if it isn't a sensible number.
export function cleanSetGap(days) {
  const n = Math.round(Number(days));
  return Number.isFinite(n) && n >= 1 && n <= MAX_SET_GAP_DAYS ? n : null;
}

/**
 * A client's usual gap: { days, source }.
 * source: "set" (the pro's own number), "history" (their visits),
 * "service" (others with the same service), "trade" or "default".
 */
export function usualGap({ setDays = null, dates = [], lastService = null, serviceGaps = null, tradeDays = null } = {}) {
  const set = cleanSetGap(setDays);
  if (set) return { days: set, source: "set" };
  const own = medianGap(dates);
  if (own) return { days: own, source: "history" };
  const svc = lastService && serviceGaps ? serviceGaps.get(String(lastService).trim().toLowerCase()) : null;
  if (svc) return { days: svc, source: "service" };
  const trade = Math.round(Number(tradeDays) || 0);
  if (trade >= MIN_GAP_DAYS) return { days: trade, source: "trade" };
  return { days: DEFAULT_GAP_DAYS, source: "default" };
}

// Where the gap came from, for the card.
export function gapSourceWords(gap, visits = 0) {
  if (!gap) return "";
  if (gap.source === "set") return "set by you";
  if (gap.source === "history") return `from their ${visits || "past"} visits`;
  const why = visits === 1 ? "Only 1 visit so far, so" : "Not enough visits yet, so";
  if (gap.source === "service") return `${why} this is the usual for their last service`;
  if (gap.source === "trade") return `${why} this is the usual for your trade`;
  return `${why} this is a starting guess of 6 weeks`;
}

/**
 * When a client is next due. Returns null with no past visit.
 * { state, dueDate, over, since, quiet, text }
 *  state: "booked" (a visit is booked), "later" (due date ahead),
 *         "due" (due now, up to a week past), "overdue", "gone" (400+ days)
 *  over: days since the due date (negative = days to go)
 */
export function dueInfo({ lastVisit, gapDays, today, booked = false }) {
  if (!lastVisit || !gapDays || !today) return null;
  const dueDate = addDays(lastVisit, gapDays);
  const since = daysBetween(lastVisit, today);
  const over = daysBetween(dueDate, today);
  const quiet = !booked && since >= Math.max(2 * gapDays, QUIET_MIN_DAYS) && since <= FORGET_AFTER_DAYS;
  let state;
  if (booked) state = "booked";
  else if (since > FORGET_AFTER_DAYS) state = "gone";
  else if (over < 0) state = "later";
  else if (over < DUE_GRACE_DAYS) state = "due";
  else state = "overdue";
  const text =
    state === "booked"
      ? "Next visit booked"
      : state === "later"
        ? `Due on ${dayDate(dueDate)}`
        : state === "due"
          ? "Due now"
          : state === "overdue"
            ? `Overdue by ${over} ${over === 1 ? "day" : "days"}`
            : "No visit in over a year";
  return { state, dueDate, over, since, quiet, text };
}

// Due now or overdue (what the "Due for a visit" view and Invite back use).
export const isDue = (info) => Boolean(info) && (info.state === "due" || info.state === "overdue");

/**
 * Each service's usual gap: the middle of the gaps of clients (2+ visits)
 * whose last visit was that service. Needs 2 such clients.
 * lists: each client's visits, oldest first. Returns Map(name -> days).
 */
export function serviceGapsOf(lists) {
  const perService = new Map();
  for (const list of lists) {
    if (!list.length) continue;
    const g = medianGap(list.map((b) => b.booking_date));
    const name = String(list[list.length - 1].service_name || "").trim().toLowerCase();
    if (!g || !name) continue;
    (perService.get(name) || perService.set(name, []).get(name)).push(g);
  }
  const serviceGaps = new Map();
  for (const [name, gaps] of perService) {
    if (gaps.length < 2) continue;
    gaps.sort((a, b) => a - b);
    const mid = Math.floor(gaps.length / 2);
    serviceGaps.set(name, gaps.length % 2 ? gaps[mid] : Math.round((gaps[mid - 1] + gaps[mid]) / 2));
  }
  return serviceGaps;
}

/**
 * Each client's visits, usual gap and due date, worked out from bookings.
 * clients: [{ id, usual_gap_days }]
 * bookings: confirmed (and other) bookings with client_id, booking_date,
 *   start_time, status, outcome, service_name
 * today: "YYYY-MM-DD"; now: "YYYY-MM-DDTHH:MM" (the pro's local clock)
 * tradeDays: the trade's usual rebook gap in days, if it has one
 * Returns Map(client_id -> { visits, dates, lastVisit, lastService, next,
 *   gap, due })
 */
export function retentionByClient({ clients = [], bookings = [], today, now, tradeDays = null }) {
  const byClient = new Map();
  const nextOf = new Map();
  for (const b of bookings) {
    if (!b.client_id) continue;
    if (visitHappened(b, now)) {
      (byClient.get(b.client_id) || byClient.set(b.client_id, []).get(b.client_id)).push(b);
    } else if (visitAhead(b, now)) {
      const n = nextOf.get(b.client_id);
      const key = `${b.booking_date}T${String(b.start_time || "").slice(0, 5)}`;
      if (!n || key < `${n.booking_date}T${String(n.start_time || "").slice(0, 5)}`) nextOf.set(b.client_id, b);
    }
  }
  for (const list of byClient.values()) {
    list.sort((a, b) => `${a.booking_date}${a.start_time}`.localeCompare(`${b.booking_date}${b.start_time}`));
  }

  const serviceGaps = serviceGapsOf(byClient.values());

  const out = new Map();
  const ids = new Set([...clients.map((c) => c.id), ...byClient.keys(), ...nextOf.keys()]);
  const setOf = new Map(clients.map((c) => [c.id, c.usual_gap_days]));
  for (const id of ids) {
    const list = byClient.get(id) || [];
    const last = list[list.length - 1] || null;
    const dates = [...new Set(list.map((b) => b.booking_date))];
    const gap = usualGap({ setDays: setOf.get(id), dates, lastService: last?.service_name, serviceGaps, tradeDays });
    const next = nextOf.get(id) || null;
    out.set(id, {
      visits: dates.length,
      dates,
      lastVisit: last?.booking_date || null,
      lastService: last?.service_name || null,
      lastBookingId: last?.id || null,
      next: next ? { date: next.booking_date, time: String(next.start_time || "").slice(0, 5), service: next.service_name } : null,
      gap,
      due: dueInfo({ lastVisit: last?.booking_date, gapDays: gap.days, today, booked: Boolean(next) }),
    });
  }
  return out;
}

// Clients due now or overdue, most overdue first, then by name.
// clients: [{ id, name }]; info: the Map from retentionByClient.
export function dueClients(clients, info) {
  return (clients || [])
    .filter((c) => c.status !== "blocked" && isDue(info.get(c.id)?.due))
    .sort((a, b) => info.get(b.id).due.over - info.get(a.id).due.over || String(a.name).localeCompare(String(b.name)));
}

/**
 * The Monday client list for one business (lib/retentionWeekly.js).
 * clients: [{ id, name, status, birthday, email }]
 * info: retentionByClient's Map
 * newRegulars: [{ client_id, queued_at, sent_at, dismissed_at }] from the
 *   last 7 days (rewards on only); members: Set of member client ids
 * Returns { due, quiet, newRegulars, birthdays, empty }, each list capped.
 */
export function weeklyList({ clients = [], info, today, rewardsOn = false, newRegulars = [], members = new Set(), cap = 10 }) {
  const live = clients.filter((c) => c.status !== "blocked");
  const byId = new Map(live.map((c) => [c.id, c]));
  const rows = live
    .map((c) => ({ c, r: info.get(c.id) }))
    .filter(({ r }) => r?.due && (r.due.state === "due" || r.due.state === "overdue"));
  const quietAll = rows.filter(({ r }) => r.due.quiet).sort((a, b) => b.r.due.since - a.r.due.since);
  const dueAll = rows.filter(({ r }) => !r.due.quiet).sort((a, b) => b.r.due.over - a.r.due.over);
  const pick = ({ c, r }) => ({ id: c.id, name: c.name, email: c.email || null, text: r.due.text, lastVisit: r.lastVisit, lastService: r.lastService, gapDays: r.gap.days, since: r.due.since });

  const regulars = rewardsOn
    ? newRegulars
        .filter((i) => byId.get(i.client_id)?.status === "regular")
        .map((i) => {
          const c = byId.get(i.client_id);
          const state = members.has(c.id)
            ? "Joined"
            : i.dismissed_at
              ? "Said not now"
              : i.sent_at
                ? "Invited, not joined yet"
                : c.email
                  ? "Invite on its way"
                  : "No email, so no invite yet";
          return { id: c.id, name: c.name, state };
        })
        .sort((a, b) => a.name.localeCompare(b.name))
    : [];

  const month = String(today).slice(5, 7);
  const birthdays = live
    .filter((c) => typeof c.birthday === "string" && c.birthday.slice(0, 2) === month)
    .sort((a, b) => a.birthday.localeCompare(b.birthday) || String(a.name).localeCompare(String(b.name)))
    .map((c) => ({ id: c.id, name: c.name, day: Number(c.birthday.slice(3)), member: members.has(c.id) }));

  return {
    due: dueAll.slice(0, cap).map(pick),
    dueCount: dueAll.length,
    quiet: quietAll.slice(0, cap).map(pick),
    quietCount: quietAll.length,
    newRegulars: regulars.slice(0, cap),
    newRegularsCount: regulars.length,
    birthdays: birthdays.slice(0, 31),
    empty: !dueAll.length && !quietAll.length && !regulars.length && !birthdays.length,
  };
}
