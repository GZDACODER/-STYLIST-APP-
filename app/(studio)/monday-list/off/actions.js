"use server";

// Switches the Monday client list email off from the email's link (no
// login; the signed pass says which business, lib/offPass.js).
import { createAdminClient } from "@/lib/supabase/admin";
import { readOffPass } from "@/lib/offPass";

export async function turnMondayListOff(prev, formData) {
  const stylistId = readOffPass(formData.get("p"));
  if (!stylistId) return { error: "This link has expired. Turn it off in Settings, under Messages." };
  const { error } = await createAdminClient().from("stylists").update({ retention_weekly_on: false }).eq("id", stylistId);
  if (error) return { error: "That couldn't be saved. Please try again." };
  return { success: "Done. The Monday client list is off. Turn it back on any time in Settings, under Messages." };
}
