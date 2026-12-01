// The dashboard search (lib/searchIndex.js): the index of pages, tabs and
// settings, how it matches what a pro types, dates, and the safe search
// text sent to the database. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import {
  SEARCH_ENTRIES,
  SUGGESTED_IDS,
  buildIndex,
  fillWords,
  ilikeAny,
  normalize,
  parseDateQuery,
  safeSearchTerm,
  scoreEntry,
  searchEntries,
  stem,
  withinOne,
} from "../lib/searchIndex.js";
import { SETTINGS_SECTIONS } from "../lib/settingsSections.js";

const STYLIST = { words: { Clients: "Clients", clients: "clients", Client: "Client", client: "client", Services: "Services", services: "services", service: "service" }, modules: {} };
const TUTOR = { words: { Clients: "Students", clients: "students", Client: "Student", client: "student", Services: "Lessons", services: "lessons", service: "lesson" }, modules: { waitlist: false, packages: true } };
const index = buildIndex(STYLIST);
const top = (q, idx = index) => searchEntries(idx, q, 8).map((e) => e.label);
const first = (q, idx = index) => top(q, idx)[0];

test("everyday words and synonyms find the right page", () => {
  assert.equal(first("refund"), "Refunds");
  assert.equal(first("money back"), "Refunds");
  // Chargebacks are disputes (admin), not refunds.
  assert.notEqual(first("chargeback"), "Refunds");
  assert.equal(first("hours of operation"), "Hours & days off");
  assert.equal(first("sms"), "Notifications");
  assert.equal(first("password"), "Change password");
  assert.equal(first("log out"), "Settings");
  assert.equal(first("cancellation policy"), "Deposits");
  assert.equal(first("no-show fee"), "Deposits");
  assert.equal(first("late cancel"), "Deposits");
  assert.equal(first("hours"), "Hours & days off");
  assert.equal(first("time off"), "Hours & days off");
  assert.equal(first("availability"), "Hours & days off");
  assert.equal(first("logo"), "Photos, logo & colour");
  assert.equal(first("color"), "Photos, logo & colour");
  assert.equal(first("billing"), "Plan & billing");
  assert.equal(first("qr code"), "Share kit");
  assert.equal(first("google calendar"), "Calendar sync");
  assert.equal(first("waiver"), "Forms (intake & waiver)");
});

test("the Refunds tab is in the index at its address on Money", () => {
  const r = SEARCH_ENTRIES.find((e) => e.id === "money-refunds");
  assert.deepEqual([r.label, r.where, r.href], ["Refunds", "Money", "/dashboard/money?tab=refunds"]);
});

test("case, punctuation, accents and plurals don't matter", () => {
  assert.equal(first("REFUND!"), "Refunds");
  assert.equal(first("  Réfunds?? "), "Refunds");
  assert.equal(first("deposits"), "Deposits");
  assert.equal(first("gift cards"), "Gift cards");
  assert.equal(first("policies"), first("policy"));
  assert.equal(stem("policies"), "policy");
  assert.equal(stem("classes"), "class");
  assert.equal(stem("hours"), "hour");
  assert.equal(normalize("No-show  fee."), "no show fee");
});

test("one small typo is forgiven in words of 5+ letters, not shorter ones", () => {
  assert.equal(first("refnd"), "Refunds");
  assert.equal(first("deposti"), "Deposits");
  assert.equal(first("calender"), "Calendar");
  assert.equal(first("notifcations"), "Notifications");
  assert.ok(withinOne("refund", "refnd"));
  assert.ok(withinOne("deposit", "depsoit"));
  assert.ok(!withinOne("refund", "rfnd"));
  assert.deepEqual(top("lgo"), []); // 3 letters: no typo allowance
  assert.deepEqual(top("zzz"), []);
});

test("ranking: exact label, then label start, then keyword, then typo", () => {
  const e = { label: "Refunds", where: "Money", keywords: "money back, chargeback" };
  const exact = scoreEntry(e, "refunds");
  const prefix = scoreEntry(e, "refu");
  const keyword = scoreEntry(e, "chargeback");
  const typo = scoreEntry(e, "chargebak");
  assert.ok(exact > prefix && prefix > keyword && keyword > typo && typo > 0, `${exact} ${prefix} ${keyword} ${typo}`);
  assert.equal(scoreEntry(e, "nothing like it"), 0);
  // An exact label beats a page whose keyword merely mentions it.
  assert.equal(first("money"), "Money");
  assert.equal(first("calendar"), "Calendar");
  assert.equal(first("settings"), "Settings");
});

