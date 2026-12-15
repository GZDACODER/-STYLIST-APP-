// Texts each business has sent this month, and billing the extra ones.
// Server code only. The prices are in lib/plans.js: 1,000 texts a month are
// included, then $2 for each 100 (or part of 100).
//
// How it works:
//  * Every text Twilio accepts adds one to the business's count for the
//    month (lib/textsServer.js -> text_usage_add, 0087 SQL). Months are
//    calendar months in Central time.
//  * After a month ends, any business over 1,000 gets one line on a Stripe
//    invoice for the extra packs, charged to the card their plan uses.
//    Each month is billed once: the row is marked first, so two runs at the
//    same moment can't both bill it.
//
// Safety switch: this only bills while the app is on Stripe TEST keys
// (sandbox), where no real card is ever charged. With live keys it does
// nothing until TEXT_OVERAGE_BILLING is set to "on" in Vercel, so going
// live with Stripe never starts charging for texts by itself.
import { getStripe, stripeTestMode } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { reportError } from "@/lib/errorAlerts";
import { TEXTS_INCLUDED, textOverage } from "@/lib/plans";

// At most this many businesses billed per run; the rest go next time.
const MAX_PER_RUN = 20;

export function textOverageBillingOn(env = process.env) {
  if (!String(env.STRIPE_SECRET_KEY || "").trim() || !env.SUPABASE_SECRET_KEY) return false;
  return stripeTestMode() || String(env.TEXT_OVERAGE_BILLING || "").toLowerCase() === "on";
}

// "2026-12-01": the first day of this month in Central time.
export function currentTextMonth(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit" }).formatToParts(now);
  const get = (type) => parts.find((p) => p.type === type)?.value;
  return `${get("year")}-${get("month")}-01`;
}

const notReady = (error) => /text_usage|does not exist|schema cache/i.test(String(error?.message || ""));

// This month's count for one business, for Settings -> Plan & billing.
// supabase: the logged-in pro's client (row security shows only their own).
// Returns { texts, included, month } or null before the 0087 SQL is run.
export async function myTextUsage(supabase, stylistId) {
  const month = currentTextMonth();
  const { data, error } = await supabase
    .from("text_usage")
    .select("texts")
    .eq("stylist_id", stylistId)
    .eq("month", month)
    .maybeSingle();
  if (error) return null;
  return { texts: data?.texts || 0, included: TEXTS_INCLUDED, month };
}

// Who pays for a business's extra texts: its own Stripe subscription, or
// (for a chair whose shop pays for it) the shop owner's.
async function payerFor(admin, stylistId) {
  const active = ["active", "trialing", "past_due"];
  const planOf = async (id) => {
    const { data } = await admin
      .from("stylist_plans")
      .select("stripe_customer_id, stripe_subscription_id, stripe_status")
      .eq("stylist_id", id)
      .maybeSingle();
    return data?.stripe_customer_id && data.stripe_subscription_id && active.includes(data.stripe_status) ? data : null;
  };
  const own = await planOf(stylistId);
  if (own) return own;
  const { data: chair } = await admin
    .from("shop_chairs")
    .select("shop:shops(owner_id)")
    .eq("stylist_id", stylistId)
    .eq("status", "active")
    .maybeSingle();
  const ownerId = chair?.shop?.owner_id;
  return ownerId && ownerId !== stylistId ? planOf(ownerId) : null;
}

// Bills last month's (and any earlier unbilled month's) extra texts.
// Called from the every-minute job; does its work once an hour. Never
// throws. Returns { billed, skipped }.
export async function runTextOverage({ now = new Date(), force = false } = {}) {
  const none = { billed: 0, skipped: 0 };
  if (!textOverageBillingOn()) return none;
  // Once an hour is plenty (a failed one is tried again the next hour).
  if (!force && now.getUTCMinutes() !== 7) return none;

  const admin = createAdminClient();
  const { data: rows, error } = await admin
    .from("text_usage")
    .select("stylist_id, month, texts")
    .lt("month", currentTextMonth(now))
    .gt("texts", TEXTS_INCLUDED)
    .is("billed_at", null)
    .order("month", { ascending: true })
    .limit(MAX_PER_RUN);
  if (error) {
    if (!notReady(error)) await reportError("Extra texts billing", new Error(error.message));
    return none;
  }

  let billed = 0;
  let skipped = 0;
  for (const row of rows || []) {
    const owed = textOverage(row.texts, row.month);
    if (!owed) continue;
    try {
      const payer = await payerFor(admin, row.stylist_id);
      // Mark it first, and only if nobody else has: one bill per month.
      const { data: claimed, error: claimError } = await admin
        .from("text_usage")
        .update({ billed_at: new Date().toISOString(), billed_packs: owed.packs, billed_cents: payer ? owed.cents : 0 })
        .eq("stylist_id", row.stylist_id)
        .eq("month", row.month)
        .is("billed_at", null)
        .select("stylist_id");
      if (claimError || !claimed?.length) continue;

      if (!payer) {
        // A free account, or no card on file: nothing can be charged. Told
        // to the owner once (the row is marked, with $0 billed).
        skipped += 1;
        await reportError(
          "Extra texts billing",
          new Error(`A business has ${owed.packs} extra text pack(s) for ${row.month} but no paid plan to bill. ${owed.description}`),
          { extra: `Business ${row.stylist_id}. Nothing was charged.` }
        );
        continue;
      }

      const stripe = getStripe();
      try {
        await stripe.invoiceItems.create(
          {
            customer: payer.stripe_customer_id,
            subscription: payer.stripe_subscription_id,
            amount: owed.cents,
            currency: "usd",
            description: owed.description,
            metadata: { kind: "text_overage", stylist_id: row.stylist_id, month: row.month, packs: String(owed.packs) },
          },
          { idempotencyKey: `text-overage-${row.stylist_id}-${row.month}` }
        );
      } catch (stripeError) {
        // Stripe said this can never work (the customer or plan is gone):
        // leave it marked with $0 billed, so it is reported once and does
        // not block the queue by being retried every hour.
        if (stripeError?.type === "StripeInvalidRequestError") {
          await admin
            .from("text_usage")
            .update({ billed_cents: 0 })
            .eq("stylist_id", row.stylist_id)
            .eq("month", row.month);
          skipped += 1;
          await reportError("Extra texts billing", stripeError, {
            extra: `Business ${row.stylist_id}, ${row.month}. Stripe refused the charge for good, so nothing was charged. ${owed.description}`,
          });
          continue;
        }
        // Anything else (a network blip): unmark it, so next hour tries again.
        await admin
          .from("text_usage")
          .update({ billed_at: null, billed_packs: null, billed_cents: null })
          .eq("stylist_id", row.stylist_id)
          .eq("month", row.month);
        throw stripeError;
      }
      billed += 1;
      // Bill it now, on its own invoice, to the card the plan uses. If this
      // step fails the line is still in Stripe, and simply rides on the
      // plan's next invoice instead.
      try {
        await stripe.invoices.create(
          { customer: payer.stripe_customer_id, subscription: payer.stripe_subscription_id, auto_advance: true, pending_invoice_items_behavior: "include" },
          { idempotencyKey: `text-overage-invoice-${row.stylist_id}-${row.month}` }
        );
      } catch (invoiceError) {
        console.error("Extra texts: the line will go on the next plan invoice instead", invoiceError?.message);
      }
    } catch (rowError) {
      await reportError("Extra texts billing", rowError, { extra: `Business ${row.stylist_id}, ${row.month}` });
    }
  }
  return { billed, skipped };
}
