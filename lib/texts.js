// Text messages to clients: the words, and the rules about who can get one.
// No database or network here (that's lib/textsServer.js), so the booking
// page and the tests can use it too.
//
// A client gets a text only when all three are true:
//   1. Twilio is set up (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM
//      in Vercel; see TEXTS_SETUP.md),
//   2. they ticked the "Text me..." box for that booking or waitlist spot
//      (never ticked for them), and
//   3. their number is a US or Canadian number (+1).
import { normalizePhone } from "./phone";

// The words next to each "Text me" box. Kept here so the page, the saved
// record (text_consents.consent_text) and TEXTS_SETUP.md say the same thing.
export const CONSENT_FOOTER =
  "Msg & data rates may apply. Msg frequency varies. Reply STOP to opt out, HELP for help.";
export const CONSENT_LEAD = {
  booking: "Text me about this booking (confirmation, reminders, schedule changes).",
  waitlist: "Text me about this waitlist (when a time opens up).",
  request: "Text me about this request (when it's approved, with the link to book).",
};
export const CONSENT_WORDS = Object.fromEntries(
  Object.entries(CONSENT_LEAD).map(([k, lead]) => [k, `${lead} ${CONSENT_FOOTER}`])
);

// The note under each box (TextConsent.js).
export function consentNote(business) {
  return `Optional. Texts come from Clientele on behalf of ${business || "this business"}. We don't share or sell your number.`;
}

// Everything the client saw by the box, as saved in text_consents.
export function consentRecord(kind, business) {
  return `${CONSENT_WORDS[kind] || ""} ${consentNote(business)} See our Privacy Policy and Terms.`.trim();
}

// The end of the first text Clientele sends to a number (and of the first
// one after they opt out and later opt back in).
export const OPT_OUT_LINE = "Reply STOP to opt out, HELP for help.";

// Twilio's error for a number that replied STOP to us.
export const TWILIO_OPTED_OUT = 21610;

// North American numbers (+1) that belong to neither the US nor Canada:
// the Caribbean countries that share the +1 code. Toll-free verification
// covers the US and Canada only.
const NOT_US_CA = new Set([
  "242", "246", "264", "268", "284", "345", "441", "473", "649", "658", "664",
  "721", "758", "767", "784", "809", "829", "849", "868", "869", "876",
]);
// Toll-free and premium area codes can't receive texts from us.
const NOT_MOBILE = new Set(["800", "833", "844", "855", "866", "877", "888", "900"]);

// "(312) 555-0199" -> "+13125550199" if it's a US or Canadian number that
// can get texts, otherwise null. (Whether it's a mobile or a landline only
// Twilio knows; a landline just fails quietly.)
export function textablePhone(input) {
  const e164 = normalizePhone(input);
  const m = /^\+1([2-9]\d{2})([2-9]\d{2})(\d{4})$/.exec(e164 || "");
  if (!m) return null;
  if (NOT_US_CA.has(m[1]) || NOT_MOBILE.has(m[1])) return null;
  return e164;
}

// "+13125550199" -> "(312) ***-0199", for logs and the Control Room.
export function maskPhone(phone) {
  const d = String(phone || "").replace(/\D/g, "").slice(-10);
  return d.length === 10 ? `(${d.slice(0, 3)}) ***-${d.slice(6)}` : "a number";
}

// Is Twilio set up? The three settings from TEXTS_SETUP.md. TEXT_MESSAGES=off
// in Vercel switches texts off again without removing them.
export function twilioConfigured(env = process.env) {
  if (String(env.TEXT_MESSAGES || "").toLowerCase() === "off") return false;
  const sid = String(env.TWILIO_ACCOUNT_SID || "").trim();
  const token = String(env.TWILIO_AUTH_TOKEN || "").trim();
  const from = String(env.TWILIO_FROM || "").trim();
  return /^AC[0-9a-fA-F]{32}$/.test(sid) && token.length >= 16 && (/^\+\d{8,15}$/.test(from) || /^MG[0-9a-fA-F]{32}$/.test(from));
}

