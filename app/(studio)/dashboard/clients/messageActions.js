"use server";

// Client card: sending a message template by email, the "usual gap", and
// the one-time note about the Monday client list (0088 SQL). The database
// only lets a pro reach their own clients, and logs each send through
// message_send_start, which also stops accidental double sends.
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { nowLocal } from "@/lib/localTime";
import { DEMO_LOCKED, isDemo } from "@/lib/demo";
import { emailConfigured, sendEmails } from "@/lib/notify";
import {
  BODY_MAX,
  SUBJECT_MAX,
  TEMPLATE_KEYS,
  cleanTemplateText,
  fillTemplate,
  firstNameOf,
  missingWords,
  reviewableVisit,
  templateByKey,
  unknownPlaceholders,
} from "@/lib/messageTemplates";
import { bookingLinkFor, reviewLinkFor, templateMessageEmail } from "@/lib/messageEmails";
import { cleanSetGap } from "@/lib/retention";

const RUN_SQL = "Run supabase/migrations/0088_retention.sql in Supabase first.";
const notRun = (error) =>
  Boolean(error) && (error.code === "42883" || error.code === "42P01" || error.code === "42703" || error.code === "PGRST202" || error.code === "PGRST204" || /message_send_start|usual_gap_days|retention_note_seen_at|message_log/.test(error.message || ""));

async function me() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, user };
}

/**
 * Sends one template to one client by email.
 * { clientId, key, subject, body, confirmed }: subject and body are the
 * finished words from the card (placeholders may still be in them; they're
 * filled here). confirmed: the pro tapped "Send again" after being told the
 * same message went to this client in the last 24 hours.
 * Returns { success, sentAt } | { confirm: true, sentAt } | { error }.
 */
export async function sendClientMessage({ clientId, key, subject, body, confirmed = false }) {
  const { supabase, user } = await me();
  if (!user) return { error: "Please log in again." };
  if (isDemo(user)) return { error: DEMO_LOCKED };
  if (!TEMPLATE_KEYS.includes(key)) return { error: "Pick a message first." };
  if (!/^[0-9a-f-]{36}$/i.test(String(clientId || ""))) return { error: "That client wasn't found." };
  let words = { subject: cleanTemplateText(subject, SUBJECT_MAX), body: cleanTemplateText(body, BODY_MAX) };
  if (!words.subject || !words.body) return { error: "Add a subject and a message." };
  if (!emailConfigured()) return { error: "Email isn't set up yet." };

  const [{ data: client }, { data: s }] = await Promise.all([
    supabase.from("clients").select("id, name, email").eq("id", clientId).maybeSingle(),
    supabase.from("stylists").select("business_name, slug, reply_email, timezone").eq("id", user.id).maybeSingle(),
  ]);
  if (!client) return { error: "That client wasn't found." };
  if (!String(client.email || "").includes("@")) return { error: "Add their email to their card first." };

  const odd = unknownPlaceholders(`${words.subject} ${words.body}`);
  if (odd.length) return { error: `{${odd[0]}} isn't something that can be filled in. Fix it or take it out.` };

  // Fill what's left. The review link is only ever made here: it opens the
  // "rate your visit" page for their latest visit that has already ended
  // (by the pro's own clock).
  const localNow = nowLocal(s?.timezone || "America/Chicago");
  const values = { first_name: firstNameOf(client.name), business: s?.business_name, booking_link: bookingLinkFor(s?.slug) };
  if (`${words.subject}${words.body}`.includes("{review_link}")) {
    const { data: last } = await supabase
      .from("bookings")
      .select("cancel_token, booking_date, end_time, outcome")
      .eq("client_id", client.id)
      .eq("status", "confirmed")
      .not("cancel_token", "is", null)
      .lte("booking_date", localNow.slice(0, 10))
      .order("booking_date", { ascending: false })
      .order("end_time", { ascending: false })
      .limit(10);
    const visit = (last || []).find((b) => reviewableVisit(b, localNow));
    values.review_link = reviewLinkFor(visit?.cancel_token);
  }
  const filledSubject = fillTemplate(words.subject, values);
  const filledBody = fillTemplate(words.body, values);
  const missing = [...new Set([...filledSubject.missing, ...filledBody.missing])];
  if (missing.length) return { error: `${missingWords(missing[0], firstNameOf(client.name))}. Edit the message or pick another.` };
  words = { subject: filledSubject.text, body: filledBody.text };

  // Logged first (and checked for a double send), then sent.
  const { data: started, error: startError } = await supabase.rpc("message_send_start", {
    p_client_id: client.id,
    p_template: key,
    p_confirmed: Boolean(confirmed),
    p_channel: "email",
    p_subject: words.subject,
  });
  if (startError) return { error: notRun(startError) ? RUN_SQL : "Couldn't send. Please try again." };
  if (!started?.ok) {
    if (started?.reason === "sent_recently") return { confirm: true, sentAt: started.sent_at };
    if (started?.reason === "too_soon") return { error: "You just sent them a message. Give it a minute before sending another." };
    if (started?.reason === "too_many") return { error: "That's a lot of messages today. Try again tomorrow." };
    return { error: "Couldn't send. Please try again." };
  }

  const label = templateByKey(key)?.label || "Message";
  const [result] = await sendEmails([
    templateMessageEmail({
      to: client.email,
      replyTo: s?.reply_email || user.email,
      subject: words.subject,
      body: words.body,
      business: s?.business_name || "your pro",
    }),
  ]);
  // Marked as the server (the browser can't call this), so a send can't be
  // taken off the log to get round the limits.
  const { error: doneError } = await createAdminClient().rpc("message_send_done", {
    p_id: started.id,
    p_stylist_id: user.id,
    p_ok: Boolean(result?.ok),
  });
  if (doneError) console.error("Client message: couldn't mark sent", started.id, doneError.message);
  if (!result?.ok) return { error: "The email didn't go. Please try again." };
  // Texts: once Twilio is live, a client who agreed to texts from this
  // business could get the same words by text here, with
  // message_send_start(..., p_channel: "text") and sendClientText
  // (lib/textsServer.js). Nothing is texted yet.

  revalidatePath("/dashboard/clients");
  return { success: `Sent "${label}" to ${firstNameOf(client.name) || "them"}.`, sentAt: new Date().toISOString(), key };
}

// The usual gap, set by hand in weeks (1 to 104), or null for automatic.
export async function saveUsualGap(clientId, weeks) {
  const { supabase, user } = await me();
  if (!user) return { error: "Please log in again." };
  if (isDemo(user)) return { error: DEMO_LOCKED };
  let days = null;
  if (weeks !== null && weeks !== "") {
    days = cleanSetGap(Number(weeks) * 7);
    if (!days || Number(weeks) < 1 || Number(weeks) > 104) return { error: "Pick between 1 and 104 weeks." };
  }
  const { error } = await supabase.from("clients").update({ usual_gap_days: days }).eq("id", String(clientId)).eq("stylist_id", user.id);
  if (error) return { error: notRun(error) ? RUN_SQL : "Couldn't save. Please try again." };
  revalidatePath("/dashboard/clients");
  return { success: days ? "Saved." : "Back to automatic." };
}

// "Got it" on the note about the Monday client list: hidden for good.
export async function dismissMondayNote() {
  const { supabase, user } = await me();
  if (!user || isDemo(user)) return { ok: false };
  const { error } = await supabase.from("stylists").update({ retention_note_seen_at: new Date().toISOString() }).eq("id", user.id);
  return { ok: !error };
}
