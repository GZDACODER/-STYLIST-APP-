// Text messages to clients (lib/texts.js, lib/textsServer.js): who can get
// one, the words, STOP handling and no double reminders. Nothing is sent:
// fetch is replaced, so a "Twilio" request is caught here and answered.
// Run: npm test
import "./support/registerEmailLoader.mjs";
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

const texts = await import("../lib/texts.js");
const server = await import("@/lib/textsServer");
const { runWaitlist, offerText } = await import("@/lib/waitlist");

const SID = `AC${"1".repeat(32)}`;
const TOKEN = "a".repeat(64);
const BASE = "https://www.clientelesuite.com";

function twilioOn() {
  Object.assign(process.env, {
    TWILIO_ACCOUNT_SID: SID,
    TWILIO_AUTH_TOKEN: "f".repeat(32),
    TWILIO_FROM: "+18335550100",
    SUPABASE_SECRET_KEY: "test-only-not-a-key",
    NEXT_PUBLIC_SITE_URL: BASE,
    VERCEL_PROJECT_PRODUCTION_URL: "www.clientelesuite.com",
  });
  delete process.env.TEXT_MESSAGES;
}
function twilioOff() {
  delete process.env.TWILIO_ACCOUNT_SID;
  delete process.env.TWILIO_AUTH_TOKEN;
  delete process.env.TWILIO_FROM;
}

// Catches Twilio (and Resend) requests. twilioReply: (to) => Response.
let sent = [];
let emails = [];
let twilioReply = () => new Response(JSON.stringify({ sid: "SM1" }), { status: 201 });
function stubFetch() {
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    if (u.startsWith("https://api.twilio.com/")) {
      const form = new URLSearchParams(String(init.body));
      const msg = { url: u, to: form.get("To"), body: form.get("Body"), from: form.get("From") };
      sent.push(msg);
      return twilioReply(msg);
    }
    if (u.startsWith("https://api.resend.com/")) {
      emails.push(...[].concat(JSON.parse(init.body)));
      return new Response(JSON.stringify({ id: "e" }), { status: 200 });
    }
    throw new Error(`The text tests never reach the network (asked for ${u}).`);
  };
}

// The 5-a-day limit per number (text_number_cap_ok, 0086) says yes unless a
// test says otherwise (undefined: the function isn't there).
const rpcCalls = [];
function useDb(db) {
  rpcCalls.length = 0;
  const wrap = Object.fromEntries(
    Object.entries({ text_number_cap_ok: true, ...(db.rpc || {}) }).filter(([, v]) => v !== undefined).map(([name, v]) => [
      name,
      (args) => {
        rpcCalls.push({ name, args });
        return typeof v === "function" ? v(args) : v;
      },
    ])
  );
  globalThis.__emailDb = { ...db, rpc: wrap };
}

beforeEach(() => {
  sent = [];
  emails = [];
  twilioReply = () => new Response(JSON.stringify({ sid: "SM1" }), { status: 201 });
  delete process.env.RESEND_API_KEY;
  delete process.env.EMAIL_FROM;
  twilioOn();
  stubFetch();
  useDb({ tables: {} });
  console.error = console.log = () => {};
});

// ---------- Phone numbers ----------
test("US and Canadian numbers in any format become +1 numbers; others can't be texted", () => {
  assert.equal(texts.textablePhone("(312) 555-0199"), "+13125550199");
  assert.equal(texts.textablePhone("312.555.0199"), "+13125550199");
  assert.equal(texts.textablePhone("1 312 555 0199"), "+13125550199");
  assert.equal(texts.textablePhone("+1 (416) 555-0123"), "+14165550123"); // Toronto
  assert.equal(texts.textablePhone("+44 20 7946 0958"), null); // UK
  assert.equal(texts.textablePhone("+1 876 555 0123"), null); // Jamaica shares +1
  assert.equal(texts.textablePhone("(800) 555-0199"), null); // toll-free
  assert.equal(texts.textablePhone("555-0199"), null); // too short
  assert.equal(texts.textablePhone("(012) 555-0199"), null); // no area code starts with 0
  assert.equal(texts.textablePhone(""), null);
  assert.equal(texts.textablePhone(null), null);
  assert.equal(texts.maskPhone("+13125550199"), "(312) ***-0199");
});

// ---------- Is Twilio set up? ----------
test("texting is on only with all three Twilio settings, and TEXT_MESSAGES=off turns it off", () => {
  const env = { TWILIO_ACCOUNT_SID: SID, TWILIO_AUTH_TOKEN: "f".repeat(32), TWILIO_FROM: "+18335550100" };
  assert.equal(texts.twilioConfigured(env), true);
  assert.equal(texts.twilioConfigured({ ...env, TWILIO_FROM: `MG${"2".repeat(32)}` }), true);
  assert.equal(texts.twilioConfigured({}), false);
  assert.equal(texts.twilioConfigured({ ...env, TWILIO_AUTH_TOKEN: "" }), false);
  assert.equal(texts.twilioConfigured({ ...env, TWILIO_FROM: "" }), false);
  assert.equal(texts.twilioConfigured({ ...env, TWILIO_ACCOUNT_SID: "nope" }), false);
  assert.equal(texts.twilioConfigured({ ...env, TEXT_MESSAGES: "off" }), false);
  assert.equal(texts.twilioConfigured({ ...env, TEXT_MESSAGES: "on" }), true);
});

test("before Twilio is set up nothing is texted and nothing is asked of the database", async () => {
  twilioOff();
  let asked = 0;
  useDb({ tables: { get text_consents() { asked++; return []; } }, rpc: { booking_due_texts: () => { asked++; return []; } } });
  const r = await server.sendClientText({ phone: "(312) 555-0199", body: "Hi", consentAt: new Date().toISOString() });
  assert.deepEqual(r, { skipped: "off" });
  assert.deepEqual(await server.runBookingTexts(), { sent: 0 });
  assert.equal((await server.textBookingCancelled("b1")).skipped, "no_consent");
  assert.equal(sent.length, 0);
  assert.equal(asked, 0);
});

// ---------- Consent ----------
test("no consent, no text; an untextable number gets no text either", async () => {
  useDb({ tables: { text_consents: [] } });
  assert.deepEqual(await server.sendClientText({ phone: "(312) 555-0199", body: "Hi", consentAt: null }), { skipped: "no_consent" });
  assert.deepEqual(
    await server.sendClientText({ phone: "+44 20 7946 0958", body: "Hi", consentAt: new Date().toISOString() }),
    { skipped: "not_textable" }
  );
  assert.equal(sent.length, 0);
});

