// Money and taxes for pros (roadmap phase 3, 0089 SQL): expenses, mileage,
// the Taxes tab's monthly table, quarterly estimated taxes and the
// year-end export. Plain functions, no database calls, so they can be
// tested on their own (npm test).
//
// Income uses the Money page's own rules (lib/moneyTab.js earnings): a
// visit's price counts once it went ahead, tips and product sales are what
// the pro recorded, and a balance paid later isn't new income (the visit
// already counted). So nothing is counted twice.
//
// Not tax advice: the set-aside is a simple percentage of profit.
import { earnings } from "@/lib/moneyTab";
import { depositFeeCents } from "@/lib/plans";
import { csvText } from "@/lib/csv";

export const EXPENSE_CATEGORIES = [
  ["supplies", "Products and supplies"],
  ["rent", "Booth or suite rent"],
  ["tools", "Tools and equipment"],
  ["software", "Software and apps"],
  ["card_fees", "Card processing fees"],
  ["licenses", "Licenses and education"],
  ["marketing", "Marketing and ads"],
  ["phone", "Phone and internet"],
  ["insurance", "Insurance"],
  ["other", "Other"],
];
export const CATEGORY_LABEL = Object.fromEntries(EXPENSE_CATEGORIES);

export const EXPENSE_METHODS = [
  ["card", "Card"],
  ["cash", "Cash"],
  ["bank", "Bank transfer"],
  ["zelle", "Zelle"],
  ["cashapp", "Cash App"],
  ["venmo", "Venmo"],
  ["paypal", "PayPal"],
  ["check", "Check"],
  ["other", "Other"],
];
export const EXPENSE_METHOD_LABEL = { ...Object.fromEntries(EXPENSE_METHODS), clientele: "Taken by Clientele" };

export const TAX_PAID_TO = [
  ["federal", "IRS (federal)"],
  ["state", "State"],
  ["other", "Other"],
];
export const TAX_PAID_TO_LABEL = Object.fromEntries(TAX_PAID_TO);

export const DEFAULT_MILEAGE_RATE = 0.7;
export const MAX_MILEAGE_RATE = 5;
export const DEFAULT_SET_ASIDE_PERCENT = 25;
export const MAX_SET_ASIDE_PERCENT = 60;
export const MAX_MILES = 2000;
export const RECEIPT_MAX_BYTES = 10 * 1024 * 1024;
export const RECEIPT_TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };
// Links to receipts in the year-end spreadsheet work this long.
export const RECEIPT_LINK_DAYS = 30;
// The reminder email goes this many days before each due date.
export const REMINDER_DAYS_BEFORE = 7;

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const pad = (n) => String(n).padStart(2, "0");
const lastDay = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const isDay = (t) => /^\d{4}-\d{2}-\d{2}$/.test(String(t || ""));

