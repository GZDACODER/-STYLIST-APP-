// The Monday client list (roadmap phase 2): an optional email to a pro on
// Monday morning, in their own time zone, with who's due for a visit, who
// has gone quiet, new Regulars and their rewards invites (when rewards is
// on), and this month's birthdays. Off until the pro turns it on in
// Settings → Messages. Server only.
//
// Sent once a week by the every-minute job: each business is claimed and
// marked in one step (retention_weekly_claim, 0088 SQL), so it never goes
// twice. A week with nothing on any list is skipped (and marked), so the
// email only comes when there's something to do.
import { createAdminClient } from "@/lib/supabase/admin";
import { emailButton, emailConfigured, emailLabel, emailLayout, emailList, emailNote, escapeHtml, sendEmails } from "@/lib/notify";
import { stylistEmails } from "@/lib/waitlist";
import { publicSiteUrl } from "@/lib/siteUrl";
import { reportError } from "@/lib/errorAlerts";
import { templateFor } from "@/lib/templates";
import { addDays, gapWords, retentionByClient, shortDate, weeklyList } from "@/lib/retention";
import { makeOffPass } from "@/lib/offPass";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

function siteBase() {
  const production = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return publicSiteUrl(production ? `https://${production}` : "https://www.clientelesuite.com");
}

/**
 * The email. r: { stylist_id, business_name, first_name, week, rewards_on }
 * list: weeklyList()'s result. offLink: the one-tap "turn this off" page.
 */
export function retentionWeeklyEmail(r, list, to, base, offLink) {
  const name = String(r.first_name || "").trim();
  const month = MONTHS[Number(String(r.week).slice(5, 7)) - 1] || "this month";
  const more = (shown, total) => (total > shown ? [`and ${total - shown} more`] : []);

  const due = list.due.map((c) => `${c.name}: ${c.text.toLowerCase()}${c.lastService ? ` (last: ${c.lastService}, ${shortDate(c.lastVisit, r.week)})` : ""}`);
  const quiet = list.quiet.map((c) => `${c.name}: last visit ${shortDate(c.lastVisit, r.week)}, usually every ${gapWords(c.gapDays)}`);
  const regulars = list.newRegulars.map((c) => `${c.name}: ${c.state.charAt(0).toLowerCase()}${c.state.slice(1)}`);
  const birthdays = list.birthdays.map((c) => `${c.name}, ${MONTHS[Number(String(r.week).slice(5, 7)) - 1].slice(0, 3)} ${c.day}${c.member ? " (rewards member)" : ""}`);

  const sections = [
    ["Due for a visit", [...due, ...more(list.due.length, list.dueCount)], "Nothing booked yet, and past their usual gap."],
    ["Gone quiet", [...quiet, ...more(list.quiet.length, list.quietCount)], "No visit for twice their usual gap (and at least 90 days). A \"We miss you\" message can help."],
    ...(r.rewards_on ? [["New Regulars this week", [...regulars, ...more(list.newRegulars.length, list.newRegularsCount)], "Each gets one rewards invite by email."]] : []),
    [`Birthdays in ${month}`, birthdays, ""],
  ].filter(([, items]) => items.length);

  const counts = [
    list.dueCount ? `${list.dueCount} due` : null,
    list.quietCount ? `${list.quietCount} gone quiet` : null,
    list.birthdays.length ? plural(list.birthdays.length, "birthday", "birthdays") : null,
  ].filter(Boolean);
  const clientsLink = `${base}/dashboard/clients?filter=due`;

  return {
    to,
    subject: `Your Monday client list${counts.length ? `: ${counts.join(", ")}` : ""}`,
    html: emailLayout("Your Monday client list", [
      `<p>${name ? `Good morning, ${escapeHtml(name)}.` : "Good morning."} Here's who to reach out to this week at <strong>${escapeHtml(r.business_name)}</strong>.</p>`,
      ...sections.map(
        ([title, items, note]) =>
          `${emailLabel(escapeHtml(title))}${emailList(items.map(escapeHtml))}${note ? emailNote(escapeHtml(note)) : ""}`
      ),
      `<p style="margin-top:22px;">${emailButton(clientsLink, "See who's due")}</p>`,
      emailNote(
        `You get this because the Monday client list is on in Settings › Messages. <a href="${escapeHtml(offLink)}" style="color:inherit;text-decoration:underline;">Turn it off</a>.`
      ),
    ]),
    text: [
      name ? `Good morning, ${name}.` : "Good morning.",
      `Here's who to reach out to this week at ${r.business_name}.`,
      "",
      ...sections.flatMap(([title, items]) => [title, ...items.map((i) => `- ${i}`), ""]),
      `See who's due: ${clientsLink}`,
      "",
      `You get this because the Monday client list is on in Settings › Messages. Turn it off: ${offLink}`,
    ].join("\n"),
  };
}

