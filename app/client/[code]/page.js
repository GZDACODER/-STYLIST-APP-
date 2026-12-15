// /client/<pro ID>: the signed-in client's home with one pro. Not signed in
// (or not this pro's client): back to sign-in.
import { redirect } from "next/navigation";
import { createBookingClient } from "@/lib/supabase/booking";
import { createAdminClient } from "@/lib/supabase/admin";
import { todayInTimeZone, timeZoneLabel } from "@/lib/availability";
import ClientHome from "./ClientHome";
import { zonedToUtc } from "@/lib/ics";

const clean = (code) => {
  const x = String(code || "").toUpperCase().replace(/[^0-9A-Z]/g, "").replace(/^CL/, "");
  return /^[2-9A-HJKMNP-Z]{4}$/.test(x) ? `CL-${x}` : null;
};

export async function generateMetadata() {
  return { title: "Your visits · Clientele", robots: { index: false } };
}

export default async function ClientHomePage({ params }) {
  const { code: raw } = await params;
  const code = clean(raw);
  if (!code) redirect("/client");
  const supabase = await createBookingClient();
  const { data: home } = await supabase.rpc("client_home", { p_code: code });
  if (!home) redirect(`/client?code=${code}`);
  if (raw !== code) redirect(`/client/${code}`);

  // Their visits, and their rewards with this business (0087 SQL; null
  // before it's run, which shows nothing).
  const [{ data: upcoming }, { data: rewards }] = await Promise.all([
    supabase.rpc("get_my_bookings", { p_slug: home.slug }),
    supabase.rpc("client_rewards", { p_code: code }),
  ]);

  // The style photo: a short-lived link, made only after the check above.
  let lookPhoto = null;
  let lookConsent = null;
  if (home.look?.photo_path) {
    const admin = createAdminClient();
    const [{ data }, { data: c }] = await Promise.all([
      admin.storage.from("client-looks").createSignedUrl(home.look.photo_path, 60 * 60),
      // Their answer about the pro's public profile (step 61 SQL).
      admin.from("bookings").select("look_consent, look_consent_asked_at").eq("id", home.look.booking_id).maybeSingle(),
    ]);
    lookPhoto = data?.signedUrl || null;
    lookConsent = c ? { answer: c.look_consent, asked: Boolean(c.look_consent_asked_at) } : null;
  }

  // "Add to Google Calendar" links, worked out here in the pro's time zone.
  const stamp = (d) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const google = Object.fromEntries(
    (upcoming || []).map((b) => {
      const start = zonedToUtc(b.booking_date, b.start_time, home.timezone);
      const end = zonedToUtc(b.booking_date, b.end_time, home.timezone);
      const q = new URLSearchParams({
        action: "TEMPLATE",
        text: `${b.service_name} · ${home.business_name}`,
        dates: `${stamp(start)}/${stamp(end)}`,
        details: `Your ${b.service_name} with ${home.business_name}.`,
      });
      return [b.id, `https://calendar.google.com/calendar/render?${q}`];
    })
  );

  return (
    <ClientHome
      google={google}
      code={code}
      home={home}
      upcoming={upcoming || []}
      today={todayInTimeZone(home.timezone)}
      zoneNote={`Times are in ${timeZoneLabel(home.timezone)} time.`}
      lookPhoto={lookPhoto}
      lookConsent={lookConsent}
      rewards={rewards || null}
    />
  );
}
