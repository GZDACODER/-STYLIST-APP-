// Emails to clients from the every-minute check (step 46 SQL). Server only.
//   - After a visit (2 hours after it ends): the service's aftercare tips, if
//     the pro wrote any, and "How was it?" with one-tap stars.
//   - On their birthday (from 9 AM, pro's time zone): the pro's birthday perk.
//     Rewards members get this same email, with their rewards ID on it
//     (0087 SQL); there is no second birthday email.
// Quietly does nothing before the SQL is run or while email isn't set up.
import { createAdminClient } from "@/lib/supabase/admin";
import {
  emailButton,
  emailCard,
  emailConfigured,
  emailLayout,
  emailLines,
  emailLink,
  emailNote,
  emailStars,
  escapeHtml,
  sendEmails,
} from "@/lib/notify";
import { clientReplyEmails } from "@/lib/waitlist";
import { publicSiteUrl } from "@/lib/siteUrl";
import { reportError } from "@/lib/errorAlerts";
import { templateFor } from "@/lib/templates";

const site = () => publicSiteUrl("https://www.clientelesuite.com");
const firstName = (name) => String(name || "").trim().split(/\s+/)[0];
const hello = (name) => (firstName(name) ? `Hi ${escapeHtml(firstName(name))},` : "Hi,");

function stars(token) {
  const base = site();
  return emailStars((n) => `${base}/client/rate?t=${token}&r=${n}`);
}

export function afterVisitEmail(r, replyTo, tpl = templateFor("")) {
  const base = site();
  // Aftercare tips only if the pro has them on (off for tutors by default).
  const tips = tpl.modules.aftercare ? String(r.aftercare || "").trim() : "";
  const W = tpl.words;
  return {
    to: r.client_email,
    replyTo,
    subject: tips ? `Aftercare for your ${r.service_name}` : `How was your ${r.service_name}?`,
    html: emailLayout(tips ? "Your aftercare" : `How was your ${W.visit}?`, [
      `<p>${hello(r.client_name)}</p>`,
      tpl.key === "tutor"
        ? `<p>Thanks for your ${W.visit} with ${escapeHtml(r.business_name)}.</p>`
        : `<p>Thanks for coming in to ${escapeHtml(r.business_name)}.</p>`,
      tips ? emailCard(escapeHtml(tips), { preLine: true }) : "",
      `<p><strong>How was it?</strong> Tap a star (only ${escapeHtml(r.business_name)} sees it):</p>`,
      `<p>${stars(r.cancel_token)}</p>`,
      tpl.rebookWeeks
        ? `<p>Most clients rebook every ${tpl.rebookWeeks} weeks to keep it sharp.</p>`
        : "",
      tpl.slug
        ? `<p>${emailButton(`${base}/book/${tpl.slug}`, `Book your next ${W.visit}`, { outline: true })}</p>`
        : "",
      r.pro_code
        ? emailNote(
            emailLines([
              `${escapeHtml(r.business_name)}'s ID: <strong>${escapeHtml(r.pro_code)}</strong>`,
              emailLink(`${base}/client?code=${r.pro_code}`, `Your look, past ${W.visits} and Book my usual`),
            ])
          )
        : "",
    ]),
    text: `${firstName(r.client_name) ? `Hi ${firstName(r.client_name)},` : "Hi,"}\n\nThanks for coming in to ${r.business_name}.\n\n${tips ? `${tips}\n\n` : ""}How was it? ${base}/client/rate?t=${r.cancel_token}&r=5`,
  };
}

// Healing check-ins (step 67 SQL): day 1, 3 and 14 after a session, with
// the trade's tips (lib/templates presets.healing).
export function healingEmail(r, replyTo, tpl = templateFor("")) {
  const base = site();
  const step = (tpl.presets.healing || {})[r.day] || { title: "Checking in", text: "Reply to this email with any questions." };
  const book = step.book && tpl.slug ? `${base}/book/${tpl.slug}` : null;
  const about = r.project_title ? `your ${r.project_title} (${r.service_name})` : `your ${r.service_name}`;
  return {
    to: r.client_email,
    replyTo,
    subject: `${step.title} (${r.business_name})`,
    html: emailLayout(step.title, [
      `<p>${hello(r.client_name)}</p>`,
      `<p>A quick check-in on ${escapeHtml(about)} with ${escapeHtml(r.business_name)}.</p>`,
      emailCard(escapeHtml(step.text), { preLine: true }),
      r.day === 1 && tpl.modules.aftercare && String(r.aftercare || "").trim()
        ? emailNote(`<strong>Your aftercare:</strong> ${escapeHtml(String(r.aftercare).trim())}`, { preLine: true })
        : "",
      `<p>Questions? Just reply to this email.</p>`,
      book ? `<p>${emailButton(book, step.bookLabel || "Book your next visit")}</p>` : "",
    ]),
    text: `${firstName(r.client_name) ? `Hi ${firstName(r.client_name)},` : "Hi,"}\n\n${step.title}\n${step.text}\n\nQuestions? Just reply to this email.${book ? `\n\nBook: ${book}` : ""}`,
  };
}