export const monthName = (m) => MONTHS[m - 1];
// "Apr 15" / "Apr 15, 2027" from "YYYY-MM-DD".
export function shortDay(t, withYear = false) {
  return new Date(`${t}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", ...(withYear ? { year: "numeric" } : {}), timeZone: "UTC" });
}

// ---------- Quarterly estimated taxes ----------
// The standard US periods: Jan-Mar due Apr 15, Apr-May due Jun 15, Jun-Aug
// due Sep 15, Sep-Dec due Jan 15 of the next year. (When a date falls on a
// weekend or holiday the IRS moves it to the next business day; the app
// shows the standard date and says so.)
const QUARTER_SHAPE = [
  { q: 1, start: 1, end: 3, dueMonth: 4, nextYear: false },
  { q: 2, start: 4, end: 5, dueMonth: 6, nextYear: false },
  { q: 3, start: 6, end: 8, dueMonth: 9, nextYear: false },
  { q: 4, start: 9, end: 12, dueMonth: 1, nextYear: true },
];

export function taxQuarters(year) {
  const y = Number(year);
  return QUARTER_SHAPE.map(({ q, start, end, dueMonth, nextYear }) => ({
    quarter: q,
    taxYear: y,
    from: `${y}-${pad(start)}-01`,
    to: `${y}-${pad(end)}-${pad(lastDay(y, end))}`,
    due: `${nextYear ? y + 1 : y}-${pad(dueMonth)}-15`,
    label: `${MONTHS[start - 1].slice(0, 3)} to ${MONTHS[end - 1].slice(0, 3)}`,
  }));
}

// Which quarter a day belongs to: { taxYear, quarter }.
export function quarterOf(day) {
  const y = Number(day.slice(0, 4));
  const m = Number(day.slice(5, 7));
  const q = m <= 3 ? 1 : m <= 5 ? 2 : m <= 8 ? 3 : 4;
  return { taxYear: y, quarter: q };
}

// The quarter a due date is for ("2027-01-15" -> 2026 Q4), or null.
export function quarterForDue(due) {
  if (!isDay(due)) return null;
  const y = Number(due.slice(0, 4));
  for (const year of [y, y - 1]) {
    const found = taxQuarters(year).find((x) => x.due === due);
    if (found) return found;
  }
  return null;
}

// The next due date on or after `today` (local "YYYY-MM-DD").
export function nextDue(today) {
  const y = Number(today.slice(0, 4));
  return [...taxQuarters(y - 1), ...taxQuarters(y)].find((x) => x.due >= today) || null;
}

// The due date a reminder is for on `today`: one 1 to 7 days away (the
// same rule as tax_reminder_claim in the SQL), else null. `localTime`
// ("HH:MM"): reminders go from 9 AM.
export function reminderDueOn(today, localTime = "09:00") {
  if (!isDay(today) || String(localTime) < "09:00") return null;
  const t = Date.parse(`${today}T00:00:00Z`);
  const y = Number(today.slice(0, 4));
  for (const q of [...taxQuarters(y - 1), ...taxQuarters(y)]) {
    const days = Math.round((Date.parse(`${q.due}T00:00:00Z`) - t) / 86400000);
    if (days >= 1 && days <= REMINDER_DAYS_BEFORE) return q;
  }
  return null;
}

// The reminder isn't needed once an IRS (federal) payment is logged for
// that quarter. A state payment alone doesn't count: the federal one may
// still be due.
export function federalPaid(quarter) {
  return Boolean(quarter?.payments?.some((p) => p.paid_to === "federal"));
}

// ---------- Small sums ----------
export function setAsideCents(profitCents, percent) {
  const p = Math.min(MAX_SET_ASIDE_PERCENT, Math.max(0, Number(percent) || 0));
  return Math.max(0, Math.round((Number(profitCents) || 0) * p / 100));
}

// miles x rate per mile, in cents (rounded to the cent).
export function mileageCents(miles, rate) {
  const m = Number(miles);
  const r = Number(rate);
  if (!(m > 0) || !(r >= 0)) return 0;
  // Whole numbers only (tenths of a mile x tenths of a cent), so 0.2 miles
  // at $0.725 is 15 cents, not 14 from floating-point rounding.
  return Math.round((Math.round(m * 10) * Math.round(r * 1000)) / 100);
}

// Deposits the pro kept on visits that didn't go ahead: a no-show or
// "someone else came", or a cancelled visit whose deposit wasn't refunded
// (a late cancel). They're income the Money page's earnings() leaves out
// (it counts visits that went ahead), so the Taxes tab adds them under
// Other income. Counted on the visit's day, once its time has passed (a
// cancellation can still be refunded before then).
export function keptDeposits(bookings, now) {
  return bookings.filter(
    (b) =>
      b.deposit_status === "paid" &&
      b.deposit_cents > 0 &&
      isDay(b.booking_date) &&
      `${b.booking_date}T${String(b.start_time || "00:00").slice(0, 5)}` <= now &&
      (b.status === "cancelled" || (b.status === "confirmed" && (b.outcome === "no_show" || b.outcome === "replaced")))
  );
}

// "12.4" -> 12.4; null when it isn't a sensible distance.
export function parseMiles(text) {
  const clean = String(text ?? "").replace(/[,\s]/g, "").replace(/mi(les?)?$/i, "");
  if (!/^\d+(\.\d+)?$/.test(clean)) return null;
  const n = Math.round(Number(clean) * 10) / 10;
  return n > 0 && n <= MAX_MILES ? n : null;
}

// "0.70", "$0.70", "70c" -> 0.7; null when it isn't a sensible rate.
export function parseRate(text) {
  const raw = String(text ?? "").trim().toLowerCase().replace(/[$\s]/g, "");
  const cents = /^(\d+(\.\d+)?)(c|¢|cents?)$/.exec(raw);
  const n = cents ? Number(cents[1]) / 100 : /^\d*\.?\d+$/.test(raw) ? Number(raw) : NaN;
  if (!Number.isFinite(n) || n < 0 || n > MAX_MILEAGE_RATE) return null;
  return Math.round(n * 1000) / 1000;
}

export function parsePercent(text) {
  const n = Number(String(text ?? "").replace(/[%\s]/g, ""));
  if (!Number.isFinite(n) || n < 0 || n > MAX_SET_ASIDE_PERCENT) return null;
  return Math.round(n);
}

// "$0.70" for a rate per mile (three places only when needed: $0.655).
export function formatRate(rate) {
  const n = Number(rate) || 0;
  const s = n.toFixed(3);
  return `$${s.endsWith("0") ? n.toFixed(2) : s}`;
}

// ---------- Clientele's own fees, as expenses ----------
// Worked out from what the app already stores; nothing is written:
//  * charges: paid Clientele invoices (clientele_charges, from Stripe)
//    -> Software and apps
//  * deposits paid online (kept by Clientele even when refunded), payment
//    links paid and gift cards sold -> Card processing fees, 3% + 30 cents
//    each (lib/plans.js). Pay over time costs 6% + 30 cents, which the app
//    can't tell apart, so these are estimates; Stripe has the exact ones.
// Each input row has a local `day` ("YYYY-MM-DD"). Returns read-only
// expense rows, one per kind per month, newest first.
export function clienteleFeeRows({ charges = [], deposits = [], links = [], gifts = [] }) {
  const groups = new Map();
  const add = (kind, day, cents) => {
    if (!isDay(day) || !(cents > 0)) return;
    const month = day.slice(0, 7);
    const key = `${kind}:${month}`;
    const g = groups.get(key) || { kind, month, day, cents: 0, count: 0 };
    g.cents += cents;
    g.count += 1;
    if (day > g.day) g.day = day;
    groups.set(key, g);
  };
  for (const c of charges) add("plan", c.day, c.amount_cents);
  for (const d of deposits) add("fees", d.day, depositFeeCents(d.deposit_cents || 0));
  for (const l of links) add("fees", l.day, depositFeeCents(l.amount_cents || 0));
  for (const g of gifts) add("fees", g.day, depositFeeCents(g.amount_cents || 0));
  const name = (m) => monthName(Number(m.slice(5, 7)));
  return [...groups.values()]
    .map((g) => ({
      id: `clientele-${g.kind}-${g.month}`,
      auto: true,
      spent_on: g.day, // the latest one that month, so it sits inside whatever period is on screen
      paid_to: "Clientele",
      category: g.kind === "plan" ? "software" : "card_fees",
      method: "clientele",
      amount_cents: g.cents,
      note:
        g.kind === "plan"
          ? `Your Clientele plan, ${name(g.month)}${g.count > 1 ? ` (${g.count} charges)` : ""}.`
          : `Clientele's 3% + 30 cent fee on ${g.count} online ${g.count === 1 ? "payment" : "payments"} in ${name(g.month)} (deposits, payment links, gift cards). An estimate: your Stripe dashboard has the exact amounts.`,
    }))
    .sort((a, b) => b.spent_on.localeCompare(a.spent_on) || a.category.localeCompare(b.category));
}

