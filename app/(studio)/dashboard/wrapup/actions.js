"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { OUTCOME_VALUES } from "@/lib/outcomes";
import { DEMO_LOCKED, isDemo } from "@/lib/demo";
import { METHODS } from "@/lib/moneyTab";
import { parseDollars } from "@/lib/money";

// Marks how one visit went (or clears it with null).
export async function setVisitOutcome(bookingId, outcome) {
  if (outcome !== null && !OUTCOME_VALUES.includes(outcome)) return { error: "Unknown choice." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_visit_outcome", {
    p_booking_id: String(bookingId),
    p_outcome: outcome,
  });
  if (error) {
    if (/set_visit_outcome/.test(error.message) && /does not exist|schema cache|Could not find/.test(error.message)) {
      return { error: "Run the step 18 SQL (0023_visit_outcomes.sql) in Supabase first." };
    }
    return { error: "That couldn't be saved. Please refresh and try again." };
  }
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/today");
  revalidatePath("/dashboard/wrapup");
  revalidatePath("/dashboard/notes");
  return { success: true };
}

// A visit's tip (roadmap phase 3): saved in Money as a "Tip" payment
// linked to the visit, on the visit's day, kept apart from the service
// price so nothing is counted twice. Saving again replaces it; 0 or empty
// removes it. The database checks the visit is this business's own.
export async function setVisitTip(bookingId, amountText, method) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Please log in again." };
  if (isDemo(user)) return { error: DEMO_LOCKED };
  const amount = String(amountText ?? "").trim() === "" ? 0 : parseDollars(amountText);
  if (amount == null || Number.isNaN(amount) || amount < 0 || amount > 1000000) return { error: "Enter the tip, like 15 or 12.50." };
  if (!METHODS.some(([k]) => k === method)) return { error: "Choose how they paid the tip." };
  // One step in the database (set_visit_tip, 0089 SQL): the visit is
  // locked, its old tip removed and the new one added, so two saves at once
  // can't leave two tips.
  const { error } = await supabase.rpc("set_visit_tip", { p_booking_id: String(bookingId), p_amount_cents: amount, p_method: method });
  if (error) {
    if (/visit_not_found/.test(error.message)) return { error: "That visit isn't there any more." };
    if (/set_visit_tip/.test(error.message) && /does not exist|schema cache|Could not find/.test(error.message)) {
      return { error: "Tips aren't set up yet (0089 SQL)." };
    }
    console.error("Wrap up: couldn't save a tip", error.code, error.message);
    return { error: "That couldn't be saved. Please try again." };
  }
  revalidatePath("/dashboard/wrapup");
  revalidatePath("/dashboard/money");
  return { success: true, cents: amount };
}
