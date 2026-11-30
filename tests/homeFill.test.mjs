// Home "Fill your book" calculations (lib/homeFill.js). Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { dayStartIso, weekFill, monthCurve, pickMoves } from "../lib/homeFill.js";

test("dayStartIso: midnight on the pro's own clock, across clock changes", () => {
  assert.equal(dayStartIso("2026-11-01", "America/Chicago"), "2026-11-01T05:00:00.000Z"); // the day clocks go back
  assert.equal(dayStartIso("2026-12-01", "America/Chicago"), "2026-12-01T06:00:00.000Z");
  assert.equal(dayStartIso("2026-07-01", "Europe/London"), "2026-06-30T23:00:00.000Z");
  assert.equal(dayStartIso("2026-03-01", "UTC"), "2026-03-01T00:00:00.000Z");
  assert.equal(dayStartIso("2026-01-01", "Pacific/Auckland"), "2025-12-31T11:00:00.000Z");
});

test("dayStartIso: ordinary days in ordinary zones", () => {
  assert.equal(dayStartIso("2026-01-15", "America/New_York"), "2026-01-15T05:00:00.000Z");
  assert.equal(dayStartIso("2026-07-01", "America/New_York"), "2026-07-01T04:00:00.000Z");
  assert.equal(dayStartIso("2026-03-08", "America/New_York"), "2026-03-08T05:00:00.000Z"); // clocks go forward at 2 AM
  assert.equal(dayStartIso("2026-03-09", "America/New_York"), "2026-03-09T04:00:00.000Z");
  assert.equal(dayStartIso("2026-12-01", "America/Los_Angeles"), "2026-12-01T08:00:00.000Z");
  assert.equal(dayStartIso("2026-06-01", "America/Los_Angeles"), "2026-06-01T07:00:00.000Z");
  assert.equal(dayStartIso("2026-01-01", "Europe/London"), "2026-01-01T00:00:00.000Z");
  assert.equal(dayStartIso("2026-07-01", "Pacific/Auckland"), "2026-06-30T12:00:00.000Z");
  assert.equal(dayStartIso("2026-05-01", "Asia/Kathmandu"), "2026-04-30T18:15:00.000Z"); // UTC+5:45
  assert.equal(dayStartIso("2026-12-31", "UTC"), "2026-12-31T00:00:00.000Z");
});

test("dayStartIso: where midnight doesn't exist, the day starts at 1 AM", () => {
  // Clocks go forward at midnight: 23:59:59 is followed by 01:00:00.
  assert.equal(dayStartIso("2012-04-01", "America/Havana"), "2012-04-01T05:00:00.000Z");
  assert.equal(dayStartIso("2018-11-04", "America/Sao_Paulo"), "2018-11-04T03:00:00.000Z");
  assert.equal(dayStartIso("2019-09-08", "America/Santiago"), "2019-09-08T04:00:00.000Z");
  assert.equal(dayStartIso("2019-10-06", "America/Asuncion"), "2019-10-06T04:00:00.000Z");
  // The days either side are ordinary midnights.
  assert.equal(dayStartIso("2012-03-31", "America/Havana"), "2012-03-31T05:00:00.000Z");
  assert.equal(dayStartIso("2012-04-02", "America/Havana"), "2012-04-02T04:00:00.000Z");
});

test("dayStartIso: the answer is on that date, and the second before it is not", () => {
  const zones = ["America/Havana", "America/Sao_Paulo", "America/Santiago", "America/Asuncion", "America/New_York", "America/Los_Angeles", "Europe/London", "Pacific/Auckland", "Asia/Kathmandu", "UTC"];
  const dateIn = (ms, timeZone) => new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date(ms));
  for (const timeZone of zones) {
    for (const year of [2012, 2018, 2019, 2026]) {
      for (let day = 0; day < 366; day++) {
        const date = new Date(Date.UTC(year, 0, 1 + day)).toISOString().slice(0, 10);
        const at = Date.parse(dayStartIso(date, timeZone));
        assert.equal(dateIn(at, timeZone), date, `${timeZone} ${date}`);
        assert.notEqual(dateIn(at - 1000, timeZone), date, `${timeZone} ${date}, a second earlier`);
      }
    }
  }
});

const week = { start: "2026-11-23", end: "2026-11-29" }; // Mon..Sun
const op = (date, from, to) => ({ opening_date: date, start_time: `${from}:00`, end_time: `${to}:00` });
const bk = (date, from, to, status = "confirmed") => ({ booking_date: date, start_time: `${from}:00`, end_time: `${to}:00`, status });