// ---------- The year ----------
/**
 * The Taxes tab, the reminder email and the year-end export all use this.
 * year: number. bookings/payments: as lib/moneyTab earnings() takes them.
 * expenses: rows with spent_on, category, amount_cents (the pro's own and
 *   clienteleFeeRows()). trips: rows with trip_on, miles, rate_per_mile.
 * taxPayments: rows with tax_year, quarter, amount_cents.
 * now: local "YYYY-MM-DDTHH:MM". percent: set aside for taxes.
 */
export function taxYearSummary({ year, bookings = [], payments = [], expenses = [], trips = [], taxPayments = [], now, percent = DEFAULT_SET_ASIDE_PERCENT }) {
  const y = Number(year);
  const months = Array.from({ length: 12 }, (_, i) => {
    const m = i + 1;
    const from = `${y}-${pad(m)}-01`;
    const to = `${y}-${pad(m)}-${pad(lastDay(y, m))}`;
    const e = earnings({ bookings, payments, period: { from, to, buckets: [] }, now });
    return {
      month: m,
      label: MONTHS[i],
      from,
      to,
      visits: e.visits,
      servicesCents: e.servicesCents,
      tipsCents: e.tipsCents,
      otherIncomeCents: e.productCents + e.otherCents,
      productCents: e.productCents,
      otherCents: e.otherCents,
      keptDepositsCents: 0,
      expensesCents: 0,
      mileageCents: 0,
      miles: 0,
    };
  });
  const inYear = (t) => isDay(t) && Number(t.slice(0, 4)) === y;
  const kept = keptDeposits(bookings, now).filter((b) => inYear(b.booking_date));
  for (const b of kept) {
    const m = months[Number(b.booking_date.slice(5, 7)) - 1];
    m.keptDepositsCents += b.deposit_cents;
    m.otherIncomeCents += b.deposit_cents;
  }
  const byCategory = Object.fromEntries(EXPENSE_CATEGORIES.map(([k]) => [k, 0]));
  let clienteleFeesCents = 0;
  for (const x of expenses) {
    if (!inYear(x.spent_on)) continue;
    const m = months[Number(x.spent_on.slice(5, 7)) - 1];
    m.expensesCents += x.amount_cents;
    byCategory[x.category in byCategory ? x.category : "other"] += x.amount_cents;
    if (x.auto) clienteleFeesCents += x.amount_cents;
  }
  for (const t of trips) {
    if (!inYear(t.trip_on)) continue;
    const m = months[Number(t.trip_on.slice(5, 7)) - 1];
    m.mileageCents += mileageCents(t.miles, t.rate_per_mile);
    m.miles = Math.round((m.miles + Number(t.miles)) * 10) / 10;
  }
  for (const m of months) {
    m.incomeCents = m.servicesCents + m.tipsCents + m.otherIncomeCents;
    m.profitCents = m.incomeCents - m.expensesCents - m.mileageCents;
  }
  const sum = (list, k) => list.reduce((a, m) => a + m[k], 0);
  const keys = ["visits", "servicesCents", "tipsCents", "otherIncomeCents", "productCents", "otherCents", "keptDepositsCents", "incomeCents", "expensesCents", "mileageCents", "profitCents"];
  const totals = Object.fromEntries(keys.map((k) => [k, sum(months, k)]));
  totals.miles = Math.round(months.reduce((a, m) => a + m.miles, 0) * 10) / 10;
  totals.setAsideCents = setAsideCents(totals.profitCents, percent);

  const quarters = taxQuarters(y).map((q) => {
    const list = months.filter((m) => m.from >= q.from && m.to <= q.to);
    const profitCents = sum(list, "profitCents");
    const paid = taxPayments.filter((p) => Number(p.tax_year) === y && Number(p.quarter) === q.quarter);
    return { ...q, profitCents, setAsideCents: setAsideCents(profitCents, percent), paidCents: paid.reduce((a, p) => a + p.amount_cents, 0), payments: paid };
  });
  totals.paidCents = sum(quarters, "paidCents");
  const keptList = kept
    .map((b) => ({ booking_date: b.booking_date, service_name: b.service_name || "", deposit_cents: b.deposit_cents, why: b.status === "cancelled" ? "late cancel" : "no-show" }))
    .sort((a, b) => a.booking_date.localeCompare(b.booking_date));
  return { year: y, percent: Number(percent), months, totals, quarters, byCategory, clienteleFeesCents, keptDeposits: keptList };
}

