// Money and taxes for pros (roadmap phase 3): quarterly periods and due
// dates, the reminder's timing, set-aside and mileage sums, the year's
// totals without counting anything twice, Clientele's fees as expenses,
// the year-end spreadsheet and ZIP, the reminder email, and the SQL's
// safety rules (supabase/migrations/0089_money_taxes.sql). Nothing is
// sent. Run: npm test
import "./support/registerEmailLoader.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const tx = await import("../lib/taxes.js");
const { makeZip, crc32 } = await import("../lib/zip.js");
const { csvCell, csvText, parseCsv } = await import("../lib/csv.js");
const { GUIDES } = await import("../lib/guides.js");
const { exampleMoney } = await import("../lib/examples.js");
const { DEMO_ACCOUNTS } = await import("../lib/demo.js");
const { renderEmailSamples } = await import("./support/emailSamples.mjs");
const samples = await renderEmailSamples();
const sql = readFileSync(new URL("../supabase/migrations/0089_money_taxes.sql", import.meta.url), "utf8");
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("quarters: the standard periods and due dates", () => {
  const q = tx.taxQuarters(2026);
  assert.deepEqual(
    q.map((x) => [x.from, x.to, x.due]),
    [
      ["2026-01-01", "2026-03-31", "2026-04-15"],
      ["2026-04-01", "2026-05-31", "2026-06-15"],
      ["2026-06-01", "2026-08-31", "2026-09-15"],
      ["2026-09-01", "2026-12-31", "2027-01-15"],
    ]
  );
  assert.equal(q[1].label, "Apr to May");
  assert.equal(tx.taxQuarters(2028)[0].to, "2028-03-31");
  assert.deepEqual(tx.quarterOf("2026-05-31"), { taxYear: 2026, quarter: 2 });
  assert.deepEqual(tx.quarterOf("2026-06-01"), { taxYear: 2026, quarter: 3 });
  assert.deepEqual(tx.quarterOf("2026-12-31"), { taxYear: 2026, quarter: 4 });
  const jan = tx.quarterForDue("2027-01-15");
  assert.equal(jan.taxYear, 2026);
  assert.equal(jan.quarter, 4);
  assert.equal(tx.quarterForDue("2027-02-15"), null);
  assert.equal(tx.nextDue("2026-12-16").due, "2027-01-15");
  assert.equal(tx.nextDue("2026-01-10").due, "2026-01-15");
  assert.equal(tx.nextDue("2026-01-10").taxYear, 2025);
  assert.equal(tx.nextDue("2026-04-15").due, "2026-04-15");
});

test("reminder timing: 1 to 7 days before, from 9 AM, matching the SQL", () => {
  assert.equal(tx.reminderDueOn("2026-04-08", "09:00").due, "2026-04-15");
  assert.equal(tx.reminderDueOn("2026-04-14", "18:30").due, "2026-04-15");
  assert.equal(tx.reminderDueOn("2026-04-07", "10:00"), null, "8 days before: not yet");
  assert.equal(tx.reminderDueOn("2026-04-15", "10:00"), null, "the day itself: too late");
  assert.equal(tx.reminderDueOn("2026-04-08", "08:59"), null, "before 9 AM");
  const jan = tx.reminderDueOn("2027-01-08", "09:30");
  assert.equal(jan.due, "2027-01-15");
  assert.equal(jan.taxYear, 2026, "January's reminder is for last year's last quarter");
  assert.equal(tx.reminderDueOn("2026-12-31", "12:00"), null);
  assert.equal(tx.reminderDueOn("2026-06-08", "12:00").due, "2026-06-15");
  assert.equal(tx.reminderDueOn("2026-09-10", "12:00").due, "2026-09-15");
  // The SQL claims with the same window and the same five candidate dates.
  assert.match(sql, /l\.today between x\.due - 7 and x\.due - 1/);
  assert.match(sql, /l\.t >= time '09:00'/);
  for (const d of ["1, 15", "4, 15", "6, 15", "9, 15"]) assert.ok(sql.includes(`::int, ${d})`), d);
  assert.match(sql, /::int \+ 1, 1, 15\)/);
});

