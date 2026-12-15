// Retention tools (roadmap phase 2): usual gaps and due dates, the "Due for
// a visit" list, the Monday client list, message templates, the review
// request and the SQL's safety rules
// (supabase/migrations/0088_retention.sql). Nothing is sent. Run: npm test
import "./support/registerEmailLoader.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

process.env.SUPABASE_SECRET_KEY ||= "test-secret";
const rt = await import("../lib/retention.js");
const mt = await import("../lib/messageTemplates.js");
const { makeOffPass, readOffPass } = await import("../lib/offPass.js");
const { insights } = await import("../lib/insights.js");
const { renderEmailSamples } = await import("./support/emailSamples.mjs");
const samples = await renderEmailSamples();
const byName = Object.fromEntries(samples.map((s) => [s.name, s]));
const sql = readFileSync(new URL("../supabase/migrations/0088_retention.sql", import.meta.url), "utf8");
const visible = (html) => html.replace(/<head>[\s\S]*?<\/head>/i, "").replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");

test("usual gap: the middle of past gaps, clamped", () => {
  assert.equal(rt.medianGap(["2026-01-01"]), null);
  assert.equal(rt.medianGap(["2026-01-01", "2026-01-29"]), 28);
  assert.equal(rt.medianGap(["2026-01-01", "2026-01-29", "2026-02-26", "2026-06-01"]), 28);
  assert.equal(rt.medianGap(["2026-01-01", "2026-01-01", "2026-01-22"]), 21, "same-day visits count once");
  assert.equal(rt.medianGap(["2026-01-01", "2026-01-03"]), rt.MIN_GAP_DAYS);
  assert.equal(rt.medianGap(["2024-01-01", "2026-01-01"]), rt.MAX_GAP_DAYS);
});

test("usual gap: set by the pro, then history, service, trade, 6 weeks", () => {
  const svc = new Map([["silk press", 35]]);
  assert.deepEqual(rt.usualGap({ setDays: 21, dates: ["2026-01-01", "2026-03-01"] }), { days: 21, source: "set" });
  assert.deepEqual(rt.usualGap({ dates: ["2026-01-01", "2026-01-29"] }), { days: 28, source: "history" });
  assert.deepEqual(rt.usualGap({ dates: ["2026-01-01"], lastService: "Silk Press ", serviceGaps: svc }), { days: 35, source: "service" });
  assert.deepEqual(rt.usualGap({ dates: ["2026-01-01"], tradeDays: 14 }), { days: 14, source: "trade" });
  assert.deepEqual(rt.usualGap({ dates: ["2026-01-01"] }), { days: 42, source: "default" });
  assert.equal(rt.cleanSetGap(0), null);
  assert.equal(rt.cleanSetGap(9999), null);
  assert.match(rt.gapSourceWords({ source: "default" }, 1), /Only 1 visit so far/);
});

test("due dates: due on, due now, overdue by, booked never due", () => {
  const today = "2026-12-15";
  assert.equal(rt.dueInfo({ lastVisit: null, gapDays: 28, today }), null);
  const later = rt.dueInfo({ lastVisit: "2026-12-01", gapDays: 28, today });
  assert.equal(later.state, "later");
  assert.equal(later.text, "Due on Tue, Dec 29");
  assert.equal(rt.dueInfo({ lastVisit: "2026-11-17", gapDays: 28, today }).text, "Due now");
  const over = rt.dueInfo({ lastVisit: "2026-11-01", gapDays: 28, today });
  assert.equal(over.state, "overdue");
  assert.equal(over.text, "Overdue by 16 days");
  assert.equal(rt.dueInfo({ lastVisit: "2026-11-01", gapDays: 28, today, booked: true }).state, "booked");
  assert.equal(rt.isDue(rt.dueInfo({ lastVisit: "2026-11-01", gapDays: 28, today, booked: true })), false);
  assert.equal(rt.dueInfo({ lastVisit: "2025-01-01", gapDays: 28, today }).state, "gone");
  assert.equal(rt.dueInfo({ lastVisit: "2026-08-01", gapDays: 28, today }).quiet, true);
  for (const s of [later.text, over.text]) assert.doesNotMatch(s, /→|·|[A-Z]{4,}/);
});

