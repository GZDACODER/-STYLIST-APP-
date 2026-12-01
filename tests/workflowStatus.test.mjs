// Admin → Workflows status strip: On schedule / Late / No report yet, and
// the every-minute job (lib/workflowStatus.js). Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  AGENT_SCHEDULES,
  zonedTimeToUtc,
  previousRun,
  nextRun,
  agentState,
  minuteJobState,
  ago,
  headline,
  newest,
} from "../lib/workflowStatus.js";

const S = Object.fromEntries(AGENT_SCHEDULES.map((s) => [s.key, s]));
const iso = (ms) => new Date(ms).toISOString();
const at = (s) => Date.parse(s);

test("one config holds all four agents with their diagram schedules", () => {
  assert.deepEqual(Object.keys(S), ["autopilot", "chief_of_staff", "marketing", "growth"]);
  assert.deepEqual(S.autopilot.rule, { kind: "daily", hour: 2, minute: 23 });
  assert.deepEqual(S.chief_of_staff.rule, { kind: "weekly", days: [1], hour: 7, minute: 43 });
  assert.deepEqual(S.marketing.rule, { kind: "weekly", days: [2, 5], hour: 13, minute: 47 });
  assert.deepEqual(S.growth.rule, { kind: "monthly", day: 1, hour: 7, minute: 21 });
});

test("Central wall-clock times convert to UTC across daylight saving", () => {
  // Winter (CST, UTC-6) and summer (CDT, UTC-5).
  assert.equal(iso(zonedTimeToUtc(2026, 11, 30, 7, 43)), "2026-11-30T13:43:00.000Z");
  assert.equal(iso(zonedTimeToUtc(2026, 7, 6, 7, 43)), "2026-07-06T12:43:00.000Z");
  // Spring forward (Mar 8, 2026): 2:23 am doesn't exist, runs just after.
  assert.equal(iso(zonedTimeToUtc(2026, 3, 8, 2, 23)), "2026-03-08T08:23:00.000Z");
  // Fall back (Nov 1, 2026): 1:30 am happens twice; the first one counts.
  assert.equal(iso(zonedTimeToUtc(2026, 11, 1, 1, 30)), "2026-11-01T06:30:00.000Z");
  // Another zone works too.
  assert.equal(iso(zonedTimeToUtc(2026, 11, 30, 9, 0, "America/New_York")), "2026-11-30T14:00:00.000Z");
});

test("previous and next scheduled runs", () => {
  const now = at("2026-12-01T15:00:00Z"); // Tue Dec 1, 9:00 am Central
  assert.equal(iso(previousRun(S.autopilot.rule, now)), "2026-12-01T08:23:00.000Z");
  assert.equal(iso(nextRun(S.autopilot.rule, now)), "2026-12-02T08:23:00.000Z");
  assert.equal(iso(previousRun(S.chief_of_staff.rule, now)), "2026-11-30T13:43:00.000Z");
  assert.equal(iso(nextRun(S.chief_of_staff.rule, now)), "2026-12-07T13:43:00.000Z");
  assert.equal(iso(previousRun(S.marketing.rule, now)), "2026-11-27T19:47:00.000Z"); // Fri
  assert.equal(iso(nextRun(S.marketing.rule, now)), "2026-12-01T19:47:00.000Z"); // today 1:47 pm
  assert.equal(iso(previousRun(S.growth.rule, now)), "2026-12-01T13:21:00.000Z");
  assert.equal(iso(nextRun(S.growth.rule, now)), "2027-01-01T13:21:00.000Z");
});

test("Chief of staff: on schedule, late, no report yet", () => {
  const tue = at("2026-12-01T15:00:00Z");
  assert.equal(agentState(S.chief_of_staff, "2026-11-30T13:44:10Z", tue).state, "ok");
  assert.equal(agentState(S.chief_of_staff, "2026-11-30T13:44:10Z", tue).word, "On schedule");
  // Last report was the Monday before: this week's is missing.
  const late = agentState(S.chief_of_staff, "2026-11-23T13:44:00Z", tue);
  assert.equal(late.state, "late");
  assert.equal(late.word, "Late");
  assert.equal(iso(late.due), "2026-11-30T13:43:00.000Z");
  assert.equal(agentState(S.chief_of_staff, null, tue).state, "none");
  assert.equal(agentState(S.chief_of_staff, null, tue).word, "No report yet");
});

