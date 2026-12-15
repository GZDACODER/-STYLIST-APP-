// The Dec 2026 pricing decisions: deposits at Stripe's own rate, texts
// (1,000 included, then $2 per 100), the founders price and support hours.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  DEPOSIT_FEE_LABEL,
  FOUNDERS,
  PLANS,
  SUPPORT,
  TEXTS_INCLUDED,
  TEXT_PACK_CENTS,
  TEXT_PACK_SIZE,
  depositFeeCents,
  textOverage,
  textOverageCents,
  textPacks,
} from "../lib/plans.js";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("deposits cost Stripe's own card rate, 2.9% + 30 cents, and nothing more", () => {
  assert.equal(DEPOSIT_FEE_LABEL, "2.9% + 30¢");
  assert.equal(depositFeeCents(2000), 88);
  assert.equal(depositFeeCents(5000), 175);
  assert.equal(depositFeeCents(10000), 320);
  // Rounds to the nearest cent, like Stripe: $25.00 -> 72.5 -> 73 + 30.
  assert.equal(depositFeeCents(2500), 103);
  // Never more than the deposit itself.
  assert.equal(depositFeeCents(20), 20);
  assert.equal(depositFeeCents(0), 0);
});

test("the old 3% + 30 cents isn't shown anywhere a pro or visitor reads", () => {
  for (const file of [
    "app/(home)/page.js",
    "app/(home)/switch/page.js",
    "app/(home)/terms/page.js",
    "app/(studio)/dashboard/settings/DepositsForm.js",
    "app/(studio)/dashboard/money/RefundsBody.js",
    "app/(studio)/dashboard/money/PaymentLinkForm.js",
    "app/(studio)/dashboard/reports/ReportsView.js",
    "app/(studio)/dashboard/settings/PayLaterForm.js",
    "lib/agreements.js",
    "lib/paymentLinksServer.js",
  ]) {
    const text = read(file);
    assert.doesNotMatch(text, /3% \+ 30|DEPOSIT_FEE_PERCENT\}% \+/, file);
    assert.doesNotMatch(text, /Clientele(&apos;|')s (\{fee\} )?fee/, file);
  }
});

test("the prices that stay: $25 All-in, $15 team member and extra chair, $10 Assistant", () => {
  assert.equal(PLANS.allin.monthlyCents, 2500);
  assert.equal(PLANS.team.monthlyCents, 1500);
  assert.equal(PLANS.chair.monthlyCents, 1500);
  assert.equal(PLANS.assistant.monthlyCents, 1000);
});

test("texts: 1,000 a month included, then $2 for each 100 or part of 100", () => {
  assert.equal(TEXTS_INCLUDED, 1000);
  assert.equal(TEXT_PACK_SIZE, 100);
  assert.equal(TEXT_PACK_CENTS, 200);
  assert.equal(textPacks(0), 0);
  assert.equal(textPacks(1000), 0);
  assert.equal(textPacks(1001), 1);
  assert.equal(textPacks(1100), 1);
  assert.equal(textPacks(1101), 2);
  assert.equal(textOverageCents(1240), 600);
  assert.equal(textOverageCents("not a number"), 0);
});

test("a month's extra-texts invoice line says what it's for", () => {
  assert.equal(textOverage(980, "2026-11-01"), null);
  const owed = textOverage(1240, "2026-11-01");
  assert.equal(owed.packs, 3);
  assert.equal(owed.cents, 600);
  assert.equal(owed.description, "Extra texts, November 2026: 1,240 sent, 1,000 included, 240 extra (3 × 100 at $2.00)");
});

test("a text counts only after Twilio takes it, for the business it was sent for", () => {
  const server = read("lib/textsServer.js");
  const sent = server.indexOf("await sendText(to, withOptOut(body, first));");
  const counted = server.indexOf("await countText(admin, stylistId, kind);");
  assert.ok(sent > 0 && counted > sent);
  assert.match(server, /rpc\("text_usage_add", \{ p_stylist_id: stylistId \}\)/);
  // Every sender says whose client it is.
  const calls = [...server.matchAll(/sendClientText\(\{[^}]*\}/gs)].map((m) => m[0]);
  assert.ok(calls.length >= 3);
  for (const call of calls) assert.match(call, /stylistId/);
  assert.match(read("lib/waitlist.js"), /stylistId: entry\.stylist_id/);
  assert.match(read("app/(studio)/dashboard/requests/actions.js"), /stylistId: user\.id/);
});

test("extra texts are billed once per month, and only on test keys until switched on", () => {
  const billing = read("lib/textBilling.js");
  assert.match(billing, /return stripeTestMode\(\) \|\| String\(env\.TEXT_OVERAGE_BILLING \|\| ""\)\.toLowerCase\(\) === "on"/);
  // Marked before Stripe is called, and only if nobody else marked it.
  const claim = billing.indexOf('.is("billed_at", null)\n        .select("stylist_id")');
  const charge = billing.indexOf("stripe.invoiceItems.create(");
  assert.ok(claim > 0 && charge > claim);
  assert.match(billing, /idempotencyKey: `text-overage-\$\{row\.stylist_id\}-\$\{row\.month\}`/);
  // Only months that have ended.
  assert.match(billing, /\.lt\("month", currentTextMonth\(now\)\)/);
  assert.match(read("app/api/waitlist/run/route.js"), /await runTextOverage\(\)/);
});

test("the text count table can only be changed by the server", () => {
  const sql = read("supabase/migrations/0087_text_usage_founders.sql");
  assert.match(sql, /alter table public\.text_usage enable row level security/);
  assert.match(sql, /revoke all on public\.text_usage from anon, authenticated/);
  assert.match(sql, /revoke execute on function public\.text_usage_add\(uuid\) from public, anon, authenticated/);
  assert.match(sql, /add column if not exists founder_until timestamptz/);
});

test("founders: $19 a month for 12 months for the first 50, as $6 off All-in", () => {
  assert.deepEqual({ spots: FOUNDERS.spots, monthlyCents: FOUNDERS.monthlyCents, months: FOUNDERS.months }, { spots: 50, monthlyCents: 1900, months: 12 });
  const billing = read("lib/billing.js");
  assert.match(billing, /const founderAmountOff = \(\) => PLANS\.allin\.monthlyCents - FOUNDERS\.monthlyCents/);
  assert.match(billing, /duration: "repeating",\n\s+duration_in_months: FOUNDERS\.months,\n\s+max_redemptions: FOUNDERS\.spots,/);
  assert.match(billing, /applies_to: \{ products: \[await ensureProduct\(PLANS\.allin\)\] \}/);
  // Monthly only, and never twice for the same pro.
  assert.match(billing, /if \(interval !== "month"\) return null;/);
  assert.match(read("app/(studio)/dashboard/settings/billingActions.js"), /plan\.founderUntil \? null : await founderCouponFor\(interval\)/);
});

test("support: an AI helper, and a real person within 1 hour, 9 AM to 9 PM Central", () => {
  assert.equal(SUPPORT.human, "a real person within 1 hour");
  assert.equal(SUPPORT.hours, "9 AM to 9 PM Central");
  assert.doesNotMatch(read("app/(home)/help/page.js"), /one business day/);
  assert.match(read("app/(home)/help/page.js"), /AI helper/);
  // The helper must be signed-in only and must hand off to a person.
  const helper = read("app/(studio)/dashboard/helper/actions.js");
  assert.match(helper, /if \(!user\) return \{ error: "Please log in again\." \}/);
  assert.match(read("lib/helpKnowledge.js"), /Never guess at a price/);
});

test("switchers section is on the homepage, and founders no longer get 2 free months", () => {
  const home = readFileSync(new URL("../app/(home)/page.js", import.meta.url), "utf8");
  assert.match(home, /Switching from Booksy or GlossGenius/);
  assert.match(home, /Bring your regulars\. Leave the fees behind\./);
  assert.match(home, /href="\/switch"/);
  for (const doc of ["../docs/OUTREACH_KIT.md", "../docs/instagram/PLAN.md"]) {
    const text = readFileSync(new URL(doc, import.meta.url), "utf8");
    assert.doesNotMatch(text, /free\s+for\s+2\s+months|get\s+2\s+months\s+free|pros: 2 months free/i);
  }
});