test("with consent the text goes to Twilio, in +1 form, from TWILIO_FROM", async () => {
  useDb({ tables: { text_consents: [] } });
  const r = await server.sendClientText({ phone: "(312) 555-0199", body: "Studio Rowe: hi", consentAt: new Date().toISOString() });
  assert.deepEqual(r, { ok: true });
  assert.equal(sent.length, 1);
  assert.match(sent[0].url, new RegExp(`/Accounts/${SID}/Messages\\.json$`));
  assert.equal(sent[0].to, "+13125550199");
  assert.equal(sent[0].from, "+18335550100");
});

test("before the SQL is run (no consent table) nobody counts as having asked", async () => {
  // Reading text_consents fails, as it does before 0085 is run.
  useDb({
    tables: {
      text_consents: () => {
        throw new Error('relation "public.text_consents" does not exist');
      },
    },
  });
  const r = await server.sendClientText({ phone: "(312) 555-0199", body: "Hi", consentAt: new Date().toISOString() });
  assert.ok(r.skipped, "skipped when the consent table can't be read");
  assert.equal(sent.length, 0);
});

test("the first text to a number ends 'Reply STOP to opt out, HELP for help.'; later ones don't", async () => {
  useDb({ tables: { text_consents: [] } });
  await server.sendClientText({ phone: "(312) 555-0199", body: "Studio Rowe: hi", consentAt: new Date().toISOString() });
  assert.ok(sent[0].body.endsWith("Reply STOP to opt out, HELP for help."));
  useDb({ tables: { text_consents: [{ phone: "+13125550199", first_texted_at: "2026-11-01T00:00:00Z", opted_out_at: null }] } });
  await server.sendClientText({ phone: "(312) 555-0199", body: "Studio Rowe: hi", consentAt: new Date().toISOString() });
  assert.equal(sent[1].body, "Studio Rowe: hi");
});

test("a number that opted out after agreeing gets nothing; agreeing again later counts", async () => {
  const optedOut = "2026-11-20T00:00:00Z";
  useDb({ tables: { text_consents: [{ phone: "+13125550199", first_texted_at: "2026-11-01T00:00:00Z", opted_out_at: optedOut }] } });
  const before = await server.sendClientText({ phone: "(312) 555-0199", body: "x", consentAt: "2026-11-10T00:00:00Z" });
  assert.deepEqual(before, { skipped: "opted_out" });
  assert.equal(sent.length, 0);
  const after = await server.sendClientText({ phone: "(312) 555-0199", body: "x", consentAt: "2026-11-25T00:00:00Z" });
  assert.deepEqual(after, { ok: true });
});

// ---------- STOP (Twilio error 21610) ----------
test("Twilio's 21610 (replied STOP) is saved as an opt-out, and nothing throws", async () => {
  twilioReply = () =>
    new Response(JSON.stringify({ code: 21610, message: "Attempt to send to unsubscribed recipient +13125550199", status: 400 }), { status: 400 });
  useDb({ tables: { text_consents: [] }, rpc: { text_opt_out: null } });
  const r = await server.sendClientText({ phone: "(312) 555-0199", body: "x", consentAt: new Date().toISOString() });
  assert.deepEqual(r, { optedOut: true });
  const call = rpcCalls.find((c) => c.name === "text_opt_out");
  assert.ok(call, "text_opt_out was called");
  assert.equal(call.args.p_phone, "+13125550199");
  assert.equal(texts.isOptOutError({ twilioCode: 21610 }), true);
  assert.equal(texts.isOptOutError({ twilioCode: 21211 }), false);
});

test("other Twilio errors are reported, never thrown, and keep the phone number out of the message", async () => {
  twilioReply = () => new Response(JSON.stringify({ code: 21211, message: "The 'To' number +13125550199 is not valid." }), { status: 400 });
  useDb({ tables: { text_consents: [] } });
  const r = await server.sendClientText({ phone: "(312) 555-0199", body: "x", consentAt: new Date().toISOString() });
  assert.ok(r.error);
  assert.match(r.error, /21211/);
  assert.doesNotMatch(r.error, /3125550199/);
  assert.equal(rpcCalls.filter((c) => c.name === "text_opt_out").length, 0);
});

// ---------- Booking confirmations and reminders ----------
function dueRow(x = {}) {
  return {
    booking_id: "b1",
    kind: "confirmation",
    stylist_id: "s1",
    slug: "studio-rowe",
    business_name: "Studio Rowe",
    timezone: "America/Chicago",
    client_name: "Maya Jones",
    client_phone: "(312) 555-0199",
    service_name: "Silk press",
    booking_date: "2026-12-10",
    start_time: "14:30:00",
    cancel_token: TOKEN,
    starts_at: "2026-12-10T20:30:00Z",
    text_consent_at: "2026-12-01T00:00:00Z",
    ...x,
  };
}

