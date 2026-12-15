"use server";

// Settings → Messages (0088 SQL): the Monday client list switch, review
// requests, and the pro's own wording for each message template. The
// database's rules only let a pro change their own.
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { DEMO_LOCKED, isDemo } from "@/lib/demo";
import { BODY_MAX, SUBJECT_MAX, TEMPLATE_KEYS, cleanTemplateText, unknownPlaceholders } from "@/lib/messageTemplates";

const RUN_SQL = "Couldn't save. Run supabase/migrations/0088_retention.sql in Supabase first.";
const notRun = (error) =>
  error.code === "42703" || error.code === "42P01" || error.code === "PGRST204" || error.code === "PGRST205" ||
  /retention_weekly_on|review_ask|message_templates/.test(error.message || "");

async function me() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, user };
}

function done() {
  revalidatePath("/dashboard/settings/messages");
  revalidatePath("/dashboard/clients");
}

// The Monday client list: off unless the pro turns it on.
export async function saveMondayList(prev, formData) {
  const { supabase, user } = await me();
  if (!user) return { error: "Please log in again." };
  if (isDemo(user)) return { error: DEMO_LOCKED };
  const on = formData.get("retention_weekly_on") === "on";
  const { error } = await supabase.from("stylists").update({ retention_weekly_on: on }).eq("id", user.id);
  if (error) return { error: notRun(error) ? RUN_SQL : "Couldn't save. Please try again." };
  done();
  return {
    success: on
      ? "Saved. The Monday client list comes on Monday mornings, when there's someone to reach out to."
      : "Saved. The Monday client list is off.",
  };
}

// Review requests: off unless the pro turns them on, after 2 or 3 visits.
export async function saveReviewAsk(prev, formData) {
  const { supabase, user } = await me();
  if (!user) return { error: "Please log in again." };
  if (isDemo(user)) return { error: DEMO_LOCKED };
  const on = formData.get("review_ask_on") === "on";
  const after = Number(formData.get("review_ask_after")) === 2 ? 2 : 3;
  const { error } = await supabase.from("stylists").update({ review_ask_on: on, review_ask_after: after }).eq("id", user.id);
  if (error) return { error: notRun(error) ? RUN_SQL : "Couldn't save. Please try again." };
  done();
  return {
    success: on
      ? `Saved. From now on, clients get one review request the day after their ${after === 2 ? "2nd" : "3rd"} visit.`
      : "Saved. Review requests are off.",
  };
}

// One template's wording. Empty subject or message: that part goes back to
// the app's wording.
export async function saveTemplate(prev, formData) {
  const { supabase, user } = await me();
  if (!user) return { error: "Please log in again." };
  if (isDemo(user)) return { error: DEMO_LOCKED };
  const key = String(formData.get("template_key") || "");
  if (!TEMPLATE_KEYS.includes(key)) return { error: "Unknown message." };
  const subject = cleanTemplateText(formData.get("subject"), SUBJECT_MAX);
  const body = cleanTemplateText(formData.get("body"), BODY_MAX);
  const odd = unknownPlaceholders(`${subject} ${body}`);
  if (odd.length) return { error: `{${odd[0]}} isn't something that can be filled in. Use one from the list, or take it out.` };
  const { error } = await supabase
    .from("message_templates")
    .upsert({ stylist_id: user.id, template_key: key, subject, body, updated_at: new Date().toISOString() }, { onConflict: "stylist_id,template_key" });
  if (error) return { error: notRun(error) ? RUN_SQL : "Couldn't save. Please try again." };
  done();
  return { success: "Saved.", savedAt: Date.now() };
}

// Back to the app's wording.
export async function resetTemplate(key) {
  const { supabase, user } = await me();
  if (!user) return { error: "Please log in again." };
  if (isDemo(user)) return { error: DEMO_LOCKED };
  if (!TEMPLATE_KEYS.includes(key)) return { error: "Unknown message." };
  const { error } = await supabase.from("message_templates").delete().eq("stylist_id", user.id).eq("template_key", key);
  if (error) return { error: notRun(error) ? RUN_SQL : "Couldn't reset. Please try again." };
  done();
  return { success: "Back to the original wording." };
}
