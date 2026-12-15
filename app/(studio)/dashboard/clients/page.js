import { getUser } from "@/lib/supabase/user";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import AddClientForm from "./AddClientForm";
import ClientList from "./ClientList";
import InviteForm from "./InviteForm";
import PausedNote from "@/components/PausedNote";
import { getMyPlan } from "@/lib/plan";
import InviteList from "./InviteList";
import ImportClients from "./ImportClients";
import PageHeader from "@/components/dash/PageHeader";
import { exampleData, examplesOn, sample } from "@/lib/examples";
import RowList from "@/components/dash/RowList";
import { ExampleCard, ExampleTag } from "@/components/dash/Example";
import { BRAND_NAME } from "@/lib/brand";
import { todayInTimeZone } from "@/lib/availability";
import { nowLocal } from "@/lib/localTime";
import { getMyTemplate } from "@/lib/templates/server";
import Words from "@/components/Words";
import { retentionByClient } from "@/lib/retention";
import { mergeTemplates } from "@/lib/messageTemplates";
import { swapWords } from "@/lib/templates";
import { publicSiteUrl } from "@/lib/siteUrl";
import MondayNote from "./MondayNote";
import AddPanel from "../shell/AddPanel";
import SplitMenu from "../shell/SplitMenu";

export const metadata = { title: `Clients · ${BRAND_NAME}` };

