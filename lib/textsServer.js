// Sending text messages to clients, and remembering who asked for them.
// Server code only. The words and the rules are in lib/texts.js.
//
// Everything here is quiet and safe:
//  * Nothing is sent until Twilio is set up in Vercel (TEXTS_SETUP.md), and
//    nothing is saved about texts until supabase/migrations/0085 is run.
//  * A text never stops an email, a booking or a deposit: these functions
//    never throw. Problems go to the Control Room's error list.
//  * If Twilio says the client replied STOP (error 21610), that's saved and
//    their bookings and waitlist spots go back to email only.
//  * One phone number gets at most 5 texts in any 24 hours, from all
//    businesses together (supabase/migrations/0086), so a number someone
//    else typed in can't be flooded. Past that, texts are skipped quietly.
import { after } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendText } from "@/lib/notify";
import { reportError } from "@/lib/errorAlerts";
import { manageUrl } from "@/lib/manageLink";
import { publicSiteUrl } from "@/lib/siteUrl";
import { todayInTimeZone } from "@/lib/availability";
import {
  cancelledText,
  consentRecord,
  confirmationText,
  isOptOutError,
  maskPhone,
  movedText,
  reminderText,
  textablePhone,
  twilioConfigured,
  withOptOut,
} from "@/lib/texts";

// At most this many texts per every-minute run (each kind), and no more than
// this long spent on them, so a slow Twilio can't hold up the rest of the
// job. Anything left goes next minute.
export const MAX_TEXTS_PER_RUN = 25;
export const TEXT_RUN_BUDGET_MS = 20000;

// At most this many client texts to one phone number in any 24 hours,
// counted by the database (text_number_cap_ok in 0086) across every
// business. The Control Room's test text doesn't count: it only goes to
// the owner, and has its own limit of 3 an hour.
export const TEXTS_PER_NUMBER_PER_DAY = 5;

// Runs a text after the page or action has answered (Next's after()), so a
// slow Twilio never holds up an email, a booking or a button. Outside a
// request (tests, scripts) it runs straight away, without being waited on.
export function textLater(fn) {
  const run = () =>
    Promise.resolve()
      .then(fn)
      .catch((error) => console.error("A text failed", error?.message));
  try {
    after(run);
  } catch {
    void run();
  }
}

// A consent time can't be later than now (so it can never outrank a STOP).
const notAfterNow = (iso) => {
  const t = new Date(iso).getTime();
  return Number.isFinite(t) ? new Date(Math.min(t, Date.now())) : null;
};

// Texts need Twilio, and the server's database key to know who asked.
export function textsReady() {
  return twilioConfigured() && Boolean(process.env.SUPABASE_SECRET_KEY);
}

function siteBase() {
  const production = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return publicSiteUrl(production ? `https://${production}` : "");
}

// A "column/table doesn't exist yet" answer: the step 0085 SQL isn't run.
const notReady = (error) => /text_consent|text_confirmed|text_reminded|text_consents|text_moved|text_number_cap_ok|booking_due_texts|booking_claim_text|text_opt_out|does not exist|schema cache/i.test(String(error?.message || ""));

// Saves that a number ticked a "Text me" box (source: "booking",
// "waitlist" or "request"), with everything the client saw by the box, as
// the record carriers ask for. Never throws.
export async function recordTextConsent(phone, source, business) {
  const to = textablePhone(phone);
  if (!to || !process.env.SUPABASE_SECRET_KEY) return false;
  try {
    const now = new Date().toISOString();
    const { error } = await createAdminClient()
      .from("text_consents")
      .upsert(
        { phone: to, consented_at: now, consent_source: source, consent_text: consentRecord(source, business) || null, updated_at: now },
        { onConflict: "phone" }
      );
    if (error && !notReady(error)) console.error("Couldn't save text consent", error.message);
    return !error;
  } catch (error) {
    console.error("Couldn't save text consent", error?.message);
    return false;
  }
}

// Sets (or clears) "this client asked for texts" on one row: a booking, a
// waitlist spot or a request. table: "bookings" | "waitlist_entries" |
// "booking_requests". match: the filters that pick the row(s). business:
// the name shown in the note under the box. This runs as the server (secret
// key): the database ignores consent written from the browser (0085's
// guard). Never throws.
export async function setTextConsent(table, match, consent, phone, source, business) {
  if (!process.env.SUPABASE_SECRET_KEY) return false;
  // Only a number that can get our texts counts as asking.
  const yes = Boolean(consent) && Boolean(textablePhone(phone));
  try {
    let q = createAdminClient()
      .from(table)
      .update({ text_consent_at: yes ? new Date().toISOString() : null });
    for (const [col, val] of Object.entries(match)) q = q.eq(col, val);
    const { error } = await q;
    if (error) {
      if (!notReady(error)) console.error(`Couldn't save text consent on ${table}`, error.message);
      return false;
    }
    if (yes) await recordTextConsent(phone, source, business);
    return yes;
  } catch (error) {
    console.error(`Couldn't save text consent on ${table}`, error?.message);
    return false;
  }
}

