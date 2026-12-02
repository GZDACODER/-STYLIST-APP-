// A pro's brand colour and logo for every page under /book/<slug> (the
// booking page reads them from its own data; the waitlist, claim, gift,
// deposit, cancel and reschedule pages get them here). One read-only call,
// shared through React's cache. Server code only.
import { cache } from "react";
import { createAdminClient } from "@/lib/supabase/admin";
import { httpsUrl } from "@/lib/bookingHeader";

export const loadBrand = cache(async (slug) => {
  try {
    const { data } = await createAdminClient()
      .from("stylists")
      .select("accent_color, logo_url")
      .eq("slug", String(slug || "").toLowerCase())
      .maybeSingle();
    const accent = /^#[0-9a-f]{6}$/i.test(data?.accent_color || "") ? data.accent_color : null;
    return { accent, logo: httpsUrl(data?.logo_url) };
  } catch {
    // Before the step 83 SQL, or the database is busy: the Stone defaults.
    return { accent: null, logo: null };
  }
});