export function birthdayEmail(r, replyTo) {
  const base = site();
  return {
    to: r.client_email,
    replyTo,
    subject: `Happy birthday from ${r.business_name}`,
    html: emailLayout("Happy birthday!", [
      `<p>${hello(r.client_name)}</p>`,
      `<p>Happy birthday from everyone at ${escapeHtml(r.business_name)}.</p>`,
      emailCard(`<strong>Your birthday treat:</strong> ${escapeHtml(r.birthday_perk)}`),
      r.rewards_id ? `<p>Your rewards ID: <strong>${escapeHtml(r.rewards_id)}</strong></p>` : "",
      `<p>${emailButton(r.pro_code ? `${base}/client?code=${r.pro_code}` : `${base}/book/${r.slug}`, "Book a visit")}</p>`,
    ]),
    text: `Happy birthday from ${r.business_name}! Your birthday treat: ${r.birthday_perk}${r.rewards_id ? `\nYour rewards ID: ${r.rewards_id}` : ""}\n\nBook: ${base}/book/${r.slug}`,
  };
}

// Birthday rows plus each rewards member's ID (none before the 0087 SQL).
async function withRewardsIds(admin, rows) {
  const { data, error } = await admin.from("rewards_members").select("client_id, rewards_id").in("client_id", rows.map((r) => r.client_id));
  if (error) return rows;
  const ids = Object.fromEntries((data || []).map((m) => [m.client_id, m.rewards_id]));
  return rows.map((r) => (ids[r.client_id] ? { ...r, rewards_id: ids[r.client_id] } : r));
}

async function run(admin, dueFn, markFn, build, markArgs, enrich = null) {
  const { data: found, error } = await admin.rpc(dueFn);
  if (error) {
    if (!new RegExp(dueFn).test(error.message)) await reportError("Client emails", new Error(`${dueFn}: ${error.message}`));
    return 0;
  }
  if (!found?.length) return 0;
  const rows = enrich ? await enrich(admin, found) : found;
  const replyTo = await clientReplyEmails(admin, rows.map((r) => r.stylist_id));
  // Each pro's template (lib/templates): their words, and extras like a
  // barber's "rebook in 2 weeks".
  const ids = [...new Set(rows.map((r) => r.stylist_id))];
  const { data: types } = await admin.from("stylists").select("id, business_type, modules, slug").in("id", ids);
  const tplOf = Object.fromEntries((types || []).map((t) => [t.id, { ...templateFor(t.business_type, t.modules), slug: t.slug }]));
  const results = await sendEmails(rows.map((r) => build(r, replyTo[r.stylist_id], tplOf[r.stylist_id] || templateFor(""))));
  let sent = 0;
  for (const [i, r] of rows.entries()) {
    if (!results[i]?.ok) continue;
    await admin.rpc(markFn, markArgs(r));
    sent += 1;
  }
  return sent;
}

export async function runClientEmails() {
  if (!emailConfigured() || !process.env.SUPABASE_SECRET_KEY) return { afterVisit: 0, birthdays: 0 };
  const admin = createAdminClient();
  const afterVisit = await run(admin, "after_visit_due", "after_visit_mark", afterVisitEmail, (r) => ({ p_booking_id: r.booking_id }));
  const birthdays = await run(
    admin,
    "birthday_perks_due",
    "birthday_mark",
    birthdayEmail,
    (r) => ({ p_client_id: r.client_id, p_year: r.year }),
    withRewardsIds
  );
  const healing = await run(admin, "healing_due", "healing_mark", healingEmail, (r) => ({ p_booking_id: r.booking_id, p_day: r.day }));
  return { afterVisit, birthdays, healing };
}