test("the pro's own words: labels change, the plain word still finds it", () => {
  const tutor = buildIndex(TUTOR);
  assert.equal(fillWords("Add {client}", TUTOR.words), "Add student");
  assert.equal(first("students", tutor), "Students");
  assert.equal(first("clients", tutor), "Students");
  assert.equal(first("lessons", tutor), "Lessons");
  assert.ok(top("import", tutor).includes("Import students"));
  assert.ok(tutor.every((e) => !/[{}]/.test(e.label + e.where)));
});

test("switched-off features are hidden, like the nav hides them", () => {
  const tutor = buildIndex(TUTOR);
  assert.ok(!tutor.some((e) => e.module === "waitlist"));
  assert.ok(!top("waitlist", tutor).includes("Waitlist"));
  assert.equal(first("waitlist"), "Waitlist");
  assert.equal(first("packages", tutor), "Packages");
  const noPackages = buildIndex({ ...STYLIST, modules: { packages: false, reports: false } });
  assert.ok(!noPackages.some((e) => e.module === "packages" || e.module === "reports"));
});

test("admin pages only for admins", () => {
  assert.ok(!index.some((e) => e.admin));
  assert.deepEqual(top("workflows"), []);
  assert.deepEqual(top("disputes"), []);
  const admin = buildIndex({ ...STYLIST, admin: true });
  assert.equal(first("workflows", admin), "Workflows");
  assert.equal(first("system map", admin), "Workflows");
  assert.equal(first("disputes", admin), "Disputes");
  assert.equal(admin.find((e) => e.id === "admin-workflows").href, "/dashboard/admin/workflows");
});

test("every entry is complete, and ids are unique", () => {
  const ids = new Set();
  for (const e of SEARCH_ENTRIES) {
    assert.ok(e.id && e.label && e.where && e.href && e.icon && e.keywords, e.id);
    assert.ok(!ids.has(e.id), `duplicate ${e.id}`);
    ids.add(e.id);
  }
  for (const id of SUGGESTED_IDS) assert.ok(ids.has(id), id);
});

// ---------- Every address in the index is a real page, tab and anchor

const APP = new URL("../app/", import.meta.url).pathname;
const DASH = join(APP, "(studio)/dashboard");
// Being built in parallel: allowed until they land.
const EXPECTED_TO_BE_ADDED = new Set(); // Refunds and Workflows now exist, so every URL must resolve.

// The folder of a route (route groups like "(studio)" don't count).
function routeDir(path) {
  let dirs = [APP];
  for (const part of path.split("/").filter(Boolean)) {
    const next = [];
    for (const d of dirs) {
      const expand = (dir) => {
        if (existsSync(join(dir, part))) next.push(join(dir, part));
        for (const g of readdirSync(dir).filter((n) => /^\(.+\)$/.test(n))) expand(join(dir, g));
      };
      expand(d);
    }
    dirs = next;
  }
  return dirs.find((d) => existsSync(join(d, "page.js")));
}

function allFiles(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? allFiles(p) : /\.js$/.test(n) ? [p] : [];
  });
}
const SOURCES = [...allFiles(DASH), ...allFiles(new URL("../components/", import.meta.url).pathname)].map((f) => readFileSync(f, "utf8"));

test("every address in the index resolves to a page, its tab and its anchor", () => {
  for (const e of SEARCH_ENTRIES) {
    if (EXPECTED_TO_BE_ADDED.has(e.href)) continue;
    const url = new URL(e.href, "https://x.test");
    const dir = routeDir(url.pathname);
    assert.ok(dir, `${e.id}: no page at ${url.pathname}`);
    const page = readFileSync(join(dir, "page.js"), "utf8");
    for (const [k, v] of url.searchParams) {
      // The page reads the parameter and knows the value.
      assert.ok(new RegExp(`\\b${k}\\b`).test(page), `${e.id}: ${url.pathname} doesn't read ?${k}`);
      assert.ok(page.includes(`"${v}"`), `${e.id}: ${url.pathname} has no ${k}=${v}`);
    }
    if (url.hash) {
      const id = url.hash.slice(1);
      assert.ok(SOURCES.some((s) => s.includes(`id="${id}"`)), `${e.id}: nothing has id="${id}"`);
    }
  }
});

