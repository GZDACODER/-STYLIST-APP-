// Money → Refunds: which deposits a pro can refund, and which already went
// back. Pure helpers (no database), so they can be unit tested.
//
// The rules match the one refund path, refundBookingDeposit in
// app/(studio)/dashboard/bookings/actions.js and refundDeposit in
// lib/stripe.js: the deposit must be 'paid' (not 'refund_pending' or
// 'refunded'), and it must have a Stripe payment to refund. Anything else
// would be refused, so it's never offered.

// The columns these helpers read (bookings, 0006_deposits.sql).
export const REFUND_COLS =
  "id, client_name, service_name, booking_date, start_time, status, deposit_cents, deposit_status, deposit_paid_at, stripe_payment_intent_id";

export const REFUND_STATUSES = ["paid", "refund_pending", "refunded"];

// What the pro sees when Stripe refuses a refund because their Stripe
// balance is too low (refundDeposit in lib/stripe.js). Usually the deposit
// was paid days ago and has already gone out to their bank, so waiting a
// couple of days doesn't help by itself.
export const LOW_BALANCE_REFUND_ERROR =
  "Your Stripe balance doesn't have enough to send this back right now, usually because recent money has already been paid out to your bank. Try again after new deposits come in, or add funds to your balance in your Stripe dashboard. The deposit is still marked as kept.";

// Signs the pro in to their own Stripe dashboard (app/(studio)/dashboard/stripe/dashboard/route.js).
export const STRIPE_DASHBOARD_PATH = "/dashboard/stripe/dashboard";

export function canRefundDeposit(b) {
  return Boolean(b) && b.deposit_status === "paid" && b.deposit_cents > 0 && Boolean(b.stripe_payment_intent_id);
}

export function isRefunded(b) {
  return Boolean(b) && b.deposit_cents > 0 && (b.deposit_status === "refunded" || b.deposit_status === "refund_pending");
}

// Most recent first: when the deposit was paid, then the visit date.
function newestFirst(a, b) {
  const pa = a.deposit_paid_at || "";
  const pb = b.deposit_paid_at || "";
  if (pa !== pb) return pb.localeCompare(pa);
  return `${b.booking_date}T${b.start_time || ""}`.localeCompare(`${a.booking_date}T${a.start_time || ""}`);
}

// rows: bookings with REFUND_COLS. Returns { refundable, refunded }.
export function splitRefunds(rows) {
  const list = rows || [];
  return {
    refundable: list.filter(canRefundDeposit).sort(newestFirst),
    refunded: list.filter(isRefunded).sort(newestFirst),
  };
}

// Where the visit stands, in a word or two: "Cancelled", "Upcoming", "Past visit".
export function visitState(b, today) {
  if (b.status === "cancelled") return "Cancelled";
  if (b.booking_date >= today) return b.booking_date === today ? "Today" : "Upcoming";
  return "Past visit";
}
