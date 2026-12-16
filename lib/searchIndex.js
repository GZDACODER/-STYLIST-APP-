// The dashboard search (the "Search…" pill and Cmd/Ctrl+K in the app's frame,
// app/(studio)/dashboard/shell/AppShell.js): every page, tab and setting a pro
// can jump to, with the everyday words people type for each ("refund",
// "cancellation policy", "logo", "hours"), and the matcher that ranks them.
// A plain module with no imports so it runs in the browser and in `npm test`.
//
// Each entry: id, label, where (a short hint like "Money"), href, keywords
// (comma separated), icon (a name from the shell's icons), and optionally:
//   module: hidden when that feature is switched off (Settings > Business type)
//   admin:  only for the owner's admin accounts (the same as the nav's Admin)
// Labels and keywords can say {Clients}, {client}, {services}... and they're
// swapped for the pro's own words (a tutor's "Students").

export const SEARCH_ENTRIES = [
  // ---- Daily
  { id: "home", label: "Home", where: "Dashboard", href: "/dashboard", icon: "home", keywords: "dashboard, overview, start, main, get set up, setup, checklist, this month, up next, needs attention" },
  { id: "today", label: "Today", where: "Daily", href: "/dashboard/today", icon: "today", keywords: "today's {appointments}, schedule today, next up, who's coming, day, now, late, running late, open times this week" },
  { id: "calendar", label: "Calendar", where: "Daily", href: "/dashboard/bookings", icon: "calendar", keywords: "bookings, {appointments}, appointments, schedule, agenda, week, month, day view, diary, upcoming, past, cancel booking, reschedule, move booking, events" },
  { id: "add-event", label: "Add event", where: "Calendar", href: "/dashboard/bookings?add=event", icon: "calendar", keywords: "block time, busy, lunch, personal, appointment of my own, meeting, event, break" },
  { id: "openings", label: "Openings", where: "Daily", href: "/dashboard/openings", icon: "openings", keywords: "open times, open slots, available times, free spots, last minute, post openings, gaps, cancellations" },
  { id: "add-opening", label: "Add opening", where: "Openings", href: "/dashboard/openings#add-opening", icon: "openings", keywords: "post opening, new slot, free time, open a time" },
  { id: "waitlist", label: "Waitlist", where: "Openings", href: "/dashboard/openings?tab=waitlist", icon: "waitlist", module: "waitlist", keywords: "waiting list, wait list, queue, standby, who's waiting, cancellation list" },
  { id: "waitlist-settings", label: "Waitlist settings", where: "Openings", href: "/dashboard/openings?tab=waitlist#waitlist-settings", icon: "waitlist", module: "waitlist", keywords: "turn on waitlist, waitlist off, offer cancellations, waiting list settings" },
  { id: "requests", label: "Requests", where: "Daily", href: "/dashboard/requests", icon: "requests", module: "requests", keywords: "booking requests, approve, approval, ideas, consultation, pending, inquiries, enquiries" },
  { id: "wrapup", label: "Wrap up visits", where: "Daily", href: "/dashboard/wrapup", icon: "notes", keywords: "no show, no-show, mark visit, outcome, finished, done, completed, after visit, notes, my look" },
  { id: "wrapup-owed", label: "Balances owed (wrap up)", where: "Wrap up visits", href: "/dashboard/wrapup#owed", icon: "money", keywords: "owes, owing, unpaid, still to pay, balance due" },

  // ---- People
  { id: "clients", label: "{Clients}", where: "People", href: "/dashboard/clients", icon: "clients", keywords: "clients, customers, people, contacts, address book, list, regulars, phone numbers, emails, client cards, export clients, csv" },
  { id: "add-client", label: "Add {client}", where: "{Clients}", href: "/dashboard/clients#add-client", icon: "clients", keywords: "new client, new customer, add customer, create client, add person" },
  { id: "import-clients", label: "Import {clients}", where: "{Clients}", href: "/dashboard/clients#import", icon: "clients", keywords: "import, upload, csv, spreadsheet, contacts, move from, switch from, transfer clients, bring my clients" },
  { id: "invite-client", label: "Invite a new {client}", where: "{Clients}", href: "/dashboard/clients#invite", icon: "clients", keywords: "invite, invitation, send link, new client link, regulars only" },
  { id: "clients-due", label: "Due for a visit", where: "{Clients}", href: "/dashboard/clients?filter=due", icon: "clients", keywords: "overdue, due, you're due, lapsed, rebook, haven't been back, usual gap, invite back, retention, win back" },
  { id: "notes", label: "Visit notes", where: "{Clients}", href: "/dashboard/notes", icon: "notes", keywords: "notes, formula, colour formula, color formula, history, what i did" },
  { id: "projects", label: "Projects", where: "{Clients}", href: "/dashboard/projects", icon: "projects", module: "projects", keywords: "multi session, sleeve, piece, ongoing work, sessions" },
  { id: "packages", label: "Packages", where: "{Clients}", href: "/dashboard/packages", icon: "gift", module: "packages", keywords: "bundles, prepaid, sessions, packs, 5 pack, 10 pack, series, sell a package" },
  { id: "packages-past", label: "Used up packages", where: "Packages", href: "/dashboard/packages?show=past", icon: "gift", module: "packages", keywords: "past packages, finished packages, old packages" },
  { id: "reviews", label: "Reviews", where: "People", href: "/dashboard/reviews", icon: "reviews", keywords: "ratings, stars, feedback, testimonials, reply, approve review, comments" },
  { id: "reviews-all", label: "All reviews", where: "Reviews", href: "/dashboard/reviews?show=all", icon: "reviews", keywords: "every rating, all ratings, all feedback" },
  { id: "reviews-public", label: "Public reviews", where: "Reviews", href: "/dashboard/reviews?show=public", icon: "reviews", keywords: "shown reviews, on my profile, approved reviews" },
  { id: "followers", label: "Following you", where: "People", href: "/dashboard/followers", icon: "followers", keywords: "followers, fans, opening alerts, subscribers, who follows me" },

  // ---- Business: Money and its tabs
  { id: "money", label: "Money", where: "Business", href: "/dashboard/money", icon: "money", keywords: "earnings, income, revenue, takings, sales, paid, totals, cash, how much i made, export, csv, taxes, accountant, bookkeeping" },
  { id: "money-payments", label: "Payments", where: "Money", href: "/dashboard/money?tab=payments", icon: "money", keywords: "payments recorded, cash, zelle, cash app, venmo, tips, product sales, check" },
  { id: "money-expenses", label: "Expenses", where: "Money", href: "/dashboard/money?tab=expenses", icon: "money", keywords: "expense, spending, costs, receipts, receipt photo, supplies, booth rent, suite rent, write off, deductions, business expenses" },
  { id: "add-expense", label: "Add an expense", where: "Money", href: "/dashboard/money?tab=expenses#add-expense", icon: "money", keywords: "log expense, add receipt, record spending, bought supplies, paid rent" },
  { id: "money-mileage", label: "Mileage", where: "Money", href: "/dashboard/money?tab=mileage", icon: "money", keywords: "miles, mileage, driving, car, trips, irs rate, mileage deduction, gas" },
  { id: "money-taxes", label: "Taxes", where: "Money", href: "/dashboard/money?tab=taxes", icon: "money", keywords: "tax, taxes, quarterly taxes, estimated taxes, irs, set aside, profit, tax preparer, accountant, 1099, schedule c, year end" },
  { id: "record-payment", label: "Record payment", where: "Money", href: "/dashboard/money#record", icon: "money", keywords: "add payment, log payment, record tip, record cash, paid in cash, product sale" },
  { id: "money-owed", label: "Balances owed", where: "Money", href: "/dashboard/money?tab=owed", icon: "money", keywords: "owed, owes, owing, unpaid, debt, outstanding, balance due, still to pay" },
  { id: "money-links", label: "Payment links", where: "Money", href: "/dashboard/money?tab=links", icon: "money", keywords: "pay link, payment request, invoice, request money, charge, send a link to pay, bill a client" },
  { id: "money-payouts", label: "Stripe payouts", where: "Money", href: "/dashboard/money?tab=payouts", icon: "money", keywords: "payout, transfer, bank, deposit to bank, when do i get paid, stripe balance" },
  { id: "money-gifts", label: "Gift cards", where: "Money", href: "/dashboard/money?tab=gifts", icon: "gift", keywords: "gift card, gift certificate, voucher, present, gift code" },
  { id: "redeem-gift", label: "Redeem gift card", where: "Money", href: "/dashboard/money?tab=gifts#redeem", icon: "gift", keywords: "use gift card, redeem voucher, gift code, spend gift card" },
  // The Refunds tab (being added on Money in parallel).
  { id: "money-refunds", label: "Refunds", where: "Money", href: "/dashboard/money?tab=refunds", icon: "money", keywords: "refund, money back, return deposit, give back, refund deposit, reimburse, return payment" },

  // ---- Business: the rest
  { id: "insights", label: "Insights", where: "Business", href: "/dashboard/reports", icon: "reports", module: "reports", keywords: "reports, stats, statistics, analytics, numbers, charts, graphs, trends" },
  { id: "insights-revenue", label: "Revenue insights", where: "Insights", href: "/dashboard/reports?tab=revenue", icon: "reports", module: "reports", keywords: "revenue report, top services, income chart" },
  { id: "insights-clients", label: "{Client} insights", where: "Insights", href: "/dashboard/reports?tab=clients", icon: "reports", module: "reports", keywords: "rebooking, retention, lapsed, invite back, new clients, returning clients" },
  { id: "insights-schedule", label: "Schedule insights", where: "Insights", href: "/dashboard/reports?tab=schedule", icon: "reports", module: "reports", keywords: "busy times, busiest day, no-shows, quiet times, peak hours" },
  { id: "shop", label: "Shop", where: "Business", href: "/dashboard/shop", icon: "clients", keywords: "salon, chairs, team, staff, employees, booth renters, barbershop, studio, add a chair, one bill" },
  { id: "activity", label: "Activity", where: "More", href: "/dashboard/activity", icon: "activity", keywords: "log, history, what happened, audit, support log, changes" },
  { id: "share", label: "Share kit", where: "More", href: "/dashboard/share", icon: "share", keywords: "share my link, booking link, qr code, story, instagram, flyer, poster, print, promote, marketing, messages to send" },
  { id: "feedback", label: "Trial feedback", where: "More", href: "/dashboard/feedback", icon: "notes", keywords: "feedback, survey, tell us, suggestion, how's it going" },
  { id: "help", label: "Help", where: "Help centre", href: "/help", icon: "followers", keywords: "help, how to, faq, questions, support, contact, guide, tutorial, help center, help centre" },

  // ---- Settings (and the pages Settings links to)
  { id: "settings", label: "Settings", where: "Settings", href: "/dashboard/settings", icon: "settings", keywords: "preferences, options, account, configure, setup, log out, sign out, logout" },
  { id: "password", label: "Change password", where: "Account", href: "/forgot-password", icon: "settings", keywords: "password, reset password, forgot password, new password, login, sign in" },
  { id: "settings-business", label: "Business", where: "Settings", href: "/dashboard/settings/business", icon: "settings", keywords: "business name, name, first name, time zone, timezone, salon name, studio name" },
  { id: "settings-email", label: "Where client replies go", where: "Settings › Business", href: "/dashboard/settings/business#email", icon: "settings", keywords: "email, reply to, replies, inbox, contact email" },
  { id: "settings-type", label: "Business type & features", where: "Settings", href: "/dashboard/settings/type", icon: "settings", keywords: "business type, trade, barber, tattoo, tutor, stylist, features, modules, turn on, turn off, switch off, words, vocabulary" },
  { id: "hours", label: "Hours & days off", where: "Settings", href: "/dashboard/availability", icon: "settings", keywords: "hours, opening hours, hours of operation, business hours, availability, available, schedule, open, closed, days off, time off, vacation, holiday, weekly hours, working hours, block dates, away" },
  { id: "holidays", label: "Holidays", where: "Settings › Hours", href: "/dashboard/availability#holidays", icon: "settings", keywords: "public holidays, bank holidays, christmas, thanksgiving, closed for holidays, time off" },
  { id: "booking-page", label: "Booking page", where: "Settings", href: "/dashboard/settings/booking-page", icon: "settings", keywords: "booking link, my link, url, tagline, slug, page, website, book online" },
  { id: "branding", label: "Photos, logo & colour", where: "Settings › Booking page", href: "/dashboard/settings/booking-page", icon: "settings", keywords: "logo, colour, color, accent, photo, cover photo, picture, look, branding, brand, theme, portfolio, gallery, instagram, tiktok, facebook, website, phone, address, location, map" },
  { id: "rescheduling", label: "Rescheduling", where: "Settings › Booking page", href: "/dashboard/settings/booking-page", icon: "settings", keywords: "reschedule, move appointment, change time, cutoff, clients move their own" },
  { id: "appearance", label: "Appearance", where: "Settings", href: "/dashboard/settings/appearance", icon: "settings", keywords: "dark mode, light mode, night mode, theme, colours, colors, brightness, match my phone, appearance" },
  { id: "profile", label: "Public profile", where: "Settings", href: "/dashboard/settings/profile", icon: "settings", keywords: "profile, bio, about me, find me, search listing, handle, specialties, city, be found" },
  { id: "services", label: "{Services}", where: "Settings", href: "/dashboard/services", icon: "settings", keywords: "services, menu, price list, prices, pricing, treatments, durations, how long, what i offer, lessons, sessions" },
  { id: "add-service", label: "Add a {service}", where: "{Services}", href: "/dashboard/services#add-service", icon: "settings", keywords: "new service, add price, create service, add treatment" },
  { id: "import-services", label: "Import {services}", where: "{Services}", href: "/dashboard/services/import", icon: "settings", keywords: "import menu, upload price list, copy services, photo of menu" },
  { id: "rules", label: "Booking rules", where: "Settings", href: "/dashboard/settings/rules", icon: "settings", keywords: "notice, minimum notice, how far ahead, advance booking, buffer, breaks, gap between, start times, daily limit, max per day" },
  { id: "regulars", label: "Regulars", where: "Settings", href: "/dashboard/settings/regulars", icon: "settings", keywords: "regulars only, vip, loyal clients, private, invite only, who becomes a regular" },
  { id: "perks", label: "Perks & birthday treat", where: "Settings › Regulars", href: "/dashboard/settings/regulars#perks", icon: "settings", keywords: "perks, loyalty, birthday, discount, treat" },
  { id: "rewards", label: "Rewards program", where: "Settings › Regulars", href: "/dashboard/settings/regulars#rewards", icon: "settings", keywords: "rewards, rewards program, loyalty program, members, rewards id, join rewards, invite regulars, birthdays this month" },
  { id: "messages", label: "Messages", where: "Settings", href: "/dashboard/settings/messages", icon: "settings", keywords: "message templates, templates, client messages, thank you message, rebook nudge, you're due, reminder, aftercare message, we miss you, birthday message, cancellation follow-up, wording" },
  { id: "review-requests", label: "Review requests", where: "Settings › Messages", href: "/dashboard/settings/messages#reviews", icon: "settings", keywords: "ask for reviews, review request, get more reviews, after second visit, after third visit" },
  { id: "monday-list", label: "Monday client list", where: "Settings › Messages", href: "/dashboard/settings/messages#monday", icon: "settings", keywords: "weekly email, monday email, retention email, who's due, gone quiet, lapsed clients, birthdays this month, new regulars" },
  { id: "deposits", label: "Deposits", where: "Settings", href: "/dashboard/settings/deposits", icon: "settings", keywords: "deposit, cancellation policy, cancellation fee, no-show fee, no show fee, late cancel, late cancellation, policy, booking fee, prepay, stripe, connect stripe, card payments, take payments" },
  { id: "pay-later", label: "Pay over time", where: "Settings › Deposits", href: "/dashboard/settings/deposits#pay-later", icon: "settings", keywords: "pay later, klarna, afterpay, affirm, installments, instalments, buy now pay later, split payment" },
  { id: "forms", label: "Forms (intake & waiver)", where: "Settings", href: "/dashboard/intake", icon: "settings", keywords: "intake form, waiver, consent, questionnaire, questions, consultation form, allergies, patch test, sign" },
  { id: "calendar-sync", label: "Calendar sync", where: "Settings", href: "/dashboard/settings/calendar", icon: "settings", keywords: "google calendar, iphone calendar, apple calendar, outlook, ical, ics, sync, subscribe, feed" },
  { id: "notifications", label: "Notifications", where: "Settings", href: "/dashboard/settings/notifications", icon: "settings", keywords: "emails, alerts, notify, notification emails, reminders, unsubscribe, texts, sms, text message, text reminders" },
  { id: "plan", label: "Plan & billing", where: "Settings", href: "/dashboard/settings/plan", icon: "settings", keywords: "billing, plan, subscription, pay clientele, price, upgrade, cancel subscription, card on file, invoice, receipts, trial, team members, assistant add-on" },
  { id: "agreements", label: "Agreements", where: "Settings › Plan & billing", href: "/dashboard/settings/plan#agreements", icon: "settings", keywords: "terms, contract, agreement, signed, legal" },
  { id: "support", label: "Privacy & support", where: "Settings", href: "/dashboard/settings/support", icon: "settings", keywords: "support access, help mode, privacy, let support in, clientele team" },
  { id: "your-data", label: "Download your data", where: "Settings › Privacy & support", href: "/dashboard/settings/support#data", icon: "settings", keywords: "export, download, backup, my data, delete account, gdpr" },
  { id: "examples", label: "Example data & tips", where: "Settings", href: "/dashboard/settings/help", icon: "settings", keywords: "examples, sample data, demo data, tips, show tips again, tour, walkthrough" },

  // ---- Admin (the owner only)
  { id: "admin-overview", label: "Overview", where: "Admin", href: "/dashboard/admin/control/activity", icon: "reports", admin: true, keywords: "control room, activity across pros, admin" },
  { id: "admin-briefings", label: "Briefings", where: "Admin", href: "/dashboard/admin/briefings", icon: "briefing", admin: true, keywords: "reports, agent reports, daily summary" },
  { id: "admin-pros", label: "Pros", where: "Admin", href: "/dashboard/admin/pros", icon: "clients", admin: true, keywords: "accounts, users, stylists, customers of clientele, members" },
  { id: "admin-money", label: "Money (admin)", where: "Admin", href: "/dashboard/admin/money", icon: "money", admin: true, keywords: "mrr, revenue, subscriptions, billing" },
  { id: "admin-announce", label: "Email all pros", where: "Admin", href: "/dashboard/admin/announce", icon: "share", admin: true, keywords: "announcement, newsletter, broadcast, email everyone" },
  { id: "admin-launch", label: "Launch week", where: "Admin", href: "/dashboard/admin/launch", icon: "flag", admin: true, keywords: "launch, nudges, onboarding" },
  { id: "admin-health", label: "Site health", where: "Admin", href: "/dashboard/admin/control", icon: "activity", admin: true, keywords: "health, uptime, status, control room, checks" },
  { id: "admin-help", label: "Help requests", where: "Admin", href: "/dashboard/admin/help", icon: "followers", admin: true, keywords: "help mode, support requests, tickets" },
  { id: "admin-support", label: "Support access", where: "Admin", href: "/dashboard/admin/control/support", icon: "followers", admin: true, keywords: "support, open account, support access" },
  { id: "admin-reviews", label: "Reported reviews", where: "Admin", href: "/dashboard/admin/control/reviews", icon: "reviews", admin: true, keywords: "reports, abuse, fake reviews, moderation" },
  { id: "admin-feedback", label: "Trial feedback", where: "Admin", href: "/dashboard/admin/feedback", icon: "notes", admin: true, keywords: "survey answers, feedback" },
  { id: "admin-disputes", label: "Disputes", where: "Admin", href: "/dashboard/admin/disputes", icon: "money", admin: true, keywords: "chargebacks, disputes, stripe disputes" },
  { id: "admin-errors", label: "Errors", where: "Admin", href: "/dashboard/admin/errors", icon: "settings", admin: true, keywords: "bugs, crashes, exceptions, logs" },
  { id: "admin-check", label: "Admin check", where: "Admin", href: "/dashboard/admin/check", icon: "settings", admin: true, keywords: "admin emails, am i admin" },
  // Being added in parallel (an admin page of workflow diagrams).
  { id: "admin-workflows", label: "Workflows", where: "Admin", href: "/dashboard/admin/workflows", icon: "activity", admin: true, keywords: "workflow, diagram, system map, agents, automations, cron, jobs, status, how it works" },
];