// Sends one text to a client. consentAt: when they ticked the box for what
// this text is about (no consent, no text). kind: for the error list.
// stylistId: whose client this is, so the text counts toward that
// business's month (1,000 included, then $2 per 100: lib/plans.js).
// Returns { ok } or { skipped } or { optedOut } or { error }. Never throws.
// skipped: "capped" means the number has had its 5 texts for the day; it
// isn't an error (nothing is reported), and the text isn't sent.
export async function sendClientText({ phone, body, consentAt, kind = "text", stylistId = null }) {
  if (!twilioConfigured()) return { skipped: "off" };
  const consented = consentAt ? notAfterNow(consentAt) : null;
  if (!consented) return { skipped: "no_consent" };
  const to = textablePhone(phone);
  if (!to) return { skipped: "not_textable" };
  let admin = null;
  let record = null;
  try {
    admin = createAdminClient();
    const { data, error } = await admin.from("text_consents").select("opted_out_at, first_texted_at").eq("phone", to).maybeSingle();
    // Before the 0085 SQL there's nowhere to keep consent, so nobody has it.
    if (error) return { skipped: notReady(error) ? "not_ready" : "db_error" };
    record = data;
  } catch {
    return { skipped: "db_error" };
  }
  // They replied STOP after asking for texts.
  if (record?.opted_out_at && new Date(record.opted_out_at) >= consented) return { skipped: "opted_out" };

  // At most 5 a day to one number. The database checks and counts this
  // text in one step, so two texts at once can't both slip under the limit.
  // Before the 0086 SQL there's no limit to check, so nothing is sent.
  try {
    const cap = await admin.rpc("text_number_cap_ok", { p_phone: to, p_max: TEXTS_PER_NUMBER_PER_DAY });
    if (cap.error) return { skipped: notReady(cap.error) ? "not_ready" : "db_error" };
    if (cap.data !== true) {
      console.log(`A ${kind} text to ${maskPhone(to)} wasn't sent: that number has had ${TEXTS_PER_NUMBER_PER_DAY} texts in the last day.`);
      return { skipped: "capped" };
    }
  } catch {
    return { skipped: "db_error" };
  }

  const first = !record?.first_texted_at;
  try {
    await sendText(to, withOptOut(body, first));
  } catch (error) {
    if (isOptOutError(error)) {
      await noteOptOut(admin, to);
      return { optedOut: true };
    }
    await reportError("Text messages", error, { extra: `Couldn't send a ${kind} text to ${maskPhone(to)}.` });
    return { error: error?.message || "Couldn't send" };
  }
  try {
    const now = new Date().toISOString();
    const { error } = await admin
      .from("text_consents")
      .upsert({ phone: to, last_texted_at: now, ...(first ? { first_texted_at: now } : {}), updated_at: now }, { onConflict: "phone" });
    if (error) console.error("Couldn't note a sent text", error.message);
  } catch {}
  await countText(admin, stylistId, kind);
  return { ok: true };
}

// One more text on this business's count for the month (0087 SQL). Only
// after Twilio took it, so a text that wasn't sent is never counted. Before
// that SQL is run nothing is counted (and nothing extra is billed). Never
// throws: counting can't stop a text.
async function countText(admin, stylistId, kind) {
  if (!stylistId) {
    console.error(`A ${kind} text was sent without a business to count it for.`);
    return;
  }
  try {
    const { error } = await admin.rpc("text_usage_add", { p_stylist_id: stylistId });
    if (error && !/text_usage|does not exist|schema cache/i.test(error.message || "")) {
      await reportError("Text messages", new Error(`Couldn't count a sent text: ${error.message}`));
    }
  } catch (error) {
    console.error("Couldn't count a sent text", error?.message);
  }
}

// Twilio error 21610: this number replied STOP. Note it and clear their
// "text me" choices, so we stop trying.
export async function noteOptOut(admin, phone) {
  try {
    const { error } = await (admin || createAdminClient()).rpc("text_opt_out", { p_phone: phone });
    if (error && !notReady(error)) console.error("Couldn't save a text opt-out", error.message);
    else console.log(`Texts stopped for ${maskPhone(phone)}: they replied STOP.`);
  } catch (error) {
    console.error("Couldn't save a text opt-out", error?.message);
  }
}

