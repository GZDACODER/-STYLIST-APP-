// Every email the app sends, made by the app's own code with made-up data,
// for tests/emails.test.mjs (and to render them for a look). Nothing is
// sent: Supabase and Next are stand-ins (./stubs), and fetch is replaced so
// the Resend request is caught here instead of leaving the machine. Import
// ./registerEmailLoader.mjs before this file.
//
// renderEmailSamples() -> [{ name, who, subject, html, text, to, from }]

const PRO_ID = "11111111-1111-4111-8111-111111111111";
const CHAIR_ID = "22222222-2222-4222-8222-222222222222";
const SERVICE_ID = "33333333-3333-4333-8333-333333333333";
const TOKEN = "a".repeat(64);
const TOKEN_B = "b".repeat(64);
const SITE = "https://www.clientelesuite.com";

function setEnv() {
  Object.assign(process.env, {
    RESEND_API_KEY: "test-only-not-a-key",
    EMAIL_FROM: "Clientele <hello@example.invalid>",
    SUPABASE_SECRET_KEY: "test-only-not-a-key",
    NEXT_PUBLIC_SITE_URL: SITE,
    VERCEL_PROJECT_PRODUCTION_URL: "www.clientelesuite.com",
    ADMIN_EMAILS: "owner@example.com",
  });
  delete process.env.TEXT_MESSAGES;
  delete process.env.STRIPE_SECRET_KEY;
}

// Catches what would have gone to Resend; anything else is refused.
function stubFetch() {
  globalThis.__sent = [];
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    if (u.startsWith("https://api.resend.com/")) {
      const body = JSON.parse(init.body);
      globalThis.__sent.push(...[].concat(body));
      return new Response(JSON.stringify({ id: "test" }), { status: 200 });
    }
    throw new Error(`The email samples never reach the network (asked for ${u}).`);
  };
}

const pro = { id: PRO_ID, email: "maya@example.com" };
const stylistRow = {
  id: PRO_ID,
  slug: "maya-cuts",
  handle: "maya",
  business_name: "Maya Cuts",
  first_name: "Maya",
  reply_email: "maya@example.com",
  timezone: "America/Chicago",
  business_type: "stylist",
  modules: null,
  notify: {},
  profile_on: true,
};

function useDb(db) {
  globalThis.__emailDb = { users: [pro, { id: CHAIR_ID, email: "jordan@example.com" }], user: pro, ...db };
}

function form(fields) {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
}

// Runs fn and returns the emails it sent.
async function capture(fn) {
  globalThis.__sent = [];
  await fn();
  return globalThis.__sent.splice(0);
}

const bookingRow = (x = {}) => ({
  kind: "confirmation",
  booking_id: "b1",
  stylist_id: PRO_ID,
  slug: "maya-cuts",
  cancel_token: TOKEN,
  client_name: "Taura Jones",
  client_email: "taura@example.com",
  client_phone: "(312) 555-0142",
  business_name: "Maya Cuts",
  service_name: "Silk press",
  booking_date: "2026-12-10",
  start_time: "10:00:00",
  end_time: "11:30:00",
  timezone: "America/Chicago",
  price_cents: 8500,
  deposit_cents: 2000,
  deposit_status: "paid",
  cancellation_policy: "Cancel at least 24 hours ahead to get your deposit back.",
  pro_code: "MAYA42",
  standing: false,
  ...x,
});

// The app logs each email it sends; quiet while the samples are made.
export async function renderEmailSamples({ quiet = true } = {}) {
  const saved = { log: console.log, error: console.error, warn: console.warn };
  if (quiet) console.log = console.error = console.warn = () => {};
  try {
    return await renderAll();
  } finally {
    Object.assign(console, saved);
  }
}