// Shown when the search box is empty (after any recent picks).
export const SUGGESTED_IDS = ["money-refunds", "hours", "deposits"];

// ---------- The pro's own words

const WORD_KEYS = ["Clients", "clients", "Client", "client", "Services", "services", "Service", "service", "Appointments", "appointments"];

/** "{Clients}" -> words.Clients ("Students" for a tutor). Unknown keys keep the plain word. */
export function fillWords(text, words = {}) {
  return String(text || "").replace(/\{(\w+)\}/g, (m, k) => (WORD_KEYS.includes(k) && words?.[k]) || k);
}

/**
 * The entries a pro can see: admin pages only for admins, entries of
 * switched-off features hidden, and labels in the pro's words. The plain
 * words stay in the keywords, so "clients" still finds "Students".
 */
export function buildIndex({ words = {}, modules = {}, admin = false } = {}) {
  return SEARCH_ENTRIES.filter((e) => (!e.admin || admin) && (!e.module || modules?.[e.module] !== false)).map((e) => {
    const label = fillWords(e.label, words);
    const where = fillWords(e.where, words);
    // The label in the plain words too ("Clients" for "Students"), matched like the label.
    const plain = e.label.replace(/\{(\w+)\}/g, "$1");
    return { ...e, label, where, keywords: fillWords(e.keywords, words), ...(plain !== label ? { alias: plain } : {}) };
  });
}

