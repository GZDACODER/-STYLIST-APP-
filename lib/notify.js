// Sending emails (with Resend) and text messages (with Twilio). Server code only.
//
// Emails need RESEND_API_KEY and EMAIL_FROM in Vercel.
// Texts switch on by themselves once TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN
// and TWILIO_FROM are added in Vercel (see TEXTS_SETUP.md), and only reach
// clients who ticked a "Text me" box (lib/texts.js, lib/textsServer.js).
// TEXT_MESSAGES=off switches them off again.

import { isDemoEmail } from "./demo";
import { twilioConfigured } from "./texts";
import { createAdminClient } from "./supabase/admin";

export function emailConfigured() {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

export function textsEnabled() {
  return twilioConfigured();
}

async function resend(path, body) {
  const response = await fetch(`https://api.resend.com${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw new Error(`Resend said ${response.status}: ${await response.text()}`);
  }
}

function toResend({ to, subject, html, text, replyTo, attachments }) {
  return {
    from: process.env.EMAIL_FROM,
    to: [to],
    subject,
    html,
    text,
    ...(replyTo ? { reply_to: replyTo } : {}),
    // [{ filename, content (base64) }], e.g. a signed agreement's PDF.
    ...(attachments?.length ? { attachments } : {}),
  };
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Sends emails: [{ to, subject, html, text, replyTo }].
// Returns { ok, error } for each one: did it send, and if not, Resend's reason.
export async function sendEmails(messages) {
  const results = await deliver(messages);
  await logEmails(messages, results);
  return results;
}

// Notes each email sent (when, whether it went, the subject; never the
// address) for the Control Room's daily count against Resend's limit
// (supabase/migrations/0055_email_log.sql). Never stops an email.
async function logEmails(messages, results) {
  if (!process.env.SUPABASE_SECRET_KEY || !messages.length) return;
  try {
    const rows = messages
      .map((m, i) => ({ m, r: results[i] || {} }))
      .filter(({ r }) => r.skipped !== "demo")
      .map(({ m, r }) => ({ ok: Boolean(r.ok), subject: String(m.subject || "").slice(0, 120), error: r.ok ? null : String(r.error || "").slice(0, 300) }));
    if (!rows.length) return;
    const { error } = await createAdminClient().from("email_log").insert(rows);
    if (error && !/email_log/.test(error.message)) console.error("Couldn't log emails", error.message);
  } catch (error) {
    console.error("Couldn't log emails", error.message);
  }
}

async function deliver(messages) {
  // Never email the demo salon's made-up address (lib/demo.js). Those count
  // as sent (so nothing retries them), and the results stay in order.
  const toDemo = (m) => [].concat(m.to).some((t) => isDemoEmail(t));
  if (messages.some(toDemo)) {
    const real = messages.filter((m) => !toDemo(m));
    const sent = real.length ? await deliver(real) : [];
    let i = 0;
    return messages.map((m) => (toDemo(m) ? { ok: true, skipped: "demo" } : sent[i++]));
  }
  if (!messages.length) return [];

  // Shows in Vercel's logs: which reply address each email carries, so a
  // missing Reply-To is easy to spot.
  for (const m of messages) {
    console.log(`Sending "${String(m.subject).slice(0, 60)}" with reply-to: ${m.replyTo || "none"}`);
  }

  // Up to 100 at once in one request.
  if (messages.length > 1) {
    try {
      for (let i = 0; i < messages.length; i += 100) {
        await resend("/emails/batch", messages.slice(i, i + 100).map(toResend));
      }
      return messages.map(() => ({ ok: true }));
    } catch (error) {
      // One bad address fails the whole batch, so send them one by one instead.
      console.error("Email batch failed, sending one at a time", error.message);
    }
  }

  const results = [];
  for (const message of messages) {
    try {
      await resend("/emails", toResend(message));
      results.push({ ok: true });
    } catch (error) {
      console.error("Couldn't send email", error.message);
      results.push({ ok: false, error: error.message });
    }
    // Resend allows a few emails per second.
    if (messages.length > 1) await wait(600);
  }
  return results;
}

// How long Twilio gets to answer (8 seconds; tests make it shorter).
export const TWILIO_TIMEOUT_MS = 8000;
const twilioTimeout = () => Number(process.env.TWILIO_TIMEOUT_MS_FOR_TESTS) || TWILIO_TIMEOUT_MS;

// Sends one text message. "to" is a number like "+15551234567".
// Use sendClientText (lib/textsServer.js) for clients: it checks they asked
// for texts and handles STOP. On failure the error carries Twilio's code
// (error.twilioCode, e.g. 21610 for a number that replied STOP).
export async function sendText(to, body) {
  const sid = String(process.env.TWILIO_ACCOUNT_SID || "").trim();
  const from = String(process.env.TWILIO_FROM || "").trim();
  const form = new URLSearchParams({ To: to, Body: body });
  // TWILIO_FROM is a phone number (+1555...) or a Messaging Service (MG...).
  if (from.startsWith("MG")) form.set("MessagingServiceSid", from);
  else form.set("From", from);

  // Twilio gets 8 seconds. No answer counts as a failed send (and is
  // logged by the caller), so nothing waits on a slow Twilio for long.
  let response;
  try {
    response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${sid}:${String(process.env.TWILIO_AUTH_TOKEN || "").trim()}`).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: form,
      signal: AbortSignal.timeout(twilioTimeout()),
    });
  } catch (cause) {
    const timedOut = cause?.name === "TimeoutError" || cause?.name === "AbortError";
    const error = new Error(timedOut ? `Twilio didn't answer within ${twilioTimeout() / 1000} seconds` : `Couldn't reach Twilio: ${cause?.message || cause}`);
    error.twilioCode = null;
    error.timedOut = timedOut;
    throw error;
  }
  if (!response.ok) {
    const raw = await response.text();
    let code = null;
    let message = raw;
    try {
      const parsed = JSON.parse(raw);
      code = Number(parsed.code) || null;
      message = parsed.message || raw;
    } catch {}
    // Phone numbers stay out of logs and error alerts.
    const safe = String(message).replace(/\+?\d[\d\s().-]{8,}\d/g, "[number]").slice(0, 300);
    const error = new Error(`Twilio said ${response.status}${code ? ` (error ${code})` : ""}: ${safe}`);
    error.twilioCode = code;
    error.status = response.status;
    throw error;
  }
  return response.json().catch(() => ({}));
}