// ---------- The year-end spreadsheet ----------
const dollars = (c) => (c / 100).toFixed(2);

/**
 * One CSV (Excel opens it): the totals first, then every line.
 * s: taxYearSummary(). visits: confirmed visits that went ahead in the
 * year ({ booking_date, service_name, price_cents }). payments: recorded
 * payments. expenses: the pro's own (with `receiptUrl` when there's a
 * receipt link) and Clientele's fee rows. trips, taxPayments: the year's.
 * linksUntil: "YYYY-MM-DD" the receipt links stop working.
 */
export function yearEndCsv({ s, businessName = "", visits = [], payments = [], expenses = [], trips = [], taxPayments = [], linksUntil = "" }) {
  const t = s.totals;
  const lines = [
    [`${businessName ? `${businessName}: ` : ""}money and taxes for ${s.year}`, "", "", "", "", "", ""],
    ["Made with Clientele from what was recorded in the app. Not tax advice.", "", "", "", "", "", ""],
    [],
    ["Totals", "", "", "", "", "Amount", ""],
    ["Income", "Services", `${t.visits} visits`, "", "", dollars(t.servicesCents), ""],
    ["Income", "Tips", "", "", "", dollars(t.tipsCents), ""],
    ["Income", "Product sales", "", "", "", dollars(t.productCents), ""],
    ["Income", "Other income", "", "", "", dollars(t.otherCents), ""],
    ["Income", "Kept deposits", "no-shows and late cancels", "", "", dollars(t.keptDepositsCents || 0), ""],
    ["Income", "Total income", "", "", "", dollars(t.incomeCents), ""],
    ...EXPENSE_CATEGORIES.filter(([k]) => s.byCategory[k]).map(([k, l]) => ["Expenses", l, "", "", "", dollars(s.byCategory[k]), ""]),
    ["Expenses", "Total expenses", s.clienteleFeesCents ? `includes ${dollars(s.clienteleFeesCents)} of Clientele fees` : "", "", "", dollars(t.expensesCents), ""],
    ["Mileage", "Deduction", `${t.miles} miles`, "", "", dollars(t.mileageCents), ""],
    ["Profit", "Income less expenses and mileage", "", "", "", dollars(t.profitCents), ""],
    ["Estimated taxes", `Set aside at ${s.percent}%`, "", "", "", dollars(t.setAsideCents), ""],
    ["Estimated taxes", "Paid", "", "", "", dollars(t.paidCents), ""],
    [],
    ["Date", "Type", "Category", "Description", "Paid by or to", "Amount", "Receipt"],
  ];
  const rows = [];
  for (const v of visits) rows.push([v.booking_date, "Income", "Services", v.service_name || "", "", dollars(v.price_cents || 0), ""]);
  const KIND = { tip: "Tips", product: "Product sales", other: "Other income" };
  for (const p of payments) {
    if (!KIND[p.kind]) continue; // a balance paid later isn't new income
    rows.push([p.paid_on, "Income", KIND[p.kind], p.note || "", p.methodLabel || p.method || "", dollars(p.amount_cents), ""]);
  }
  for (const k of s.keptDeposits || []) {
    rows.push([k.booking_date, "Income", "Kept deposit", `${k.service_name}${k.service_name ? ", " : ""}${k.why}`, "Online deposit", dollars(k.deposit_cents), ""]);
  }
  for (const x of expenses) {
    rows.push([
      x.spent_on,
      x.auto ? "Clientele fee (added automatically)" : "Expense",
      CATEGORY_LABEL[x.category] || "Other",
      [x.paid_to, x.note].filter(Boolean).join(": "),
      EXPENSE_METHOD_LABEL[x.method] || "",
      dollars(x.amount_cents),
      x.receiptUrl || (x.receipt_path ? "Receipt saved in Clientele" : ""),
    ]);
  }
  for (const tr of trips) {
    rows.push([
      tr.trip_on,
      "Mileage",
      "Mileage",
      `${tr.from_place} to ${tr.to_place}, ${tr.reason} (${Number(tr.miles)} miles at ${formatRate(tr.rate_per_mile)})`,
      "",
      dollars(mileageCents(tr.miles, tr.rate_per_mile)),
      "",
    ]);
  }
  for (const p of taxPayments) {
    rows.push([p.paid_on, "Estimated tax payment", `${p.tax_year} Q${p.quarter}`, p.confirmation ? `Confirmation ${p.confirmation}` : "", TAX_PAID_TO_LABEL[p.paid_to] || "", dollars(p.amount_cents), ""]);
  }
  rows.sort((a, b) => a[0].localeCompare(b[0]));
  lines.push(...rows);
  if (linksUntil && expenses.some((x) => x.receiptUrl)) {
    lines.push([], [`Receipt links work until ${linksUntil}. Download the year again from Money, Taxes for new links.`]);
  }
  return csvText(lines);
}