// ---------- Matching

/** Lower case, no accents, punctuation as spaces, single spaces. */
export function normalize(s) {
  return String(s || "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** A simple singular: "deposits" -> "deposit", "policies" -> "policy", "classes" -> "class". */
export function stem(w) {
  if (w.length > 4 && w.endsWith("ies")) return `${w.slice(0, -3)}y`;
  if (w.length > 4 && /(ss|sh|ch|x)es$/.test(w)) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) return w.slice(0, -1);
  return w;
}

const words = (s) => normalize(s).split(" ").filter(Boolean).map(stem);
const phrase = (s) => words(s).join(" ");

// At most one edit apart (change, add, drop, or swap two neighbours).
export function withinOne(a, b) {
  if (a === b) return true;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  let i = 0;
  while (i < la && i < lb && a[i] === b[i]) i++;
  if (la === lb) {
    if (a.slice(i + 1) === b.slice(i + 1)) return true; // one changed
    return a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2); // swapped
  }
  return la > lb ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}

// How one typed word matches one word of an entry: 3 same, 2 the start of
// it, 1 one small typo (words of 5+ letters), 0 no.
function wordScore(q, w) {
  if (q === w) return 3;
  if (w.startsWith(q)) return 2;
  if (q.length >= 5 && (withinOne(q, w) || (w.length > q.length && withinOne(q, w.slice(0, q.length))))) return 1;
  return 0;
}