test("set-aside and mileage sums", () => {
  assert.equal(tx.setAsideCents(400000, 25), 100000);
  assert.equal(tx.setAsideCents(-5000, 25), 0, "a loss sets nothing aside");
  assert.equal(tx.setAsideCents(100000, 90), 60000, "never more than 60%");
  assert.equal(tx.setAsideCents(100000, 0), 0);
  assert.equal(tx.mileageCents(12.4, 0.7), 868);
  assert.equal(tx.mileageCents(10, 0.655), 655);
  assert.equal(tx.mileageCents(0, 0.7), 0);
  // Whole-number math: 0.2 x 0.725 = 14.5 cents, rounds up to 15 (floating
  // point would give 14.499... and 14).
  assert.equal(0.2 * 0.725 * 100 < 14.5, true, "the floating-point trap is real");
  assert.equal(tx.mileageCents(0.2, 0.725), 15);
  assert.equal(tx.mileageCents(1.5, 0.655), 98);
  assert.equal(tx.mileageCents(100, 0.725), 7250);
  assert.equal(tx.parseMiles("12.45"), 12.5);
  assert.equal(tx.parseMiles("1,200"), 1200);
  assert.equal(tx.parseMiles("8 miles"), 8);
  assert.equal(tx.parseMiles("0"), null);
  assert.equal(tx.parseMiles("2001"), null);
  assert.equal(tx.parseMiles("abc"), null);
  assert.equal(tx.parseRate("0.70"), 0.7);
  assert.equal(tx.parseRate("$0.655"), 0.655);
  assert.equal(tx.parseRate("70c"), 0.7);
  assert.equal(tx.parseRate("6"), null);
  assert.equal(tx.parseRate(""), null);
  assert.equal(tx.parsePercent("25%"), 25);
  assert.equal(tx.parsePercent("61"), null);
  assert.equal(tx.parsePercent("-1"), null);
  assert.equal(tx.formatRate(0.7), "$0.70");
  assert.equal(tx.formatRate(0.655), "$0.655");
  assert.equal(tx.DEFAULT_MILEAGE_RATE, 0.7);
  assert.equal(tx.DEFAULT_SET_ASIDE_PERCENT, 25);
});

const visit = (id, date, price, extra = {}) => ({
  id,
  booking_date: date,
  start_time: "10:00:00",
  status: "confirmed",
  outcome: "completed_paid",
  price_cents: price,
  deposit_cents: 0,
  deposit_status: "none",
  deposit_paid_at: null,
  service_name: "Silk press",
  ...extra,
});