test("retention by client: past visits, the next booking, the due list", () => {
  const v = (id, client, date, extra = {}) => ({ id, client_id: client, booking_date: date, start_time: "10:00:00", status: "confirmed", outcome: "completed_paid", service_name: "Cut", ...extra });
  const bookings = [
    v("1", "a", "2026-09-01"), v("2", "a", "2026-10-01"),
    v("3", "b", "2026-09-01"), v("4", "b", "2026-10-01"), v("5", "b", "2026-12-20", { outcome: null }),
    v("6", "c", "2026-11-30"),
    v("7", "d", "2026-10-15", { status: "cancelled" }),
  ];
  const clients = [{ id: "a", name: "Ana" }, { id: "b", name: "Bo" }, { id: "c", name: "Cy" }, { id: "d", name: "Di" }, { id: "e", name: "Ed", status: "blocked" }];
  const info = rt.retentionByClient({ clients, bookings, today: "2026-12-15", now: "2026-12-15T09:00" });
  assert.equal(info.get("a").gap.days, 30);
  assert.equal(info.get("a").due.state, "overdue");
  assert.equal(info.get("b").due.state, "booked");
  assert.equal(info.get("b").next.date, "2026-12-20");
  assert.equal(info.get("d").due, null, "a cancelled visit doesn't count");
  assert.deepEqual(rt.dueClients(clients, info).map((c) => c.id), ["a"]);
});

test("Monday client list: due, gone quiet, new Regulars (rewards on), birthdays", () => {
  const clients = [
    { id: "a", name: "Ana", status: "regular" },
    { id: "q", name: "Quinn", status: "regular" },
    { id: "r", name: "Rae", status: "regular", birthday: "12-03" },
    { id: "x", name: "Xan", status: "blocked", birthday: "12-09" },
  ];
  const info = new Map([
    ["a", { lastVisit: "2026-11-01", lastService: "Cut", gap: { days: 28 }, due: rt.dueInfo({ lastVisit: "2026-11-01", gapDays: 28, today: "2026-12-14" }) }],
    ["q", { lastVisit: "2026-07-01", lastService: "Cut", gap: { days: 28 }, due: rt.dueInfo({ lastVisit: "2026-07-01", gapDays: 28, today: "2026-12-14" }) }],
  ]);
  const invites = [{ client_id: "r", sent_at: "2026-12-10" }];
  const on = rt.weeklyList({ clients, info, today: "2026-12-14", rewardsOn: true, newRegulars: invites, members: new Set(["r"]) });
  assert.deepEqual(on.due.map((c) => c.id), ["a"]);
  assert.deepEqual(on.quiet.map((c) => c.id), ["q"]);
  assert.deepEqual(on.newRegulars, [{ id: "r", name: "Rae", state: "Joined" }]);
  assert.deepEqual(on.birthdays.map((b) => b.id), ["r"], "blocked clients are left out");
  assert.equal(on.empty, false);
  const off = rt.weeklyList({ clients, info, today: "2026-12-14", rewardsOn: false, newRegulars: invites });
  assert.equal(off.newRegulars.length, 0);
  assert.equal(rt.weeklyList({ clients: [], info: new Map(), today: "2026-12-14" }).empty, true);
});