// The prepared parts of an entry (cached on it).
function prep(e) {
  if (e._s) return e._s;
  const keywords = String(e.keywords || "").split(",").map(phrase).filter(Boolean);
  const labels = [phrase(e.label), ...(e.alias ? [phrase(e.alias)] : [])];
  e._s = {
    labels,
    labelWords: [...new Set(labels.flatMap((l) => l.split(" ")))],
    keywords,
    allWords: [...new Set([...labels.flatMap((l) => l.split(" ")), ...words(e.where), ...keywords.flatMap((k) => k.split(" "))])],
  };
  return e._s;
}

/**
 * How well `query` matches an entry (0 = not at all):
 *   100 the label exactly · 80 the label starts with it · 70 every word starts
 *   a label word · 65 a keyword exactly · 60 a keyword starting with it ·
 *   50 every word in the label, hint or keywords · 30 the same, allowing one
 *   small typo per word of 5+ letters (+5 to either when the words are in
 *   the label).
 */
export function scoreEntry(e, query) {
  const q = phrase(query);
  if (!q) return 0;
  const s = prep(e);
  if (s.labels.includes(q)) return 100;
  if (s.labels.some((l) => l.startsWith(q))) return 80;
  const qw = q.split(" ");
  if (qw.every((w) => s.labelWords.some((l) => wordScore(w, l) >= 2))) return 70;
  if (s.keywords.includes(q)) return 65;
  if (q.length >= 3 && s.keywords.some((k) => k.startsWith(q))) return 60;
  let fuzzy = false;
  let inLabel = true;
  for (const w of qw) {
    let best = 0;
    for (const a of s.allWords) {
      const sc = w.length < 2 ? (a === w ? 3 : 0) : wordScore(w, a);
      if (sc > best) best = sc;
      if (best === 3) break;
    }
    if (!best) return 0;
    if (best === 1) fuzzy = true;
    if (!s.labelWords.some((l) => wordScore(w, l) >= best)) inLabel = false;
  }
  return (fuzzy ? 30 : 50) + (inLabel ? 5 : 0);
}

