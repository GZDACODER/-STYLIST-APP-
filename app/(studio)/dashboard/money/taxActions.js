"use server";

// Money → Expenses, Mileage and Taxes (0089 SQL). Everything goes through
// the pro's own login, so the database's rules keep it to their own rows
// and their own receipts folder.
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { DEMO_LOCKED, isDemo } from "@/lib/demo";
import { parseDollars, formatPrice } from "@/lib/money";
import {
  EXPENSE_CATEGORIES,
  EXPENSE_METHODS,
  TAX_PAID_TO,
  parseMiles,
  parsePercent,
  parseRate,
  formatRate,
} from "@/lib/taxes";

const BUCKET = "receipts";
const UUID = /^[0-9a-f-]{36}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const NOT_READY = "Money and taxes aren't set up yet (0089 SQL).";

async function me() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, user };
}

const text = (formData, key, max) => String(formData.get(key) || "").replace(/\s+/g, " ").trim().slice(0, max);
const dayOf = (formData, key) => {
  const v = String(formData.get(key) || "");
  return DAY.test(v) && v >= "2000-01-01" && v <= "2100-12-31" ? v : null;
};
// Only a file in this pro's own receipts folder, named the way the upload names it.
const receiptPathFor = (userId, v) => {
  const p = String(v || "");
  return new RegExp(`^${userId}/[0-9a-f-]{36}\\.(jpg|png|webp|pdf)$`).test(p) ? p : null;
};
// Only "that table or column isn't there" means the 0089 SQL hasn't been
// run. Anything else is a real problem: logged, and the pro is told it
// didn't save.
function notSetUp(error) {
  if (!error) return false;
  if (["42P01", "42703", "PGRST204", "PGRST205", "PGRST202"].includes(error.code)) return true;
  return /does not exist|schema cache/i.test(String(error.message || ""));
}
function saveError(error, what) {
  if (notSetUp(error)) return { error: NOT_READY };
  console.error(`Money: couldn't save ${what}`, error?.code, error?.message);
  if (error?.code === "23514") return { error: "Something in the form isn't allowed. Please check the date, amount and lengths." };
  return { error: "Couldn't save. Please try again." };
}

function done() {
  revalidatePath("/dashboard/money");
}

// ---------- Expenses ----------
export async function saveExpense(prev, formData) {
  const { supabase, user } = await me();
  if (!user) return { error: "Please log in again." };
  if (isDemo(user)) return { error: DEMO_LOCKED };
  const id = String(formData.get("id") || "");
  const spent_on = dayOf(formData, "spent_on");
  const paid_to = text(formData, "paid_to", 100);
  const category = String(formData.get("category") || "");
  const method = String(formData.get("method") || "");
  const amount = parseDollars(formData.get("amount"));
  const note = text(formData, "note", 300) || null;
  if (!spent_on) return { error: "Choose the date." };
  if (!paid_to) return { error: "Who did you pay? Like Sally Beauty or your suite owner." };
  if (!EXPENSE_CATEGORIES.some(([k]) => k === category)) return { error: "Choose a category." };
  if (!EXPENSE_METHODS.some(([k]) => k === method)) return { error: "Choose how you paid." };
  if (!(amount > 0) || amount > 10000000) return { error: "Enter the amount, like 40 or 12.50." };

  const newReceipt = receiptPathFor(user.id, formData.get("receipt_path"));
  const removeReceipt = formData.get("remove_receipt") === "1";
  const row = { stylist_id: user.id, spent_on, paid_to, category, method, amount_cents: amount, note };

  if (UUID.test(id)) {
    const { data: old } = await supabase.from("expenses").select("id, receipt_path").eq("id", id).maybeSingle();
    if (!old) return { error: "That expense isn't there any more." };
    const receipt_path = newReceipt || (removeReceipt ? null : old.receipt_path);
    const { error } = await supabase
      .from("expenses")
      .update({ ...row, receipt_path, updated_at: new Date().toISOString() })
      .eq("id", id)
      .eq("stylist_id", user.id);
    if (error) return saveError(error, "an expense");
    if (old.receipt_path && old.receipt_path !== receipt_path) await supabase.storage.from(BUCKET).remove([old.receipt_path]);
    done();
    return { success: "Saved.", savedAt: Date.now() };
  }

  const { error } = await supabase.from("expenses").insert({ ...row, receipt_path: newReceipt });
  if (error) {
    if (newReceipt) await supabase.storage.from(BUCKET).remove([newReceipt]);
    return saveError(error, "an expense");
  }
  done();
  return { success: `Saved ${formatPrice(amount)}.`, savedAt: Date.now() };
}

export async function deleteExpense(formData) {
  const { supabase, user } = await me();
  if (!user || isDemo(user)) return;
  const id = String(formData.get("id") || "");
  if (!UUID.test(id)) return;
  const { data: old } = await supabase.from("expenses").select("receipt_path").eq("id", id).maybeSingle();
  const { error } = await supabase.from("expenses").delete().eq("id", id).eq("stylist_id", user.id);
  if (!error && old?.receipt_path) await supabase.storage.from(BUCKET).remove([old.receipt_path]);
  done();
}