test("templates: nine of them, all placeholders known, pro's words override", () => {
  assert.equal(mt.MESSAGE_TEMPLATES.length, 9);
  for (const t of mt.MESSAGE_TEMPLATES) {
    assert.deepEqual(mt.unknownPlaceholders(t.subject + t.body), [], t.key);
    assert.ok(t.subject.length <= mt.SUBJECT_MAX && t.body.length <= mt.BODY_MAX, t.key);
    assert.doesNotMatch(t.label + t.subject + t.body, /→|·|[A-Z]{4,}/, t.key);
  }
  const merged = mt.mergeTemplates([{ template_key: "due", subject: "Time for a trim", body: "Hi {first_name}" }]);
  const due = merged.find((t) => t.key === "due");
  assert.equal(due.subject, "Time for a trim");
  assert.equal(due.edited, true);
  assert.equal(merged.find((t) => t.key === "rebook").edited, false);
  assert.deepEqual(mt.unknownPlaceholders("Hi {firstname}"), ["firstname"]);
});

test("filling placeholders: missing ones are kept and listed", () => {
  const r = mt.fillTemplate("Hi {first_name}, {review_link} {next_visit}", { first_name: "Taura" }, { keep: ["review_link"] });
  assert.equal(r.text, "Hi Taura, {review_link} {next_visit}");
  assert.deepEqual(r.missing, ["next_visit"]);
  assert.match(mt.missingWords("next_visit", "Taura"), /Taura has no visit booked/);
  assert.equal(mt.firstNameOf("  Taura Jones "), "Taura");
  assert.equal(mt.visitWhen("2026-12-15", "14:05"), "Tue, Dec 15 at 2:05 PM");
});

test("the Monday list's off link: signed, expires, can't be changed", () => {
  const id = "11111111-1111-4111-8111-111111111111";
  const pass = makeOffPass(id, Date.UTC(2026, 11, 14));
  assert.equal(readOffPass(pass, Date.UTC(2026, 11, 20)), id);
  assert.equal(readOffPass(pass, Date.UTC(2027, 5, 1)), null, "expired");
  const [body, sig] = pass.split(".");
  const other = Buffer.from(JSON.stringify({ s: "22222222-2222-4222-8222-222222222222", e: 9999999999 })).toString("base64url");
  assert.equal(readOffPass(`${other}.${sig}`), null);
  assert.equal(readOffPass(`${body}.x${sig.slice(1)}`), null);
  assert.equal(readOffPass("nonsense"), null);
});

test("insights: Invite back uses the usual gap", () => {
  const v = (client, date) => ({ client_id: client, client_name: client, booking_date: date, start_time: "10:00:00", status: "confirmed", outcome: "completed_paid", price_cents: 5000 });
  const bookings = [v("Ana", "2026-10-01"), v("Ana", "2026-10-15"), v("Bo", "2026-11-20")];
  const range = { from: "2026-12-01", to: "2026-12-31", prevFrom: "2026-11-01", prevTo: "2026-11-30" };
  const out = insights({ bookings, payments: [], range, now: "2026-12-15T09:00", today: "2026-12-15", workingCells: new Set() });
  const names = (out.overdue || []).map((o) => o.name || o.client_name);
  assert.ok(names.includes("Ana"), "14-day gap, last visit 2 months ago");
  assert.ok(!names.includes("Bo"), "Bo isn't a week past 6 weeks yet");
});

test("emails: the client message, review request and Monday list", () => {
  const due = byName["client-message-due"];
  assert.equal(due.to, "taura@example.com");
  assert.equal(due.reply_to, "maya@example.com");
  assert.match(visible(due.html), /Reply to this email to reach Maya Cuts/);
  for (const n of ["review-request", "review-request-own-words", "client-message-review"]) {
    assert.match(byName[n].html, /\/client\/rate\?t=a{64}/, n);
  }
  assert.equal(byName["review-request-own-words"].subject, "A quick favour, Taura?");
  const monday = byName["pro-monday-client-list"];
  const text = visible(monday.html);
  for (const s of ["Due for a visit", "Gone quiet", "New Regulars this week", "Birthdays in December", "Turn it off"]) assert.match(text, new RegExp(s));
  assert.match(monday.html, /\/monday-list\/off\?p=/);
  assert.match(monday.html, /\/dashboard\/clients\?filter=due/);
});

