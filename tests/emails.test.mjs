// Every email the app sends, in the Stone look (lib/notify.js emailLayout).
// Each one is made by the app's own code with sample data
// (tests/support/emailSamples.mjs); nothing is sent. Run: npm test
import "./support/registerEmailLoader.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { renderEmailSamples } = await import("./support/emailSamples.mjs");
const { EMAIL_COLORS, EMAIL_DARK_COLORS } = await import("../lib/notify.js");
const samples = await renderEmailSamples();
const byName = Object.fromEntries(samples.map((s) => [s.name, s]));

// The old dark oxblood look's colours (and the gold one the Supabase
// templates had), none of which should be left.
const OLD_COLORS = [
  "6e2431", "b07b80", "2a0a10", "e7d3cf", "1b1718", "ebe9e4", "f6f5f1", "d6d2cb", "6e6764", "6b665c",
  "8a8275", "8a7343", "eee5d3", "1c1a16", "ecebe6", "8a8378", "f6f6f6", "12100d", "a8874d", "cfae6c",
  "fbf8f2", "ddd4c3", "f3eee5", "6b655b", "fbf6ea",
];
const PALETTE = new Set([...Object.values(EMAIL_COLORS), ...Object.values(EMAIL_DARK_COLORS)].map((c) => c.toLowerCase()));

// What a reader sees: no head, no tags, entities decoded.
function visibleText(html) {
  return html
    .replace(/<head>[\s\S]*?<\/head>/i, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&middot;/g, "·")
    .replace(/&rarr;/g, "→")
    .replace(/\s+/g, " ");
}
const hrefs = (html) => [...html.matchAll(/href="([^"]*)"/g)].map((m) => m[1].replace(/&amp;/g, "&"));

test("every kind of email is made, and none leaves the machine", () => {
  assert.ok(samples.length >= 60, `only ${samples.length} emails`);
  for (const s of samples) {
    assert.ok(s.subject, `${s.name}: subject`);
    assert.ok(s.to, `${s.name}: to`);
  }
});

test("every email uses the shared Stone frame, light and dark", () => {
  for (const s of samples) {
    assert.match(s.html, /<meta name="color-scheme" content="light dark">/, s.name);
    assert.match(s.html, /prefers-color-scheme:dark/, s.name);
    assert.match(s.html, /class="cl-sheet cl-pad"/, s.name);
    assert.match(s.html, /Sent with <span[^>]*>Clientele<\/span>/, s.name);
  }
});

