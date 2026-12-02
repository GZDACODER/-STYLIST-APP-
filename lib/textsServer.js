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
import { createAdminClient } from "@/lib/supabase/admin";
import { sendText } from "@/lib/notify";
import { reportError } from "@/lib/errorAlerts";
import { manageUrl } from "@/lib/manageLink";
import { publicSiteUrl } from "@/lib/siteUrl";
import { todayInTimeZone } from "@/lib/availability";
import {
  CONSENT_WORDS,
  cancelledText,
  confirmationText,
  isOptOutError,
  maskPhone,
  movedText,
  reminderText,
  textablePhone,
  twilioConfigured,
  withOptOut,
} from "@/lib/texts";

// Texts need Twilio, and the server's database key to know who asked.
export function textsReady() {
  return twilioConfigured() && Boolean(process.env.SUPABASE_SECRET_KEY);
}

function siteBase() {
  const production = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return publicSiteUrl(production ? `https://${production}` : "");
}

// A "column/table doesn't exist yet" answer: the step 0085 SQL isn't run.
const notReady = (error) => /text_consent|text_confirmed|text_reminded|text_consents|booking_due_texts|booking_claim_text|text_opt_out|does not exist|schema cache/i.test(String(error?.message || ""));

// Saves that a number ticked a "Text me" box (source: "booking",
// "waitlist" or "request"), as the record carriers ask for. Never throws.
export async function recordTextConsent(phone, source) {
  const to = textablePhone(phone);
  if (!to || !process.env.SUPABASE_SECRET_KEY) return false;
  try {
    const now = new Date().toISOString();
    const { error } = await createAdminClient()
      .from("text_consents")
      .upsert(
        { phone: to, consented_at: now, consent_source: source, consent_text: CONSENT_WORDS[source] || null, updated_at: now },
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
// "booking_requests". match: the filters that pick the row(s). Never throws.
export async function setTextConsent(table, match, consent, phone, source) {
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
    if (yes) await recordTextConsent(phone, source);
    return yes;
  } catch (error) {
    console.error(`Couldn't save text consent on ${table}`, error?.message);
    return false;
  }
}

// Sends one text to a client. consentAt: when they ticked the box for what
// this text is about (no consent, no text). kind: for the error list.
// Returns { ok } or { skipped } or { optedOut } or { error }. Never throws.
export async function sendClientText({ phone, body, consentAt, kind = "text" }) {
  if (!twilioConfigured()) return { skipped: "off" };
  if (!consentAt) return { skipped: "no_consent" };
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
  if (record?.opted_out_at && new Date(record.opted_out_at) > new Date(consentAt)) return { skipped: "opted_out" };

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
  return { ok: true };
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
export async function runBookingTexts() {
  if (!textsReady()) return { sent: 0 };
  const admin = createAdminClient();
  const { data: rows, error } = await admin.rpc("booking_due_texts");
  if (error) {
    if (!notReady(error)) await reportError("Text messages", new Error(`booking_due_texts failed: ${error.message}`));
    return { sent: 0 };
  }
  const base = siteBase();
  let sent = 0;
  for (const r of rows || []) {
    try {
      const claim = await admin.rpc("booking_claim_text", { p_booking_id: r.booking_id, p_kind: r.kind });
      if (claim.error || claim.data !== true) continue;
      const facts = {
        business: r.business_name,
        service: r.service_name,
        date: r.booking_date,
        time: r.start_time,
        link: manageUrl(base, r.cancel_token),
      };
      const body = r.kind === "reminder" ? reminderText({ ...facts, today: todayInTimeZone(r.timezone) }) : confirmationText(facts);
      const result = await sendClientText({ phone: r.client_phone, body, consentAt: r.text_consent_at, kind: r.kind });
      if (result.ok) sent += 1;
    } catch (error) {
      await reportError("Text messages", error, { extra: "Booking text failed" });
    }
  }
  return { sent };
}

// One booking's facts for a text about it. null if it can't be texted.
async function bookingForText(bookingId) {
  if (!bookingId || !textsReady()) return null;
  try {
    const { data, error } = await createAdminClient()
      .from("bookings")
      .select("id, client_phone, service_name, booking_date, start_time, cancel_token, text_consent_at, stylist:stylists(slug, business_name)")
      .eq("id", String(bookingId))
      .maybeSingle();
    if (error || !data?.text_consent_at) return null;
    return data;
  } catch {
    return null;
  }
}

// "Your appointment is now ..." after the client moves it (with the
// "moved" email). Never throws.
export async function textBookingMoved(moved) {
  try {
    const b = await bookingForText(moved?.id || moved?.booking_id);
    if (!b) return { skipped: "no_consent" };
    return await sendClientText({
      phone: b.client_phone,
      consentAt: b.text_consent_at,
      kind: "moved",
      body: movedText({
        business: b.stylist?.business_name || "Your pro",
        service: b.service_name,
        date: b.booking_date,
        time: b.start_time,
        link: manageUrl(siteBase(), b.cancel_token),
      }),
    });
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
