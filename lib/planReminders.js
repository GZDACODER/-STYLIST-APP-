// Emails to stylists about their Clientele account. Server code only.
//   - "Welcome to Clientele"             (every-minute check, once confirmed)
//   - "Your free trial ends in 3 days"   (every-minute check)
//   - "Are you staying with Clientele?"  (every-minute check, trial just ended)
//   - "Your Clientele plan is paused"    (every-minute check, a paid plan stopped)
//   - "Your payment didn't go through"   (Stripe webhook, see lib/billing.js)
// Sent from EMAIL_FROM (Clientele <hello@clientelesuite.com>).
import { createAdminClient } from "@/lib/supabase/admin";
import { emailButton, emailConfigured, emailItem, emailLayout, emailNote, emailUrlBox, escapeHtml, sendEmails } from "@/lib/notify";
import { stylistEmails } from "@/lib/waitlist";
import { publicSiteUrl } from "@/lib/siteUrl";
import { PLANS } from "@/lib/plans";
import { formatPrice } from "@/lib/money";

function siteBase() {
  const production = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return publicSiteUrl(production ? `https://${production}` : "");
}

const hello = (firstName) => (String(firstName || "").trim() ? `Hi ${escapeHtml(firstName.trim())},` : "Hi,");
const plainHello = (firstName) => (String(firstName || "").trim() ? `Hi ${firstName.trim()},` : "Hi,");

function daysLeft(iso) {
  return Math.max(1, Math.ceil((new Date(iso).getTime() - Date.now()) / (24 * 60 * 60 * 1000)));
}

const PRICE_LINE = `Clientele All-in is ${formatPrice(PLANS.allin.monthlyCents)}/month (or ${formatPrice(
  PLANS.allin.yearlyCents
)}/year) with every feature included. Team members are ${formatPrice(PLANS.team.monthlyCents)}/month each.`;

export function trialEndingEmail(row, to, base) {
  const days = daysLeft(row.trial_ends_at);
  const when = days === 1 ? "tomorrow" : `in ${days} days`;
  const link = `${base}/dashboard/settings/plan`;
  return {
    to,
    subject: `Your Clientele free trial ends ${when}`,
    html: emailLayout(`Your free trial ends ${when}`, [
      `<p>${hello(row.first_name)}</p>`,
      `<p>Your free trial of Clientele for <strong>${escapeHtml(row.business_name)}</strong> ends ${when}. Choose a plan to keep your booking page, Regulars First and your waitlist running without a break.</p>`,
      `<p>${escapeHtml(PRICE_LINE)}</p>`,
      `<p>${emailButton(link, "Choose a plan")}</p>`,
      emailNote("If you don't choose a plan, your bookings and clients are kept, and you can pick a plan any time."),
    ]),
    text: `${plainHello(row.first_name)}\n\nYour free trial of Clientele for ${row.business_name} ends ${when}. Choose a plan to keep everything running without a break.\n\n${PRICE_LINE}\n\nChoose a plan: ${link}\n\nIf you don't choose a plan, your bookings and clients are kept, and you can pick a plan any time.`,
  };
}

export function welcomeEmail(row, to, base) {
  const bookingLink = `${base}/book/${row.slug}`;
  const dashboard = `${base}/dashboard`;
  const trial = row.trial_ends_at
    ? `Your free trial runs until ${new Date(row.trial_ends_at).toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
      })}, with everything switched on. No card needed.`
    : "";
  const step = (n, title, text) => emailItem(`${n}. ${title}`, text);
  return {
    to,
    subject: "Welcome to Clientele",
    html: emailLayout("Welcome to Clientele", [
      `<p>${hello(row.first_name)}</p>`,
      `<p><strong>${escapeHtml(row.business_name)}</strong> is set up. This is your booking link, the one to share with your clients:</p>`,
      emailUrlBox(bookingLink),
      `<p>Three steps before you share it:</p>`,
      step(1, "Add your services", "In Settings, Services &amp; prices: what clients can book, with prices and times."),
      step(2, "Set your hours", "In Settings, Working hours &amp; days off."),
      step(3, "Open some times", "The Openings tab: the times clients can book. Mark some \"Regulars only\" to give your regulars first pick."),
      trial ? `<p>${escapeHtml(trial)}</p>` : "",
      `<p>${emailButton(dashboard, "Open your dashboard")}</p>`,
    ]),
    text: `${plainHello(row.first_name)}\n\n${row.business_name} is set up. Your booking link, to share with your clients:\n${bookingLink}\n\nThree steps before you share it:\n1. Add your services (in Settings, Services & prices)\n2. Set your hours (in Settings, Working hours & days off)\n3. Open some times (the Openings tab). Mark some "Regulars only" to give your regulars first pick.\n\n${trial}\n\nOpen your dashboard: ${dashboard}`,
  };
}