test("no old oxblood colours, and only Stone palette colours", () => {
  for (const s of samples) {
    for (const old of OLD_COLORS) assert.ok(!s.html.toLowerCase().includes(`#${old}`), `${s.name} still has #${old}`);
    for (const [hex] of s.html.matchAll(/#[0-9a-fA-F]{6}\b/g)) {
      assert.ok(PALETTE.has(hex.toLowerCase()), `${s.name} uses ${hex}, not a Stone colour`);
    }
    assert.ok(!/var\(--|<link\b|url\(|background-image/i.test(s.html), `${s.name}: no CSS variables, external CSS or background images`);
  }
});

test("no middle dots or arrows in what people read", () => {
  for (const s of samples) {
    const seen = `${s.subject}\n${visibleText(s.html)}\n${s.text}`;
    assert.ok(!/[·→]|&middot;|&rarr;| -> /.test(seen), `${s.name} has a middle dot or arrow: ${seen.match(/.{0,40}(?:[·→]| -> ).{0,40}/)?.[0]}`);
  }
});

test("every email keeps a plain-text version and working links", () => {
  for (const s of samples) {
    assert.ok(String(s.text || "").trim().length > 20, `${s.name}: plain text`);
    for (const h of hrefs(s.html)) assert.match(h, /^(https:\/\/|mailto:)/, `${s.name}: link ${h}`);
  }
});

test("booking emails keep their facts and links", () => {
  const b = byName["booking-confirmed"];
  const t = visibleText(b.html);
  for (const fact of ["Silk press", "Thu, Dec 10, 2026", "10:00 AM – 11:30 AM", "$85.00", "Deposit paid: $20.00", "$65.00 left to pay", "Cancellation policy:", "MAYA42", "Reply to this email to reach Maya Cuts"]) {
    assert.ok(t.includes(fact), `confirmation: ${fact}`);
  }
  const token = "a".repeat(64);
  for (const link of [`/v/${token}`, `/v/${token}/calendar`, `/book/maya-cuts/reschedule?t=${token}`, `/book/maya-cuts/cancel?t=${token}`, "/book/maya-cuts", "/client?code=MAYA42"]) {
    assert.ok(hrefs(b.html).some((h) => h.endsWith(link)), `confirmation link ${link}`);
  }
  for (const link of [`/v/${token}`, `/book/maya-cuts/reschedule?t=${token}`, `/book/maya-cuts/cancel?t=${token}`, "/book/maya-cuts", "/client?code=MAYA42"]) {
    assert.ok(b.text.includes(link), `confirmation plain-text link ${link}`);
  }
  assert.equal(b.reply_to, "maya@example.com");
  assert.match(byName["booking-reminder"].html, /Running late/);
  assert.ok(hrefs(byName["booking-standing-deposit-due"].html).some((h) => h.includes("/pay?t=")), "pay your deposit link");
  assert.match(byName["standing-setup"].subject, /Every 4 weeks, Tuesdays at 10:00 AM/);
  assert.match(visibleText(byName["deposit-refunded"].html), /refunded your \$20\.00 deposit/);
  assert.match(visibleText(byName["cancelled-by-client"].html), /cancellation policy decides/);
});

test("waitlist, gift card, codes and requests keep their facts", () => {
  const w = byName["waitlist-offer"];
  assert.equal(hrefs(w.html).filter((h) => h.includes("/claim?t=")).length, 5);
  assert.ok(hrefs(w.html).some((h) => h.includes("/waitlist?t=")), "leave the waitlist");
  assert.match(visibleText(w.html), /first person to claim a time gets it\. A \$20\.00 deposit/);

  const g = byName["gift-card-1"];
  assert.match(visibleText(g.html), /\$75\.00/);
  assert.match(visibleText(g.html), /GIFT-7Q2M/);
  assert.match(g.text, /Your code: GIFT-7Q2M/);

  assert.match(visibleText(byName["opening-alerts-code"].html), /\b\d{6}\b/);
  assert.match(visibleText(byName["client-id-codes"].html), /NSB117/);
  assert.match(visibleText(byName["booking-request-1"].html), /Placement: Inner left forearm/);
  assert.match(visibleText(byName["after-visit"].html), /★/);
  assert.equal(hrefs(byName["after-visit"].html).filter((h) => h.includes("/client/rate?t=")).length, 5);
});

test("pro and owner emails keep their facts", () => {
  assert.match(visibleText(byName["pro-new-booking"].html), /Settings › Notifications/);
  assert.match(visibleText(byName["pro-wrap-up"].html), /\$160\.00, \$40\.00 deposit unpaid/);
  assert.match(visibleText(byName["pro-weekly-summary"].html), /\$1,520/);
  assert.match(visibleText(byName["dispute-opened-2"].html), /reply to this email by/);
  assert.match(visibleText(byName["help-done"].html), /in Settings, under Support/);
  assert.match(visibleText(byName["admin-announcement"].html), /under Notifications/);
  assert.ok(hrefs(byName["admin-email-a-pro"].html).includes("https://www.clientelesuite.com/help"));
});

test("the Supabase sign-in templates share the Stone frame and keep their placeholders", () => {
  for (const [file, needs] of [
    ["magic-link.html", ["{{ .Token }}"]],
    ["confirm-signup.html", ["{{ .Token }}", "{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&amp;type=email"]],
    ["reset-password.html", ["{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&amp;type=recovery&amp;next=/reset-password"]],
  ]) {
    const html = readFileSync(new URL(`../supabase/email-templates/${file}`, import.meta.url), "utf8");
    for (const n of needs) assert.ok(html.includes(n), `${file}: ${n}`);
    for (const old of OLD_COLORS) assert.ok(!html.toLowerCase().includes(`#${old}`), `${file} still has #${old}`);
    assert.match(html, /content="light dark"/);
    assert.ok(!/\{\{(?! \.(Token|SiteURL|TokenHash) \}\})/.test(html), `${file}: only Supabase's own {{ }} parts`);
  }
});

test("a trial that just ended asks 'Are you staying?'; a paid plan that stopped says it's paused", () => {
  const ended = byName["trial-ended"];
  assert.equal(ended.subject, "Are you staying with Clientele?");
  assert.match(visibleText(ended.html), /free trial for Maya Cuts has ended/);
  assert.match(visibleText(ended.html), /just reply and tell us why/);
  assert.match(ended.text, /Choose a plan: /);
  assert.equal(byName["plan-paused"].subject, "Your Clientele plan is paused");
});
