"use server";

// The search's data (row security keeps everything to the signed-in pro's
// own rows, so the demo account only ever finds the demo's own data).
// Read-only: nothing here writes.
import { createClient } from "@/lib/supabase/server";
import { clockTime, todayInTimeZone } from "@/lib/availability";
import { formatPrice } from "@/lib/money";
import { ilikeAny, parseDateQuery, safeSearchTerm } from "@/lib/searchIndex";

// Quick actions' "jump to a client": the pro's client names.
export async function quickClients() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];
  const { data } = await supabase.from("clients").select("id, name").order("name").limit(2000);
  return (data || []).map((c) => ({ id: c.id, name: c.name }));
}

const CAP = 5;
const EMPTY = { bookings: [], services: [], gifts: [], links: [], packages: [], reviews: [] };

// A query's rows, or [] if it failed (e.g. an older database without that
// table yet): that group is just left out.
async function rows(query) {
  try {
    const { data, error } = await query;
    return error ? [] : data || [];
  } catch {
    return [];
  }
}

const shortDate = (t) =>
  new Date(`${t}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
const STATUS = { cancelled: "cancelled", pending_payment: "awaiting deposit" };
const cut = (s, n = 60) => (String(s || "").length > n ? `${String(s).slice(0, n - 1)}…` : String(s || ""));

/**
 * The pro's own things matching what they typed, in small groups (at most
 * 5 each): { bookings, services, gifts, links, packages, reviews }, each a
 * list of { id, label, detail, href }. Bookings also match a date ("dec 5",
 * "friday", "today").
 */
export async function searchMyThings(query) {
  const term = safeSearchTerm(query);
  if (term.length < 2) return EMPTY;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return EMPTY;

  const { data: me } = await supabase.from("stylists").select("timezone").eq("id", user.id).maybeSingle();
  let today;
  try {
    today = todayInTimeZone(me?.timezone || "America/Chicago");
  } catch {
    today = todayInTimeZone("America/Chicago");
  }
  const dates = parseDateQuery(query, today);
  const like = ilikeAny(term);
  const pattern = `%${term}%`;
  const BOOKING = "id, client_id, client_name, service_name, booking_date, start_time, status";

  const [byText, byDate, services, gifts, links, packages, reviewsByText, reviewsByName] = await Promise.all([
    // A date can be a name too ("May"), so names and services are always searched.
    rows(
      supabase
        .from("bookings")
        .select(BOOKING)
        .neq("status", "expired")
        .or(`client_name.ilike.${like},service_name.ilike.${like}`)
        .order("booking_date", { ascending: false })
        .limit(20)
    ),
    dates.length
      ? rows(supabase.from("bookings").select(BOOKING).neq("status", "expired").in("booking_date", dates).order("booking_date").order("start_time").limit(20))
      : [],
    rows(supabase.from("services").select("id, name, price_cents, duration_minutes").ilike("name", pattern).order("name").limit(CAP)),
    rows(
      supabase
        .from("gift_cards")
        .select("id, code, recipient_name, buyer_name, balance_cents, status")
        .neq("status", "pending")
        .or(`code.ilike.${like},recipient_name.ilike.${like},buyer_name.ilike.${like}`)
        .order("created_at", { ascending: false })
        .limit(CAP)
    ),
    rows(
      supabase
        .from("payment_links")
        .select("id, client_name, description, amount_cents, status")
        .or(`client_name.ilike.${like},description.ilike.${like}`)
        .order("created_at", { ascending: false })
        .limit(CAP)
    ),
    rows(
      supabase
        .from("client_packages")
        .select("id, client_id, client_name, name, sessions_total, sessions_used, status")
        .neq("status", "void")
        .or(`client_name.ilike.${like},name.ilike.${like}`)
        .order("created_at", { ascending: false })
        .limit(CAP)
    ),
    rows(
      supabase
        .from("visit_feedback")
        .select("booking_id, rating, comment, hidden, booking:bookings(client_name, service_name)")
        .ilike("comment", pattern)
        .order("created_at", { ascending: false })
        .limit(CAP)
    ),
    rows(
      supabase
        .from("visit_feedback")
        .select("booking_id, rating, comment, hidden, booking:bookings!inner(client_name, service_name)")
        .ilike("booking.client_name", pattern)
        .order("created_at", { ascending: false })
        .limit(CAP)
    ),
  ]);

  // Bookings: on the date first, then by name or service, upcoming before past.
  const seen = new Set();
  const bookingRows = [...byDate, ...byText.filter((b) => b.booking_date >= today).reverse(), ...byText.filter((b) => b.booking_date < today)].filter(
    (b) => !seen.has(b.id) && seen.add(b.id)
  );
  const bookings = bookingRows.slice(0, CAP).map((b) => ({
    id: b.id,
    label: `${b.client_name} · ${b.service_name}`,
    detail: `${b.booking_date === today ? "Today" : shortDate(b.booking_date)}, ${clockTime(String(b.start_time).slice(0, 5))}${STATUS[b.status] ? ` (${STATUS[b.status]})` : ""}`,
    // Their card shows the visit; otherwise Today or the Calendar.
    href: b.client_id ? `/dashboard/clients?client=${b.client_id}` : b.booking_date === today ? "/dashboard/today" : "/dashboard/bookings",
  }));

  const reviewSeen = new Set();
  const reviews = [...reviewsByName, ...reviewsByText]
    .filter((r) => !r.hidden && !reviewSeen.has(r.booking_id) && reviewSeen.add(r.booking_id))
    .slice(0, CAP)
    .map((r) => ({
      id: r.booking_id,
      label: `${"★".repeat(r.rating)} ${r.booking?.client_name || "A client"}`,
      detail: r.comment ? `“${cut(r.comment)}”` : r.booking?.service_name || "",
      href: "/dashboard/reviews?show=all",
    }));

  return {
    bookings,
    services: services.map((s) => ({ id: s.id, label: s.name, detail: `${formatPrice(s.price_cents)} · ${s.duration_minutes} min`, href: "/dashboard/services" })),
    gifts: gifts.map((g) => ({
      id: g.id,
      label: `${g.code} · ${g.recipient_name}`,
      detail: g.status === "active" ? `${formatPrice(g.balance_cents)} left` : g.status === "used" ? "Used up" : g.status,
      href: "/dashboard/money?tab=gifts",
    })),
    links: links.map((l) => ({
      id: l.id,
      label: `${formatPrice(l.amount_cents)} · ${cut(l.description, 40)}`,
      detail: [l.client_name, l.status].filter(Boolean).join(" · "),
      href: "/dashboard/money?tab=links",
    })),
    packages: packages.map((p) => ({
      id: p.id,
      label: `${p.name} · ${p.client_name}`,
      detail: `${p.sessions_total - p.sessions_used} of ${p.sessions_total} left`,
      href: p.client_id ? `/dashboard/clients?client=${p.client_id}` : "/dashboard/packages",
    })),
    reviews,
  };
}