// A receipt the upload sent but the expense was never saved (the form was
// closed): removed, so the folder holds only receipts in use.
export async function discardReceipt(path) {
  const { supabase, user } = await me();
  if (!user || isDemo(user)) return;
  const p = receiptPathFor(user.id, path);
  if (!p) return;
  const { data } = await supabase.from("expenses").select("id").eq("receipt_path", p).limit(1);
  if (!data?.length) await supabase.storage.from(BUCKET).remove([p]);
}

// ---------- Mileage ----------
export async function saveTrip(prev, formData) {
  const { supabase, user } = await me();
  if (!user) return { error: "Please log in again." };
  if (isDemo(user)) return { error: DEMO_LOCKED };
  const id = String(formData.get("id") || "");
  const trip_on = dayOf(formData, "trip_on");
  const from_place = text(formData, "from_place", 120);
  const to_place = text(formData, "to_place", 120);
  const reason = text(formData, "reason", 200);
  const miles = parseMiles(formData.get("miles"));
  if (!trip_on) return { error: "Choose the date." };
  if (!from_place || !to_place) return { error: "Say where you drove from and to." };
  if (!reason) return { error: "Say what the trip was for, like a supply run or a house call." };
  if (miles == null) return { error: "Enter the miles, like 12 or 8.5 (up to 2,000)." };
  const row = { stylist_id: user.id, trip_on, from_place, to_place, reason, miles };

  if (UUID.test(id)) {
    const { error } = await supabase.from("mileage_trips").update(row).eq("id", id).eq("stylist_id", user.id);
    if (error) return saveError(error, "a trip");
    done();
    return { success: "Saved.", savedAt: Date.now() };
  }
  // A new trip uses the rate set now; changing the rate later leaves it be.
  const { data: s, error: rateError } = await supabase.from("stylists").select("mileage_rate").eq("id", user.id).maybeSingle();
  if (rateError) return saveError(rateError, "a trip");
  const { error } = await supabase.from("mileage_trips").insert({ ...row, rate_per_mile: Number(s?.mileage_rate ?? 0.7) });
  if (error) return saveError(error, "a trip");
  done();
  return { success: `Saved ${miles} miles.`, savedAt: Date.now() };
}

export async function deleteTrip(formData) {
  const { supabase, user } = await me();
  if (!user || isDemo(user)) return;
  const id = String(formData.get("id") || "");
  if (!UUID.test(id)) return;
  await supabase.from("mileage_trips").delete().eq("id", id).eq("stylist_id", user.id);
  done();
}

export async function saveMileageRate(prev, formData) {
  const { supabase, user } = await me();
  if (!user) return { error: "Please log in again." };
  if (isDemo(user)) return { error: DEMO_LOCKED };
  const rate = parseRate(formData.get("mileage_rate"));
  if (rate == null) return { error: "Enter the rate in dollars a mile, like 0.70." };
  const { error } = await supabase.from("stylists").update({ mileage_rate: rate }).eq("id", user.id);
  if (error) return saveError(error, "the mileage rate");
  done();
  return { success: `New trips use ${formatRate(rate)} a mile.` };
}

// ---------- Taxes ----------
export async function saveTaxSettings(prev, formData) {
  const { supabase, user } = await me();
  if (!user) return { error: "Please log in again." };
  if (isDemo(user)) return { error: DEMO_LOCKED };
  const percent = parsePercent(formData.get("tax_set_aside_percent"));
  if (percent == null) return { error: "Enter a percentage from 0 to 60." };
  const { error } = await supabase
    .from("stylists")
    .update({ tax_set_aside_percent: percent, tax_reminders_on: formData.get("tax_reminders_on") === "on" })
    .eq("id", user.id);
  if (error) return saveError(error, "tax settings");
  done();
  return { success: "Saved." };
}

export async function addTaxPayment(prev, formData) {
  const { supabase, user } = await me();
  if (!user) return { error: "Please log in again." };
  if (isDemo(user)) return { error: DEMO_LOCKED };
  const tax_year = Number(formData.get("tax_year"));
  const quarter = Number(formData.get("quarter"));
  const paid_to = String(formData.get("paid_to") || "federal");
  const amount = parseDollars(formData.get("amount"));
  const paid_on = dayOf(formData, "paid_on");
  const confirmation = text(formData, "confirmation", 60) || null;
  if (!(tax_year >= 2000 && tax_year <= 2100) || ![1, 2, 3, 4].includes(quarter)) return { error: "Please refresh and try again." };
  if (!TAX_PAID_TO.some(([k]) => k === paid_to)) return { error: "Choose who you paid." };
  if (!(amount > 0) || amount > 100000000) return { error: "Enter the amount you paid, like 900." };
  if (!paid_on) return { error: "Choose the date you paid." };
  const { error } = await supabase.from("tax_payments").insert({ stylist_id: user.id, tax_year, quarter, paid_to, amount_cents: amount, paid_on, confirmation });
  if (error) return saveError(error, "a tax payment");
  done();
  return { success: `Logged ${formatPrice(amount)}.`, savedAt: Date.now() };
}

export async function deleteTaxPayment(formData) {
  const { supabase, user } = await me();
  if (!user || isDemo(user)) return;
  const id = String(formData.get("id") || "");
  if (!UUID.test(id)) return;
  await supabase.from("tax_payments").delete().eq("id", id).eq("stylist_id", user.id);
  done();
}
