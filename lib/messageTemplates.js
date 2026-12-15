// Message templates (roadmap phase 2): ready-made emails a pro sends to a
// client from their card in one tap, in their own words if they edit them
// (Settings → Messages). Plain module, no imports, so the browser, the
// server and `npm test` share it.
//
// Placeholders in curly brackets are filled in for each client:
//   {first_name}   the client's first name
//   {business}     the business name
//   {last_service} their last service
//   {last_visit}   the day of their last visit ("Dec 3")
//   {due_date}     when they're next due ("Tue, Jan 5")
//   {next_visit}   their next booked visit ("Tue, Jan 5 at 2:00 PM")
//   {booking_link} the booking page
//   {review_link}  a link to rate their last visit and leave a review
//                  (added when the email is sent)

export const PLACEHOLDERS = [
  ["first_name", "Their first name"],
  ["business", "Your business name"],
  ["last_service", "Their last service"],
  ["last_visit", "The day of their last visit"],
  ["due_date", "When they're next due"],
  ["next_visit", "Their next booked visit"],
  ["booking_link", "Your booking page"],
  ["review_link", "A link to leave a review"],
];
const KNOWN = new Set(PLACEHOLDERS.map(([k]) => k));

export const SUBJECT_MAX = 120;
export const BODY_MAX = 2000;

// The nine templates, in the order they're listed. `needs`: placeholders
// the default wording uses that a client might not have yet.
export const MESSAGE_TEMPLATES = [
  {
    key: "thank_you",
    label: "Thank you",
    note: "After a visit",
    subject: "Thank you from {business}",
    body: "Hi {first_name},\n\nThank you for coming in for your {last_service} on {last_visit}. It was lovely to see you.\n\nWhenever you're ready for your next visit, you can book here: {booking_link}\n\nSee you soon,\n{business}",
  },
  {
    key: "rebook",
    label: "Rebook nudge",
    note: "Before they're due",
    subject: "Shall we get your next visit booked?",
    body: "Hi {first_name},\n\nJust a friendly nudge to get your next visit in the book, so you get a time that suits you. You'll be due around {due_date}.\n\nPick a time here: {booking_link}\n\n{business}",
  },
  {
    key: "due",
    label: "You're due",
    note: "Due now or overdue",
    subject: "You're due for your next visit",
    body: "Hi {first_name},\n\nIt's been a little while since your {last_service} on {last_visit}, so you're due for your next visit.\n\nGrab a time that works for you: {booking_link}\n\nHope to see you soon,\n{business}",
  },
  {
    key: "reminder",
    label: "Day-before reminder",
    note: "With a visit booked",
    subject: "See you tomorrow",
    body: "Hi {first_name},\n\nJust a reminder that we'll see you tomorrow, {next_visit}.\n\nIf anything changes, reply to this email and let us know.\n\n{business}",
  },
  {
    key: "aftercare",
    label: "Aftercare",
    note: "The day after a visit",
    subject: "Looking after your {last_service}",
    body: "Hi {first_name},\n\nThanks again for coming in. A few tips to keep your {last_service} at its best:\n\n(Write your tips here.)\n\nAny questions, just reply to this email.\n\n{business}",
  },
  {
    key: "miss_you",
    label: "We miss you",
    note: "Gone quiet",
    subject: "We miss you at {business}",
    body: "Hi {first_name},\n\nIt's been a while since your last visit, and we'd love to see you again.\n\nPick a time that suits you: {booking_link}\n\n{business}",
  },
  {
    key: "birthday",
    label: "Birthday",
    note: "On their birthday",
    subject: "Happy birthday, {first_name}",
    body: "Hi {first_name},\n\nHappy birthday from all of us at {business}. We hope you have a wonderful day.\n\nTreat yourself to a visit whenever you like: {booking_link}",
  },
  {
    key: "review",
    label: "Review request",
    note: "After a good visit",
    subject: "Would you leave {business} a review?",
    body: "Hi {first_name},\n\nThank you for coming back to {business}. If you've enjoyed your visits, would you leave a short review? It takes a minute and really helps.\n\nTap a star here: {review_link}\n\nThank you,\n{business}",
  },
  {
    key: "cancelled",
    label: "Cancellation follow-up",
    note: "After a cancel or no-show",
    subject: "Sorry we missed you",
    body: "Hi {first_name},\n\nSorry we didn't get to see you this time. Whenever you'd like to rebook, here's the link: {booking_link}\n\nHope to see you soon,\n{business}",
  },
];

export const TEMPLATE_KEYS = MESSAGE_TEMPLATES.map((t) => t.key);
export const templateByKey = (key) => MESSAGE_TEMPLATES.find((t) => t.key === key) || null;

