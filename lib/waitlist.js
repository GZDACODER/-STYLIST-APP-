// The waitlist's messages: "A time opened up, claim it". Server code only.
//
// runWaitlist() asks the database what's newly open and who to tell, then
// sends the emails (and texts, once they're switched on).
import { createAdminClient } from "@/lib/supabase/admin";
import { clockTime, formatDate } from "@/lib/availability";
import { formatPrice } from "@/lib/money";
import {
  emailButton,
  emailConfigured,
  emailLayout,
  emailLink,
  emailNote,
  escapeHtml,
  sendEmails,
  textsEnabled,
} from "@/lib/notify";
import { waitlistText } from "@/lib/texts";
import { MAX_TEXTS_PER_RUN, TEXT_RUN_BUDGET_MS, sendClientText, textLater, waitlistTextConsents } from "@/lib/textsServer";

// Most times listed in one email, and per day.
const MAX_TIMES = 5;
const MAX_PER_DAY = 3;

// True when the keys the waitlist needs are in Vercel.
export function waitlistConfigured() {
  return emailConfigured() && Boolean(process.env.SUPABASE_SECRET_KEY);
}

// The address links in messages point to. Vercel sets
// VERCEL_PROJECT_PRODUCTION_URL to the site's main address (like
// "your-app.vercel.app"); otherwise use the address the request came in on.
function linkBase(origin) {
  const production = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return (production ? `https://${production}` : origin || "").replace(/\/$/, "");
}

// A few of the times, earliest first: no more than 3 a day, and spaced out
// (9:00, 10:00, 11:00 for an hour-long service, not 9:00, 9:15, 9:30).
function pickTimes(offers) {
  const picked = [];
  for (const offer of offers) {
    const sameDay = picked.filter((p) => p.slot_date === offer.slot_date);
    const last = sameDay[sameDay.length - 1];
    if (sameDay.length >= MAX_PER_DAY || (last && offer.slot_time < last.end_time)) continue;
    picked.push(offer);
    if (picked.length === MAX_TIMES) break;
  }
  return picked;
}

export function offerEmail(entry, base, replyTo) {
  const book = `${base}/book/${entry.slug}`;
  const manageUrl = `${book}/waitlist?t=${entry.manage_token}`;
  const times = pickTimes(entry.offers);
  const more = entry.offers.length - times.length;
  const business = escapeHtml(entry.business_name);
  const service = escapeHtml(entry.service_name);
  const firstName = escapeHtml(entry.name.split(" ")[0]);
  const first = entry.offers[0];

  const subject =
    entry.offers.length === 1
      ? `A time opened up with ${entry.business_name}: ${formatDate(first.slot_date)} at ${clockTime(first.slot_time)}`
      : `New times opened up with ${entry.business_name}`;

  const intro = entry.regular
    ? `You're one of ${business}'s regulars, so you're hearing about this first.`
    : `You asked to hear when a time opens up.`;
  const deposit =
    entry.deposit_cents > 0
      ? ` A ${formatPrice(entry.deposit_cents)} deposit is paid when you claim it.`
      : "";

  const html = emailLayout(entry.offers.length === 1 ? "A time opened up" : "New times opened up", [
    `<p>Hi ${firstName},</p>`,
    `<p>${intro} ${entry.offers.length === 1 ? "This time" : "These times"} for <strong>${service}</strong> with ${business} just opened up:</p>`,
    ...times.map(
      (o) =>
        `<p style="margin:20px 0;line-height:2.8;"><strong>${formatDate(o.slot_date)} at ${clockTime(o.slot_time)}</strong><br>${emailButton(
          `${book}/claim?t=${o.claim_token}`,
          "Claim this time"
        )}</p>`
    ),
    // The rest are on their waitlist page, each with its own Claim button.
    more > 0 ? `<p style="margin:24px 0;">${emailButton(manageUrl, "See all open times", { outline: true })}</p>` : "",
    `<p>The first person to claim a time gets it.${deposit}</p>`,
    emailNote(
      `Found a time, or don't need one any more? ${emailLink(manageUrl, "Leave the waitlist")}. Questions? Just reply to this email.`
    ),
  ]);

  const text = [
    `Hi ${entry.name.split(" ")[0]},`,
    "",
    `${entry.regular ? `You're one of ${entry.business_name}'s regulars, so you're hearing about this first. ` : ""}${entry.offers.length === 1 ? "This time" : "These times"} for ${entry.service_name} with ${entry.business_name} just opened up:`,
    "",
    ...times.map(
      (o) =>
        `${formatDate(o.slot_date)} at ${clockTime(o.slot_time)}\nClaim this time: ${book}/claim?t=${o.claim_token}\n`
    ),
    more > 0 ? `See all open times (${entry.offers.length}): ${manageUrl}\n` : "",
    `The first person to claim a time gets it.${deposit}`,
    "",
    `Leave the waitlist: ${manageUrl}`,
  ].join("\n");

  return { to: entry.email, subject, html, text, replyTo };
}