// Makes text safe to put inside an email's HTML.
export function escapeHtml(text) {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// The email look, matching the site's "Stone" style: warm stone around an
// ivory sheet, a short brass hairline over a Georgia heading, ink words,
// muted small print, facts in a pale stone box with a brass edge, squared
// charcoal buttons with stone words, and a small "Sent with Clientele" line.
// Tables and inline styles so it holds together in Gmail, Apple Mail and
// Outlook. Web fonts don't load in most mail apps, so Georgia carries the
// voice (Newsreader on the site) and Helvetica/Arial the interface
// (Schibsted Grotesk on the site).
//
// Dark mode: mail apps that follow the phone's dark setting (Apple Mail,
// iOS Mail, Outlook for Mac) get the dark colours in the <style> below
// through the cl-* classes. The rest keep the inline light colours, which
// stay readable when Gmail inverts them.
//
// Every email builds its body from these helpers, so no email carries its
// own colours. parts: strings of HTML (already escaped).
export const EMAIL_SERIF = "Georgia,'Times New Roman',Times,serif";
export const EMAIL_SANS = "'Helvetica Neue',Helvetica,Arial,sans-serif";
const SERIF = EMAIL_SERIF;
const SANS = EMAIL_SANS;

export const EMAIL_COLORS = {
  stone: "#EDE8E0", // the page around the sheet, and button words
  sheet: "#FBF9F5", // the ivory sheet the words sit on
  tint: "#F3EFE8", // fact boxes and tiles
  line: "#DDD6CB", // hairlines and the sheet's edge
  ink: "#161514", // words and headings
  charcoal: "#2B2A28", // buttons
  muted: "#625E56", // small print
  brass: "#9C7A45", // the hairline and a fact box's edge, never words
};
const C = EMAIL_COLORS;

// Dark-mode colours, for mail apps that support them.
export const EMAIL_DARK_COLORS = {
  page: "#161514",
  sheet: "#252321",
  tint: "#302D2A",
  line: "#45433F",
  ink: "#EDE8E0",
  muted: "#B5AEA2",
  brass: "#C2A06C",
};
const D = EMAIL_DARK_COLORS;

const HEAD_STYLE = `<style>
:root{color-scheme:light dark;supported-color-schemes:light dark;}
@media screen and (max-width:480px){
.cl-pad{padding:28px 20px 24px !important;}
.cl-h{font-size:26px !important;}
}
@media (prefers-color-scheme:dark){
body,.cl-bg{background:${D.page} !important;}
.cl-sheet{background:${D.sheet} !important;border-color:${D.line} !important;color:${D.ink} !important;}
.cl-h,.cl-ink{color:${D.ink} !important;}
.cl-muted{color:${D.muted} !important;}
.cl-rule{background:${D.brass} !important;}
.cl-card{background:${D.tint} !important;border-color:${D.brass} !important;color:${D.ink} !important;}
.cl-tile{background:${D.tint} !important;border-color:${D.line} !important;}
.cl-line{border-color:${D.line} !important;}
.cl-link{color:${D.ink} !important;}
.cl-star{color:${D.brass} !important;}
.cl-gift{border-color:${D.brass} !important;}
.cl-btn{background:${D.ink} !important;border-color:${D.ink} !important;color:${D.page} !important;}
.cl-btn-o{background:transparent !important;border-color:${D.muted} !important;color:${D.ink} !important;}
}
</style>`;

export function emailLayout(heading, parts) {
  return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
${HEAD_STYLE}
</head>
<body class="cl-bg" style="margin:0;padding:0;background:${C.stone};">
<table role="presentation" class="cl-bg" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.stone};">
<tr><td align="center" style="padding:32px 12px 40px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">
<tr><td class="cl-sheet cl-pad" style="background:${C.sheet};border:1px solid ${C.line};padding:36px 34px 30px;font-family:${SANS};font-size:15px;line-height:1.6;color:${C.ink};overflow-wrap:break-word;word-wrap:break-word;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td class="cl-rule" width="32" height="1" style="width:32px;height:1px;background:${C.brass};font-size:1px;line-height:1px;">&nbsp;</td></tr></table>
<h1 class="cl-h" style="margin:18px 0 22px;font-family:${SERIF};font-weight:normal;font-size:30px;line-height:1.15;letter-spacing:-0.01em;color:${C.ink};">${heading}</h1>
${parts.filter(Boolean).join("\n")}
</td></tr>
<tr><td align="center" class="cl-muted" style="padding:20px 0 0;font-family:${SANS};font-size:10px;letter-spacing:0.22em;text-transform:uppercase;color:${C.muted};">
Sent with <span class="cl-ink" style="font-family:${SERIF};font-style:italic;font-size:14px;letter-spacing:0;text-transform:none;color:${C.charcoal};">Clientele</span>
</td></tr>
</table>
</td></tr>
</table>
</body></html>`;
}

// A squared charcoal button with stone words. outline: a thin charcoal
// frame instead (for less important links).
export function emailButton(href, label, { outline = false } = {}) {
  const look = outline
    ? `class="cl-btn-o" style="display:inline-block;background:transparent;color:${C.ink};border:1px solid ${C.charcoal};`
    : `class="cl-btn" style="display:inline-block;background:${C.charcoal};color:${C.stone};border:1px solid ${C.charcoal};`;
  return `<a href="${escapeHtml(href)}" ${look}text-decoration:none;font-family:${SANS};font-weight:600;font-size:14px;line-height:1.2;padding:13px 22px;border-radius:2px;">${escapeHtml(label)}</a>`;
}

