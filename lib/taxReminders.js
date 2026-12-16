// The quarterly estimated tax reminder (roadmap phase 3, 0089 SQL): an
// optional email to a pro 7 days before each due date (Apr 15, Jun 15,
// Sep 15, Jan 15), 9 AM or later in their own time zone, with what they've
// set aside for that quarter. OFF until the pro turns it on in Money →
// Taxes. Server only.
//
// Sent by the every-minute job: each business and due date is claimed and
// marked in one step (tax_reminder_claim), so it can only go once. A
// quarter with an IRS (federal) payment logged is skipped (and marked).
import { createAdminClient } from "@/lib/supabase/admin";
import { emailButton, emailConfigured, emailLayout, emailNote, escapeHtml, sendEmails } from "@/lib/notify";
import { stylistEmails } from "@/lib/waitlist";
import { publicSiteUrl } from "@/lib/siteUrl";
import { reportError } from "@/lib/errorAlerts";
import { formatPrice } from "@/lib/money";
import { federalPaid, quarterForDue, shortDay } from "@/lib/taxes";
import { loadTaxYear } from "@/lib/taxData";

function siteBase() {
  const production = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return publicSiteUrl(production ? `https://${production}` : "https://www.clientelesuite.com");
}

/**
 * r: { business_name, first_name, due_date, set_aside_percent }
 * q: the quarter (lib/taxes.js quarterForDue) with setAsideCents and
 *   profitCents filled in, or without them when the numbers couldn't load.
 */
export function taxReminderEmail(r, q, to, base) {
  const name = String(r.first_name || "").trim();
  const due = shortDay(r.due_date, true);
  const link = `${base}/dashboard/money?view=year&date=${q.taxYear}-01-01&tab=taxes#quarters`;
  const hasNumbers = typeof q.setAsideCents === "number";
  const amount = hasNumbers ? formatPrice(q.setAsideCents) : null;
  const percent = Number(r.set_aside_percent ?? 25);
  const period = `${q.label} ${q.taxYear}`;
  const summary = hasNumbers
    ? `For ${period}, you've set aside ${amount} in Clientele (${percent}% of ${formatPrice(Math.max(0, q.profitCents))} profit recorded).`
    : `It's for ${period}.`;
  return {
    to,
    subject: `Estimated taxes are due ${shortDay(r.due_date)}`,
    html: emailLayout(`Estimated taxes are due ${due}`, [
      `<p>${name ? `Hi ${escapeHtml(name)},` : "Hi,"} a reminder for <strong>${escapeHtml(r.business_name || "your business")}</strong>: the next quarterly estimated tax payment is due <strong>${escapeHtml(due)}</strong>.</p>`,
      `<p>${escapeHtml(summary)}</p>`,
      `<p>Once you've paid, log the amount, date and confirmation number in Money, under Taxes, so it's ready at tax time.</p>`,
      `<p style="margin-top:22px;">${emailButton(link, "Open Taxes")}</p>`,
      emailNote(
        `Not tax advice. Ask your tax preparer what to pay. If the date falls on a weekend or holiday, it moves to the next business day. You get this because quarterly tax reminders are on in Money, Taxes; you can turn them off there.`
      ),
    ]),
    text: [
      name ? `Hi ${name},` : "Hi,",
      `A reminder for ${r.business_name || "your business"}: the next quarterly estimated tax payment is due ${due}.`,
      summary,
      "Once you've paid, log the amount, date and confirmation number in Money, under Taxes.",
      `Open Taxes: ${link}`,
      "",
      "Not tax advice. Ask your tax preparer what to pay. You get this because quarterly tax reminders are on in Money, Taxes; you can turn them off there.",
    ].join("\n"),
  };
}

// The every-minute job. Returns { sent, skipped }.
export async function runTaxReminders() {
  if (!emailConfigured() || !process.env.SUPABASE_SECRET_KEY) return { sent: 0, skipped: 0 };
  const admin = createAdminClient();
  const { data: rows, error } = await admin.rpc("tax_reminder_claim", { p_limit: 20 });
  if (error) {
    if (!/tax_reminder_claim/.test(error.message)) await reportError("Tax reminders", new Error(error.message));
    return { sent: 0, skipped: 0 };
  }
  if (!rows?.length) return { sent: 0, skipped: 0 };
  const base = siteBase();
  const emails = await stylistEmails(admin, rows.map((r) => r.stylist_id));
  let sent = 0;
  let skipped = 0;
  for (const r of rows) {
    const done = async (wasSent) => {
      const { error: doneError } = await admin.rpc("tax_reminder_done", { p_stylist_id: r.stylist_id, p_due_date: r.due_date, p_sent: wasSent });
      if (doneError) console.error("Tax reminder: couldn't mark done", r.stylist_id, r.due_date, doneError.message);
    };
    const release = () => admin.rpc("tax_reminder_release", { p_stylist_id: r.stylist_id, p_due_date: r.due_date });
    try {
      const q = quarterForDue(String(r.due_date));
      if (!q || !emails[r.stylist_id]) {
        await done(false);
        skipped += 1;
        continue;
      }
      // That quarter's numbers. If they can't load, the reminder still goes
      // without them.
      let quarter = q;
      try {
        const year = await loadTaxYear(admin, r.stylist_id, q.taxYear, {
          ready: true,
          timezone: r.timezone || "America/Chicago",
          businessName: r.business_name || "",
          mileageRate: 0.7,
          percent: Number(r.set_aside_percent ?? 25),
          remindersOn: true,
        });
        const found = year.summary.quarters.find((x) => x.quarter === q.quarter);
        // Already paid the IRS for that quarter: no reminder. (A state
        // payment alone doesn't count; the federal one may still be due.)
        if (federalPaid(found)) {
          await done(false);
          skipped += 1;
          continue;
        }
        if (found && !year.error) quarter = found;
      } catch (err) {
        console.error("Tax reminder: numbers didn't load", r.stylist_id, err?.message);
      }
      const [result] = await sendEmails([taxReminderEmail(r, quarter, emails[r.stylist_id], base)]);
      if (result?.ok) {
        await done(true);
        sent += 1;
      } else {
        await release();
      }
    } catch (err) {
      // One business's problem never stops the others.
      await release();
      await reportError("Tax reminders", err);
    }
  }
  return { sent, skipped };
}
