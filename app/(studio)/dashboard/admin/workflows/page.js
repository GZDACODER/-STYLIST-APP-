// Admin → Workflows (Control Room): how Clientele runs, always current.
// A live status strip (read-only, fresh on every load) above the two
// diagrams in docs/diagrams/. Owner only (ADMIN_EMAILS).
//
// What each card reads (all with the server key, like the other admin pages):
//   Agents           agent_reports (0079): newest title + created_at per agent;
//                    the nightly autopilot's are ops_reports (0052).
//   Every-minute job ops_stats() (0052/0055): pg_cron's own run history for
//                    the "waitlist-check" job, and what the site answered.
//   App errors       error_alerts (0046), like Admin → Errors.
//   Payments         newest bookings.deposit_paid_at, payment_links.paid_at,
//                    gift_cards.paid_at (all set when Stripe says "paid").
// Any read that fails shows "Not available" on its card only.
import { notFound, redirect } from "next/navigation";
import { getUser } from "@/lib/supabase/user";
import { isAdmin } from "@/lib/admin";
import { BRAND_NAME } from "@/lib/brand";
import { createAdminClient } from "@/lib/supabase/admin";
import { newest } from "@/lib/workflowStatus";
import WorkflowsView from "./WorkflowsView";

export const metadata = { title: `Workflows (admin) · ${BRAND_NAME}` };
export const dynamic = "force-dynamic";

const AGENT_KEYS = ["chief_of_staff", "marketing", "growth"];

// A Supabase read that never throws: { data, error }.
async function safe(run) {
  try {
    const r = await run();
    return r?.error ? { data: null, error: r.error } : { data: r?.data ?? null, count: r?.count ?? null, error: null };
  } catch (error) {
    return { data: null, error };
  }
}

async function loadStatus() {
  let admin;
  try {
    admin = createAdminClient();
  } catch {
    return {};
  }
  const latest = (table, column, select = column) => () =>
    admin.from(table).select(select).not(column, "is", null).order(column, { ascending: false }).limit(1).maybeSingle();
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  const [agents, autopilot, stats, errCount, errLatest, deposit, link, gift] = await Promise.all([
    Promise.all(
      AGENT_KEYS.map((agent) =>
        safe(() => admin.from("agent_reports").select("title, created_at").eq("agent", agent).order("created_at", { ascending: false }).limit(1).maybeSingle())
      )
    ),
    safe(() => admin.from("ops_reports").select("created_at, status, summary").order("created_at", { ascending: false }).limit(1).maybeSingle()),
    safe(() => admin.rpc("ops_stats")),
    safe(() => admin.from("error_alerts").select("signature", { count: "exact", head: true }).gt("last_seen", since)),
    safe(() => admin.from("error_alerts").select("source, message, path, last_seen").order("last_seen", { ascending: false }).limit(1).maybeSingle()),
    safe(latest("bookings", "deposit_paid_at")),
    safe(latest("payment_links", "paid_at")),
    safe(latest("gift_cards", "paid_at")),
  ]);

  const pays = [
    [deposit, "Deposit", "deposit_paid_at"],
    [link, "Payment link", "paid_at"],
    [gift, "Gift card", "paid_at"],
  ];
  const payReads = pays.filter(([r]) => !r.error);

  return {
    agents: [
      { key: "autopilot", read: !autopilot.error, at: autopilot.data?.created_at || null, title: autopilot.data?.summary || null },
      ...AGENT_KEYS.map((key, i) => ({ key, read: !agents[i].error, at: agents[i].data?.created_at || null, title: agents[i].data?.title || null })),
    ],
    minute: { read: !stats.error, job: stats.data?.job || null, calls: stats.data?.calls || null },
    errors: { read: !errCount.error && !errLatest.error, count: errCount.count ?? 0, latest: errLatest.data || null },
    payments: {
      read: payReads.length > 0,
      partial: payReads.length > 0 && payReads.length < pays.length,
      latest: newest(payReads.map(([r, kind, col]) => ({ kind, at: r.data?.[col] || null }))),
    },
  };
}

export default async function WorkflowsPage() {
  const user = await getUser();
  if (!user) redirect("/login");
  if (!isAdmin(user)) notFound();
  const status = await loadStatus();
  return <WorkflowsView status={status} now={Date.now()} />;
}