test("the year: services, tips and other income are each counted once", () => {
  const s = tx.taxYearSummary({
    year: 2026,
    now: "2026-12-16T12:00",
    percent: 25,
    bookings: [
      // $100 visit with a $20 deposit paid online: the deposit is part of the $100.
      visit("a", "2026-02-10", 10000, { deposit_cents: 2000, deposit_status: "paid", deposit_paid_at: "2026-02-01" }),
      // Owed a balance, paid later: still $80 of services, once.
      visit("b", "2026-05-10", 8000, { outcome: "completed_owed", owed_cents: 3000 }),
      visit("noshow", "2026-05-11", 9000, { outcome: "no_show" }),
      visit("cancelled", "2026-05-12", 9000, { status: "cancelled" }),
      visit("future", "2026-12-30", 9000, { outcome: null }),
      visit("lastyear", "2025-12-30", 9000),
    ],
    payments: [
      { kind: "tip", method: "cash", amount_cents: 1500, paid_on: "2026-02-10", booking_id: "a" }, // from Wrap up
      { kind: "tip", method: "venmo", amount_cents: 500, paid_on: "2026-07-01" }, // Record a payment
      { kind: "balance", method: "cash", amount_cents: 3000, paid_on: "2026-06-01", booking_id: "b" },
      { kind: "product", method: "card", amount_cents: 2000, paid_on: "2026-07-02" },
      { kind: "other", method: "link", amount_cents: 1000, paid_on: "2026-09-03" },
    ],
    expenses: [
      { spent_on: "2026-02-05", category: "supplies", amount_cents: 4000 },
      { spent_on: "2026-02-28", category: "card_fees", amount_cents: 90, auto: true },
      { spent_on: "2026-07-01", category: "software", amount_cents: 2500, auto: true },
      { spent_on: "2025-12-01", category: "rent", amount_cents: 99999 },
    ],
    trips: [
      { trip_on: "2026-07-04", miles: 10, rate_per_mile: 0.7 },
      { trip_on: "2026-07-05", miles: 2.5, rate_per_mile: 0.655 },
    ],
    taxPayments: [
      { tax_year: 2026, quarter: 1, amount_cents: 500, paid_on: "2026-04-10" },
      { tax_year: 2026, quarter: 1, amount_cents: 200, paid_on: "2026-04-11", paid_to: "state" },
      { tax_year: 2025, quarter: 4, amount_cents: 99999, paid_on: "2026-01-10" },
    ],
  });
  const t = s.totals;
  assert.equal(t.visits, 2);
  assert.equal(t.servicesCents, 18000, "price of visits that went ahead; deposits and balances not added again");
  assert.equal(t.tipsCents, 2000, "tips from Wrap up and Record a payment");
  assert.equal(t.otherIncomeCents, 3000, "product sales and other income; a balance paid is not income");
  assert.equal(t.incomeCents, 23000);
  assert.equal(t.expensesCents, 6590);
  assert.equal(s.clienteleFeesCents, 2590);
  assert.equal(s.byCategory.supplies, 4000);
  assert.equal(s.byCategory.software, 2500);
  assert.equal(s.byCategory.rent, 0, "last year's rent isn't this year's");
  assert.equal(t.mileageCents, 700 + 164);
  assert.equal(t.miles, 12.5);
  assert.equal(t.profitCents, 23000 - 6590 - 864);
  assert.equal(t.setAsideCents, Math.round(t.profitCents * 0.25));
  assert.equal(t.profitCents, s.months.reduce((a, m) => a + m.profitCents, 0), "months add up to the year");

  const feb = s.months[1];
  assert.equal(feb.servicesCents, 10000);
  assert.equal(feb.tipsCents, 1500);
  assert.equal(feb.expensesCents, 4090);
  assert.equal(feb.profitCents, 10000 + 1500 - 4090);

  // Quarters: Q1 Jan-Mar, Q2 Apr-May, Q3 Jun-Aug (June's balance is not income).
  const [q1, q2, q3, q4] = s.quarters;
  assert.equal(q1.profitCents, 7410);
  assert.equal(q1.setAsideCents, 1853);
  assert.equal(q1.paidCents, 700, "federal and state for the same quarter add up");
  assert.equal(q2.profitCents, 8000);
  assert.equal(q3.profitCents, 500 + 2000 - 2500 - 864);
  assert.equal(q3.setAsideCents, 0, "a loss sets nothing aside");
  assert.equal(q4.profitCents, 1000);
  assert.equal(t.paidCents, 700, "last year's January payment counts for last year");
  assert.equal(s.quarters.reduce((a, q) => a + q.profitCents, 0), t.profitCents, "quarters cover the whole year");
});