// The facts of an email (a service, a date, a note) in a pale stone box with
// a brass edge. html: already escaped. preLine: keep the writer's line breaks.
export function emailCard(html, { preLine = false } = {}) {
  return `<p class="cl-card" style="margin:20px 0;padding:14px 18px;background:${C.tint};border-left:2px solid ${C.brass};color:${C.ink};${
    preLine ? "white-space:pre-line;" : ""
  }">${html}</p>`;
}

// Small print in the muted colour. html: already escaped.
export function emailNote(html, { preLine = false } = {}) {
  return `<p class="cl-muted" style="color:${C.muted};font-size:13px;line-height:1.55;${preLine ? "white-space:pre-line;" : ""}">${html}</p>`;
}

// Muted words inside a line (not a paragraph of their own).
export function emailMuted(html) {
  return `<span class="cl-muted" style="color:${C.muted};">${html}</span>`;
}

// An underlined ink link. label: already escaped HTML.
export function emailLink(href, label) {
  return `<a href="${escapeHtml(href)}" class="cl-link" style="color:${C.ink};text-decoration:underline;">${label}</a>`;
}

// Short items on their own lines, in place of a dotted row.
export function emailLines(items) {
  return items.filter(Boolean).join("<br>");
}

// A bold title over a muted line (a tip, a step). Both already escaped.
export function emailItem(title, text) {
  return `<p style="margin:0 0 12px;"><strong>${title}</strong><br>${emailMuted(text)}</p>`;
}