test("weekFill: basic fill", () => {
  const w = weekFill({
    week,
    today: "2026-11-26",
    nowTime: "12:00",
    openings: [op("2026-11-23", "09:00", "17:00"), op("2026-11-26", "09:00", "13:00")],
    bookings: [bk("2026-11-23", "10:00", "11:00"), bk("2026-11-23", "13:00", "15:00"), bk("2026-11-26", "09:00", "10:00")],
  });
  assert.equal(w.pct, 33); // 60 + 120 + 60 = 240 of 480 + 240 = 720
  assert.equal(w.bookedCount, 3);
  assert.equal(w.days.length, 7);
  assert.equal(w.days[0].label, "Mon");
  assert.equal(w.days[0].pct, 38);
  assert.equal(w.days[3].isToday, true);
  assert.equal(w.days[0].past, true);
  assert.equal(w.days[5].hasOpenings, false);
});

test("weekFill: openings but no bookings", () => {
  const w = weekFill({ week, today: "2026-11-23", nowTime: "08:00", openings: [op("2026-11-23", "09:00", "17:00")], bookings: [] });
  assert.equal(w.pct, 0);
  assert.equal(w.days[0].hasOpenings, true);
  assert.ok(w.openMinLeft > 0);
});

test("weekFill: booking with no opening that day", () => {
  const w = weekFill({
    week,
    today: "2026-11-23",
    nowTime: "08:00",
    openings: [op("2026-11-23", "09:00", "10:00")],
    bookings: [bk("2026-11-25", "10:00", "11:00")],
  });
  assert.equal(w.days[2].pct, 100);
  assert.ok(w.pct <= 100);
});

test("weekFill: pending_payment ignored", () => {
  const w = weekFill({
    week,
    today: "2026-11-23",
    nowTime: "08:00",
    openings: [op("2026-11-24", "09:00", "17:00")],
    bookings: [bk("2026-11-24", "10:00", "11:00", "pending_payment")],
  });
  assert.equal(w.bookedMin, 0);
  assert.equal(w.bookedCount, 0);
});

test("weekFill: open time left counts only what's still to come", () => {
  // Today Mon at 12:00: the 09:00–17:00 opening has 300 min left, minus the
  // 13:00–14:00 booking = 240; Tue 09:00–10:00 adds 60.
  const w = weekFill({
    week,
    today: "2026-11-23",
    nowTime: "12:00",
    openings: [op("2026-11-23", "09:00", "17:00"), op("2026-11-24", "09:00", "10:00")],
    bookings: [bk("2026-11-23", "13:00", "14:00")],
  });
  assert.equal(w.openMinLeft, 300);
});

const days = (n, values = {}) => Array.from({ length: n }, (_, i) => ({ day: i + 1, cents: values[i + 1] || 0 }));

test("monthCurve: ahead", () => {
  const m = monthCurve({ thisDays: days(30, { 1: 1000, 2: 2000 }), lastDays: days(30, { 1: 1000, 2: 1000, 30: 5000 }), todayDay: 3 });
  assert.equal(m.total, 3000);
  assert.equal(m.points.length, 3);
  assert.equal(m.points.at(-1).cum, 3000);
  assert.equal(m.lastSameDays, 2000);
  assert.equal(m.lastTotal, 7000);
  assert.equal(m.changePct, 50);
  assert.equal(m.ahead, true);
  assert.equal(m.passedLastMonth, false);
});

test("monthCurve: last month empty", () => {
  const m = monthCurve({ thisDays: days(30, { 1: 1000 }), lastDays: days(31), todayDay: 5 });
  assert.equal(m.changePct, null);
  assert.equal(m.total, 1000);
});

test("monthCurve: both empty", () => {
  const m = monthCurve({ thisDays: days(30), lastDays: days(31), todayDay: 10 });
  assert.equal(m.total, 0);
  assert.ok(m.points.every((p) => p.cum === 0));
});

test("monthCurve: clamps to a shorter last month", () => {
  const m = monthCurve({ thisDays: days(31, { 30: 100 }), lastDays: days(28, { 28: 900 }), todayDay: 30 });
  assert.equal(m.lastSameDays, m.lastTotal);
  assert.equal(m.lastTotal, 900);
});