test("deposits kept on no-shows and late cancels are other income, once", () => {
  const s = tx.taxYearSummary({
    year: 2026,
    now: "2026-12-16T12:00",
    bookings: [
      visit("went", "2026-03-01", 10000, { deposit_cents: 2000, deposit_status: "paid" }),
      visit("noshow", "2026-03-02", 9000, { outcome: "no_show", deposit_cents: 2500, deposit_status: "paid" }),
      visit("replaced", "2026-03-03", 9000, { outcome: "replaced", deposit_cents: 1000, deposit_status: "paid" }),
      visit("latecancel", "2026-04-04", 9000, { status: "cancelled", outcome: null, deposit_cents: 3000, deposit_status: "paid" }),
      visit("refunded", "2026-04-05", 9000, { status: "cancelled", outcome: null, deposit_cents: 3000, deposit_status: "refunded" }),
      visit("noshow-nodeposit", "2026-04-06", 9000, { outcome: "no_show" }),
      visit("future-cancel", "2026-12-20", 9000, { status: "cancelled", outcome: null, deposit_cents: 4000, deposit_status: "paid" }),
    ],
  });
  const t = s.totals;
  assert.equal(t.servicesCents, 10000, "only the visit that went ahead; its deposit is part of the price");
  assert.equal(t.keptDepositsCents, 2500 + 1000 + 3000);
  assert.equal(t.otherIncomeCents, 6500);
  assert.equal(t.incomeCents, 16500);
  assert.equal(s.months[2].otherIncomeCents, 3500);
  assert.equal(s.months[3].otherIncomeCents, 3000);
  assert.deepEqual(s.keptDeposits.map((k) => [k.booking_date, k.why]), [["2026-03-02", "no-show"], ["2026-03-03", "no-show"], ["2026-04-04", "late cancel"]]);
  const rows = parseCsv(tx.yearEndCsv({ s }));
  assert.equal(rows.find((r) => r[1] === "Kept deposits")[5], "65.00");
  assert.equal(rows.find((r) => r[2] === "Kept deposit" && r[0] === "2026-04-04")[5], "30.00");
  // The Money page's own earnings() is unchanged: kept deposits aren't in it.
  assert.equal(s.months[2].servicesCents + s.months[2].tipsCents, 10000);
});

test("the reminder is skipped only when an IRS payment is logged", () => {
  assert.equal(tx.federalPaid({ payments: [] }), false);
  assert.equal(tx.federalPaid({ payments: [{ paid_to: "state", amount_cents: 100 }] }), false, "a state payment alone");
  assert.equal(tx.federalPaid({ payments: [{ paid_to: "state" }, { paid_to: "federal" }] }), true);
  assert.equal(tx.federalPaid(null), false);
  assert.match(read("lib/taxReminders.js"), /if \(federalPaid\(found\)\)/);
});

test("Clientele's fees become read-only expenses, one per kind per month", () => {
  const rows = tx.clienteleFeeRows({
    charges: [
      { day: "2026-11-03", amount_cents: 2500 },
      { day: "2026-12-03", amount_cents: 2500 },
    ],
    deposits: [
      { day: "2026-12-01", deposit_cents: 2000 }, // 90 cents
      { day: "2026-12-09", deposit_cents: 5000 }, // $1.80
    ],
    links: [{ day: "2026-12-04", amount_cents: 10000 }], // $3.30
    gifts: [{ day: "2026-11-20", amount_cents: 5000 }], // $1.80
  });
  const byId = Object.fromEntries(rows.map((r) => [r.id, r]));
  assert.equal(rows.length, 4);
  assert.equal(byId["clientele-plan-2026-12"].amount_cents, 2500);
  assert.equal(byId["clientele-plan-2026-12"].category, "software");
  assert.equal(byId["clientele-fees-2026-12"].amount_cents, 90 + 180 + 330);
  assert.equal(byId["clientele-fees-2026-12"].category, "card_fees");
  assert.equal(byId["clientele-fees-2026-12"].spent_on, "2026-12-09", "dated on that month's latest payment");
  assert.equal(byId["clientele-fees-2026-11"].amount_cents, 180);
  assert.ok(rows.every((r) => r.auto && r.paid_to === "Clientele" && r.method === "clientele"));
  assert.ok(rows[0].spent_on >= rows.at(-1).spent_on, "newest first");
  assert.deepEqual(tx.clienteleFeeRows({}), []);
});