export default async function ClientsPage({ searchParams }) {
  const { client: clientParam, filter: filterParam } = await searchParams;
  const startFilter = ["rewards", "due"].includes(filterParam) ? filterParam : "all";
  const supabase = await createClient();
  const user = await getUser();
  if (!user) redirect("/login");

  // Two steps instead of seven. Step 1, together: refresh who's a Regular
  // (it must finish before clients are read: it can change their status),
  // the plan, the business row (its time zone sets "today"), whether
  // examples are on, and the template.
  const [, plan, { data: stylistRow }, showExamples, tpl] = await Promise.all([
    supabase.rpc("refresh_my_regulars"),
    getMyPlan(supabase, user.id),
    supabase
      .from("stylists")
      .select("slug, business_name, regulars_only, timezone, deposits_enabled, stripe_charges_enabled")
      .eq("id", user.id)
      .maybeSingle(),
    examplesOn(supabase, user.id),
    getMyTemplate(),
  ]);
  // The rewards switch (0087 SQL; off before it's run).
  const rewardsQuery = supabase.from("stylists").select("rewards_on").eq("id", user.id).maybeSingle();
  const stylist = stylistRow;
  const depositRow = stylistRow;
  const timeZone = depositRow?.timezone || "America/Chicago";
  const today = todayInTimeZone(timeZone);

  // Step 2, together: clients, invites (open, plus ones used or made in the
  // last 30 days), services, standing appointments (empty before the step 16
  // SQL), each client's next and last visits, and birthdays and feedback
  // from the client home (step 46 SQL; none before).
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const [
    { data: clients, error },
    { data: inviteRows },
    { data: services },
    { data: series },
    { data: upcomingRows },
    { data: pastRows },
    { data: bdayRows, error: bdayError },
    { data: fbRows, error: fbError },
    { data: rewardsRow },
    { data: memberRows, error: memberError },
    { data: inviteRewardRows, error: inviteRewardError },
    { data: gapRows, error: gapError },
    { data: templateRows, error: templateError },
    { data: logRows, error: logError },
    { data: mondayRow, error: mondayError },
  ] = await Promise.all([
    supabase
      .from("clients")
      .select(
        "id, name, phone, email, notes, status, auto_regular, completed_visits, invited_at, created_at, guardian_name, guardian_email"
      )
      .order("name", { ascending: true }),
    supabase
      .from("client_invites")
      .select(
        "id, token, name, phone, created_at, expires_at, invite_state, bookings(service_name, booking_date, start_time, status)"
      )
      .gte("created_at", since)
      .order("created_at", { ascending: false }),
    supabase.from("services").select("id, name, duration_minutes").order("created_at"),
    supabase
      .from("standing_series")
      .select(
        "id, client_id, interval_weeks, weekday, start_time, first_date, end_date, deposit_mode, service:services(name)"
      )
      .eq("status", "active")
      .order("created_at"),
    supabase
      .from("bookings")
      .select("id, client_id, booking_date, start_time, service_name, outcome")
      .eq("status", "confirmed")
      .not("client_id", "is", null)
      .gte("booking_date", today)
      .order("booking_date", { ascending: true })
      .order("start_time", { ascending: true })
      .limit(2000),
    supabase
      .from("bookings")
      .select("id, client_id, booking_date, start_time, outcome, service_name")
      .eq("status", "confirmed")
      .not("client_id", "is", null)
      .lte("booking_date", today)
      .order("booking_date", { ascending: false })
      .limit(5000),
    supabase.from("clients").select("id, birthday").not("birthday", "is", null),
    supabase
      .from("visit_feedback")
      .select("client_id, rating, comment, created_at, booking:bookings(service_name, booking_date)")
      .order("created_at", { ascending: false })
      .limit(2000),
    rewardsQuery,
    // Rewards members and invites (0087 SQL): only this pro's, by the
    // database's rules. Nothing before it's run.
    supabase.from("rewards_members").select("client_id, rewards_id, joined_at"),
    supabase.from("rewards_invites").select("client_id, queued_at, sent_at, dismissed_at"),
    // Retention (0088 SQL; each read on its own, so nothing breaks before
    // it's run): gaps set by hand, the pro's own template wording, what was
    // sent in the last 6 months, and the Monday client list switch.
    supabase.from("clients").select("id, usual_gap_days").not("usual_gap_days", "is", null),
    supabase.from("message_templates").select("template_key, subject, body"),
    supabase
      .from("message_log")
      .select("client_id, template_key, sent_at, sent_by")
      .eq("status", "sent")
      .gte("sent_at", new Date(Date.now() - 180 * 86400000).toISOString())
      .order("sent_at", { ascending: false })
      .limit(3000),
    supabase.from("stylists").select("retention_weekly_on, retention_note_seen_at").eq("id", user.id).maybeSingle(),
  ]);

  // Each client's last visit (most recent one that went ahead).
  const lastVisits = {};
  for (const b of pastRows || []) {
    if (b.outcome === "no_show" || b.outcome === "replaced") continue;
    lastVisits[b.client_id] ??= b.booking_date;
  }

  const now = nowLocal(timeZone);
  const nextVisits = {};
  const upcomingCounts = {};
  for (const b of upcomingRows || []) {
    if (`${b.booking_date}T${String(b.start_time).slice(0, 5)}` < now) continue;
    upcomingCounts[b.client_id] = (upcomingCounts[b.client_id] || 0) + 1;
    nextVisits[b.client_id] ??= {
      date: b.booking_date,
      time: String(b.start_time).slice(0, 5),
      service: b.service_name,
    };
  }

  const birthdayOf = bdayError ? {} : Object.fromEntries((bdayRows || []).map((r) => [r.id, r.birthday]));
  const feedbackOf = {};
  for (const f of fbError ? [] : fbRows || []) {
    if (!f.client_id) continue;
    const x = (feedbackOf[f.client_id] ??= { count: 0, total: 0, last: f });
    x.count += 1;
    x.total += f.rating;
  }
  const memberOf = memberError ? {} : Object.fromEntries((memberRows || []).map((m) => [m.client_id, m]));
  const rewardInviteOf = inviteRewardError ? {} : Object.fromEntries((inviteRewardRows || []).map((i) => [i.client_id, i]));
  for (const c of clients || []) {
    if (memberOf[c.id]) c.rewards = { id: memberOf[c.id].rewards_id, joined_at: memberOf[c.id].joined_at };
    if (rewardInviteOf[c.id]) c.rewards_invite = rewardInviteOf[c.id];
  }
  const rewardsOn = Boolean(rewardsRow?.rewards_on);

  // Each client's usual gap and when they're next due (lib/retention.js),
  // from the same visits as Last visit and Next visit above.
  const gapOf = gapError ? {} : Object.fromEntries((gapRows || []).map((g) => [g.id, g.usual_gap_days]));
  const visitRows = new Map();
  for (const b of [...(pastRows || []), ...(upcomingRows || [])]) visitRows.set(b.id, { ...b, status: "confirmed" });
  const retention = retentionByClient({
    clients: clients.map((c) => ({ id: c.id, usual_gap_days: gapOf[c.id] ?? null })),
    bookings: [...visitRows.values()],
    today,
    now: nowLocal(timeZone),
    tradeDays: tpl.rebookWeeks ? tpl.rebookWeeks * 7 : null,
  });
  const logOf = {};
  for (const m of logError ? [] : logRows || []) {
    (logOf[m.client_id] ??= []).push({ key: m.template_key, sent_at: m.sent_at, sent_by: m.sent_by });
  }
  for (const c of clients) {
    const r = retention.get(c.id);
    if (r) {
      c.retention = { visits: r.visits, lastVisit: r.lastVisit, lastService: r.lastService, next: r.next, gap: r.gap, due: r.due };
    }
    if (logOf[c.id]) c.messages = logOf[c.id];
  }
  const messaging = {
    ready: !templateError && !logError,
    templates: mergeTemplates(templateError ? [] : templateRows || [], (text) => swapWords(text, tpl.words)),
    business: stylist?.business_name || "",
    bookingLink: stylist?.slug ? `${publicSiteUrl("https://www.clientelesuite.com")}/book/${stylist.slug}` : "",
  };
  // The one-time note about the Monday client list (until it's on or
  // dismissed). Hidden before the 0088 SQL is run.
  const showMondayNote = !mondayError && mondayRow && !mondayRow.retention_weekly_on && !mondayRow.retention_note_seen_at;
  for (const c of clients) {
    if (birthdayOf[c.id]) c.birthday = birthdayOf[c.id];
    if (feedbackOf[c.id]) c.feedback = { ...feedbackOf[c.id], average: feedbackOf[c.id].total / feedbackOf[c.id].count };
  }

  // Example clients for a new pro (shown until they have real ones).
  const exAll = clients.length === 0 && showExamples ? exampleData(today, tpl) : null;
  const examples = exAll ? exAll.clients : [];
  for (const e of examples) {
    const next = exAll.upcoming.find((b) => b.client_name === e.name);
    if (next) nextVisits[e.id] = { date: next.booking_date, time: next.start_time.slice(0, 5), service: next.service_name };
    const last = exAll.past.find((b) => b.client_name === e.name);
    if (last) lastVisits[e.id] = last.booking_date;
    if (e.retention) lastVisits[e.id] = e.retention.lastVisit;
  }

  const standing = {
    services: services || [],
    series: series || [],
    regularsOn: plan.has.regulars,
    depositsOn: Boolean(depositRow?.deposits_enabled && depositRow?.stripe_charges_enabled),
    today,
  };
  const invites = (inviteRows || []).filter(
    (i) => i.invite_state === "open" || i.invite_state === "used"
  );

  if (error) {
    return <p className="message error">Couldn't load your clients: {error.message}</p>;
  }

  const importNotes = sample(tpl).importNotes;

  return (
    <>
      <PageHeader guide="clients"
        title="Clients"
        subtitle={`${clients.length} ${clients.length === 1 ? "client" : "clients"}`}
        actions={
          <>
            {clients.length > 0 && (
              // A plain link: the browser downloads the CSV file.
              <a href="/dashboard/clients/export" className="button ghost small" download>
                Export
              </a>
            )}
            <SplitMenu label="Import or invite">
              <a href="#import">Import clients</a>
              {stylist && <a href="#invite">Invite a new client</a>}
            </SplitMenu>
            <AddPanel id="add-client" label={<Words>+ Add client</Words>} title="Add a client">
              <p className="muted">
                Regulars will get first pick of your openings. Blocked clients won&apos;t be able to book.
                Add their mobile number so the booking page recognizes them.
              </p>
              <AddClientForm />
            </AddPanel>
          </>
        }
      />

      {showMondayNote && <MondayNote />}

      <section className="card">
        <ClientList
          clients={clients}
          standing={standing}
          nextVisits={nextVisits}
          lastVisits={lastVisits}
          examples={examples}
          upcomingCounts={upcomingCounts}
          rewardsOn={rewardsOn}
          messaging={messaging}
          initialFilter={startFilter}
          openId={typeof clientParam === "string" && /^[0-9a-f-]{36}$/i.test(clientParam) ? clientParam : null}
        />
      </section>

      <AddPanel id="import" trigger={false} title="Import clients">
        <ImportClients example={examples.length > 0} importNotes={importNotes} />
      </AddPanel>

      {stylist && (
        <AddPanel id="invite" trigger={false} title="Invite a new client">
          <p className="muted">
            Make a private link for one new client and text it to them. It lets just that person
            book one appointment from your &quot;Everyone&quot; times, even when Settings is on{" "}
            &quot;Regulars only&quot;. Links work for 30 days. Once they&apos;ve booked, they
            show below as Invited.
          </p>
          {plan.has.regulars ? (
            <InviteForm slug={stylist.slug} businessName={stylist.business_name} />
          ) : (
            <PausedNote feature="regulars">
              Your plan is paused, so new invite links can&apos;t be made.
            </PausedNote>
          )}
          {invites.length === 0 && examples.length > 0 && (
            <>
              <h3 className="list-title">Your invites</h3>
              <RowList
                label="Clients"
                items={[
                  {
                    key: "example-invite-1",
                    example: true,
                    title: "Jordan Lee",
                    sub: "(555) 010-0167. Link not used yet; it works for 30 days.",
                    badge: <ExampleTag />,
                    fullPanel: (
                      <ExampleCard
                        title="Invite for Jordan Lee"
                        facts={[
                          ["Link", `/book/${stylist.slug}?invite=…`],
                          ["Works for", "One booking from your Everyone times, within 30 days"],
                          ["Status", "Sent, not used yet"],
                        ]}
                        addHref="/dashboard/clients#invite"
                        addLabel="Make a real invite link"
                      />
                    ),
                  },
                ]}
              />
            </>
          )}
          {invites.length > 0 && (
            <>
              <h3 className="list-title">Your invites</h3>
              <InviteList invites={invites} slug={stylist.slug} businessName={stylist.business_name} />
            </>
          )}
        </AddPanel>
      )}
    </>
  );
}
