// Loads one year of money for the Taxes tab, the Expenses tab's Clientele
// fees, the quarterly reminder email and the year-end download (0089 SQL).
// Server only. `db` is the pro's own client (row level security keeps it
// to their rows) or the server's admin client; every query also names the
// business, so both are safe. Cancelled visits are read too, for deposits
// kept on late cancels (lib/taxes.js keptDeposits).
import { todayInTimeZone } from "@/lib/availability";
import { nowLocal } from "@/lib/localTime";
import { readAll } from "@/lib/retentionWeekly";
import { clienteleFeeRows, DEFAULT_MILEAGE_RATE, DEFAULT_SET_ASIDE_PERCENT, taxYearSummary } from "@/lib/taxes";

export const STYLIST_MONEY_COLS = "timezone, business_name, mileage_rate, tax_set_aside_percent, tax_reminders_on";

// The business's settings, with defaults until the 0089 SQL is run
// (ready: false then).
export async function loadMoneySettings(db, stylistId) {
  const { data, error } = await db.from("stylists").select(STYLIST_MONEY_COLS).eq("id", stylistId).maybeSingle();
  if (!error && data) {
    return {
      ready: true,
      timezone: data.timezone || "America/Chicago",
      businessName: data.business_name || "",
      mileageRate: data.mileage_rate == null ? DEFAULT_MILEAGE_RATE : Number(data.mileage_rate),
      percent: data.tax_set_aside_percent == null ? DEFAULT_SET_ASIDE_PERCENT : Number(data.tax_set_aside_percent),
      remindersOn: Boolean(data.tax_reminders_on),
    };
  }
  const { data: s } = await db.from("stylists").select("timezone, business_name").eq("id", stylistId).maybeSingle();
  return {
    ready: false,
    timezone: s?.timezone || "America/Chicago",
    businessName: s?.business_name || "",
    mileageRate: DEFAULT_MILEAGE_RATE,
    percent: DEFAULT_SET_ASIDE_PERCENT,
    remindersOn: false,
  };
}

const localDayIn = (tz) => {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: tz });
  return (iso) => (iso ? f.format(new Date(iso)) : null);
};

// Clientele's fees from `from` to `to` (local days), as read-only expense
// rows (lib/taxes.js clienteleFeeRows). Missing tables are skipped.
export async function loadClienteleFees(db, stylistId, from, to, tz) {
  const day = localDayIn(tz);
  const lo = `${shift(from, -1)}T00:00:00Z`;
  const hi = `${shift(to, 1)}T23:59:59Z`;
  const within = (d) => d && d >= from && d <= to;
  const [deposits, links, gifts, charges] = await Promise.all([
    readAll(() =>
      db
        .from("bookings")
        .select("id, deposit_cents, deposit_paid_at")
        .eq("stylist_id", stylistId)
        .in("deposit_status", ["paid", "refund_pending", "refunded"])
        .gt("deposit_cents", 0)
        .gte("deposit_paid_at", lo)
        .lte("deposit_paid_at", hi)
        .order("id")
    ),
    readAll(() => db.from("payment_links").select("id, amount_cents, paid_at").eq("stylist_id", stylistId).eq("status", "paid").gte("paid_at", lo).lte("paid_at", hi).order("id")),
    readAll(() => db.from("gift_cards").select("id, amount_cents, paid_at").eq("stylist_id", stylistId).not("paid_at", "is", null).gte("paid_at", lo).lte("paid_at", hi).order("id")),
    readAll(() => db.from("clientele_charges").select("id, amount_cents, paid_at").eq("stylist_id", stylistId).gte("paid_at", lo).lte("paid_at", hi).order("id")),
  ]);
  const withDay = (res, col) => (res.error ? [] : res.data || []).map((r) => ({ ...r, day: day(r[col]) })).filter((r) => within(r.day));
  return clienteleFeeRows({
    deposits: withDay(deposits, "deposit_paid_at"),
    links: withDay(links, "paid_at"),
    gifts: withDay(gifts, "paid_at"),
    charges: withDay(charges, "paid_at"),
  });
}

const BOOKING_COLS = "id, booking_date, start_time, status, outcome, price_cents, deposit_cents, deposit_status, deposit_paid_at, service_name";
const EXPENSE_COLS = "id, spent_on, paid_to, category, amount_cents, method, note, receipt_path, created_at";
const TRIP_COLS = "id, trip_on, from_place, to_place, reason, miles, rate_per_mile, created_at";
const TAX_COLS = "id, tax_year, quarter, paid_to, amount_cents, paid_on, confirmation, created_at";

/**
 * Everything for one year: { settings, year, today, now, summary, visits,
 * payments, expenses (own), feeRows, trips, taxPayments, error }.
 * Tax payments for the year are those logged against it (the January
 * payment for last year's fourth quarter counts for last year).
 */
export async function loadTaxYear(db, stylistId, year, settings = null) {
  const set = settings || (await loadMoneySettings(db, stylistId));
  const tz = set.timezone;
  const today = todayInTimeZone(tz);
  const now = nowLocal(tz);
  const y = Number(year) || Number(today.slice(0, 4));
  const from = `${y}-01-01`;
  const to = `${y}-12-31`;
  const day = localDayIn(tz);

  const [bookings, pays, expenses, trips, taxes, feeRows] = await Promise.all([
    readAll(() => db.from("bookings").select(BOOKING_COLS).eq("stylist_id", stylistId).in("status", ["confirmed", "cancelled"]).gte("booking_date", from).lte("booking_date", to).order("id")),
    readAll(() => db.from("payments").select("id, booking_id, kind, method, amount_cents, paid_on, note").eq("stylist_id", stylistId).gte("paid_on", from).lte("paid_on", to).order("id")),
    readAll(() => db.from("expenses").select(EXPENSE_COLS).eq("stylist_id", stylistId).gte("spent_on", from).lte("spent_on", to).order("id")),
    readAll(() => db.from("mileage_trips").select(TRIP_COLS).eq("stylist_id", stylistId).gte("trip_on", from).lte("trip_on", to).order("id")),
    db.from("tax_payments").select(TAX_COLS).eq("stylist_id", stylistId).eq("tax_year", y).order("quarter").order("paid_on"),
    loadClienteleFees(db, stylistId, from, to, tz),
  ]);
  const booked = (bookings.data || []).map((b) => ({ ...b, deposit_paid_at: day(b.deposit_paid_at) }));
  const ownExpenses = expenses.error ? [] : expenses.data || [];
  const tripRows = trips.error ? [] : trips.data || [];
  const taxRows = taxes.error ? [] : taxes.data || [];
  const summary = taxYearSummary({
    year: y,
    bookings: booked,
    payments: pays.data || [],
    expenses: [...ownExpenses, ...feeRows],
    trips: tripRows,
    taxPayments: taxRows,
    now,
    percent: set.percent,
  });
  const visits = booked
    .filter((b) => b.status === "confirmed" && b.outcome !== "no_show" && b.outcome !== "replaced" && `${b.booking_date}T${String(b.start_time).slice(0, 5)}` <= now)
    .sort((a, b) => (a.booking_date + a.start_time).localeCompare(b.booking_date + b.start_time));
  return {
    settings: set,
    year: y,
    today,
    now,
    summary,
    visits,
    payments: pays.data || [],
    expenses: ownExpenses,
    feeRows,
    trips: tripRows,
    taxPayments: taxRows,
    error: bookings.error || pays.error || null,
    tablesReady: !expenses.error && !trips.error && !taxes.error,
  };
}

function shift(t, n) {
  const d = new Date(`${t}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