test("the year-end spreadsheet: totals, every line, receipts, safe cells", () => {
  const s = tx.taxYearSummary({
    year: 2026,
    now: "2026-12-16T12:00",
    bookings: [visit("a", "2026-03-01", 10000)],
    payments: [
      { kind: "tip", method: "cash", amount_cents: 1500, paid_on: "2026-03-01" },
      { kind: "balance", method: "cash", amount_cents: 3000, paid_on: "2026-03-05" },
    ],
    expenses: [{ spent_on: "2026-03-02", category: "supplies", amount_cents: 4000 }],
    trips: [{ trip_on: "2026-03-03", miles: 10, rate_per_mile: 0.7 }],
    taxPayments: [{ tax_year: 2026, quarter: 1, paid_to: "federal", amount_cents: 1000, paid_on: "2026-04-14", confirmation: "ABC123" }],
  });
  const csv = tx.yearEndCsv({
    s,
    businessName: "Maya Cuts",
    visits: [{ booking_date: "2026-03-01", service_name: "Silk press", price_cents: 10000 }],
    payments: [
      { kind: "tip", method: "cash", methodLabel: "Cash", amount_cents: 1500, paid_on: "2026-03-01", note: "=HYPERLINK(\"x\")" },
      { kind: "balance", method: "cash", amount_cents: 3000, paid_on: "2026-03-05" },
    ],
    expenses: [
      { spent_on: "2026-03-02", paid_to: "Sally Beauty, Main St", category: "supplies", method: "card", amount_cents: 4000, receipt_path: "x/y.jpg", receiptUrl: "https://example.supabase.co/storage/v1/object/sign/receipts/x.jpg?token=t" },
      { spent_on: "2026-03-31", paid_to: "Clientele", category: "card_fees", method: "clientele", amount_cents: 90, auto: true, note: "fee" },
    ],
    trips: [{ trip_on: "2026-03-03", from_place: "Home", to_place: "Sally Beauty", reason: "Supply run", miles: 10, rate_per_mile: 0.7 }],
    taxPayments: [{ tax_year: 2026, quarter: 1, paid_to: "federal", amount_cents: 1000, paid_on: "2026-04-14", confirmation: "ABC123" }],
    linksUntil: "January 15, 2027",
  });
  assert.ok(csv.startsWith("﻿"), "Excel reads it as UTF-8");
  assert.ok(csv.includes("\r\n"));
  const rows = parseCsv(csv);
  const find = (pred) => rows.find(pred);
  assert.ok(find((r) => r[0] === "Totals"));
  assert.equal(find((r) => r[1] === "Services")[5], "100.00");
  assert.equal(find((r) => r[1] === "Tips")[5], "15.00");
  assert.equal(find((r) => r[1] === "Total income")[5], "115.00", "the balance paid isn't income");
  assert.equal(find((r) => r[1] === "Products and supplies")[5], "40.00");
  assert.equal(find((r) => r[0] === "Mileage" && r[1] === "Deduction")[5], "7.00");
  const header = rows.findIndex((r) => r[0] === "Date" && r[1] === "Type");
  assert.ok(header > 0);
  const lines = rows.slice(header + 1).filter((r) => /^\d{4}-/.test(r[0]));
  assert.deepEqual(lines.map((r) => r[0]), [...lines.map((r) => r[0])].sort(), "in date order");
  assert.ok(!lines.some((r) => r[3] === "" && r[5] === "30.00"), "no balance line");
  const expense = lines.find((r) => r[1] === "Expense");
  assert.equal(expense[3], "Sally Beauty, Main St", "commas stay inside one cell");
  assert.match(expense[6], /^https:\/\//);
  assert.ok(lines.find((r) => r[1] === "Clientele fee (added automatically)"));
  assert.equal(lines.find((r) => r[1] === "Mileage")[3], "Home to Sally Beauty, Supply run (10 miles at $0.70)");
  const tax = lines.find((r) => r[1] === "Estimated tax payment");
  assert.equal(tax[2], "2026 Q1");
  assert.equal(tax[3], "Confirmation ABC123");
  assert.ok(rows.some((r) => /Receipt links work until January 15, 2027/.test(r[0])));
  assert.ok(csv.includes(`"'=HYPERLINK(""x"")"`), "a formula is made harmless");
  assert.ok(!/[·→]/.test(csv));
  assert.equal(csvCell("-12.50"), "-12.50", "plain negative numbers stay numbers");
  assert.equal(csvCell("+1 call"), "'+1 call");
  assert.equal(csvText([["a", "b"]]), "﻿a,b\r\n");
});

test("the ZIP holds the PDF and the spreadsheet, readable by any unzip", () => {
  assert.equal(crc32(new TextEncoder().encode("hello")), 0x3610a686);
  const pdfBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 1, 2, 3]);
  const zip = makeZip([
    { name: "clientele-2026-taxes-summary.pdf", data: pdfBytes },
    { name: "clientele-2026-taxes-details.csv", data: "﻿Date,Amount\r\n" },
  ], new Date(2026, 11, 16, 10, 30));
  const v = new DataView(zip.buffer);
  assert.equal(v.getUint32(0, true), 0x04034b50, "starts with a file");
  const end = zip.length - 22;
  assert.equal(v.getUint32(end, true), 0x06054b50, "ends with the directory end");
  assert.equal(v.getUint16(end + 10, true), 2, "two files");
  const dirAt = v.getUint32(end + 16, true);
  assert.equal(v.getUint32(dirAt, true), 0x02014b50);
  // Walk the directory: names, sizes and CRCs match what went in.
  let at = dirAt;
  const names = [];
  for (let i = 0; i < 2; i++) {
    const len = v.getUint16(at + 28, true);
    const size = v.getUint32(at + 24, true);
    const crc = v.getUint32(at + 16, true);
    const local = v.getUint32(at + 42, true);
    const name = new TextDecoder().decode(zip.slice(at + 46, at + 46 + len));
    names.push(name);
    const dataAt = local + 30 + v.getUint16(local + 26, true);
    assert.equal(crc32(zip.slice(dataAt, dataAt + size)), crc, name);
    at += 46 + len;
  }
  assert.deepEqual(names, ["clientele-2026-taxes-summary.pdf", "clientele-2026-taxes-details.csv"]);
});

