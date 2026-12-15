// Emails made from the message templates (lib/messageTemplates.js), and the
// automatic review request (supabase/migrations/0088_retention.sql).
// Server only.
//   - A message a pro sends from a client card: their template, filled in
//     and maybe tweaked, as a plain, warm email. Replies go to the pro.
//   - The review request: once per client, ever, the day after their 2nd or
//     3rd visit when the pro has review requests on. It uses the pro's own
//     "Review request" wording if they wrote one, and links to the same
//     "rate your visit" page as the after-visit email (/client/rate).
import { createAdminClient } from "@/lib/supabase/admin";
import { emailButton, emailConfigured, emailLayout, emailLinkify, emailNote, escapeHtml, sendEmails } from "@/lib/notify";
import { clientReplyEmails } from "@/lib/waitlist";
import { publicSiteUrl } from "@/lib/siteUrl";
import { reportError } from "@/lib/errorAlerts";
import { swapWords, templateFor } from "@/lib/templates";
import { cleanTemplateText, fillTemplate, firstNameOf, mergeTemplates, BODY_MAX, SUBJECT_MAX } from "@/lib/messageTemplates";
import { shortDate } from "@/lib/retention";

export const site = () => publicSiteUrl("https://www.clientelesuite.com");
export const bookingLinkFor = (slug) => (slug ? `${site()}/book/${slug}` : "");
export const reviewLinkFor = (token) => (token ? `${site()}/client/rate?t=${token}` : "");

/**
 * The email for one message. subject/body: the finished words (placeholders
 * already filled). business: the business name, for the small print.
 * link: { href, label } for a button under the words (optional).
 */
export function templateMessageEmail({ to, replyTo, subject, body, business, link = null }) {
  const paragraphs = String(body || "")
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  return {
    to,
    ...(replyTo ? { replyTo } : {}),
    subject,
    html: emailLayout(escapeHtml(subject), [
      ...paragraphs.map((p) => `<p>${emailLinkify(p)}</p>`),
      link?.href ? `<p>${emailButton(link.href, link.label)}</p>` : "",
      emailNote(`Reply to this email to reach ${escapeHtml(business)}.`),
    ]),
    text: `${paragraphs.join("\n\n")}\n\nReply to this email to reach ${business}.`,
  };
}

// ---------- The review request ----------

// r: a row from review_requests_claim(). Returns the email, or null if the
// pro's wording can't be filled in (then the app's wording is used).
export function reviewRequestEmail(r, replyTo) {
  const tpl = templateFor(r.business_type, r.modules);
  const [review] = mergeTemplates(
    [{ template_key: "review", subject: cleanTemplateText(r.subject, SUBJECT_MAX), body: cleanTemplateText(r.body, BODY_MAX) }],
    (s) => swapWords(s, tpl.words)
  ).filter((t) => t.key === "review");
  const values = {
    first_name: firstNameOf(r.client_name),
    business: r.business_name,
    last_service: r.service_name,
    last_visit: shortDate(r.booking_date),
    booking_link: bookingLinkFor(r.slug),
    review_link: reviewLinkFor(r.cancel_token),
  };
  let subject = fillTemplate(review.subject, values);
  let body = fillTemplate(review.body, values);
  // The pro's own words use something this client doesn't have (a due
  // date, a booked visit): fall back to the app's wording.
  if (subject.missing.length || body.missing.length) {
    subject = fillTemplate(review.defaultSubject, values);
    body = fillTemplate(review.defaultBody, values);
  }
  // Their wording left out the link: it goes on a button.
  const hasLink = body.text.includes(values.review_link);
  return templateMessageEmail({
    to: r.client_email,
    replyTo,
    subject: subject.text,
    body: body.text,
    business: r.business_name,
    link: hasLink ? null : { href: values.review_link, label: "Leave a review" },
  });
}

// The every-minute job. Each request is taken in the same step it's read
// (review_requests_claim), so nobody is asked twice even if two runs
// overlap. A failed email is put back for the next run (3 tries). Quietly
// does nothing before the 0088 SQL is run or while email is off.
export async function runReviewRequests() {
  if (!emailConfigured() || !process.env.SUPABASE_SECRET_KEY) return { sent: 0 };
  const admin = createAdminClient();
  const { data: rows, error } = await admin.rpc("review_requests_claim", { p_limit: 25 });
  if (error) {
    if (!/review_requests_claim/.test(error.message)) await reportError("Review requests", new Error(error.message));
    return { sent: 0 };
  }
  if (!rows?.length) return { sent: 0 };
  const replyTo = await clientReplyEmails(admin, rows.map((r) => r.stylist_id));
  const emails = rows.map((r) => reviewRequestEmail(r, replyTo[r.stylist_id]));
  const results = await sendEmails(emails);
  let sent = 0;
  for (const [i, r] of rows.entries()) {
    if (results[i]?.ok) {
      const { error: markError } = await admin.rpc("review_request_sent", { p_client_id: r.client_id, p_subject: emails[i].subject });
      // The email went, so it stays claimed either way (never sent twice);
      // only the log is missing.
      if (markError) console.error("Review requests: couldn't mark sent", r.client_id, markError.message);
      sent += 1;
    } else {
      await admin.rpc("review_request_release", { p_client_id: r.client_id });
    }
    // Texts: when Twilio is live and the client has agreed to texts from
    // this business, a short version can go here with sendClientText
    // (lib/textsServer.js). Nothing is texted yet.
  }
  return { sent };
}