test("Money's tabs in the index are the page's tabs (plus Refunds, being added)", () => {
  const money = readFileSync(join(DASH, "money/page.js"), "utf8");
  const tabs = [...money.slice(money.indexOf("const TABS")).matchAll(/\["(\w+)", "/g)].map((m) => m[1]).slice(0, 10);
  const inIndex = SEARCH_ENTRIES.filter((e) => e.href.startsWith("/dashboard/money?tab=")).map((e) => new URL(e.href, "https://x.test").searchParams.get("tab"));
  for (const t of tabs) assert.ok(inIndex.includes(t), `Money tab ${t} missing from the index`);
  for (const t of inIndex) assert.ok(tabs.includes(t) || t === "refunds", `Money has no tab ${t}`);
});

test("every nav item and every Settings section can be found", () => {
  const shell = readFileSync(join(DASH, "shell/AppShell.js"), "utf8");
  const navHrefs = [...shell.matchAll(/href: "(\/dashboard[^"]*)"/g)].map((m) => m[1]);
  const hrefs = new Set(SEARCH_ENTRIES.map((e) => e.href));
  for (const h of navHrefs) assert.ok(hrefs.has(h), `nav ${h} not in the search index`);
  for (const s of SETTINGS_SECTIONS) assert.ok(hrefs.has(s.href), `Settings ${s.key} not in the search index`);
});

// ---------- Dates

test("dates: month and day, numbers, weekdays and words", () => {
  const today = "2026-12-01"; // a Tuesday
  assert.deepEqual(parseDateQuery("dec 5", today), ["2026-12-05"]);
  assert.deepEqual(parseDateQuery("December 5th", today), ["2026-12-05"]);
  assert.deepEqual(parseDateQuery("5 dec", today), ["2026-12-05"]);
  assert.deepEqual(parseDateQuery("12/5", today), ["2026-12-05"]);
  assert.deepEqual(parseDateQuery("jan 3", today), ["2027-01-03"]); // the nearest one
  assert.deepEqual(parseDateQuery("nov 20", today), ["2026-11-20"]);
  assert.deepEqual(parseDateQuery("2026-12-24", today), ["2026-12-24"]);
  assert.deepEqual(parseDateQuery("friday", today), ["2026-12-04", "2026-11-27"]);
  assert.deepEqual(parseDateQuery("fri", today), ["2026-12-04", "2026-11-27"]);
  assert.deepEqual(parseDateQuery("next friday", today), ["2026-12-04"]);
  assert.deepEqual(parseDateQuery("last friday", today), ["2026-11-27"]);
  assert.deepEqual(parseDateQuery("tuesday", today), ["2026-12-01"]);
  assert.deepEqual(parseDateQuery("today", today), ["2026-12-01"]);
  assert.deepEqual(parseDateQuery("tomorrow", today), ["2026-12-02"]);
  assert.deepEqual(parseDateQuery("feb 30", today), []);
  assert.deepEqual(parseDateQuery("maya", today), []);
  assert.deepEqual(parseDateQuery("may", today), []);
  assert.deepEqual(parseDateQuery("13/40", today), []);
  assert.deepEqual(parseDateQuery("dec 5", "not a date"), []);
});

// ---------- The text sent to the database

test("search text can't break out of a PostgREST .or() filter", () => {
  const evil = 'x%,id.eq.1),or(status.eq.paid,"\\*_:';
  const t = safeSearchTerm(evil);
  assert.ok(!/[,()"\\*%_:]/.test(t), t);
  assert.equal(ilikeAny("maya"), '"%maya%"');
  assert.equal(ilikeAny(safeSearchTerm("a,b(c)")), '"%a b c%"');
  assert.equal(safeSearchTerm("  José   O'Neil "), "José O'Neil");
  assert.equal(safeSearchTerm("maya@mail.com"), "maya@mail.com");
  assert.equal(safeSearchTerm("GIFT-ABCD"), "GIFT-ABCD");
  assert.equal(safeSearchTerm("%%%"), "");
  assert.equal(safeSearchTerm("a".repeat(100)).length, 60);
  assert.equal(safeSearchTerm(null), "");
});