test("the reminder email: the due date, the quarter, the set-aside, not tax advice", () => {
  const s = samples.find((x) => x.name === "pro-tax-reminder");
  assert.ok(s, "made by the every-minute job's own code");
  assert.equal(s.to, "maya@example.com");
  assert.equal(s.subject, "Estimated taxes are due Jan 15");
  const seen = s.html.replace(/<head>[\s\S]*?<\/head>/i, "").replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");
  assert.match(seen, /due Jan 15, 2027/);
  assert.match(seen, /Sep to Dec 2026/);
  // $1,200 visit + $200 tip - $400 supplies = $1,000 profit; 25% = $250.
  assert.match(seen, /set aside \$250\.00 in Clientele \(25% of \$1,000\.00 profit/);
  assert.match(seen, /Not tax advice/);
  assert.match(s.text, /tab=taxes/);
});

test("SQL: private by default, reminders off, one send per due date", () => {
  for (const table of ["expenses", "mileage_trips", "tax_payments", "clientele_charges", "tax_reminder_runs"]) {
    assert.match(sql, new RegExp(`create table if not exists public\\.${table} \\(`), table);
    assert.match(sql, new RegExp(`alter table public\\.${table} enable row level security`), `${table}: RLS`);
    assert.match(sql, new RegExp(`revoke all on public\\.${table} from anon`), `${table}: nothing for signed-out visitors`);
  }
  for (const table of ["expenses", "mileage_trips", "tax_payments"]) {
    const policies = [...sql.matchAll(new RegExp(`create policy "[^"]+" on public\\.${table}[^;]+;`, "g"))].map((m) => m[0]);
    assert.ok(policies.length >= 3, table);
    for (const p of policies) assert.match(p, /\(select auth\.uid\(\)\) = stylist_id/, `${table}: own rows only`);
  }
  // Clientele's charges: the pro reads their own; only the server writes.
  assert.match(sql, /revoke all on public\.clientele_charges from anon, authenticated;\ngrant select on public\.clientele_charges to authenticated;/);
  assert.match(sql, /stripe_invoice_id text not null unique/);
  assert.match(sql, /revoke all on public\.tax_reminder_runs from anon, authenticated/);
  // Receipts: a private bucket, each pro's own folder.
  assert.match(sql, /\('receipts', 'receipts', false, 10485760, array\['image\/jpeg', 'image\/png', 'image\/webp', 'application\/pdf'\]\)/);
  assert.equal((sql.match(/bucket_id = 'receipts'\s+and \(storage\.foldername\(name\)\)\[1\] = \(select auth\.uid\(\)\)::text/g) || []).length, 3);
  assert.match(sql, /receipt_path ~ \('\^' \|\| stylist_id::text/);
  // Settings: reminders OFF, 25%, $0.70, limits.
  assert.match(sql, /tax_reminders_on boolean not null default false/);
  assert.match(sql, /tax_set_aside_percent smallint not null default 25/);
  assert.match(sql, /mileage_rate numeric\(5, 3\) not null default 0\.700/);
  assert.match(sql, /check \(tax_set_aside_percent between 0 and 60\)/);
  // Every security-definer function is locked down.
  const fns = [...sql.matchAll(/create or replace function public\.(\w+)\(([^)]*)\)[\s\S]*?\$\$;/g)];
  assert.deepEqual(fns.map((f) => f[1]).sort(), ["log_help_change", "set_visit_tip", "tax_reminder_claim", "tax_reminder_done", "tax_reminder_release"]);
  for (const [body, name] of fns) assert.match(body, /security definer\s+set search_path = ''/, name);
  for (const [body, name] of fns.filter((f) => f[1].startsWith("tax_reminder"))) {
    assert.match(body, /security definer\s+set search_path = ''/, name);
    assert.match(sql, new RegExp(`revoke execute on function public\\.${name}\\([^)]*\\) from public, anon, authenticated;`), name);
    assert.match(sql, new RegExp(`grant execute on function public\\.${name}\\([^)]*\\) to service_role;`), name);
  }
  // Claimed and marked in one step, retried at most 3 times.
  assert.match(sql, /on conflict \(stylist_id, due_date\) do update/);
  assert.match(sql, /where r\.sent_at is null and r\.tries < 3/);
  assert.match(sql, /where s\.tax_reminders_on/);
  // A visit's tip: the owner only, the visit locked, old tip out, new one in.
  const tip = fns.find((f) => f[1] === "set_visit_tip")[0];
  assert.match(tip, /where bk\.id = p_booking_id and bk\.stylist_id = v_uid\s+for update/);
  assert.match(tip, /delete from public\.payments where booking_id = b\.id and kind = 'tip' and stylist_id = v_uid/);
  assert.match(tip, /if v_amount > 0 then\s+insert into public\.payments/);
  assert.match(sql, /revoke execute on function public\.set_visit_tip\(uuid, integer, text\) from public, anon;\ngrant execute on function public\.set_visit_tip\(uuid, integer, text\) to authenticated;/);
  // The demo accounts can't upload receipts (every one in lib/demo.js).
  const upload = sql.slice(sql.indexOf('create policy "receipts: own folder upload"'));
  for (const a of Object.values(DEMO_ACCOUNTS)) assert.ok(upload.slice(0, 600).includes(`'${a.email}'`), a.email);
  assert.match(upload, /auth\.jwt\(\)\) ->> 'email'/);
  // Help mode: 0078's log_help_change, the same apart from the new names.
  const help78 = read("supabase/migrations/0078_help_mode.sql").match(/create or replace function public\.log_help_change\(\)[\s\S]*?\$\$;/)[0];
  const help89 = fns.find((f) => f[1] === "log_help_change")[0];
  const added = "    when 'expenses' then 'expense' when 'mileage_trips' then 'mileage trip' when 'tax_payments' then 'tax payment'\n";
  assert.ok(help89.includes(added));
  assert.equal(help89.replace(added, ""), help78, "nothing else changed");
  // Safe to run twice.
  assert.ok(!/create table public\./.test(sql) && !/create index (?!if not exists)/.test(sql));
  for (const m of sql.matchAll(/create policy "([^"]+)"/g)) assert.ok(sql.includes(`drop policy if exists "${m[1]}"`), m[1]);
});