// Did Twilio refuse because the number replied STOP?
export function isOptOutError(error) {
  return Number(error?.twilioCode) === TWILIO_OPTED_OUT;
}

// Characters a text can carry in its plain 160-per-part form (GSM-7).
// Anything else (curly quotes, emoji) makes each part only 70 long.
const GSM7 =
  "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà";
const GSM7_EXT = "^{}\\[~]|€";

// How many parts (Twilio "segments") a text is billed as.
export function smsSegments(body) {
  const text = String(body || "");
  let units = 0;
  let gsm = true;
  for (const ch of text) {
    if (GSM7.includes(ch)) units += 1;
    else if (GSM7_EXT.includes(ch)) units += 2;
    else {
      gsm = false;
      break;
    }
  }
  if (!gsm) {
    const len = [...text].length;
    return len <= 70 ? 1 : Math.ceil(len / 67);
  }
  return units <= 160 ? 1 : Math.ceil(units / 153);
}

// Business names and services can carry characters that cost extra parts
// (curly apostrophes from an iPhone, dashes, "·", emoji). Swap the common
// ones, take accents off the rest where that keeps the letter, and drop
// anything else, so every text stays plain GSM-7.
// Letters that don't come apart into a plain letter plus an accent.
const NO_DECOMPOSE = {
  Ł: "L", ł: "l", Đ: "D", đ: "d", Ð: "D", ð: "d", ı: "i", Ħ: "H", ħ: "h", Ŧ: "T", ŧ: "t",
  Œ: "OE", œ: "oe", Þ: "Th", þ: "th", ĸ: "k", Ŀ: "L", ŀ: "l", ŉ: "n", Ŋ: "N", ŋ: "n", ſ: "s",
};

export function plainText(text) {
  const swapped = String(text ?? "")
    .replace(/[ŁłĐđÐðıĦħŦŧŒœÞþĸĿŀŉŊŋſ]/g, (c) => NO_DECOMPOSE[c])
    .replace(/[‘’ʼ]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—·•]/g, "-")
    .replace(/…/g, "...")
    .replace(/[\r\n\t]/g, " ");
  let out = "";
  for (const ch of swapped) {
    if (GSM7.includes(ch) && ch !== "\n" && ch !== "\r") out += ch;
    else {
      const bare = ch.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      if (bare.length === 1 && GSM7.includes(bare)) out += bare;
    }
  }
  return out.replace(/\s+/g, " ").trim();
}

// A business or service name, made safe to put in a text: plain GSM-7, and
// no web addresses or long numbers (a name can't smuggle in a link or a
// phone number to call).
export function safeName(text) {
  return plainText(
    String(text ?? "")
      .replace(/\b(?:https?:\/\/|www\.)\S*/gi, " ")
      // Anything shaped like a web address (word.word, no space after the
      // dot), whatever its ending. "St. Louis" and "Ana's" stay.
      .replace(/\b[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}\b(?:\/\S*)?/gi, " ")
      // Vanity numbers like 1-800-FLOWERS.
      // ("888 Nails" stays: a vanity number joins with a dash or a dot.)
      .replace(/(?:\b1[\s.-]?)?\b(?:800|888|877|866|855|844|833)[.-][a-z0-9][a-z0-9-]{2,}/gi, " ")
      .replace(/\d(?:[\s().+-]*\d){6,}/g, " ")
  )
    .replace(/\s+([,.;:!?])/g, "$1")
    .replace(/^[\s\-,.;:]+|[\s\-,;:]+$/g, "");
}

const clip = (text, n) => {
  const t = safeName(text);
  if (t.length <= n) return t;
  // Cut at a word, and drop a dangling "&", "-" or comma.
  const cut = t.slice(0, n + 1);
  const space = cut.lastIndexOf(" ");
  return (space > n / 2 ? cut.slice(0, space) : t.slice(0, n)).replace(/[\s&,;:\-+/]+$/, "");
};

// "2026-12-03" -> "Thu Dec 3".
export function shortDate(dateText) {
  const [y, m, d] = String(dateText).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).replace(",", "");
}