async function renderAll() {
  setEnv();
  stubFetch();
  const out = [];
  const add = (name, who, messages) => {
    if (!messages.length) throw new Error(`${name}: nothing was sent`);
    messages.forEach((m, i) =>
      out.push({ name: messages.length > 1 ? `${name}-${i + 1}` : name, who: Array.isArray(who) ? who[i] : who, ...m, to: [].concat(m.to)[0] })
    );
  };
  const direct = (m) => [{ ...m, to: [m.to], reply_to: m.replyTo }];

  const booking = await import("@/lib/bookingEmails");
  const { offerEmail, emailStylistCancellation } = await import("@/lib/waitlist");
  const client = await import("@/lib/clientEmails");
  const { templateFor } = await import("@/lib/templates");
  const { wrapupEmail } = await import("@/lib/wrapupEmails");
  const { weeklySummaryEmail } = await import("@/lib/weeklySummary");
  const plan = await import("@/lib/planReminders");
  const { onboardingEmail } = await import("@/lib/onboardingEmails");
  const { helpOpenedEmail, helpDoneEmail } = await import("@/lib/helpEmails");

  useDb({ tables: { stylists: [stylistRow] } });

  // ----- To clients -----
  add("booking-confirmed", "client", direct(booking.bookingEmail(bookingRow(), SITE, "maya@example.com")));
  add("booking-reminder", "client", direct(booking.bookingEmail(bookingRow({ kind: "reminder", deposit_status: "none", deposit_cents: 0 }), SITE, "maya@example.com")));
  add(
    "booking-standing-deposit-due",
    "client",
    direct(booking.bookingEmail(bookingRow({ standing: true, interval_weeks: 4, deposit_status: "unpaid", pro_code: null }), SITE, "maya@example.com"))
  );
  add(
    "standing-setup",
    "client",
    direct(
      booking.standingSetupEmail(
        {
          ...bookingRow(),
          weekday: 2,
          interval_weeks: 4,
          deposit_mode: "each",
          next_dates: [
            { date: "2026-12-08", time: "10:00:00", cancel_token: TOKEN },
            { date: "2027-01-05", time: "10:00:00", cancel_token: TOKEN_B },
            { date: "2027-02-02", time: "10:00:00", cancel_token: TOKEN_B },
          ],
        },
        SITE,
        "maya@example.com"
      )
    )
  );
  add(
    "booking-moved",
    ["client", "pro"],
    await capture(() =>
      booking.emailReschedule(bookingRow({ old_date: "2026-12-09", old_start: "14:00:00", reschedule_count: 1 }))
    )
  );
  add("deposit-refunded", "client", await capture(() => booking.emailDepositRefunded(bookingRow())));
  add("cancelled-by-pro", "client", await capture(() => booking.emailBookingCancelled(bookingRow(), { standing: true })));
  add("cancelled-by-client", "client", await capture(() => booking.emailBookingCancelled(bookingRow(), { byClient: true })));

  const offers = [
    ["2026-12-11", "09:00:00", "10:30:00"],
    ["2026-12-11", "13:00:00", "14:30:00"],
    ["2026-12-12", "10:00:00", "11:30:00"],
    ["2026-12-14", "15:00:00", "16:30:00"],
    ["2026-12-15", "09:00:00", "10:30:00"],
    ["2026-12-16", "09:00:00", "10:30:00"],
  ].map(([slot_date, slot_time, end_time], i) => ({ id: `o${i}`, slot_date, slot_time, end_time, claim_token: TOKEN }));
  const entry = (x = {}) => ({
    entry_id: "w1",
    stylist_id: PRO_ID,
    slug: "maya-cuts",
    manage_token: TOKEN,
    name: "Taura Jones",
    email: "taura@example.com",
    business_name: "Maya Cuts",
    service_name: "Silk press",
    deposit_cents: 2000,
    regular: true,
    offers,
    ...x,
  });
  add("waitlist-offer", "client", direct(offerEmail(entry(), SITE, "maya@example.com")));
  add("waitlist-offer-one-time", "client", direct(offerEmail(entry({ regular: false, deposit_cents: 0, offers: offers.slice(0, 1) }), SITE, "maya@example.com")));

  const visit = {
    booking_id: "b1",
    client_id: "c1",
    stylist_id: PRO_ID,
    client_name: "Taura Jones",
    client_email: "taura@example.com",
    business_name: "Maya Cuts",
    service_name: "Silk press",
    cancel_token: TOKEN,
    pro_code: "MAYA42",
    slug: "maya-cuts",
    aftercare: "Sleep on a silk pillowcase.\nNo heat for 3 days, and wrap it at night.",
    birthday_perk: "15% off any visit this month",
    day: 1,
    project_title: "Fine-line peony",
  };
  add("after-visit", "client", direct(client.afterVisitEmail(visit, "maya@example.com", { ...templateFor("barber"), slug: "maya-cuts" })));
  add("healing-check-in", "client", direct(client.healingEmail({ ...visit, service_name: "Half sleeve session" }, "maya@example.com", { ...templateFor("tattoo"), slug: "maya-cuts" })));
  add("birthday", "client", direct(client.birthdayEmail(visit, "maya@example.com")));
  add("birthday-rewards-member", "client", direct(client.birthdayEmail({ ...visit, rewards_id: "R-1004" }, "maya@example.com")));

  // Rewards program (0087 SQL): the invite from the every-minute job, and
  // "You're in" when a client joins on their client home.
  const { runRewardsInvites } = await import("@/lib/rewardsEmails");
  const inviteRow = {
    client_id: "c1",
    stylist_id: PRO_ID,
    client_email: "taura@example.com",
    client_name: "Taura Jones",
    client_phone: "+15550100123",
    business_name: "Maya Cuts",
    slug: "maya-cuts",
    pro_code: "MAYA42",
    invite_text: "",
    regular_perks: "A free deep condition every 5th visit",
    birthday_perk: "15% off any visit this month",
  };
  useDb({ tables: { stylists: [stylistRow] }, rpc: { rewards_invites_claim: [inviteRow], rewards_invite_sent: null, rewards_invite_release: null } });
  add("rewards-invite", "client", await capture(() => runRewardsInvites()));
  useDb({
    tables: { stylists: [stylistRow] },
    rpc: { rewards_invites_claim: [{ ...inviteRow, invite_text: "You've been with us a while now.\nJoin and get a free fringe trim each visit.", regular_perks: "", birthday_perk: "" }], rewards_invite_sent: null, rewards_invite_release: null },
  });
  add("rewards-invite-own-words", "client", await capture(() => runRewardsInvites()));
  const clientActions = await import("@/app/client/actions");
  useDb({
    tables: { stylists: [stylistRow] },
    rpc: {
      client_rewards_join: [
        {
          rewards_id: "R-1001",
          joined: true,
          stylist_id: PRO_ID,
          client_email: "taura@example.com",
          client_name: "Taura Jones",
          business_name: "Maya Cuts",
          slug: "maya-cuts",
          pro_code: "MAYA42",
          birthday: "03-07",
          birthday_perk: "15% off any visit this month",
        },
      ],
    },
  });
  add("rewards-welcome", "client", await capture(() => clientActions.joinRewards("CL-7KQ4", "Taura Jones", 3, 7)));

  // Gift card: the recipient, the buyer and the pro.
  const { finalizeGiftSession } = await import("@/lib/giftCards");
  useDb({
    tables: {
      stylists: [stylistRow],
      gift_cards: [
        {
          id: "g1",
          amount_cents: 7500,
          code: "GIFT-7Q2M",
          buyer_name: "Dana Lee",
          buyer_email: "dana@example.com",
          recipient_name: "Taura Jones",
          recipient_email: "taura@example.com",
          message: "Happy birthday! Treat yourself.\nLove, Dana",
          stylist: stylistRow,
        },
      ],
    },
  });
  add(
    "gift-card",
    ["client", "client", "pro"],
    await capture(() => finalizeGiftSession({ metadata: { gift_card_id: "g1" }, payment_status: "paid", payment_intent: "pi_1" }))
  );

  // "Forgot your ID": the client's ID codes.
  useDb({
    rpc: {
      rate_ok: true,
      client_pros_for_email: [
        { client_name: "Taura Jones", business_name: "Maya Cuts", pro_code: "MAYA42" },
        { client_name: "Taura Jones", business_name: "North Side Barbers", pro_code: "NSB117" },
      ],
    },
  });
  add("client-id-codes", "client", await capture(() => clientActions.forgotProCode("taura@example.com")));

  // Opening alerts: confirm code, then the alert itself.
  const followers = await import("@/lib/followers");
  useDb({ tables: { profile_followers: [] } });
  add(
    "opening-alerts-code",
    "client",
    await capture(() =>
      followers.startFollowing({ stylist: stylistRow, name: "Taura Jones", email: "taura@example.com", wants: "all", days: [], parts: [], serviceIds: [] })
    )
  );
  useDb({
    tables: {
      stylists: [stylistRow],
      follower_alert_runs: [
        {
          id: "r1",
          stylist_id: PRO_ID,
          audience: "regulars",
          slots: [
            { date: "2026-12-11", time: "09:00" },
            { date: "2026-12-11", time: "13:00" },
            { date: "2026-12-12", time: "10:00" },
          ],
        },
      ],
      profile_followers: [{ id: "f1", name: "Taura Jones", email: "taura@example.com", wants: "all", token: TOKEN, alerts_sent: 0 }],
      clients: [{ email: "taura@example.com" }],
      services: [],
    },
  });
  add("opening-alert", "client", await capture(() => followers.sendDueAlerts()));

  // A request (tattoo-style): the client's receipt and the pro's note.
  const bookActions = await import("@/app/book/actions");
  useDb({
    rpc: { rate_ok: true },
    tables: {
      stylists: [stylistRow],
      services: [{ id: SERVICE_ID, name: "Custom tattoo", stylist: { id: PRO_ID, slug: "maya-cuts", business_name: "Maya Cuts" } }],
      booking_requests: [{ id: "rq1" }],
    },
  });
  add(
    "booking-request",
    ["pro", "client"],
    await capture(() =>
      bookActions.sendRequest({
        slug: "maya-cuts",
        serviceId: SERVICE_ID,
        name: "Taura Jones",
        email: "taura@example.com",
        idea: "A small fine-line peony on my inner arm, about the size of a palm.",
        placement: "Inner left forearm",
        size: "About 3 inches",
      })
    )
  );

  // Approved and declined requests (from the pro's Requests tab).
  const requests = await import("@/app/(studio)/dashboard/requests/actions");
  useDb({
    tables: {
      stylists: [stylistRow],
      booking_requests: [{ id: "rq1", status: "new", service_id: SERVICE_ID, service_name: "Custom tattoo", client_name: "Taura Jones", client_email: "taura@example.com" }],
      services: [{ id: SERVICE_ID, name: "Fine-line tattoo, 2 hours" }],
    },
  });
  add("request-approved", "client", await capture(() => requests.approveRequest(null, form({ id: "rq1", service_id: SERVICE_ID, note: "Love this idea. Bring a reference photo if you have one." }))));
  add("request-declined", "client", await capture(() => requests.declineRequest(null, form({ id: "rq1", note: "I'm fully booked for custom work until spring." }))));

  // A balance reminder, a win-back invite, a parent note and a look request.
  const money = await import("@/app/(studio)/dashboard/money/actions");
  useDb({
    tables: {
      stylists: [stylistRow],
      bookings: [{ id: "b1", client_name: "Taura Jones", client_email: "taura@example.com", service_name: "Silk press", booking_date: "2026-11-20" }],
    },
  });
  add("payment-reminder", "client", await capture(() => money.remindBalance(null, form({ id: "b1", owed: "45" }))));

  const reports = await import("@/app/(studio)/dashboard/reports/actions");
  useDb({ tables: { stylists: [stylistRow], clients: [{ id: "c1", name: "Taura Jones", email: "taura@example.com" }] } });
  add("invite-back", "client", await capture(() => reports.inviteBack(null, form({ id: "c1", note: "We've got new evening hours on Thursdays." }))));

  // Retention (0088 SQL): a message template sent from a client card, and
  // the automatic review request (the app's wording, then the pro's own).
  const messageActions = await import("@/app/(studio)/dashboard/clients/messageActions");
  const mt = await import("@/lib/messageTemplates");
  const CLIENT_ID = "44444444-4444-4444-8444-444444444444";
  const cardValues = { first_name: "Taura", business: "Maya Cuts", last_service: "Silk press", last_visit: "Oct 20", due_date: "Tue, Dec 1", booking_link: `${SITE}/book/maya-cuts` };
  const cardWords = (key) => {
    const t = mt.templateByKey(key);
    return { key, subject: mt.fillTemplate(t.subject, cardValues).text, body: mt.fillTemplate(t.body, cardValues, { keep: ["review_link"] }).text };
  };
  useDb({
    tables: {
      stylists: [stylistRow],
      clients: [{ id: CLIENT_ID, name: "Taura Jones", email: "taura@example.com" }],
      bookings: [{ cancel_token: TOKEN, booking_date: "2026-12-01", end_time: "11:30:00", outcome: "completed_paid" }],
    },
    rpc: { message_send_start: { ok: true, id: "m1" }, message_send_done: null },
  });
  add("client-message-due", "client", await capture(() => messageActions.sendClientMessage({ clientId: CLIENT_ID, ...cardWords("due") })));
  add("client-message-review", "client", await capture(() => messageActions.sendClientMessage({ clientId: CLIENT_ID, ...cardWords("review") })));

  const { runReviewRequests } = await import("@/lib/messageEmails");
  const reviewRow = {
    client_id: "c1",
    stylist_id: PRO_ID,
    booking_id: "b1",
    client_email: "taura@example.com",
    client_name: "Taura Jones",
    business_name: "Maya Cuts",
    slug: "maya-cuts",
    pro_code: "MAYA42",
    cancel_token: TOKEN,
    service_name: "Silk press",
    booking_date: "2026-12-10",
    business_type: "stylist",
    modules: null,
    subject: "",
    body: "",
  };
  useDb({ tables: { stylists: [stylistRow] }, rpc: { review_requests_claim: [reviewRow], review_request_sent: null, review_request_release: null } });
  add("review-request", "client", await capture(() => runReviewRequests()));
  useDb({
    tables: { stylists: [stylistRow] },
    rpc: {
      review_requests_claim: [{ ...reviewRow, subject: "A quick favour, {first_name}?", body: "Hi {first_name},\n\nIf you loved your {last_service}, a short review would mean the world to me.\n\nMaya" }],
      review_request_sent: null,
      review_request_release: null,
    },
  });
  add("review-request-own-words", "client", await capture(() => runReviewRequests()));

  const parent = await import("@/app/(studio)/dashboard/wrapup/parentNoteActions");
  useDb({
    tables: {
      stylists: [{ ...stylistRow, business_name: "Bright Path Tutoring", business_type: "tutor" }],
      bookings: [
        { id: "b1", client_id: "c1", client_name: "Leo Park", service_name: "Algebra session", booking_date: "2026-12-01", client: { guardian_name: "Ana Park", guardian_email: "ana@example.com" } },
      ],
    },
  });
  add(
    "parent-note",
    "client",
    await capture(() => parent.saveParentNote(null, form({ id: "b1", send: "true", note: "Leo nailed two-step equations today.\nHomework: page 42, questions 1 to 10." })))
  );

  const look = await import("@/app/(studio)/dashboard/settings/lookActions");
  useDb({
    tables: {
      stylists: [stylistRow],
      bookings: [{ id: "b1", client_name: "Taura Jones", client_email: "taura@example.com", service_name: "Silk press", cancel_token: TOKEN, look_photo_path: "x.jpg" }],
    },
  });
  add("look-consent", "client", await capture(() => look.askLookConsent(null, form({ id: "b1" }))));

  // Signed waiver (client) uses a real PDF made from a sample signature.
  const { finishWaiver } = await import("@/lib/waivers");
  const QR = (await import("qrcode")).default;
  const png = Buffer.from((await QR.toDataURL("signature")).split(",")[1], "base64");
  useDb({ rpc: { intake_attach_signature: null } });
  add(
    "signed-waiver",
    "client",
    await capture(() =>
      finishWaiver({
        stylistId: PRO_ID,
        responseId: "resp1",
        businessName: "Maya Cuts",
        waiverText: "I understand the risks of this service.",
        signerName: "Taura Jones",
        png,
        email: "taura@example.com",
      })
    )
  );

  // ----- To pros -----
  // The optional Monday client list (0088 SQL): one due, one gone quiet, a
  // new Regular with their rewards invite, and a member's birthday.
  const { runRetentionWeekly } = await import("@/lib/retentionWeekly");
  const cl = (n) => `55555555-0000-4000-8000-00000000000${n}`;
  const visitAt = (id, client, date, extra = {}) => ({ id, client_id: client, stylist_id: PRO_ID, booking_date: date, start_time: "10:00:00", status: "confirmed", outcome: "completed_paid", service_name: "Silk press", ...extra });
  useDb({
    tables: {
      stylists: [stylistRow],
      clients: [
        { id: cl(1), stylist_id: PRO_ID, name: "Ana Ruiz", email: "ana@example.com", status: "regular", birthday: null, usual_gap_days: null },
        { id: cl(2), stylist_id: PRO_ID, name: "Bo Chen", email: "bo@example.com", status: "new", birthday: null, usual_gap_days: null },
        { id: cl(3), stylist_id: PRO_ID, name: "Leah Kim", email: "leah@example.com", status: "regular", birthday: null, usual_gap_days: null },
        { id: cl(4), stylist_id: PRO_ID, name: "Taura Jones", email: "taura@example.com", status: "regular", birthday: "12-22", usual_gap_days: null },
      ],
      bookings: [
        visitAt("v1", cl(1), "2026-08-01"),
        visitAt("v2", cl(1), "2026-09-12"),
        visitAt("v3", cl(1), "2026-10-24"),
        visitAt("v4", cl(2), "2026-05-01", { service_name: "Trim" }),
        visitAt("v5", cl(2), "2026-06-01", { service_name: "Trim" }),
        visitAt("v6", cl(3), "2026-12-01"),
        visitAt("v7", cl(4), "2026-11-20"),
        visitAt("v8", cl(4), "2026-12-20", { outcome: null }),
      ],
      rewards_invites: [{ client_id: cl(3), stylist_id: PRO_ID, queued_at: "2026-12-10T15:00:00Z", sent_at: "2026-12-10T15:01:00Z", dismissed_at: null }],
      rewards_members: [{ client_id: cl(4), stylist_id: PRO_ID }],
    },
    rpc: {
      retention_weekly_claim: [
        { stylist_id: PRO_ID, week: "2026-12-14", business_name: "Maya Cuts", first_name: "Maya", timezone: "America/Chicago", slug: "maya-cuts", rewards_on: true, business_type: "stylist", modules: null, now_local: "2026-12-14T08:01" },
      ],
      retention_weekly_done: null,
      retention_weekly_release: null,
    },
  });
  add("pro-monday-client-list", "pro", await capture(() => runRetentionWeekly()));

  // The optional quarterly tax reminder (0089 SQL): 7 days before Jan 15,
  // for the Sep to Dec quarter, with what was set aside.
  const { runTaxReminders } = await import("@/lib/taxReminders");
  useDb({
    tables: {
      stylists: [stylistRow],
      bookings: [
        { id: "t1", stylist_id: PRO_ID, booking_date: "2026-10-03", start_time: "10:00:00", status: "confirmed", outcome: "completed_paid", price_cents: 120000, deposit_cents: 0, deposit_status: "none", deposit_paid_at: null, service_name: "Silk press" },
      ],
      payments: [{ id: "p1", stylist_id: PRO_ID, booking_id: "t1", kind: "tip", method: "cash", amount_cents: 20000, paid_on: "2026-10-03", note: null }],
      expenses: [{ id: "e1", stylist_id: PRO_ID, spent_on: "2026-11-02", paid_to: "Sally Beauty", category: "supplies", amount_cents: 40000, method: "card", note: null, receipt_path: null }],
      mileage_trips: [],
      tax_payments: [],
      payment_links: [],
      gift_cards: [],
      clientele_charges: [],
    },
    rpc: {
      tax_reminder_claim: [
        { stylist_id: PRO_ID, due_date: "2027-01-15", business_name: "Maya Cuts", first_name: "Maya", timezone: "America/Chicago", set_aside_percent: 25, today_local: "2027-01-08" },
      ],
      tax_reminder_done: null,
      tax_reminder_release: null,
    },
  });
  add("pro-tax-reminder", "pro", await capture(() => runTaxReminders()));

  useDb({ tables: { stylists: [stylistRow] } });
  add("pro-client-cancelled", "pro", await capture(() => emailStylistCancellation(bookingRow())));

  useDb({
    tables: { stylists: [stylistRow], bookings: [{ id: "b1", booked_by: "someone-else", stylist_id: PRO_ID }] },
    rpc: { standing_fill: 0, standing_setup_due: [], booking_due_emails: [bookingRow({ kind: "confirmation" })], booking_mark_email: null },
  });
  const sentByRun = await capture(() => booking.runBookingEmails());
  add("pro-new-booking", "pro", sentByRun.filter((m) => /^New booking/.test(m.subject)));

  add(
    "pro-wrap-up",
    "pro",
    direct(
      wrapupEmail(
        {
          stylist_id: PRO_ID,
          local_date: "2026-12-01",
          first_name: "Maya",
          business_name: "Maya Cuts",
          visits: [
            { start_time: "09:00:00", client_name: "Taura Jones", service_name: "Silk press", price_cents: 8500, deposit_cents: 2000, deposit_status: "paid" },
            { start_time: "11:00:00", client_name: "Jordan Ellis", service_name: "Trim", price_cents: 3500, deposit_cents: 0 },
            { start_time: "14:30:00", client_name: "Sam Rivera", service_name: "Color and cut", price_cents: 16000, deposit_cents: 4000, deposit_status: "unpaid" },
          ],
        },
        "maya@example.com",
        SITE
      )
    )
  );
  add(
    "pro-weekly-summary",
    "pro",
    direct(
      weeklySummaryEmail(
        {
          stylist_id: PRO_ID,
          first_name: "Maya",
          business_name: "Maya Cuts",
          week_start: "2026-11-23",
          week_end: "2026-11-29",
          visits: 18,
          booked_cents: 152000,
          deposits_cents: 36000,
          this_week: 14,
          this_week_cents: 118000,
          this_week_unpaid: 2,
          no_shows: 1,
          cancellations: 2,
          waitlist_fills: 2,
          new_clients: 3,
          unmarked: 2,
          owed_count: 1,
          owed_cents: 4500,
        },
        "maya@example.com",
        SITE
      )
    )
  );

  const late = await import("@/app/v/actions");
  useDb({ tables: { stylists: [stylistRow] }, rpc: { visit_running_late: [{ stylist_id: PRO_ID, client_name: "Taura Jones", minutes: 10, service_name: "Silk press", start_time: "10:00:00" }] } });
  add("pro-running-late", "pro", await capture(() => late.runningLateByLink(TOKEN, 10)));
  useDb({ tables: { stylists: [stylistRow] }, rpc: { client_running_late: [{ stylist_id: PRO_ID, client_name: "Taura Jones", minutes: 20, service_name: "Silk press", start_time: "10:00:00" }] } });
  add("pro-running-late-from-client-home", "pro", await capture(() => clientActions.runningLate("MAYA42", "b1", 20)));

  const { finalizePaymentLinkSession } = await import("@/lib/paymentLinksServer");
  useDb({
    tables: {
      stylists: [stylistRow],
      payment_links: [{ id: "pl1", stylist_id: PRO_ID, client_name: "Taura Jones", amount_cents: 6000, description: "Balance for your silk press", stylist: stylistRow }],
      payments: [],
    },
  });
  add(
    "pro-paid-by-link",
    "pro",
    await capture(() =>
      finalizePaymentLinkSession({ metadata: { payment_link_id: "pl1" }, payment_status: "paid", payment_intent: "pi_1", customer_details: { email: "taura@example.com", name: "Taura Jones" } })
    )
  );

  const { handleDispute } = await import("@/lib/disputes");
  const disputeBooking = { ...bookingRow(), id: "b1", status: "confirmed", outcome: null, deposit_paid_at: "2026-11-28T18:00:00Z", created_at: "2026-11-28T17:55:00Z", stylist: { business_name: "Maya Cuts" } };
  useDb({ tables: { stylists: [stylistRow], bookings: [disputeBooking], deposit_disputes: [] } });
  add(
    "dispute-opened",
    ["admin", "pro"],
    await capture(() =>
      handleDispute({ id: "dp_1", payment_intent: "pi_1", amount: 2000, reason: "fraudulent", status: "needs_response", evidence_details: { due_by: 1797033600 }, livemode: false }, "charge.dispute.created")
    )
  );
  add(
    "dispute-closed",
    ["admin", "pro"],
    await capture(() => handleDispute({ id: "dp_1", payment_intent: "pi_1", amount: 2000, reason: "fraudulent", status: "lost", livemode: false }, "charge.dispute.closed"))
  );

  const shops = await import("@/lib/shopsServer");
  useDb({
    tables: {
      stylists: [{ ...stylistRow, id: CHAIR_ID, business_name: "Jordan at the chair" }],
      shop_chairs: [{ id: "ch1", stylist_id: CHAIR_ID, status: "active", shop: { id: "s1", name: "North Side Barbers", owner_id: PRO_ID } }],
    },
  });
  add("pro-chair-left", "pro", await capture(() => shops.endChair("ch1", { stylistId: CHAIR_ID })));

  const shopActions = await import("@/app/(studio)/dashboard/shop/actions");
  useDb({ tables: { shops: [{ id: "s1", name: "North Side Barbers", owner_id: PRO_ID }], shop_chairs: [], help_sessions: [] } });
  add("shop-invite", "pro", await capture(() => shopActions.addChair(null, form({ name: "Jordan Ellis", email: "jordan@example.com" }))));

  const { logSupport } = await import("@/lib/support");
  useDb({ tables: { support_log: [] } });
  add("support-change", "pro", await capture(() => logSupport({ stylistId: PRO_ID, action: "Changed your Tuesday hours", detail: "Now 9 AM to 5 PM" })));
  add("help-opened", "pro", direct(helpOpenedEmail("maya@example.com")));
  add("help-done", "pro", direct(helpDoneEmail("maya@example.com", ["Added the service Beard trim ($25, 20 min)", "Changed your Tuesday hours to 9 AM to 5 PM"])));

  // Account emails (plan and getting started).
  const planRow = { stylist_id: PRO_ID, first_name: "Maya", business_name: "Maya Cuts", slug: "maya-cuts", trial_ends_at: new Date(Date.now() + 3 * 86400000).toISOString() };
  add("welcome", "pro", direct(plan.welcomeEmail(planRow, "maya@example.com", SITE)));
  add("trial-ending", "pro", direct(plan.trialEndingEmail(planRow, "maya@example.com", SITE)));
  add("trial-ended", "pro", direct(plan.pausedEmail({ ...planRow, trial_ends_at: new Date(Date.now() - 86400000).toISOString() }, "maya@example.com", SITE)));
  add("plan-paused", "pro", direct(plan.pausedEmail({ ...planRow, trial_ends_at: new Date(Date.now() - 90 * 86400000).toISOString() }, "maya@example.com", SITE)));
  add("payment-failed", "pro", direct(plan.paymentFailedEmail({ to: "maya@example.com", businessName: "Maya Cuts", firstName: "Maya" })));
  for (const kind of ["finish_setup", "first_booking", "deposits", "features"]) {
    add(`getting-started-${kind.replace("_", "-")}`, "pro", direct(onboardingEmail({ ...planRow, kind, has_services: false, has_hours: false, has_openings: true }, "maya@example.com", SITE)));
  }

  // Signed Clientele agreement (pro), with the real PDF.
  const agreement = await import("@/app/(site)/agreement/actions");
  const { PRO_TERMS } = await import("@/lib/agreements");
  const sig = `data:image/png;base64,${png.toString("base64")}`;
  useDb({ tables: { pro_agreements: [] } });
  add(
    "signed-agreement",
    "pro",
    await capture(async () => {
      try {
        await agreement.signProTerms(
          null,
          form({ legal_name: "Maya Brooks", business_name: "Maya Cuts", signature: sig, ...Object.fromEntries(PRO_TERMS.checks.map((c) => [`check_${c.key}`, "on"])) })
        );
      } catch (e) {
        if (!String(e.message).startsWith("NEXT_REDIRECT")) throw e;
      }
    })
  );

  // ----- To the owner (admin) -----
  const { reportError } = await import("@/lib/errorAlerts");
  useDb({ rpc: { record_error_alert: [{ seen: 3, send_email: true }] } });
  add("admin-error-alert", "admin", await capture(() => reportError("Booking emails", new Error("Resend said 429: too many requests"), { path: "/api/cron/minute" })));

  const help = await import("@/app/(studio)/dashboard/settings/helpActions");
  useDb({ tables: { help_sessions: [], stylists: [stylistRow], support_log: [] } });
  add("admin-help-request", "admin", await capture(() => help.startHelp()));

  const feedback = await import("@/app/(studio)/dashboard/feedback/actions");
  useDb({ tables: { stylists: [stylistRow], stylist_plans: [{ stylist_id: PRO_ID, trial_ends_at: new Date(Date.now() + 6 * 86400000).toISOString() }], trial_feedback: [] } });
  add(
    "admin-trial-feedback",
    "admin",
    await capture(() =>
      feedback.submitFeedback(null, form({ rating: "4", keep_using: "probably", needs_update: "The calendar on my phone\nfeels a bit tight.", easier: "Texting reminders.", notes: "" }))
    )
  );

  const { runOwnerSummary } = await import("@/lib/ownerSummary");
  useDb({ rpc: { rate_ok: true }, tables: { stylists: [stylistRow, stylistRow], stylist_plans: [{}], bookings: [{}, {}, {}], error_alerts: [], trial_feedback: [{}] } });
  add("admin-weekly", "admin", await capture(() => onAMondayMorning(() => runOwnerSummary())));

  const pros = await import("@/app/(studio)/dashboard/admin/pros/actions");
  useDb({ user: { id: "owner", email: "owner@example.com" }, tables: { stylists: [stylistRow], stylist_plans: [], admin_actions: [] } });
  add(
    "admin-email-a-pro",
    "pro",
    await capture(() =>
      pros.emailPro(null, form({ id: PRO_ID, subject: "Your booking page looks great", body: "Hi Maya,\n\nI had a look at your page today. One idea: add a photo.\n\nHere's a guide: https://www.clientelesuite.com/help" }))
    )
  );

  const launch = await import("@/app/(studio)/dashboard/admin/launch/actions");
  useDb({
    user: { id: "owner", email: "owner@example.com" },
    users: [pro],
    tables: { stylists: [{ ...stylistRow, created_at: "2026-11-25T12:00:00Z" }], services: [], openings: [], bookings: [], admin_nudges: [] },
  });
  add("admin-launch-note", "pro", await capture(() => launch.sendNudge(null, form({ id: PRO_ID }))));

  const announce = await import("@/app/(studio)/dashboard/admin/announce/actions");
  useDb({ user: { id: "owner", email: "owner@example.com" } });
  add(
    "admin-announcement",
    "pro",
    await capture(() =>
      announce.sendAnnouncement(
        null,
        form({ subject: "New: payment links", body: "You can now send a client a link to pay.\n\nRead how: https://www.clientelesuite.com/help/payment-links", audience: "all", mode: "test" })
      )
    )
  );

  return out;
}

// Runs fn with the clock at 10 AM Central on a Monday (the owner's weekly
// email only goes then).
async function onAMondayMorning(fn) {
  const RealDate = globalThis.Date;
  const fixed = new RealDate("2026-11-30T16:00:00Z").getTime();
  class MondayDate extends RealDate {
    constructor(...args) {
      super(...(args.length ? args : [fixed]));
    }
    static now() {
      return fixed;
    }
  }
  globalThis.Date = MondayDate;
  try {
    return await fn();
  } finally {
    globalThis.Date = RealDate;
  }
}