test("each new tab has first-visit tips and example data", () => {
  for (const key of ["money_expenses", "money_mileage", "money_taxes"]) {
    assert.ok(GUIDES[key]?.steps.length >= 2, key);
  }
  assert.match(GUIDES.money_taxes.steps.map((s) => s.text).join(" "), /off until you turn it on/);
  const ex = exampleMoney("2026-12-16");
  assert.ok(ex.expenses.length >= 3 && ex.expenses.every((x) => x.example && x.id.startsWith("example-") && tx.CATEGORY_LABEL[x.category]));
  assert.ok(ex.trips.length >= 1 && ex.trips.every((t) => t.example && t.miles > 0));
  assert.equal(ex.taxPayments.length, 1);
  assert.equal(exampleMoney("2026-02-03").taxPayments.length, 0, "no example payment before the first due date");
  assert.ok(ex.expenses.every((x) => x.spent_on <= "2026-12-16"));
});

test("the expense categories are exactly the ones in the roadmap", () => {
  assert.deepEqual(tx.EXPENSE_CATEGORIES.map(([, l]) => l), [
    "Products and supplies",
    "Booth or suite rent",
    "Tools and equipment",
    "Software and apps",
    "Card processing fees",
    "Licenses and education",
    "Marketing and ads",
    "Phone and internet",
    "Insurance",
    "Other",
  ]);
  const keys = tx.EXPENSE_CATEGORIES.map(([k]) => `'${k}'`).join(", ");
  assert.ok(sql.includes(`category in (${keys})`), "the SQL takes the same categories");
  const methods = tx.EXPENSE_METHODS.map(([k]) => `'${k}'`).join(", ");
  assert.ok(sql.includes(`method in (${methods})`), "and the same ways to pay");
});