/** The entries that match, best first (ties keep the index's order). */
export function searchEntries(entries, query, limit = 8) {
  if (!phrase(query)) return [];
  return entries
    .map((e, i) => ({ e, i, score: scoreEntry(e, query) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .slice(0, limit)
    .map((x) => x.e);
}

// ---------- Dates typed into the search ("dec 5", "12/5", "friday", "today")

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const pad = (n) => String(n).padStart(2, "0");
const ymd = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const at = (t) => new Date(`${t}T12:00:00Z`);
const addDays = (t, n) => {
  const d = at(t);
  d.setUTCDate(d.getUTCDate() + n);
  return ymd(d);
};

function monthIndex(w) {
  if (w.length < 3) return -1;
  const i = MONTHS.indexOf(w.slice(0, 3));
  return i >= 0 && ("january february march april may june july august september october november december".split(" ")[i].startsWith(w) || w === "sept") ? i : -1;
}

function dayIndex(w) {
  if (w.length < 3) return -1;
  const i = DAYS.indexOf(w.slice(0, 3));
  return i >= 0 && "sunday monday tuesday wednesday thursday friday saturday".split(" ")[i].startsWith(w.replace(/s$/, "")) ? i : -1;
}

// A month and day, in the year that puts it nearest to today.
function nearest(today, m, d) {
  const y = Number(today.slice(0, 4));
  const options = [y - 1, y, y + 1]
    .map((yy) => new Date(Date.UTC(yy, m, d, 12)))
    .filter((x) => x.getUTCMonth() === m && x.getUTCDate() === d)
    .map(ymd);
  if (!options.length) return [];
  options.sort((a, b) => Math.abs(at(a) - at(today)) - Math.abs(at(b) - at(today)));
  return [options[0]];
}

/**
 * The dates ("YYYY-MM-DD") a search looks like, or [] when it isn't a date.
 * `today` is the pro's today ("YYYY-MM-DD"). A weekday gives the next one and
 * the last one; a month and day gives the one nearest to today.
 */
export function parseDateQuery(query, today) {
  const q = normalize(query).replace(/\b(\d+)(st|nd|rd|th)\b/g, "$1");
  if (!q || !/^\d{4}-\d{2}-\d{2}$/.test(String(today || ""))) return [];
  if (q === "today") return [today];
  if (q === "tomorrow") return [addDays(today, 1)];
  if (q === "yesterday") return [addDays(today, -1)];
  const parts = q.split(" ");
  // "friday", "next friday", "last friday"
  const which = parts.length === 2 && ["next", "last", "this"].includes(parts[0]) ? parts[0] : null;
  const dayWord = parts.length === 1 ? parts[0] : which ? parts[1] : null;
  if (dayWord) {
    const di = dayIndex(dayWord);
    if (di >= 0) {
      const now = at(today).getUTCDay();
      const ahead = (di - now + 7) % 7;
      const next = addDays(today, ahead);
      const last = addDays(today, ahead === 0 ? -7 : ahead - 7);
      if (which === "next" || which === "this") return [next];
      if (which === "last") return [last];
      return ahead === 0 ? [today] : [next, last];
    }
  }
  // "dec 5", "december 5", "5 dec"
  if (parts.length === 2) {
    const [a, b] = parts;
    const m1 = monthIndex(a);
    if (m1 >= 0 && /^\d{1,2}$/.test(b)) return nearest(today, m1, Number(b));
    const m2 = monthIndex(b);
    if (m2 >= 0 && /^\d{1,2}$/.test(a)) return nearest(today, m2, Number(a));
  }
  // "12 5" (from 12/5), "2026 12 05"
  if (parts.length === 2 && parts.every((p) => /^\d{1,2}$/.test(p))) {
    const [m, d] = parts.map(Number);
    if (m >= 1 && m <= 12) return nearest(today, m - 1, d);
  }
  if (parts.length === 3 && /^\d{4}$/.test(parts[0]) && /^\d{1,2}$/.test(parts[1]) && /^\d{1,2}$/.test(parts[2])) {
    const t = `${parts[0]}-${pad(parts[1])}-${pad(parts[2])}`;
    return ymd(at(t)) === t ? [t] : [];
  }
  return [];
}

// ---------- Safe text for the database search

/**
 * The typed words made safe for a PostgREST filter: only letters, digits,
 * spaces and ' - . @ are kept (so no , ( ) " \ * % _ : that could break out of
 * an .or() list or act as wildcards), at most 60 characters. "" when nothing
 * is left.
 */
export function safeSearchTerm(query) {
  return String(query || "")
    .normalize("NFC")
    .replace(/[^\p{L}\p{N}\s'.@-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60)
    .trim();
}

/** `%term%` for ilike, quoted for use inside an .or() list. */
export const ilikeAny = (term) => `"%${term}%"`;