// Wording tidied: line breaks normalised, at most two in a row, trimmed and
// capped. Empty means "use the default".
export function cleanTemplateText(text, max) {
  return String(text || "")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, max)
    .trim();
}

/**
 * The templates with the pro's own wording on top of the defaults.
 * saved: [{ template_key, subject, body }] (message_templates rows)
 * swap: optional (text) => text, the trade's words for the defaults
 *   (a tutor's "session" for "visit"); the pro's own words are left alone.
 */
export function mergeTemplates(saved = [], swap = null) {
  const mine = new Map((saved || []).map((r) => [r.template_key, r]));
  return MESSAGE_TEMPLATES.map((t) => {
    const own = mine.get(t.key);
    const subject = cleanTemplateText(own?.subject, SUBJECT_MAX);
    const body = cleanTemplateText(own?.body, BODY_MAX);
    const fix = (s) => (swap ? swap(s) : s);
    return {
      key: t.key,
      label: t.label,
      note: t.note,
      subject: subject || fix(t.subject),
      body: body || fix(t.body),
      defaultSubject: fix(t.subject),
      defaultBody: fix(t.body),
      edited: Boolean(subject || body),
    };
  });
}

// The placeholders used in some text: ["first_name", ...] (known ones only).
export function placeholdersIn(text) {
  return [...new Set([...String(text || "").matchAll(/\{([a-z_]+)\}/g)].map((m) => m[1]).filter((k) => KNOWN.has(k)))];
}

// Unknown {words} in curly brackets (a typo like {firstname}).
export function unknownPlaceholders(text) {
  return [...new Set([...String(text || "").matchAll(/\{([^{}\s]{1,30})\}/g)].map((m) => m[1]).filter((k) => !KNOWN.has(k)))];
}

/**
 * Fills the placeholders. values: { first_name, business, ... }; a value
 * that's missing or empty is left as {name} and listed in `missing`.
 * keep: placeholder names to leave as they are (filled later, on send).
 * Returns { text, missing }.
 */
export function fillTemplate(text, values = {}, { keep = [] } = {}) {
  const missing = new Set();
  const out = String(text || "").replace(/\{([a-z_]+)\}/g, (m, k) => {
    if (!KNOWN.has(k) || keep.includes(k)) return m;
    const v = values[k];
    if (v === undefined || v === null || String(v).trim() === "") {
      missing.add(k);
      return m;
    }
    return String(v);
  });
  return { text: out, missing: [...missing] };
}

// What a missing placeholder means, for the card.
export function missingWords(key, firstName = "This client") {
  const who = firstName || "This client";
  return (
    {
      first_name: `${who} has no name on their card`,
      last_service: `${who} has no past visit yet`,
      last_visit: `${who} has no past visit yet`,
      due_date: `${who} has no past visit, so no due date`,
      next_visit: `${who} has no visit booked`,
      booking_link: "Your booking page isn't set up yet",
      review_link: `${who} has no past visit to review yet`,
      business: "Your business has no name yet",
    }[key] || `{${key}} can't be filled in`
  );
}

// The first name from a full name.
export const firstNameOf = (name) => String(name || "").trim().split(/\s+/)[0] || "";

// "Tue, Jan 5 at 2:00 PM"
export function visitWhen(date, time) {
  if (!/^\d{4}-\d{2}-\d{2}/.test(String(date || ""))) return "";
  const [y, m, d] = String(date).slice(0, 10).split("-").map(Number);
  const day = new Date(Date.UTC(y, m - 1, d));
  const label = `${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][day.getUTCDay()]}, ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m - 1]} ${d}`;
  if (!/^\d{2}:\d{2}/.test(String(time || ""))) return label;
  const [h, min] = String(time).split(":").map(Number);
  return `${label} at ${h % 12 === 0 ? 12 : h % 12}:${String(min).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

// How long before the same template can go to the same client again
// without a second tap ("Send again?").
export const RESEND_HOURS = 24;

// A visit the review link can point to: it went ahead and has already
// ended. localNow: "YYYY-MM-DDTHH:MM" on the pro's clock (lib/localTime.js).
export function reviewableVisit(b, localNow) {
  if (!b || !b.cancel_token || b.outcome === "no_show" || b.outcome === "replaced") return false;
  if (!/^\d{4}-\d{2}-\d{2}/.test(String(b.booking_date || ""))) return false;
  const end = `${String(b.booking_date).slice(0, 10)}T${String(b.end_time || "23:59").slice(0, 5)}`;
  return end < String(localNow || "");
}
