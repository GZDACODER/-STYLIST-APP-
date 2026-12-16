// Wrap up visits: how did each finished visit go? Linked from the 8 PM
// email and from the Today page. Shows the last 14 days.
import { getUser } from "@/lib/supabase/user";
import PageHeader from "@/components/dash/PageHeader";
import { exampleData, examplesOn } from "@/lib/examples";
import { ExampleTag } from "@/components/dash/Example";
import { outcomeLabel } from "@/lib/outcomes";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { clockTime, formatDate, todayInTimeZone } from "@/lib/availability";
import { formatPrice } from "@/lib/money";
import { BRAND_NAME } from "@/lib/brand";
import OutcomePicker from "./OutcomePicker";
import VisitNoteForm from "../notes/VisitNoteForm";
import LookEditor from "./LookEditor";
import ParentNoteForm from "./ParentNoteForm";
import TipForm from "./TipForm";
import { getMyTemplate } from "@/lib/templates/server";

export const metadata = { title: `Wrap up visits · ${BRAND_NAME}` };

function nowLocal(timeZone) {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  })
    .format(new Date())
    .replace(" ", "T");
}

function daysBefore(date, n) {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d - n)).toISOString().slice(0, 10);
}

function deposit(b) {
  if (!b.deposit_cents) return "";
  if (b.deposit_status === "paid") return ` ${formatPrice(b.deposit_cents)} deposit paid.`;
  if (b.deposit_status === "unpaid") return ` ${formatPrice(b.deposit_cents)} deposit unpaid.`;
  return "";
}