test("SQL: safe functions, row rules, once-only claims, off by default", () => {
  const fns = [...sql.matchAll(/create or replace function public\.(\w+)\(/g)].map((m) => m[1]);
  for (const f of ["message_send_start", "message_send_done", "retention_weekly_claim", "retention_weekly_done", "retention_weekly_release", "review_requests_claim", "review_request_sent", "review_request_release", "merge_clients"]) {
    assert.ok(fns.includes(f), f);
  }
  const bodies = sql.split(/create or replace function /).slice(1);
  for (const b of bodies) {
    if (/security definer/.test(b.slice(0, 1500))) assert.match(b.slice(0, 1500), /set search_path = ''/, b.slice(0, 60));
  }
  for (const t of ["message_templates", "message_log", "retention_weekly_runs", "review_requests"]) {
    assert.match(sql, new RegExp(`alter table public\\.${t} enable row level security`), t);
  }
  assert.match(sql, /retention_weekly_on boolean not null default false/);
  assert.match(sql, /review_ask_on boolean not null default false/);
  for (const f of ["retention_weekly_claim", "review_requests_claim", "review_request_sent"]) {
    assert.match(sql, new RegExp(`revoke [^;]*public\\.${f}\\([^;]*from public, anon, authenticated`), f);
  }
  assert.match(sql, /on conflict[\s\S]{0,80}do nothing/);
  assert.match(sql, /for update skip locked|skip locked/);
});

test("review link: only a visit that has ended on the pro's clock", () => {
  const b = (date, end, extra = {}) => ({ cancel_token: "t", booking_date: date, end_time: end, outcome: "completed_paid", ...extra });
  const now = "2026-12-15T11:00";
  assert.equal(mt.reviewableVisit(b("2026-12-15", "10:30:00"), now), true);
  assert.equal(mt.reviewableVisit(b("2026-12-15", "11:00:00"), now), false, "ends right now");
  assert.equal(mt.reviewableVisit(b("2026-12-15", "15:00:00"), now), false, "later today");
  assert.equal(mt.reviewableVisit(b("2026-12-16", "09:00:00"), now), false, "tomorrow");
  assert.equal(mt.reviewableVisit(b("2026-12-10", "10:00:00", { outcome: "no_show" }), now), false);
  assert.equal(mt.reviewableVisit(b("2026-12-10", "10:00:00", { cancel_token: null }), now), false);
});

test("Monday list reads every row, a page of 1,000 at a time", async () => {
  const { readAll, PAGE_ROWS } = await import("../lib/retentionWeekly.js");
  const all = Array.from({ length: 2500 }, (_, i) => ({ id: i }));
  const asked = [];
  const make = () => ({ range: async (from, to) => (asked.push([from, to]), { data: all.slice(from, to + 1), error: null }) });
  const { data, error } = await readAll(make);
  assert.equal(error, null);
  assert.equal(data.length, 2500);
  assert.deepEqual(asked, [[0, PAGE_ROWS - 1], [1000, 1999], [2000, 2999]]);
  const failing = () => ({ range: async () => ({ data: null, error: { message: "boom" } }) });
  assert.equal((await readAll(failing)).error.message, "boom");
});

test("SQL: marking a send done is server only; a hand-sent review request counts", () => {
  assert.match(sql, /drop function if exists public\.message_send_done\(uuid, boolean\)/);
  assert.match(sql, /revoke execute on function public\.message_send_done\(uuid, uuid, boolean\) from public, anon, authenticated/);
  assert.match(sql, /grant execute on function public\.message_send_done\(uuid, uuid, boolean\) to service_role/);
  assert.doesNotMatch(sql, /message_send_done\([^)]*\) to authenticated/);
  const claim = sql.slice(sql.indexOf("function public.review_requests_claim"), sql.indexOf("function public.review_request_sent"));
  assert.match(claim, /m\.template_key = 'review' and m\.status = 'sent'/);
});