test("grace: a run in progress isn't late yet", () => {
  // Monday 8:30 am Central: today's run (7:43) may still be writing; last
  // week's report is still the expected one.
  const monMorning = at("2026-11-30T14:30:00Z");
  assert.equal(agentState(S.chief_of_staff, "2026-11-23T13:44:00Z", monMorning).state, "ok");
  // Monday 11:00 am Central (past the 3-hour grace): now it's late.
  assert.equal(agentState(S.chief_of_staff, "2026-11-23T13:44:00Z", at("2026-11-30T17:00:00Z")).state, "late");
});

test("a report a little before the scheduled time counts for that run", () => {
  const fri = at("2026-11-27T23:00:00Z"); // Fri 5 pm Central
  assert.equal(agentState(S.marketing, "2026-11-27T19:20:00Z", fri).state, "ok"); // 1:20 pm
  assert.equal(agentState(S.marketing, "2026-11-24T19:48:00Z", fri).state, "late"); // only Tuesday's
});

test("nightly autopilot and monthly growth", () => {
  const now = at("2026-12-01T15:00:00Z");
  assert.equal(agentState(S.autopilot, "2026-12-01T08:24:00Z", now).state, "ok");
  assert.equal(agentState(S.autopilot, "2026-11-30T08:24:00Z", now).state, "late");
  // Growth's first run was today 7:21 am; at 9 am it's within grace.
  assert.equal(agentState(S.growth, null, now).state, "none");
  assert.equal(agentState(S.growth, "2026-11-01T13:22:00Z", now).state, "ok");
  assert.equal(agentState(S.growth, "2026-11-01T13:22:00Z", at("2026-12-01T18:00:00Z")).state, "late");
});

test("every-minute job: running, failing, late, no record", () => {
  const now = at("2026-12-01T15:00:00Z");
  assert.deepEqual(minuteJobState(null, null, now), { state: "none", word: "No run record available" });
  assert.equal(minuteJobState({ last_run: null, runs_1h: 0 }, null, now).state, "none");
  const ok = minuteJobState({ last_run: "2026-12-01T14:59:00Z", runs_1h: 60, failed_1h: 0 }, { ok_1h: 60, bad_1h: 0 }, now);
  assert.equal(ok.state, "ok");
  assert.equal(ok.ageMin, 1);
  assert.equal(minuteJobState({ last_run: "2026-12-01T14:59:00Z", failed_1h: 2 }, null, now).state, "warn");
  assert.equal(minuteJobState({ last_run: "2026-12-01T14:59:00Z" }, { bad_1h: 1 }, now).failed, 1);
  assert.equal(minuteJobState({ last_run: "2026-12-01T14:40:00Z" }, null, now).state, "late");
});

test("ago, headline and newest", () => {
  const now = at("2026-12-01T15:00:00Z");
  assert.equal(ago(null, now), "never");
  assert.equal(ago("2026-12-01T14:59:50Z", now), "just now");
  assert.equal(ago("2026-12-01T14:48:00Z", now), "12 min ago");
  assert.equal(ago("2026-12-01T10:00:00Z", now), "5 hr ago");
  assert.equal(ago("2026-11-28T15:00:00Z", now), "3 days ago");
  assert.equal(headline("\n\n## Quiet week\nmore"), "Quiet week");
  assert.equal(headline("x".repeat(200), 20).length, 20);
  assert.equal(headline(""), "");
  const n = newest([{ at: null, kind: "a" }, { at: "2026-11-30T10:00:00Z", kind: "b" }, { at: "2026-12-01T10:00:00Z", kind: "c" }]);
  assert.equal(n.kind, "c");
  assert.equal(newest([{ at: null }]), null);
});
