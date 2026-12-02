// Money → Refunds (lib/refunds.js): only offer refunds the refund action would accept. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { LOW_BALANCE_REFUND_ERROR, STRIPE_DASHBOARD_PATH, canRefundDeposit, isRefunded, splitRefunds, visitState } from "../lib/refunds.js";

test("the low-balance refund message says why and what to do, without promising a wait", () => {
  const msg = LOW_BALANCE_REFUND_ERROR;
  assert.match(msg, /Stripe balance/);
  assert.match(msg, /paid out to your bank/);
  assert.match(msg, /new deposits come in/);
  assert.match(msg, /new deposits have come in/);
  assert.doesNotMatch(msg, /add funds/);
  assert.match(msg, /still marked as kept/);
  assert.doesNotMatch(msg, /2 days|hasn't released/);
  assert.ok(msg.split(/(?<=\.)\s+/).length <= 3, "two or three short sentences");
  assert.equal(STRIPE_DASHBOARD_PATH, "/dashboard/stripe/dashboard");
});

const row = (x = {}) => ({
  id: "b1",
  client_name: "Taura",
  service_name: "Silk press",
  booking_date: "2026-12-03",
  start_time: "10:00:00",
  status: "confirmed",
  deposit_cents: 2000,
  deposit_status: "paid",
  deposit_paid_at: "2026-11-28T18:00:00Z",
  stripe_payment_intent_id: "pi_123",
  ...x,
});

test("a paid deposit with a Stripe payment can be refunded", () => {
  assert.equal(canRefundDeposit(row()), true);
  assert.equal(canRefundDeposit(row({ status: "cancelled" })), true);
  assert.equal(canRefundDeposit(row({ booking_date: "2026-10-01" })), true);
});

test("anything the refund action would refuse is never offered", () => {
  assert.equal(canRefundDeposit(row({ deposit_status: "refunded" })), false);
  assert.equal(canRefundDeposit(row({ deposit_status: "refund_pending" })), false);
  assert.equal(canRefundDeposit(row({ deposit_status: "unpaid" })), false);
  assert.equal(canRefundDeposit(row({ deposit_status: "none", deposit_cents: 0 })), false);
  assert.equal(canRefundDeposit(row({ deposit_cents: 0 })), false);
  assert.equal(canRefundDeposit(row({ stripe_payment_intent_id: null })), false);
  assert.equal(canRefundDeposit(null), false);
});

test("refunded and in-progress refunds are listed as refunded", () => {
  assert.equal(isRefunded(row({ deposit_status: "refunded" })), true);
  assert.equal(isRefunded(row({ deposit_status: "refund_pending" })), true);
  assert.equal(isRefunded(row()), false);
});

test("splits rows and puts the most recently paid first", () => {
  const { refundable, refunded } = splitRefunds([
    row({ id: "old", deposit_paid_at: "2026-10-01T10:00:00Z" }),
    row({ id: "new", deposit_paid_at: "2026-11-30T10:00:00Z" }),
    row({ id: "gone", deposit_status: "refunded" }),
    row({ id: "nopi", stripe_payment_intent_id: null }),
  ]);
  assert.deepEqual(refundable.map((b) => b.id), ["new", "old"]);
  assert.deepEqual(refunded.map((b) => b.id), ["gone"]);
  assert.deepEqual(splitRefunds(null), { refundable: [], refunded: [] });
});

test("says where the visit stands", () => {
  const today = "2026-12-01";
  assert.equal(visitState(row({ status: "cancelled" }), today), "Cancelled");
  assert.equal(visitState(row({ booking_date: today }), today), "Today");
  assert.equal(visitState(row(), today), "Upcoming");
  assert.equal(visitState(row({ booking_date: "2026-11-01" }), today), "Past visit");
});