// The text version (lib/texts.js), for clients who ticked "Text me when a
// time opens up". The first text to a number ends "Reply STOP to opt out, HELP for help."
export function offerText(entry, base) {
  return waitlistText({
    business: entry.business_name,
    service: entry.service_name,
    offers: entry.offers,
    bookUrl: `${base}/book/${entry.slug}`,
    manageToken: entry.manage_token,
  });
}

// Where client replies go, for each business: their "Email for client
// replies" from Settings, or their login email when that's empty. Used as
// the Reply-To on every email to a client.
export async function clientReplyEmails(admin, ids) {
  const unique = [...new Set(ids)];
  const reply = {};
  // Read on its own, so emails still go out before the step 22 SQL is run.
  const { data, error } = await admin.from("stylists").select("id, reply_email").in("id", unique);
  if (!error) {
    for (const row of data || []) {
      const email = String(row.reply_email || "").trim();
      if (email) reply[row.id] = email;
    }
  }
  const missing = unique.filter((id) => !reply[id]);
  if (missing.length) Object.assign(reply, await stylistEmails(admin, missing));
  return reply;
}

// Each stylist's login email (for emails to the business itself).
// kind: which email this is (Settings > Notifications, step 66 SQL). Pros
// who switched that kind off are left out. No kind: always sent.
export const NOTIFY_KINDS = [
  ["new_booking", "New bookings", "When a client books with you"],
  ["changes", "Cancellations and changes", "When a client cancels or moves a booking"],
  ["running_late", "Running late", "When a client says they're running late"],
  ["requests", "Booking requests", "When a client sends a request to approve"],
  ["wrapup", "Evening wrap-up", "At 8 PM: mark how today's visits went"],
  ["weekly", "Monday summary", "Last week's numbers, every Monday"],
  ["tips", "Getting-started tips", "Helpful tips during your first weeks"],
  ["news", "Clientele news", "New features and important updates, a few times a year"],
];

export async function stylistEmails(admin, ids, kind = null) {
  const emails = {};
  if (kind && ids.length) {
    const { data, error } = await admin.from("stylists").select("id, notify").in("id", ids);
    if (!error) {
      const off = new Set((data || []).filter((r) => r.notify && r.notify[kind] === false).map((r) => r.id));
      ids = ids.filter((id) => !off.has(id));
    }
  }
  await Promise.all(
    ids.map(async (id) => {
      const { data } = await admin.auth.admin.getUserById(id);
      if (data?.user?.email) emails[id] = data.user.email;
    })
  );
  return emails;
}

// Nothing got through to this client: the database tries them again in 15
// minutes (for up to a day), and keeps the reason for the dashboard.
async function unmark(admin, entry, reason) {
  await admin.rpc("waitlist_unmark", {
    p_offer_ids: entry.offers.map((o) => o.id),
    p_error: String(reason || "No email address or text number to send to.").slice(0, 500),
  });
}

// The waitlist texts, a few at a time (at most 25 in 20 seconds) so a slow
// Twilio can't hold things up. Returns { texted: Set of entry ids, errors }.
// A client past the cap isn't texted this time; a text-only one is tried
// again in 15 minutes (everyone else already has their email).
async function sendOfferTexts(toText, consent, base) {
  const texted = new Set();
  const errors = {};
  const started = Date.now();
  for (const [i, entry] of toText.entries()) {
    if (i >= MAX_TEXTS_PER_RUN || Date.now() - started > TEXT_RUN_BUDGET_MS) {
      errors[entry.entry_id] ??= "Too many texts at once; tried again in 15 minutes.";
      continue;
    }
    const result = await sendClientText({
      phone: entry.phone,
      body: offerText(entry, base),
      consentAt: consent[entry.entry_id],
      stylistId: entry.stylist_id,
      kind: "waitlist",
    });
    if (result.ok) texted.add(entry.entry_id);
    else if (result.skipped === "capped") errors[entry.entry_id] = "That number has had 5 texts today, so this one wasn't sent.";
    else errors[entry.entry_id] = result.error || "The text wasn't sent.";
  }
  return { texted, errors };
}