test("confirmation and reminder texts go once each, however often the every-minute check runs", async () => {
  // The database's claim: true once per booking and kind, like booking_claim_text.
  const claimed = new Set();
  const rows = [dueRow(), dueRow({ booking_id: "b2", kind: "reminder", client_phone: "+1 416 555 0123" })];
  useDb({
    tables: { text_consents: [] },
    rpc: {
      booking_due_texts: () => rows,
      booking_claim_text: ({ p_booking_id, p_kind }) => {
        const key = `${p_booking_id}:${p_kind}`;
        if (claimed.has(key)) return false;
        claimed.add(key);
        return true;
      },
    },
  });
  const first = await server.runBookingTexts();
  const second = await server.runBookingTexts();
  const third = await server.runBookingTexts();
  assert.equal(first.sent, 2);
  assert.equal(second.sent, 0);
  assert.equal(third.sent, 0);
  assert.equal(sent.length, 2);
  assert.match(sent[0].body, /^Studio Rowe via Clientele: You're booked for Silk press on Thu Dec 10 at 2:30 PM\. Manage or cancel: https:\/\/www\.clientelesuite\.com\/v\/a{64}/);
  assert.match(sent[1].body, /^Studio Rowe via Clientele: Reminder, Silk press .*at 2:30 PM\. Reschedule, cancel or running late: https:\/\/www\.clientelesuite\.com\/v\//);
  // Every booking text is claimed before it's sent.
  const claimsBeforeSend = rpcCalls.filter((c) => c.name === "booking_claim_text").length;
  assert.equal(claimsBeforeSend, 6);
});

test("a claim that fails (already sent, or the SQL isn't run) sends nothing", async () => {
  useDb({ tables: { text_consents: [] }, rpc: { booking_due_texts: () => [dueRow()], booking_claim_text: false } });
  assert.equal((await server.runBookingTexts()).sent, 0);
  useDb({ tables: { text_consents: [] } }); // no booking_due_texts at all
  assert.deepEqual(await server.runBookingTexts(), { sent: 0 });
  assert.equal(sent.length, 0);
});

test("a STOP during the reminder run stops that number and the run carries on", async () => {
  twilioReply = (m) =>
    m.to === "+13125550199"
      ? new Response(JSON.stringify({ code: 21610, message: "unsubscribed" }), { status: 400 })
      : new Response(JSON.stringify({ sid: "SM2" }), { status: 201 });
  useDb({
    tables: { text_consents: [] },
    rpc: {
      booking_due_texts: () => [dueRow(), dueRow({ booking_id: "b2", client_phone: "(416) 555-0123" })],
      booking_claim_text: true,
      text_opt_out: null,
    },
  });
  const r = await server.runBookingTexts();
  assert.equal(r.sent, 1);
  assert.equal(rpcCalls.filter((c) => c.name === "text_opt_out").length, 1);
});

test("moved and cancelled texts only go to bookings whose client asked", async () => {
  const booking = (x) => ({
    id: "b1",
    client_phone: "(312) 555-0199",
    service_name: "Silk press",
    booking_date: "2026-12-10",
    start_time: "14:30:00",
    cancel_token: TOKEN,
    text_consent_at: "2026-12-01T00:00:00Z",
    stylist: { slug: "studio-rowe", business_name: "Studio Rowe" },
    ...x,
  });
  useDb({ tables: { bookings: [booking({ text_consent_at: null })], text_consents: [] } });
  assert.equal((await server.textBookingMoved({ id: "b1" })).skipped, "no_consent");
  assert.equal((await server.textBookingCancelled("b1")).skipped, "no_consent");
  assert.equal(sent.length, 0);
  useDb({ tables: { bookings: [booking()], text_consents: [] } });
  assert.deepEqual(await server.textBookingMoved({ id: "b1" }), { ok: true });
  assert.deepEqual(await server.textBookingCancelled("b1"), { ok: true });
  assert.match(sent[0].body, /^Studio Rowe via Clientele: Your Silk press is now Thu Dec 10 at 2:30 PM\. Manage: /);
  assert.match(sent[1].body, /^Studio Rowe via Clientele: Your Silk press on Thu Dec 10 at 2:30 PM was cancelled\. Book another time: https:\/\/www\.clientelesuite\.com\/book\/studio-rowe/);
});

// ---------- Waitlist ----------
test("waitlist offers are texted only to spots that ticked the new box; old spots stay email only", async () => {
  Object.assign(process.env, { RESEND_API_KEY: "test-only", EMAIL_FROM: "Clientele <hi@example.invalid>" });
  const offers = [{ id: "o1", slot_date: "2026-12-11", slot_time: "09:00:00", end_time: "10:30:00", claim_token: TOKEN }];
  const entry = (x) => ({
    stylist_id: "s1",
    slug: "studio-rowe",
    manage_token: TOKEN,
    name: "Maya Jones",
    email: "maya@example.com",
    business_name: "Studio Rowe",
    service_name: "Silk press",
    deposit_cents: 0,
    regular: false,
    offers,
    ...x,
  });
  useDb({
    tables: {
      stylists: [{ id: "s1", reply_email: "pro@example.com" }],
      text_consents: [],
      // w1 ticked the new box; w2 had the old "text me too" (text_ok) only.
      waitlist_entries: [
        { id: "w1", text_consent_at: "2026-12-01T00:00:00Z" },
        { id: "w2", text_consent_at: null },
      ],
    },
    rpc: {
      waitlist_process: () => [
        entry({ entry_id: "w1", phone: "(312) 555-0199", text_ok: true }),
        entry({ entry_id: "w2", phone: "(416) 555-0123", text_ok: true }),
      ],
      waitlist_unmark: null,
    },
  });
  const r = await runWaitlist(null, BASE);
  assert.equal(r.told, 2);
  assert.equal(emails.length, 2, "both still get the email");
  assert.equal(sent.length, 1, "only the spot with consent gets a text");
  assert.equal(sent[0].to, "+13125550199");
  assert.match(sent[0].body, /^Studio Rowe via Clientele: Fri Dec 11 at 9:00 AM opened up for Silk press\. First to claim gets it: https:\/\/www\.clientelesuite\.com\/book\/studio-rowe\/claim\?t=/);
  assert.ok(sent[0].body.endsWith("Reply STOP to opt out, HELP for help."));
  assert.equal(offerText(entry({ offers: [...offers, { ...offers[0], id: "o2", slot_time: "11:00:00" }] }), BASE).includes("2 times opened up"), true);
});

// ---------- The words ----------
const LONG = "The Very Long Name Hair & Beauty Studio and Barber Lounge of Chicago";
const samples = () => [
  texts.confirmationText({ business: LONG, service: "Full head highlights with toner and blow-dry", date: "2026-12-10", time: "14:30:00", link: `${BASE}/v/${TOKEN}` }),
  texts.reminderText({ business: LONG, service: "Silk press", date: "2026-12-10", time: "09:00:00", today: "2026-12-09", link: `${BASE}/v/${TOKEN}` }),
  texts.movedText({ business: LONG, service: "Silk press", date: "2026-12-10", time: "09:00:00", link: `${BASE}/v/${TOKEN}` }),
  texts.cancelledText({ business: LONG, service: "Silk press", date: "2026-12-10", time: "09:00:00", link: `${BASE}/book/studio-rowe` }),
  texts.waitlistText({ business: LONG, service: "Silk press", offers: [{ slot_date: "2026-12-11", slot_time: "09:00:00", claim_token: TOKEN }], bookUrl: `${BASE}/book/studio-rowe`, manageToken: TOKEN }),
  texts.requestApprovedText({ business: LONG, service: "Fine line tattoo", link: `${BASE}/book/studio-rowe?request=${"c".repeat(48)}` }),
  texts.testText(),
];

test("every text starts with who it's from, stays plain (GSM) and fits in 2 parts even with long names and the STOP line", () => {
  for (const body of samples()) {
    const full = texts.withOptOut(body, true);
    assert.ok(texts.smsSegments(full) <= 2, `${texts.smsSegments(full)} parts: ${full}`);
    assert.ok(/^[\x20-\x7E]+$/.test(full), `plain characters only: ${full}`);
    assert.ok(full.endsWith("Reply STOP to opt out, HELP for help."));
  }
  // Long names are cut at a word, never mid-word.
  for (const body of samples().slice(0, 4)) assert.ok(body.startsWith("The Very Long Name Hair & Beauty via Clientele: "), body);
  // The waitlist and request texts carry longer links, so names are cut harder.
  assert.ok(samples()[4].startsWith("The Very Long Name via Clientele: "), samples()[4]);
  assert.ok(samples()[5].startsWith("The Very Long Name Hair via Clientele: "), samples()[5]);
  assert.match(samples()[0], /You're booked for Full head highlights with toner on /);
});

test("curly quotes and dashes in names are swapped so they don't cost extra parts", () => {
  const body = texts.confirmationText({ business: "Gia’s Studio — West", service: "Cut “and” color", date: "2026-12-10", time: "14:30:00", link: "https://x.test/v/1" });
  assert.ok(body.startsWith("Gia's Studio - West via Clientele: You're booked for Cut \"and\" color"));
  assert.equal(texts.smsSegments("a".repeat(160)), 1);
  assert.equal(texts.smsSegments("a".repeat(161)), 2);
  assert.equal(texts.smsSegments("é".repeat(10) + "😀"), 1);
});

test("reminders say today or tomorrow when they can", () => {
  const r = texts.reminderText({ business: "B", service: "S", date: "2026-12-10", time: "09:00:00", today: "2026-12-09", link: "L" });
  assert.equal(r, "B via Clientele: Reminder, S tomorrow at 9:00 AM. Reschedule, cancel or running late: L");
  const t = texts.reminderText({ business: "B", service: "S", date: "2026-12-10", time: "09:00:00", today: "2026-12-10", link: "L" });
  assert.match(t, /S today at 9:00 AM/);
});

test("the consent words carry everything carriers look for", () => {
  for (const words of Object.values(texts.CONSENT_WORDS)) {
    assert.match(words, /^Text me about this/);
    assert.match(words, /Msg & data rates may apply\./);
    assert.match(words, /Msg frequency varies\./);
    assert.match(words, /Reply STOP to opt out, HELP for help\./);
  }
  assert.match(texts.CONSENT_WORDS.booking, /confirmation, reminders, schedule changes/);
  assert.match(texts.CONSENT_WORDS.waitlist, /when a time opens up/);
});

// ---------- Saving the choice ----------
test("a tick is saved only for a number that can get texts", async () => {
  useDb({ tables: { bookings: [], text_consents: [] } });
  assert.equal(await server.setTextConsent("bookings", { id: "b1" }, true, "(312) 555-0199", "booking"), true);
  assert.equal(await server.setTextConsent("bookings", { id: "b1" }, true, "+44 20 7946 0958", "booking"), false);
  assert.equal(await server.setTextConsent("bookings", { id: "b1" }, false, "(312) 555-0199", "booking"), false);
});

// ---------- Control Room test text ----------
test("the Control Room test text is owner only, checks the number and is limited per hour", async () => {
  const { sendTestText } = await import("../app/(studio)/dashboard/admin/control/actions.js");
  const form = (phone) => {
    const f = new FormData();
    f.set("phone", phone);
    return f;
  };
  process.env.ADMIN_EMAILS = "owner@example.com";
  let count = 0;
  useDb({ user: { id: "u1", email: "someone@example.com" }, tables: {} });
  assert.deepEqual(await sendTestText(null, form("(312) 555-0199")), { error: "Not allowed." });
  useDb({ user: { id: "u1", email: "owner@example.com" }, tables: {}, rpc: { rate_ok: () => ++count <= 3 } });
  assert.match((await sendTestText(null, form("12345"))).error, /US or Canadian mobile/);
  for (let i = 0; i < 3; i++) assert.ok((await sendTestText(null, form("(312) 555-0199"))).success);
  assert.match((await sendTestText(null, form("(312) 555-0199"))).error, /3 test texts this hour/);
  assert.equal(sent.length, 3);
  assert.ok(sent[0].body.startsWith("Clientele: This is a test text"));
  twilioOff();
  assert.match((await sendTestText(null, form("(312) 555-0199"))).error, /isn't set up yet/);
  assert.equal(sent.length, 3);
});

// ---------- Forged or future consent ----------
// The database guard (0085: bookings_text_consent_guard, text_consent_guard)
// stops a business ticking the box from the browser: rows written as anon or
// authenticated arrive with no consent and can only clear it; the "sent"
// marks can't be reset; a phone change clears consent; a future time is
// pulled back to now. That is checked against Postgres (see the commit
// notes). On the app side, every consent write goes through the server's
// admin client, and a future consent time never outranks a STOP:
test("a consent time in the future counts as now, so it can't beat a STOP", async () => {
  const soon = new Date(Date.now() + 60_000).toISOString();
  useDb({ tables: { text_consents: [{ phone: "+13125550199", first_texted_at: null, opted_out_at: soon }] } });
  const forged = new Date(Date.now() + 365 * 86400_000).toISOString();
  assert.deepEqual(await server.sendClientText({ phone: "(312) 555-0199", body: "x", consentAt: forged }), { skipped: "opted_out" });
  assert.equal(sent.length, 0);
});

test("consent is saved through the server's own database client, with everything shown by the box", async () => {
  const src = (await import("node:fs")).readFileSync(new URL("../lib/textsServer.js", import.meta.url), "utf8");
  assert.match(src, /createAdminClient\(\)\s*\.from\(table\)\s*\.update\(\{ text_consent_at/);
  const actions = (await import("node:fs")).readFileSync(new URL("../app/book/actions.js", import.meta.url), "utf8");
  // Every consent write in the booking page's actions uses setTextConsent (the admin client).
  assert.doesNotMatch(actions, /text_consent_at/);
  assert.equal((actions.match(/setTextConsent\(/g) || []).length, 3);
  // The booking's record names the number the database saved on it.
  assert.match(actions, /select\("client_phone"\)\.eq\("id", data\.id\)[\s\S]{0,200}setTextConsent\("bookings", \{ id: data\.id \}, true, saved\?\.client_phone \|\| phone/);
  const record = texts.consentRecord("booking", "Studio Rowe");
  assert.match(record, /^Text me about this booking .*Reply STOP to opt out, HELP for help\. Optional\. Texts come from Clientele on behalf of Studio Rowe\. We don't share or sell your number\./);
});

// ---------- Names can't smuggle links or numbers ----------
test("business and service names lose links, long numbers, dots and emoji before they go in a text", () => {
  assert.equal(texts.safeName("Gia · Hair 💇‍♀️ studio"), "Gia - Hair studio");
  assert.equal(texts.safeName("Call 312-555-0199 now"), "Call now");
  assert.equal(texts.safeName("Best cuts bit.ly/xyz https://evil.test/a www.spam.com"), "Best cuts");
  assert.equal(texts.safeName("Salón Ñandú"), "Salon Ñandu"); // only GSM-7 letters keep their accents
  assert.equal(texts.safeName("Studio 54"), "Studio 54");
  const body = texts.confirmationText({ business: "Win $$$ at scam.com 18005550199", service: "📞 Silk press · deluxe", date: "2026-12-10", time: "14:30:00", link: "https://www.clientelesuite.com/v/1" });
  assert.equal(body, "Win $$$ at via Clientele: You're booked for Silk press - deluxe on Thu Dec 10 at 2:30 PM. Manage or cancel: https://www.clientelesuite.com/v/1");
  assert.ok(/^[\x20-\x7E]+$/.test(body));
});

// ---------- A slow Twilio ----------
test("Twilio that never answers: the send fails within the timeout, and the email still goes", async () => {
  process.env.TWILIO_TIMEOUT_MS_FOR_TESTS = "60";
  // AbortSignal.timeout's timer doesn't keep Node awake on its own.
  const awake = setInterval(() => {}, 20);
  Object.assign(process.env, { RESEND_API_KEY: "test-only", EMAIL_FROM: "Clientele <hi@example.invalid>" });
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    if (u.startsWith("https://api.twilio.com/")) {
      sent.push({ to: "pending" });
      // Never answers; only the abort signal ends it.
      return new Promise((_, reject) => init.signal?.addEventListener("abort", () => reject(init.signal.reason)));
    }
    if (u.startsWith("https://api.resend.com/")) {
      emails.push(...[].concat(JSON.parse(init.body)));
      return new Response(JSON.stringify({ id: "e" }), { status: 200 });
    }
    throw new Error(`blocked ${u}`);
  };
  try {
    useDb({ tables: { text_consents: [] } });
    const t0 = Date.now();
    const r = await server.sendClientText({ phone: "(312) 555-0199", body: "x", consentAt: new Date().toISOString() });
    assert.match(r.error, /didn't answer within/);
    assert.ok(Date.now() - t0 < 2000, "gave up quickly");

    // The business cancels: the email goes straight away, without waiting
    // on the text.
    const { emailBookingCancelled } = await import("@/lib/bookingEmails");
    useDb({
      tables: {
        stylists: [{ id: "s1", reply_email: "pro@example.com" }],
        text_consents: [],
        bookings: [{ id: "b1", client_phone: "(312) 555-0199", service_name: "Silk press", booking_date: "2026-12-10", start_time: "14:30:00", cancel_token: TOKEN, text_consent_at: "2026-12-01T00:00:00Z", stylist: { slug: "studio-rowe", business_name: "Studio Rowe" } }],
      },
    });
    emails = [];
    const t1 = Date.now();
    const ok = await emailBookingCancelled({ id: "b1", stylist_id: "s1", client_name: "Maya Jones", client_email: "maya@example.com", service_name: "Silk press", booking_date: "2026-12-10", start_time: "14:30:00", business_name: "Studio Rowe", slug: "studio-rowe" });
    assert.equal(ok, true);
    assert.equal(emails.length, 1);
    assert.ok(Date.now() - t1 < 1000);
    await new Promise((r2) => setTimeout(r2, 150)); // let the deferred text time out quietly
  } finally {
    clearInterval(awake);
    delete process.env.TWILIO_TIMEOUT_MS_FOR_TESTS;
  }
});

// ---------- Per-run cap ----------
test("one every-minute run sends at most 25 booking texts; the rest wait for the next run", async () => {
  const rows = Array.from({ length: 30 }, (_, i) => dueRow({ booking_id: `b${i}` }));
  const claimed = new Set();
  useDb({
    tables: { text_consents: [] },
    rpc: {
      booking_due_texts: () => rows.filter((r) => !claimed.has(r.booking_id)),
      booking_claim_text: ({ p_booking_id }) => (claimed.has(p_booking_id) ? false : (claimed.add(p_booking_id), true)),
    },
  });
  assert.equal(server.MAX_TEXTS_PER_RUN, 25);
  assert.equal((await server.runBookingTexts()).sent, 25);
  assert.equal((await server.runBookingTexts()).sent, 5);
  assert.equal(sent.length, 30);
});

// ---------- Old consent and the "You're booked" text ----------
test("the due-texts query: no late or repeated confirmations, reminders not re-sent by a nudge", async () => {
  const sql = (await import("node:fs")).readFileSync(new URL("../supabase/migrations/0085_text_messages.sql", import.meta.url), "utf8");
  assert.match(sql, /d\.text_confirmed_at is null\s+and d\.rescheduled_at is null[\s\S]{0,200}greatest\(d\.created_at, coalesce\(d\.confirmation_sent_at, d\.created_at\)\) > now\(\) - interval '1 day'/);
  assert.match(sql, /p_rescheduled_at > p_reminded_at\s+and p_reminded_at < now\(\) - interval '12 hours'/);
  assert.match(sql, /b\.text_consent_at <= now\(\)/);
  assert.match(sql, /opted_out_at >= b\.text_consent_at/);
  assert.match(sql, /first_texted_at = null/);
});

// ---------- Worst case: every text within 2 parts ----------
test("every text, at its longest, fits in 306 plain characters (2 parts) with the STOP/HELP line", () => {
  // Names far longer than any real one, written so a cut at a word lands
  // as late as possible; a 40-letter slug; the real token lengths; the
  // widest dates and times; a two-digit count of times.
  const BIG = "Wwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwww";
  const slug = "a".repeat(33) + "-1f355e";
  assert.equal(slug.length, 40);
  const site = BASE;
  const token = "f".repeat(64);
  const manage = `${site}/v/${token}`;
  const bookUrl = `${site}/book/${slug}`;
  const wide = { business: BIG, service: BIG, date: "2026-12-30", time: "10:30:00" };
  const offers = Array.from({ length: 12 }, () => ({ slot_date: "2026-12-30", slot_time: "10:30:00", claim_token: token }));
  const worst = {
    confirmation: texts.confirmationText({ ...wide, link: manage }),
    reminder: texts.reminderText({ ...wide, today: "2026-12-01", link: manage }),
    moved: texts.movedText({ ...wide, link: manage }),
    cancelled: texts.cancelledText({ ...wide, link: bookUrl }),
    waitlistOne: texts.waitlistText({ business: BIG, service: BIG, offers: offers.slice(0, 1), bookUrl, manageToken: token }),
    waitlistMany: texts.waitlistText({ business: BIG, service: BIG, offers, bookUrl, manageToken: token }),
    requestApproved: texts.requestApprovedText({ business: BIG, service: BIG, link: `${bookUrl}?request=${"c".repeat(48)}` }),
    test: texts.testText(),
  };
  for (const [name, body] of Object.entries(worst)) {
    const full = texts.withOptOut(body, true);
    assert.ok(full.length <= 306, `${name}: ${full.length} characters`);
    assert.ok(texts.smsSegments(full) <= 2, `${name}: ${texts.smsSegments(full)} parts`);
    process.stdout.write(`# worst case ${name}: ${full.length} characters, ${texts.smsSegments(full)} parts\n`);
  }
});

// ---------- Letters, links and numbers in names ----------
test("letters that don't split into a letter and an accent are swapped for plain ones", () => {
  assert.equal(texts.safeName("Łucja Studio"), "Lucja Studio");
  assert.equal(texts.safeName("Đorđe's Barber"), "Dorde's Barber");
  assert.equal(texts.safeName("Bıçak Œuvre Ħair"), "Bicak OEuvre Hair");
  assert.equal(texts.safeName("Ærø Straße"), "Ærø Straße"); // already plain GSM-7
  assert.equal(texts.safeName("美容院"), ""); // another script: the text says "Your pro"
  assert.match(texts.confirmationText({ business: "美容院", service: "Cut", date: "2026-12-10", time: "09:00:00", link: "L" }), /^Your pro via Clientele: /);
});

test("anything shaped like a web address or a vanity number is taken out of names; normal names stay", () => {
  assert.equal(texts.safeName("Glow studio.salon"), "Glow");
  assert.equal(texts.safeName("Book at glow.beauty/now please"), "Book at please");
  assert.equal(texts.safeName("Cuts by me.xyz.club"), "Cuts by");
  assert.equal(texts.safeName("Call 1-800-FLOWERS"), "Call");
  assert.equal(texts.safeName("Ring 888-NAILS-4U today"), "Ring today");
  for (const ok of ["St. Louis Barbers", "Ana's Hair", "Studio 54", "888 Nails", "Dr. Kim Tutoring", "Hair & Co.", "J. Rowe Ink"]) {
    assert.equal(texts.safeName(ok), ok);
  }
});

// ---------- Actions never wait on Twilio for waitlist texts ----------
test("a hanging Twilio doesn't slow the waitlist check an action runs; the text still goes afterwards", async () => {
  process.env.TWILIO_TIMEOUT_MS_FOR_TESTS = "300";
  Object.assign(process.env, { RESEND_API_KEY: "test-only", EMAIL_FROM: "Clientele <hi@example.invalid>" });
  const awake = setInterval(() => {}, 20);
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    if (u.startsWith("https://api.twilio.com/")) {
      sent.push({ to: "pending" });
      return new Promise((_, reject) => init.signal?.addEventListener("abort", () => reject(init.signal.reason)));
    }
    if (u.startsWith("https://api.resend.com/")) {
      emails.push(...[].concat(JSON.parse(init.body)));
      return new Response(JSON.stringify({ id: "e" }), { status: 200 });
    }
    throw new Error(`blocked ${u}`);
  };
  try {
    const { runWaitlistSafely } = await import("@/lib/waitlist");
    const offers = [{ id: "o1", slot_date: "2026-12-11", slot_time: "09:00:00", end_time: "10:30:00", claim_token: TOKEN }];
    const entry = (x) => ({ stylist_id: "s1", slug: "studio-rowe", manage_token: TOKEN, name: "Maya Jones", business_name: "Studio Rowe", service_name: "Silk press", deposit_cents: 0, regular: false, offers, ...x });
    const unmarked = [];
    useDb({
      tables: {
        stylists: [{ id: "s1", reply_email: "pro@example.com" }],
        text_consents: [],
        waitlist_entries: [{ id: "w1", text_consent_at: "2026-12-01T00:00:00Z" }, { id: "w2", text_consent_at: "2026-12-01T00:00:00Z" }],
      },
      rpc: {
        // w1 has an email and asked for texts; w2 asked for texts only.
        waitlist_process: () => [entry({ entry_id: "w1", email: "maya@example.com", phone: "(312) 555-0199" }), entry({ entry_id: "w2", email: null, phone: "(416) 555-0123" })],
        waitlist_unmark: (a) => (unmarked.push(a), null),
      },
    });
    const t0 = Date.now();
    const r = await runWaitlistSafely("s1", BASE);
    const took = Date.now() - t0;
    assert.ok(took < 150, `the action waited ${took} ms`);
    assert.equal(r.told, 2);
    assert.equal(emails.length, 1, "the email went straight away");
    assert.equal(unmarked.length, 0, "nobody put back yet");
    // Afterwards: the texts were tried; the text-only client whose text
    // failed is put back to be tried again in 15 minutes.
    await new Promise((done) => setTimeout(done, 800));
    assert.equal(sent.length, 2);
    assert.equal(unmarked.length, 1);
    assert.deepEqual(unmarked[0].p_offer_ids, ["o1"]);
    assert.match(unmarked[0].p_error, /didn't answer/);
  } finally {
    clearInterval(awake);
    delete process.env.TWILIO_TIMEOUT_MS_FOR_TESTS;
  }
});

// ---------- 0086: fixes before texts go live ----------
const readSql = async (name) => (await import("node:fs")).readFileSync(new URL(`../supabase/migrations/${name}`, import.meta.url), "utf8");
const chicagoDay = (plusDays = 0) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago" }).format(new Date(Date.now() + plusDays * 86400_000));

// Fix 1: a deposit paid the day before the visit still gets "You're booked".
test("'You're booked' says today or tomorrow when the visit is that close", async () => {
  const facts = { business: "Studio Rowe", service: "Silk press", time: "14:30:00", link: "L" };
  assert.equal(
    texts.confirmationText({ ...facts, date: "2026-12-03", today: "2026-12-02" }),
    "Studio Rowe via Clientele: You're booked for Silk press tomorrow at 2:30 PM. Manage or cancel: L"
  );
  assert.equal(
    texts.confirmationText({ ...facts, date: "2026-12-02", today: "2026-12-02" }),
    "Studio Rowe via Clientele: You're booked for Silk press today at 2:30 PM. Manage or cancel: L"
  );
  assert.equal(
    texts.confirmationText({ ...facts, date: "2026-12-10", today: "2026-12-02" }),
    "Studio Rowe via Clientele: You're booked for Silk press on Thu Dec 10 at 2:30 PM. Manage or cancel: L"
  );
  // Without a day to compare with, the date as before.
  assert.match(texts.confirmationText({ ...facts, date: "2026-12-10" }), /for Silk press on Thu Dec 10 at 2:30 PM\./);
  assert.match(texts.movedText({ ...facts, date: "2026-12-03", today: "2026-12-02" }), /Your Silk press is now tomorrow at 2:30 PM\. Manage: L$/);
  assert.match(texts.movedText({ ...facts, date: "2026-12-10" }), /Your Silk press is now Thu Dec 10 at 2:30 PM\./);

  // The every-minute check uses the business's own today.
  useDb({
    tables: { text_consents: [] },
    rpc: { booking_due_texts: () => [dueRow({ booking_date: chicagoDay(0) })], booking_claim_text: true },
  });
  assert.equal((await server.runBookingTexts()).sent, 1);
  assert.match(sent[0].body, /You're booked for Silk press today at 2:30 PM\./);
});

test("the due-texts query: an unsent 'You're booked' wins over the reminder, and counts as it within 24 hours", async () => {
  const sql = await readSql("0086_text_fixes.sql");
  // The confirmation is picked first when both are due.
  assert.match(sql, /case when c\.confirmation_due then 'confirmation' else 'reminder' end/);
  assert.match(sql, /where c\.confirmation_due or c\.reminder_due/);
  // A deposit paid lately counts as recent.
  assert.match(sql, /greatest\(b\.created_at, b\.confirmation_sent_at, b\.deposit_paid_at\) as confirmed_lately_at/);
  // The claim marks the reminder done for any confirmation within 26 hours of the visit
  // (a little over the reminder's 24, so a reminder never follows minutes after it).
  const claim = sql.slice(sql.indexOf("function public.booking_claim_text"), sql.indexOf("revoke execute on function public.booking_due_texts"));
  assert.equal((claim.match(/at time zone s\.timezone <= now\(\) \+ interval '26 hours'/g) || []).length, 2);
  assert.doesNotMatch(claim, />= \(b\.booking_date \+ b\.start_time\) at time zone s\.timezone - interval '24 hours'/);
});

// Fix 2: the business moves a visit.
test("a standing visit the business moves gets a 'moved' text afterwards; a failed move texts nobody", async () => {
  const { moveStandingVisit } = await import("../app/(studio)/dashboard/standing/actions.js");
  const form = () => {
    const f = new FormData();
    for (const [k, v] of Object.entries({ id: "b1", date: chicagoDay(9), time: "14:30" })) f.set(k, v);
    return f;
  };
  const booking = {
    id: "b1",
    client_phone: "(312) 555-0199",
    service_name: "Silk press",
    booking_date: chicagoDay(1),
    start_time: "14:30:00",
    cancel_token: TOKEN,
    text_consent_at: "2026-12-01T00:00:00Z",
    stylist: { slug: "studio-rowe", business_name: "Studio Rowe", timezone: "America/Chicago" },
  };
  const tick = () => new Promise((done) => setTimeout(done, 30));

  useDb({ user: { id: "s1" }, tables: { bookings: [booking], text_consents: [] }, rpc: { standing_move: null, booking_moved_texted: null } });
  const r = await moveStandingVisit(null, form());
  assert.ok(r.success);
  await tick();
  assert.equal(sent.length, 1);
  assert.match(sent[0].body, /^Studio Rowe via Clientele: Your Silk press is now tomorrow at 2:30 PM\. Manage: https:\/\/www\.clientelesuite\.com\/v\//);
  assert.ok(rpcCalls.some((c) => c.name === "booking_moved_texted" && c.args.p_booking_id === "b1"));

  // The move fails (no standing_move here): no text.
  useDb({ user: { id: "s1" }, tables: { bookings: [booking], text_consents: [] } });
  assert.ok((await moveStandingVisit(null, form())).error);
  await tick();
  assert.equal(sent.length, 1);

  // No consent, no text.
  useDb({ user: { id: "s1" }, tables: { bookings: [{ ...booking, text_consent_at: null }], text_consents: [] }, rpc: { standing_move: null } });
  assert.ok((await moveStandingVisit(null, form())).success);
  await tick();
  assert.equal(sent.length, 1);
});

test("only the database can say a visit moved, so the browser can't set off extra reminders", async () => {
  const sql = await readSql("0086_text_fixes.sql");
  const guard = sql.slice(sql.indexOf("function public.bookings_text_consent_guard"), sql.indexOf("drop trigger if exists bookings_text_consent_guard"));
  // From the browser: never set, never changed.
  assert.match(guard, /if current_user in \('anon', 'authenticated'\) then[\s\S]*new\.text_moved_at := null;\s+new\.rescheduled_at := null;/);
  assert.match(guard, /new\.text_moved_at := old\.text_moved_at;\s+new\.rescheduled_at := old\.rescheduled_at;/);
  // The database moving a visit notes when.
  assert.match(guard, /elsif tg_op = 'UPDATE'\s+and \(new\.booking_date is distinct from old\.booking_date\s+or new\.start_time is distinct from old\.start_time\) then\s+new\.text_moved_at := now\(\);/);
  // The consent rules from 0085 are all still there.
  assert.match(guard, /new\.text_consent_at := old\.text_consent_at;/);
  assert.match(guard, /new\.text_consent_at > now\(\)/);
  assert.match(guard, /phone_key\(new\.client_phone\) is distinct from public\.phone_key\(old\.client_phone\)/);
  // Reminders and confirmations go by that, not by rescheduled_at alone.
  assert.match(sql, /greatest\(b\.text_moved_at, b\.rescheduled_at\) as moved_at/);
  assert.match(sql, /public\.text_reminder_due\(d\.starts_at, d\.set_at, d\.moved_at, d\.text_reminded_for, d\.text_reminded_at\)/);
  assert.match(sql, /d\.text_confirmed_at is null\s+and d\.moved_at is null/);
  // The app sends the business's "moved" text after the action answers.
  const actions = (await import("node:fs")).readFileSync(new URL("../app/(studio)/dashboard/standing/actions.js", import.meta.url), "utf8");
  assert.match(actions, /rpc\("standing_move"[\s\S]{0,700}textLater\(\(\) => textBookingMoved\(\{ id \}\)\)/);
});

// Fix 3: standing visits.
test("standing visits keep the client's 'Text me' from the series' earlier booking, never past a STOP or a new number", async () => {
  const sql = await readSql("0086_text_fixes.sql");
  const fn = sql.slice(sql.indexOf("function public.standing_text_consent"), sql.indexOf("revoke execute on function public.standing_text_consent"));
  assert.match(fn, /security definer/);
  assert.match(fn, /public\.phone_key\(b\.client_phone\) = public\.phone_key\(p_phone\)/);
  assert.match(fn, /t\.opted_out_at >= b\.text_consent_at/);
  assert.match(fn, /b\.standing_series_id = ss\.id/);
  assert.match(fn, /b\.client_id = ss\.client_id\s+and b\.service_id = ss\.service_id\s+and b\.created_at <= ss\.created_at/);
  // The fill saves it on each new visit (as the database, which the guard allows).
  const fill = sql.slice(sql.indexOf("function public.standing_fill"), sql.indexOf("revoke execute on function public.standing_fill"));
  assert.match(fill, /security definer/);
  assert.match(fill, /v_text_consent := public\.standing_text_consent\(v_series\.id, coalesce\(v_client\.phone, ''\)\)/);
  assert.match(fill, /standing_series_id, standing_date, text_consent_at\s*\)/);
  assert.match(fill, /v_series\.id, v_date, v_text_consent\s*\)/);
  // A week ahead, even with no email to set confirmation_sent_at.
  assert.match(sql, /else d\.starts_at <= now\(\) \+ interval '7 days'\s+and \(d\.confirmed_lately_at > now\(\) - interval '1 day'\s+or d\.starts_at > now\(\) \+ interval '6 days'\)/);
});

// Fix 4: at most 5 texts a day to one number.
test("a number past 5 texts in a day is skipped quietly; the limit is checked before Twilio, in the database", async () => {
  useDb({ tables: { text_consents: [] }, rpc: { text_number_cap_ok: false } });
  const r = await server.sendClientText({ phone: "(312) 555-0199", body: "x", consentAt: new Date().toISOString(), kind: "reminder" });
  assert.deepEqual(r, { skipped: "capped" });
  assert.equal(sent.length, 0);
  const call = rpcCalls.find((c) => c.name === "text_number_cap_ok");
  assert.deepEqual(call.args, { p_phone: "+13125550199", p_max: 5 });
  assert.equal(server.TEXTS_PER_NUMBER_PER_DAY, 5);

  // Before the 0086 SQL there's no limit to check: nothing is sent.
  useDb({ tables: { text_consents: [] }, rpc: { text_number_cap_ok: undefined } });
  const early = await server.sendClientText({ phone: "(312) 555-0199", body: "x", consentAt: new Date().toISOString() });
  assert.ok(early.skipped);
  assert.equal(sent.length, 0);

  // Under the limit: counted, then sent.
  useDb({ tables: { text_consents: [] } });
  assert.deepEqual(await server.sendClientText({ phone: "(312) 555-0199", body: "x", consentAt: new Date().toISOString() }), { ok: true });
  assert.equal(sent.length, 1);
  assert.equal(rpcCalls.filter((c) => c.name === "text_number_cap_ok").length, 1);
});

test("a capped booking text is dropped (marked done, not retried every minute) and the run carries on", async () => {
  const claimed = new Set();
  useDb({
    tables: { text_consents: [] },
    rpc: {
      booking_due_texts: () => [dueRow(), dueRow({ booking_id: "b2", client_phone: "(416) 555-0123" })].filter((r) => !claimed.has(r.booking_id)),
      booking_claim_text: ({ p_booking_id }) => (claimed.has(p_booking_id) ? false : (claimed.add(p_booking_id), true)),
      text_number_cap_ok: ({ p_phone }) => p_phone !== "+13125550199",
    },
  });
  const first = await server.runBookingTexts();
  assert.equal(first.sent, 1);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, "+14165550123");
  // Next minute: nothing is tried again for the capped number.
  assert.equal((await server.runBookingTexts()).sent, 0);
  assert.equal(sent.length, 1);
});

test("a capped waitlist text is noted as such; the Control Room's test text doesn't use the client limit", async () => {
  Object.assign(process.env, { RESEND_API_KEY: "test-only", EMAIL_FROM: "Clientele <hi@example.invalid>" });
  const offers = [{ id: "o1", slot_date: "2026-12-11", slot_time: "09:00:00", end_time: "10:30:00", claim_token: TOKEN }];
  const unmarked = [];
  useDb({
    tables: { stylists: [{ id: "s1" }], text_consents: [], waitlist_entries: [{ id: "w1", text_consent_at: "2026-12-01T00:00:00Z" }] },
    rpc: {
      waitlist_process: () => [{ entry_id: "w1", stylist_id: "s1", slug: "studio-rowe", manage_token: TOKEN, name: "Maya", business_name: "Studio Rowe", service_name: "Silk press", deposit_cents: 0, regular: false, offers, email: null, phone: "(312) 555-0199" }],
      waitlist_unmark: (a) => (unmarked.push(a), null),
      text_number_cap_ok: false,
    },
  });
  await runWaitlist("s1", BASE);
  assert.equal(sent.length, 0);
  assert.equal(unmarked.length, 1);
  assert.match(unmarked[0].p_error, /5 texts today/);

  const src = (await import("node:fs")).readFileSync(new URL("../app/(studio)/dashboard/admin/control/actions.js", import.meta.url), "utf8");
  assert.doesNotMatch(src, /text_number_cap_ok|sendClientText/);
});

test("the 5-a-day limit: one database step that checks and counts, kept from the browser", async () => {
  const sql = await readSql("0086_text_fixes.sql");
  const fn = sql.slice(sql.indexOf("function public.text_number_cap_ok"));
  assert.match(fn, /security definer/);
  assert.match(fn, /set search_path = ''/);
  assert.match(fn, /pg_advisory_xact_lock\(hashtext\('text_send_log:' \|\| v_phone\)\)/);
  assert.match(fn, /sent_at >= now\(\) - interval '24 hours'/);
  assert.match(fn, /if v_count >= greatest\(coalesce\(p_max, 5\), 0\) then\s+return false;/);
  assert.match(fn, /insert into public\.text_send_log \(phone\) values \(v_phone\);\s+return true;/);
  assert.match(sql, /alter table public\.text_send_log enable row level security;/);
  assert.match(sql, /revoke all on public\.text_send_log from anon, authenticated;/);
  assert.match(sql, /revoke execute on function public\.text_number_cap_ok\(text, integer\) from public, anon, authenticated;/);
  // The app checks it before every client text, before Twilio.
  const src = (await import("node:fs")).readFileSync(new URL("../lib/textsServer.js", import.meta.url), "utf8");
  assert.ok(src.indexOf('rpc("text_number_cap_ok"') > 0);
  assert.ok(src.indexOf('rpc("text_number_cap_ok"') < src.indexOf("await sendText("));
});