export default async function WrapupPage() {
  // My look is off for some business types (tutors), or by the pro.
  const tplW = await getMyTemplate();
  const showLook = tplW.modules.myLook;
  // Parent notes (step 68 SQL), for tutors by default.
  const showParent = tplW.modules.parentNotes;
  const supabase = await createClient();
  const user = await getUser();
  if (!user) redirect("/login");

  const { data: stylist } = await supabase.from("stylists").select("timezone").eq("id", user.id).maybeSingle();
  if (!stylist) redirect("/dashboard");

  const tz = stylist.timezone;
  const today = todayInTimeZone(tz);
  const now = nowLocal(tz);

  // With visit notes (step 24 SQL); without them until that's run.
  const COLUMNS =
    "id, booking_date, start_time, end_time, client_name, service_name, price_cents, deposit_cents, deposit_status, outcome";
  let notesReady = true;
  const loadRecent = (cols) =>
    supabase
      .from("bookings")
      .select(cols)
      .eq("status", "confirmed")
      .gte("booking_date", daysBefore(today, 13))
      .lte("booking_date", today)
      .order("booking_date", { ascending: false })
      .order("start_time");
  let { data: rows, error } = await loadRecent(`${COLUMNS}, visit_note, owed_cents`);
  if (error) {
    notesReady = false;
    ({ data: rows, error } = await loadRecent(COLUMNS));
  }

  if (error) {
    return (
      <section className="card">
        <h2>Wrap up visits</h2>
        <p className="message error">
          {/outcome/.test(error.message)
            ? "Run the step 18 SQL (0023_visit_outcomes.sql) in Supabase first."
            : `Couldn't load your visits: ${error.message}`}
        </p>
      </section>
    );
  }

  // Balances still owed, from any date (cleared by marking them paid in full).
  const { data: owedRows } = await supabase
    .from("bookings")
    .select(notesReady ? `${COLUMNS}, visit_note, owed_cents` : COLUMNS)
    .eq("status", "confirmed")
    .eq("outcome", "completed_owed")
    .order("booking_date", { ascending: false })
    .limit(100);
  const owed = owedRows || [];
  const owedIds = new Set(owed.map((b) => b.id));

  // Only visits that have started.
  const started = (rows || []).filter((b) => `${b.booking_date}T${b.start_time.slice(0, 5)}` <= now);
  const toMark = started.filter((b) => !b.outcome);
  const marked = started.filter((b) => b.outcome && !owedIds.has(b.id));

  // Examples for a new pro who has no visits to wrap up, owed or marked yet.
  const examples =
    started.length === 0 && owed.length === 0 && (await examplesOn(supabase, user.id)) ? exampleData(today, await getMyTemplate()).past : [];

  // "My look" for each visit (step 46 SQL): shared notes and the photo, shown
  // to the pro through short-lived links.
  const lookIds = [...started, ...owed].map((b) => b.id);
  const looks = {};
  if (lookIds.length) {
    const { data: lookRows, error: lookError } = await supabase
      .from("bookings")
      .select("id, look_photo_path, shared_note")
      .in("id", lookIds);
    if (!lookError) {
      const paths = (lookRows || []).map((r) => r.look_photo_path).filter(Boolean);
      const signed = paths.length ? (await supabase.storage.from("client-looks").createSignedUrls(paths, 3600)).data || [] : [];
      const urlOf = Object.fromEntries(signed.map((x) => [x.path, x.signedUrl]));
      for (const r of lookRows || []) looks[r.id] = { note: r.shared_note || "", photo: urlOf[r.look_photo_path] || null, ready: true };
    }
  }

  // Each visit's tip (Money, step 62 SQL): one "Tip" payment linked to it.
  const tips = {};
  if (lookIds.length) {
    const { data: tipRows } = await supabase
      .from("payments")
      .select("booking_id, amount_cents, method, created_at")
      .eq("kind", "tip")
      .in("booking_id", lookIds)
      .order("created_at");
    for (const p of tipRows || []) {
      const t = tips[p.booking_id];
      tips[p.booking_id] = t ? { ...t, amount_cents: t.amount_cents + p.amount_cents, method: p.method } : { amount_cents: p.amount_cents, method: p.method };
    }
  }

  const byDay = (list) => {
    const days = [];
    for (const b of list) {
      const last = days[days.length - 1];
      if (last && last.date === b.booking_date) last.visits.push(b);
      else days.push({ date: b.booking_date, visits: [b] });
    }
    return days;
  };

  const Visit = ({ b }) => (
    <li className="client-card wrapup-visit">
      <div className="client-top">
        <span className="opening-time">
          {clockTime(b.start_time)} – {clockTime(b.end_time)}
        </span>
      </div>
      <div className="client-name">{b.client_name}</div>
      <div className="muted small-text">
        {b.service_name}, {formatPrice(b.price_cents)}.
        {deposit(b)}
      </div>
      <OutcomePicker bookingId={b.id} outcome={b.outcome} clientName={b.client_name} />
      {notesReady && (
        <VisitNoteForm
          bookingId={b.id}
          note={b.visit_note}
          owedCents={b.owed_cents}
          owed={b.outcome === "completed_owed"}
        />
      )}
      {b.outcome !== "no_show" && b.outcome !== "replaced" && <TipForm bookingId={b.id} tip={tips[b.id] || null} />}
      {showLook && looks[b.id]?.ready && <LookEditor bookingId={b.id} photoUrl={looks[b.id].photo} note={looks[b.id].note} />}
      {showParent && parents[b.id] && (
        <ParentNoteForm
          bookingId={b.id}
          note={parents[b.id].parent_note}
          sentAt={parents[b.id].parent_note_sent_at}
          guardian={parents[b.id].client ? { name: parents[b.id].client.guardian_name, email: parents[b.id].client.guardian_email } : null}
        />
      )}
    </li>
  );

  // Each visit's parent note and the student's parent (step 68 SQL).
  const parents = {};
  if (showParent && lookIds.length) {
    const { data: pRows } = await supabase
      .from("bookings")
      .select("id, parent_note, parent_note_sent_at, client:clients(guardian_name, guardian_email)")
      .in("id", lookIds);
    for (const r of pRows || []) parents[r.id] = r;
  }

  return (
    <>
      <PageHeader guide="wrapup"
        title="Wrap up visits"
        subtitle="How did each visit go? No-shows and balances owed show on the client's History and your Today page. Nothing is charged or refunded automatically."
        actions={
          <Link href="/dashboard/clients" className="button secondary small">
            {tplW.words?.clients ? tplW.words.clients[0].toUpperCase() + tplW.words.clients.slice(1) : "Clients"}
          </Link>
        }
      />
      <section className="card">

        {toMark.length === 0 && <p className="db-quiet">All caught up. Nothing to wrap up.</p>}

        <ul className="day-list">
          {byDay(toMark).map((day) => (
            <li key={day.date} className="day-group">
              <div className="day-heading">
                <strong>{day.date === today ? `Today, ${formatDate(day.date)}` : formatDate(day.date)}</strong>
              </div>
              <ul className="client-list">
                {day.visits.map((b) => (
                  <Visit key={b.id} b={b} />
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </section>

      {examples.length > 0 && (
        <section className="card is-example">
          <h2>
            Examples <ExampleTag />
          </h2>
          <p className="muted small-text">
            After each visit you mark how it went. Here&apos;s what that looks like; your own visits show here once
            they&apos;ve happened.
          </p>
          <ul className="client-list">
            {examples.map((b) => (
              <li key={b.id} className="client-card wrapup-visit">
                <div className="client-top">
                  <span className="opening-time">
                    {formatDate(b.booking_date)}, {clockTime(b.start_time)} – {clockTime(b.end_time)}
                  </span>
                  <ExampleTag />
                </div>
                <div className="client-name">{b.client_name}</div>
                <div className="muted small-text">
                  {b.service_name}, {formatPrice(b.price_cents)}
                </div>
                <p>
                  {b.outcome === "completed_owed" && b.owed_cents ? (
                    <>
                      <strong>Balance owed:</strong> {formatPrice(b.owed_cents)}.
                    </>
                  ) : (
                    <>
                      <strong>{outcomeLabel(b.outcome)}.</strong>
                      {b.owed_cents ? ` ${formatPrice(b.owed_cents)} owed.` : ""}
                    </>
                  )}
                </p>
                {b.tip_cents ? <p className="small-text">Tip: <strong>{formatPrice(b.tip_cents)}</strong>, Cash.</p> : null}
                {b.visit_note && <p className="visit-note-text">{b.visit_note}</p>}
                {showLook && b.shared_note && <LookEditor bookingId={b.id} note={b.shared_note} example />}
              </li>
            ))}
          </ul>
        </section>
      )}

      {owed.length > 0 && (
        <section className="card" id="owed">
          <h2>Balances owed ({owed.length})</h2>
          <p className="muted small-text">
            Once they&apos;ve paid, tap <strong>Completed, paid in full</strong>.
          </p>
          <ul className="client-list">
            {owed.map((b) => (
              <Visit key={b.id} b={b} />
            ))}
          </ul>
        </section>
      )}

      {marked.length > 0 && (
        <section className="card">
          <details>
            <summary>
              <h2>Already marked ({marked.length})</h2>
            </summary>
            <p className="muted small-text">Tap a different choice to change it, or the same one to clear it.</p>
            <ul className="day-list">
              {byDay(marked).map((day) => (
                <li key={day.date} className="day-group">
                  <div className="day-heading">
                    <strong>{formatDate(day.date)}</strong>
                  </div>
                  <ul className="client-list">
                    {day.visits.map((b) => (
                      <Visit key={b.id} b={b} />
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          </details>
        </section>
      )}
    </>
  );
}