// Did the free trial end in the last two weeks? Then the "paused" email is
// really the end of the trial, so it asks whether they're staying.
export function trialJustEnded(row, now = Date.now()) {
  if (!row?.trial_ends_at) return false;
  const ended = new Date(row.trial_ends_at).getTime();
  return ended <= now && now - ended < 14 * 24 * 60 * 60 * 1000;
}

export function trialEndedEmail(row, to, base) {
  const link = `${base}/dashboard/settings/plan`;
  return {
    to,
    subject: "Are you staying with Clientele?",
    html: emailLayout("Are you staying with Clientele?", [
      `<p>${hello(row.first_name)}</p>`,
      `<p>Your free trial for <strong>${escapeHtml(row.business_name)}</strong> has ended. Your clients, bookings and booking page are all still here. Pick a plan and everything switches straight back on.</p>`,
      `<p>${escapeHtml(PRICE_LINE)}</p>`,
      `<p>${emailButton(link, "Choose a plan")}</p>`,
      emailNote("If Clientele wasn't right for you, just reply and tell us why. We read every answer."),
    ]),
    text: `${plainHello(row.first_name)}\n\nYour free trial for ${row.business_name} has ended. Your clients, bookings and booking page are all still here. Pick a plan and everything switches straight back on.\n\n${PRICE_LINE}\n\nChoose a plan: ${link}\n\nIf Clientele wasn't right for you, just reply and tell us why. We read every answer.`,
  };
}

export function pausedEmail(row, to, base) {
  if (trialJustEnded(row)) return trialEndedEmail(row, to, base);
  const link = `${base}/dashboard/settings/plan`;
  return {
    to,
    subject: "Your Clientele plan is paused",
    html: emailLayout("Your Clientele plan is paused", [
      `<p>${hello(row.first_name)}</p>`,
      `<p>Your Clientele plan for <strong>${escapeHtml(row.business_name)}</strong> isn't active right now, so Regulars-only mode and your waitlist have been switched off.</p>`,
      `<p>Nothing is deleted: your bookings, clients and openings are all still there. Choose a plan and everything is ready to switch back on.</p>`,
      `<p>${emailButton(link, "Choose a plan")}</p>`,
    ]),
    text: `${plainHello(row.first_name)}\n\nYour Clientele plan for ${row.business_name} isn't active right now, so Regulars-only mode and your waitlist have been switched off.\n\nNothing is deleted: your bookings, clients and openings are all still there. Choose a plan and everything is ready to switch back on.\n\nChoose a plan: ${link}`,
  };
}

export function paymentFailedEmail({ to, businessName, firstName }) {
  const link = `${siteBase()}/dashboard/billing/portal`;
  return {
    to,
    subject: "Your Clientele payment didn't go through",
    html: emailLayout("Your payment didn't go through", [
      `<p>${hello(firstName)}</p>`,
      `<p>We couldn't take the payment for your Clientele plan for <strong>${escapeHtml(businessName)}</strong>. Stripe will try again over the next few days, and everything stays on in the meantime.</p>`,
      `<p>To avoid any interruption, please check your card.</p>`,
      `<p>${emailButton(link, "Update card")}</p>`,
    ]),
    text: `${plainHello(firstName)}\n\nWe couldn't take the payment for your Clientele plan for ${businessName}. Stripe will try again over the next few days, and everything stays on in the meantime.\n\nTo avoid any interruption, please check your card: ${link}`,
  };
}

// The every-minute check: sends any trial-ending and paused reminders due.
// Returns how many were sent. Quietly does nothing before the SQL (0019) is
// run or while email isn't set up.
export async function runPlanReminders() {
  if (!emailConfigured() || !process.env.SUPABASE_SECRET_KEY) return { sent: 0 };
  const admin = createAdminClient();
  const { data: rows, error } = await admin.rpc("plan_due_reminders");
  if (error) {
    if (!/plan_due_reminders/.test(error.message)) console.error("plan_due_reminders failed", error.message);
    return { sent: 0 };
  }
  if (!rows?.length) return { sent: 0 };

  const base = siteBase();
  const emails = await stylistEmails(admin, [...new Set(rows.map((r) => r.stylist_id))]);
  const due = rows.filter((r) => emails[r.stylist_id]);
  const results = await sendEmails(
    due.map((r) =>
      r.kind === "welcome"
        ? welcomeEmail(r, emails[r.stylist_id], base)
        : r.kind === "trial_ending"
          ? trialEndingEmail(r, emails[r.stylist_id], base)
          : pausedEmail(r, emails[r.stylist_id], base)
    )
  );

  let sent = 0;
  for (const [i, r] of due.entries()) {
    if (!results[i]?.ok) {
      console.error("Plan reminder didn't send", r.kind, r.stylist_id, results[i]?.error);
      continue;
    }
    await admin.rpc("plan_mark_reminder", { p_stylist_id: r.stylist_id, p_kind: r.kind });
    sent += 1;
  }
  return { sent };
}