const owedRow = { bookingId: "b1", clientName: "Jordan", serviceName: "Braids", owedCents: 15000, hasEmail: true };
const od = (n, extra = {}) => ({ clientId: `c${n}`, bookingId: `b${n}`, serviceId: `s${n}`, name: `Client ${n}`, usualWeeks: 4, sinceWeeks: 7, hasEmail: true, invitedRecently: false, ...extra });
const base = { owed: [], overdue: [], nextWeekOpenMin: 2400, thisWeekOfferedMin: 2400, thisWeekOpenMinLeft: 300, hasServices: true, hasOpeningsAhead: true };

test("pickMoves: priority and cap", () => {
  const moves = pickMoves({ ...base, owed: [owedRow], overdue: [od(1), od(2)], nextWeekOpenMin: 0 });
  assert.deepEqual(moves.map((m) => m.kind), ["owed", "overdue", "thin"]);
  assert.equal(moves[1].more, 1);
  assert.equal(moves[0].canEmail, true);
});

test("pickMoves: owed without email, overdue without email or recently invited skipped", () => {
  const moves = pickMoves({ ...base, owed: [{ ...owedRow, hasEmail: false }], overdue: [od(1, { hasEmail: false }), od(2, { invitedRecently: true })] });
  assert.equal(moves[0].kind, "owed");
  assert.equal(moves[0].canEmail, false);
  assert.equal(moves.some((m) => m.kind === "overdue"), false);
});

test("pickMoves: largest balance owed first", () => {
  const moves = pickMoves({ ...base, owed: [owedRow, { ...owedRow, bookingId: "b9", owedCents: 40000 }] });
  assert.equal(moves[0].bookingId, "b9");
});

test("pickMoves: setup", () => {
  const moves = pickMoves({ ...base, owed: [owedRow], overdue: [od(1)], hasServices: false });
  assert.equal(moves[0].kind, "setup-services");
  assert.equal(moves.some((m) => m.kind === "owed" || m.kind === "overdue"), false);
});

test("pickMoves: share fallback", () => {
  const moves = pickMoves(base);
  assert.deepEqual(moves.map((m) => m.kind), ["share"]);
  assert.equal(moves[0].thisWeekOpenMinLeft, 300);
});

// ---- Final review fixes ----

test("pickMoves: a balance reminded in the last 3 days can't be re-sent (Open Money instead)", () => {
  const moves = pickMoves({ ...base, owed: [{ ...owedRow, remindedRecently: true }] });
  assert.equal(moves[0].kind, "owed");
  assert.equal(moves[0].canEmail, false);
});

test("pickMoves: an overdue client without a client card is skipped", () => {
  const moves = pickMoves({ ...base, overdue: [od(1, { clientId: null })] });
  assert.equal(moves.some((m) => m.kind === "overdue"), false);
});

test("pickMoves: no openings this week puts Add opening first", () => {
  const moves = pickMoves({ ...base, owed: [owedRow], overdue: [od(1)], thisWeekOfferedMin: 0 });
  assert.equal(moves[0].kind, "thin");
  assert.equal(moves[0].when, "this");
});

test("pickMoves: next week thin is measured in open hours, not opening blocks", () => {
  // Two full 9–5 days next week (960 min) is not thin; 3 hours is.
  assert.equal(pickMoves({ ...base, nextWeekOpenMin: 960 }).some((m) => m.kind === "thin"), false);
  const thin = pickMoves({ ...base, nextWeekOpenMin: 180 });
  assert.equal(thin.find((m) => m.kind === "thin").nextWeekOpenMin, 180);
  assert.equal(thin.find((m) => m.kind === "thin").when, "next");
});

test("weekFill: each day lists its confirmed visits, earliest first", () => {
  const w = weekFill({
    week,
    today: "2026-11-23",
    nowTime: "08:00",
    openings: [op("2026-11-24", "09:00", "17:00")],
    bookings: [
      { ...bk("2026-11-24", "13:00", "14:00"), client_name: "Ana Ruiz", service_name: "Trim" },
      { ...bk("2026-11-24", "10:00:00", "11:00:00"), client_name: "Maya Jones" },
      { ...bk("2026-11-24", "15:00", "16:00"), status: "pending_payment", client_name: "Held" },
    ],
  });
  assert.deepEqual(w.days[1].visits, [
    { time: "10:00", name: "Maya Jones" },
    { time: "13:00", name: "Ana Ruiz" },
  ]);
  assert.deepEqual(w.days[0].visits, []);
});