// Looks for newly opened times and tells waitlisted clients.
// stylistId: one stylist, or null for every stylist (the every-minute check).
// origin: the site's address, for the links.
// deferTexts: send the texts after the page or action has answered (see
// runWaitlistSafely), so a button never waits on Twilio. Emails still go
// straight away.
export async function runWaitlist(stylistId, origin, { deferTexts = false } = {}) {
  if (!waitlistConfigured()) return { told: 0 };

  const admin = createAdminClient();
  const { data: entries, error } = await admin.rpc("waitlist_process", {
    p_stylist_id: stylistId || null,
  });
  if (error) throw new Error(`waitlist_process failed: ${error.message}`);
  if (!entries?.length) return { told: 0 };

  const base = linkBase(origin);
  const replyTo = await clientReplyEmails(admin, entries.map((e) => e.stylist_id));
  const texting = textsEnabled();

  const withEmail = entries.filter((e) => e.email);
  const emailResults = await sendEmails(
    withEmail.map((e) => offerEmail(e, base, replyTo[e.stylist_id]))
  );
  const emailed = new Set(withEmail.filter((_, i) => emailResults[i].ok).map((e) => e.entry_id));
  const reached = new Set(emailed);
  // Why it didn't send (Resend's own words), to save and show.
  const errors = {};
  withEmail.forEach((e, i) => {
    if (!emailResults[i].ok) errors[e.entry_id] = emailResults[i].error;
  });

  // Texts only to spots that ticked "Text me when a time opens up" with
  // today's wording (step 0085 SQL). Older spots stay email only.
  const consent = texting ? await waitlistTextConsents(entries.map((e) => e.entry_id)) : {};
  const toText = entries.filter((e) => consent[e.entry_id] && e.phone);
  const pending = new Set();
  if (toText.length && deferTexts) {
    // Counted as told now. If a text-only client's text then fails, their
    // offer is put back to be tried again in 15 minutes.
    toText.forEach((e) => {
      reached.add(e.entry_id);
      if (!emailed.has(e.entry_id)) pending.add(e.entry_id);
    });
    textLater(async () => {
      const sent = await sendOfferTexts(toText, consent, base);
      for (const entry of toText) {
        if (pending.has(entry.entry_id) && !sent.texted.has(entry.entry_id)) {
          await unmark(admin, entry, sent.errors[entry.entry_id] || errors[entry.entry_id]);
        }
      }
    });
  } else if (toText.length) {
    const sent = await sendOfferTexts(toText, consent, base);
    sent.texted.forEach((id) => reached.add(id));
    for (const [id, why] of Object.entries(sent.errors)) errors[id] ??= why;
  }

  // Nothing got through to these clients: tried again in 15 minutes.
  const notReached = entries.filter((e) => !reached.has(e.entry_id));
  for (const entry of notReached) await unmark(admin, entry, errors[entry.entry_id]);

  const result = { told: reached.size, failed: notReached.length };
  // Shown in Supabase's net._http_response, so the reason is easy to find.
  if (notReached.length) result.error = errors[notReached[0].entry_id] || "Nothing to send to.";
  return result;
}

// The same, for use right after something changes (a cancellation, new
// openings). Emails go straight away; texts go after the action has
// answered, so it never waits on Twilio. A problem here never stops the
// change itself; the every-minute check tries again.
export async function runWaitlistSafely(stylistId, origin) {
  try {
    return await runWaitlist(stylistId, origin, { deferTexts: true });
  } catch (error) {
    console.error("Waitlist check failed", error);
    return { told: 0 };
  }
}

// Tells the stylist a client cancelled from the booking page.
export async function emailStylistCancellation(booking) {
  if (!waitlistConfigured()) return;
  try {
    const admin = createAdminClient();
    const emails = await stylistEmails(admin, [booking.stylist_id], "changes");
    const to = emails[booking.stylist_id];
    if (!to) return;

    const when = `${formatDate(booking.booking_date)} at ${clockTime(booking.start_time)}`;
    const depositNote =
      booking.deposit_status === "paid"
        ? `Their ${formatPrice(booking.deposit_cents)} deposit wasn't refunded. If your policy says to refund it, open your Calendar and tap Refund deposit on this booking in the Cancelled list.`
        : "";
    const name = escapeHtml(booking.client_name);

    await sendEmails([
      {
        to,
        subject: `${booking.client_name} cancelled ${when}`,
        html: emailLayout("A client cancelled", [
          `<p><strong>${name}</strong> cancelled their <strong>${escapeHtml(booking.service_name)}</strong> on ${when}.</p>`,
          `<p>Phone: ${escapeHtml(booking.client_phone)}</p>`,
          `<p>The time is open for booking again, and anyone on your waitlist who wants it has been told.</p>`,
          depositNote ? `<p>${escapeHtml(depositNote)}</p>` : "",
        ]),
        text: `${booking.client_name} cancelled their ${booking.service_name} on ${when}.\nPhone: ${booking.client_phone}\n\nThe time is open for booking again, and anyone on your waitlist who wants it has been told.\n${depositNote}`,
      },
    ]);
  } catch (error) {
    console.error("Couldn't email the stylist about a cancellation", error);
  }
}