// Supabase returns at most 1,000 rows per request, so big businesses are
// read a page at a time. makeQuery() builds a fresh query each time (it
// must have a stable order). Stops at `max` rows.
export const PAGE_ROWS = 1000;
export async function readAll(makeQuery, max = 50000) {
  const rows = [];
  for (let from = 0; from < max; from += PAGE_ROWS) {
    const { data, error } = await makeQuery().range(from, from + PAGE_ROWS - 1);
    if (error) return { data: rows, error };
    rows.push(...(data || []));
    if (!data || data.length < PAGE_ROWS) break;
  }
  return { data: rows, error: null };
}

// Everything the list needs for one business (read as the server).
export async function loadWeeklyList(admin, r) {
  const today = r.week;
  const now = r.now_local || `${today}T08:00`;
  const [clientsRes, bookingsRes, invitesRes, membersRes] = await Promise.all([
    readAll(() => admin.from("clients").select("id, name, email, status, birthday, usual_gap_days").eq("stylist_id", r.stylist_id).order("id")),
    readAll(() =>
      admin
        .from("bookings")
        .select("id, client_id, booking_date, start_time, status, outcome, service_name")
        .eq("stylist_id", r.stylist_id)
        .eq("status", "confirmed")
        .gte("booking_date", addDays(today, -420))
        .not("client_id", "is", null)
        .order("id")
    ),
    r.rewards_on
      ? admin
          .from("rewards_invites")
          .select("client_id, queued_at, sent_at, dismissed_at")
          .eq("stylist_id", r.stylist_id)
          .gte("queued_at", new Date(Date.now() - 7 * 86400000).toISOString())
      : Promise.resolve({ data: [] }),
    r.rewards_on
      ? readAll(() => admin.from("rewards_members").select("client_id").eq("stylist_id", r.stylist_id).order("client_id"))
      : Promise.resolve({ data: [] }),
  ]);
  if (clientsRes.error) throw new Error(`Monday list clients: ${clientsRes.error.message}`);
  if (bookingsRes.error) throw new Error(`Monday list bookings: ${bookingsRes.error.message}`);
  const tpl = templateFor(r.business_type, r.modules);
  const info = retentionByClient({
    clients: clientsRes.data || [],
    bookings: bookingsRes.data || [],
    today,
    now,
    tradeDays: tpl.rebookWeeks ? tpl.rebookWeeks * 7 : null,
  });
  return weeklyList({
    clients: clientsRes.data || [],
    info,
    today,
    rewardsOn: Boolean(r.rewards_on),
    newRegulars: invitesRes.error ? [] : invitesRes.data || [],
    members: new Set((membersRes.error ? [] : membersRes.data || []).map((m) => m.client_id)),
  });
}

// The every-minute job. Returns { sent, skipped }.
export async function runRetentionWeekly() {
  if (!emailConfigured() || !process.env.SUPABASE_SECRET_KEY) return { sent: 0, skipped: 0 };
  const admin = createAdminClient();
  const { data: rows, error } = await admin.rpc("retention_weekly_claim", { p_limit: 20 });
  if (error) {
    if (!/retention_weekly_claim/.test(error.message)) await reportError("Monday client list", new Error(error.message));
    return { sent: 0, skipped: 0 };
  }
  if (!rows?.length) return { sent: 0, skipped: 0 };
  const base = siteBase();
  const emails = await stylistEmails(admin, rows.map((r) => r.stylist_id));
  let sent = 0;
  let skipped = 0;
  for (const r of rows) {
    const done = async (wasSent) => {
      const { error: doneError } = await admin.rpc("retention_weekly_done", { p_stylist_id: r.stylist_id, p_week: r.week, p_sent: wasSent });
      if (doneError) console.error("Monday client list: couldn't mark done", r.stylist_id, r.week, doneError.message);
    };
    try {
      const list = await loadWeeklyList(admin, r);
      // Nothing to say, or nowhere to send it: skip this week.
      if (list.empty || !emails[r.stylist_id]) {
        await done(false);
        skipped += 1;
        continue;
      }
      const offLink = `${base}/monday-list/off?p=${makeOffPass(r.stylist_id)}`;
      const [result] = await sendEmails([retentionWeeklyEmail(r, list, emails[r.stylist_id], base, offLink)]);
      if (result?.ok) {
        await done(true);
        sent += 1;
      } else {
        await admin.rpc("retention_weekly_release", { p_stylist_id: r.stylist_id, p_week: r.week });
      }
    } catch (err) {
      // One business's problem never stops the others.
      await admin.rpc("retention_weekly_release", { p_stylist_id: r.stylist_id, p_week: r.week });
      await reportError("Monday client list", err);
    }
  }
  return { sent, skipped };
}