test("no middle dots or arrows in what pros read on the new screens", () => {
  const files = [
    "app/(studio)/dashboard/money/ExpensesBody.js",
    "app/(studio)/dashboard/money/MileageBody.js",
    "app/(studio)/dashboard/money/TaxesBody.js",
    "app/(studio)/dashboard/money/TaxForms.js",
    "app/(studio)/dashboard/wrapup/TipForm.js",
    "lib/taxes.js",
    "lib/taxPdf.js",
    "lib/taxReminders.js",
  ];
  for (const f of files) {
    const code = read(f)
      .split("\n")
      .filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l))
      .join("\n");
    assert.ok(!/[·→]|&middot;|&rarr;/.test(code), `${f} has a middle dot or arrow`);
  }
  assert.match(read("app/(studio)/dashboard/money/TaxesBody.js"), /Not tax advice\. Ask your tax preparer\./);
  assert.match(read("app/(studio)/dashboard/money/MileageBody.js"), /Check the IRS rate each January/);
});

test("tips stay separate: Wrap up saves a Tip payment linked to the visit; Record a payment splits a tip off", () => {
  const wrap = read("app/(studio)/dashboard/wrapup/actions.js");
  assert.match(wrap, /supabase\.rpc\("set_visit_tip"/, "one step in the database");
  assert.match(sql, /'tip', p_method, v_amount, b\.booking_date/);
  const rec = read("app/(studio)/dashboard/money/actions.js");
  assert.match(rec, /rows\.push\(\{ \.\.\.row, kind: "tip", amount_cents: tip \}\)/);
});