// A small tracked label over a list ("Last week", "To do").
export function emailLabel(text) {
  return `<p class="cl-muted" style="margin:22px 0 6px;font-size:11px;font-weight:600;letter-spacing:0.14em;text-transform:uppercase;color:${C.muted};">${text}</p>`;
}

// A plain bulleted list. items: already escaped HTML.
export function emailList(items) {
  return `<ul style="margin:0 0 14px;padding-left:18px;">${items.map((i) => `<li style="margin:3px 0;">${i}</li>`).join("")}</ul>`;
}

// A link shown in full in a pale box (a booking page's address).
export function emailUrlBox(href) {
  return `<p class="cl-card" style="margin:16px 0;padding:12px 16px;background:${C.tint};border-left:2px solid ${C.brass};word-break:break-all;">${emailLink(href, escapeHtml(href))}</p>`;
}

// A table row style with a hairline under it (lists of visits).
export function emailRowCell(extra = "") {
  return `class="cl-line" style="padding:9px 0;border-bottom:1px solid ${C.line};vertical-align:top;${extra}"`;
}

// The weekly numbers: big figures in pale tiles. tiles: [[number, label]].
export function emailTiles(tiles) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;border-spacing:6px;margin:10px -6px;"><tr>${tiles
    .map(
      ([n, label]) =>
        `<td class="cl-tile" style="width:${Math.floor(100 / tiles.length)}%;padding:14px 8px;background:${C.tint};border:1px solid ${C.line};text-align:center;vertical-align:top;"><div class="cl-ink" style="font-family:${SERIF};font-size:22px;line-height:1.1;color:${C.ink};">${escapeHtml(
          n
        )}</div><div class="cl-muted" style="font-size:10px;letter-spacing:0.12em;text-transform:uppercase;color:${C.muted};margin-top:6px;">${escapeHtml(
          label
        )}</div></td>`
    )
    .join("")}</tr></table>`;
}

// One-tap rating stars, in brass. hrefFor(n): the link for n stars.
export function emailStars(hrefFor) {
  return [1, 2, 3, 4, 5]
    .map(
      (n) =>
        `<a href="${escapeHtml(hrefFor(n))}" class="cl-star" style="display:inline-block;margin:0 4px;font-size:28px;line-height:1;color:${C.brass};text-decoration:none;" aria-label="${n} star${n === 1 ? "" : "s"}">★</a>`
    )
    .join("");
}

// A gift card, drawn as a card: a charcoal plate with a brass hairline, the
// amount in Georgia and the code in spaced capitals. Escaped here.
export function emailGiftCard({ amount, business, code }) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:20px 0;"><tr><td class="cl-gift" style="padding:26px 20px 24px;border:1px solid ${C.charcoal};background:${C.charcoal};color:${C.stone};text-align:center;font-family:${SANS};">
<p style="margin:0;font-size:11px;letter-spacing:0.22em;text-transform:uppercase;color:${D.brass};">Gift card</p>
<p style="margin:10px 0 4px;font-family:${SERIF};font-size:38px;line-height:1.1;color:${C.stone};">${escapeHtml(amount)}</p>
<p style="margin:0;font-size:14px;color:${D.muted};">${escapeHtml(business)}</p>
<table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" style="margin:16px auto 14px;"><tr><td width="32" height="1" style="width:32px;height:1px;background:${D.brass};font-size:1px;line-height:1px;">&nbsp;</td></tr></table>
<p style="margin:0;font-size:20px;letter-spacing:0.18em;font-weight:600;color:${C.stone};">${escapeHtml(code)}</p>
</td></tr></table>`;
}

// A one-time code, large and spaced, in a fact box. Escaped here.
export function emailCode(code) {
  return `<p class="cl-card" style="margin:20px 0;padding:16px 18px;background:${C.tint};border-left:2px solid ${C.brass};font-family:${SERIF};font-size:32px;line-height:1.2;letter-spacing:0.18em;color:${C.ink};">${escapeHtml(code)}</p>`;
}

// Typed text with web addresses turned into links and line breaks kept
// (the owner's own emails to pros).
export function emailLinkify(text) {
  return escapeHtml(text)
    .replace(/(https?:\/\/[^\s<]+)/g, `<a href="$1" class="cl-link" style="color:${C.ink};text-decoration:underline;word-break:break-all;">$1</a>`)
    .replace(/\n/g, "<br>");
}