// The every-minute check: "You're booked" and 24-hour reminder texts, at
// the same times as the emails. Each is marked sent before it goes
// (booking_claim_text), so it can never go twice. Returns { sent }.
// A text skipped because the number has had 5 today stays marked sent: it
// isn't tried again (the email still goes, and trying every minute would
// only pile more texts on that number later).
export async function runBookingTexts() {
  if (!textsReady()) return { sent: 0 };
  const admin = createAdminClient();
  const { data: rows, error } = await admin.rpc("booking_due_texts");
  if (error) {
    if (!notReady(error)) await reportError("Text messages", new Error(`booking_due_texts failed: ${error.message}`));
    return { sent: 0 };
  }
  const base = siteBase();
  const started = Date.now();
  let sent = 0;
  let tried = 0;
  for (const r of rows || []) {
    if (tried >= MAX_TEXTS_PER_RUN || Date.now() - started > TEXT_RUN_BUDGET_MS) break;
    try {
      const claim = await admin.rpc("booking_claim_text", { p_booking_id: r.booking_id, p_kind: r.kind });
      if (claim.error || claim.data !== true) continue;
      tried += 1;
      const facts = {
        business: r.business_name,
        service: r.service_name,
        date: r.booking_date,
        time: r.start_time,
        link: manageUrl(base, r.cancel_token),
      };
      const today = todayIn(r.timezone);
      const body = r.kind === "reminder" ? reminderText({ ...facts, today }) : confirmationText({ ...facts, today });
      const result = await sendClientText({ phone: r.client_phone, body, consentAt: r.text_consent_at, kind: r.kind, stylistId: r.stylist_id });
      if (result.ok) sent += 1;
    } catch (error) {
      await reportError("Text messages", error, { extra: "Booking text failed" });
    }
  }
  return { sent, tried };
}

// "YYYY-MM-DD" today in a time zone, or null if the zone is missing or bad.
function todayIn(timeZone) {
  if (!timeZone) return null;
  try {
    return todayInTimeZone(timeZone);
  } catch {
    return null;
  }
}

// One booking's facts for a text about it. null if it can't be texted.
async function bookingForText(bookingId) {
  if (!bookingId || !textsReady()) return null;
  try {
    const { data, error } = await createAdminClient()
      .from("bookings")
      .select("id, stylist_id, client_phone, service_name, booking_date, start_time, cancel_token, text_consent_at, stylist:stylists(slug, business_name, timezone)")
      .eq("id", String(bookingId))
      .maybeSingle();
    if (error || !data?.text_consent_at) return null;
    return data;
  } catch {
    return null;
  }
}

// "Your appointment is now ..." after the client moves it (with the
// "moved" email), or after the business moves a standing visit from the
// Calendar. moved: { id } (or reschedule_move's answer). Never throws.
// The reminder for the new time is the database's job: moving a visit
// notes when (bookings.text_moved_at, 0086), and a visit moved after its
// reminder went gets a new one for the new time.
export async function textBookingMoved(moved) {
  try {
    const b = await bookingForText(moved?.id || moved?.booking_id);
    if (!b) return { skipped: "no_consent" };
    const result = await sendClientText({
      phone: b.client_phone,
      consentAt: b.text_consent_at,
      stylistId: b.stylist_id,
      kind: "moved",
      body: movedText({
        business: b.stylist?.business_name || "Your pro",
        service: b.service_name,
        date: b.booking_date,
        time: b.start_time,
        today: todayIn(b.stylist?.timezone),
        link: manageUrl(siteBase(), b.cancel_token),
      }),
    });
    // The "moved" text stands in for the confirmation: no late "You're
    // booked" after it.
    if (result.ok) {
      const { error } = await createAdminClient().rpc("booking_moved_texted", { p_booking_id: b.id });
      if (error) console.error("Couldn't mark the moved text", error.message);
    }
    return result;
  } catch (error) {
    console.error("Couldn't text about a move", error?.message);
    return { error: error?.message };
  }
}

// "Your appointment was cancelled" when the business cancels it (with the
// cancellation email). Never throws.
export async function textBookingCancelled(bookingId) {
  try {
    const b = await bookingForText(bookingId);
    if (!b) return { skipped: "no_consent" };
    const base = siteBase();
    return await sendClientText({
      phone: b.client_phone,
      consentAt: b.text_consent_at,
      stylistId: b.stylist_id,
      kind: "cancelled",
      body: cancelledText({
        business: b.stylist?.business_name || "Your pro",
        service: b.service_name,
        date: b.booking_date,
        time: b.start_time,
        link: base && b.stylist?.slug ? `${base}/book/${b.stylist.slug}` : "",
      }),
    });
  } catch (error) {
    console.error("Couldn't text about a cancellation", error?.message);
    return { error: error?.message };
  }
}

// Which waitlist spots asked for texts: { entryId: consentAt }. Spots from
// before the 0085 SQL (or with the old box) have none: email only.
export async function waitlistTextConsents(entryIds) {
  const ids = [...new Set((entryIds || []).filter(Boolean))];
  if (!ids.length || !process.env.SUPABASE_SECRET_KEY) return {};
  try {
    const { data, error } = await createAdminClient().from("waitlist_entries").select("id, text_consent_at").in("id", ids);
    if (error) return {};
    return Object.fromEntries((data || []).filter((r) => r.text_consent_at).map((r) => [r.id, r.text_consent_at]));
  } catch {
    return {};
  }
}