// "14:30:00" -> "2:30 PM".
export function shortTime(timeText) {
  const [h, m] = String(timeText).split(":").map(Number);
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

// "today", "tomorrow" or "Thu Dec 3", for the business's time zone.
// today: "YYYY-MM-DD" in that zone.
export function dayWord(dateText, today) {
  if (today) {
    const [y, m, d] = today.split("-").map(Number);
    const tomorrow = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
    if (dateText === today) return "today";
    if (dateText === tomorrow) return "tomorrow";
  }
  return shortDate(dateText);
}

// Adds "Reply STOP to opt out, HELP for help." to the first text a number gets.
export function withOptOut(body, first) {
  return first ? `${body} ${OPT_OUT_LINE}` : body;
}

// ---------- The texts ----------
// Each starts "<Business> via Clientele:", so the client knows who it's
// from (every pro texts from the same Clientele number) and carriers see
// the brand that registered the number.
// Names are cut so every text stays within 2 parts (306 plain characters)
// even with the longest names, links and the first text's STOP line
// (tests/texts.test.mjs checks the worst case of each).
const from = (business, n = 32) => `${clip(business, n) || "Your pro"} via Clientele`;
const what = (service, n = 32) => clip(service, n) || "appointment";

// "today", "tomorrow" or "on Thu Dec 3". today: "YYYY-MM-DD" in the
// business's time zone (without it, always the date).
const onDay = (date, today) => {
  const when = dayWord(date, today);
  return when === "today" || when === "tomorrow" ? when : `on ${when}`;
};

// "You're booked", soon after the booking is confirmed (after the deposit,
// if there is one). link: "Manage my appointment". today: as above, so a
// deposit paid the day before reads "You're booked for ... tomorrow at ...".
export function confirmationText({ business, service, date, time, today, link }) {
  return `${from(business)}: You're booked for ${what(service)} ${onDay(date, today)} at ${shortTime(time)}. Manage or cancel: ${link}`;
}

// 24 hours before. when: "tomorrow", "today" or a date.
export function reminderText({ business, service, date, time, today, link }) {
  return `${from(business)}: Reminder, ${what(service)} ${onDay(date, today)} at ${shortTime(time)}. Reschedule, cancel or running late: ${link}`;
}

// After the client moves their appointment, or the business moves it.
// "Your Silk press is now tomorrow at 2:30 PM" when it's that close.
export function movedText({ business, service, date, time, today, link }) {
  const when = dayWord(date, today);
  return `${from(business)}: Your ${what(service)} is now ${when} at ${shortTime(time)}. Manage: ${link}`;
}

// After the business cancels it.
export function cancelledText({ business, service, date, time, link }) {
  return `${from(business)}: Your ${what(service)} on ${shortDate(date)} at ${shortTime(time)} was cancelled. ${link ? `Book another time: ${link}` : "Reply to their email with any questions."}`;
}

// The waitlist's "a time opened up" (lib/waitlist.js), as before.
// offers: [{ slot_date, slot_time, claim_token }].
export function waitlistText({ business, service, offers, bookUrl, manageToken }) {
  const first = offers[0];
  if (offers.length === 1) {
    return `${from(business, 18)}: ${shortDate(first.slot_date)} at ${shortTime(first.slot_time)} opened up for ${what(service, 18)}. First to claim gets it: ${bookUrl}/claim?t=${first.claim_token}`;
  }
  return `${from(business, 18)}: ${offers.length} times opened up for ${what(service, 18)}. First to claim gets one: ${bookUrl}/waitlist?t=${manageToken}`;
}

// A "request first" service's request was approved. link: the booking link
// only this client can use.
export function requestApprovedText({ business, service, link }) {
  return `${from(business, 24)}: Good news, your ${what(service, 24)} request was approved. Book your time: ${link}`;
}

// The Control Room's "Send me a test text".
export function testText() {
  return "Clientele: This is a test text from your Control Room. Texts to clients are working.";
}
