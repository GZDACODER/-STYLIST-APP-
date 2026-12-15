// Clientele's plan and prices: the one place to change them.
//
// One plan, All-in, with every feature. Team members (staff seats) are
// added at $15 each (the same as an extra shop chair), as a quantity on a
// second subscription item. (Until Dec 2026 they were half price, $12.50.)
// Amounts are in cents. Yearly = 10 x monthly (2 months free).
//
// Stripe gets one Price per plan and interval, found by its lookup key
// (like "clientele_allin_month"). lib/billing.js makes them the first time
// they're needed; to change a price, change it here (a new Price takes over
// the lookup key). Or set the Price ids in Vercel (STRIPE_PRICE_ALLIN_MONTH,
// STRIPE_PRICE_ALLIN_YEAR, STRIPE_PRICE_TEAM_MONTH, STRIPE_PRICE_TEAM_YEAR)
// to use Prices made by hand. Stylists already paying keep their price until
// you move them.

export const TRIAL_DAYS = 14; // Also in supabase/migrations/0017_plans.sql.

// Deposits (and payment links, gift cards): the pro pays Stripe's own card
// rate and Clientele adds nothing. Stripe bills that rate to Clientele
// (deposits are "destination charges": lib/stripe.js), so the same amount
// is passed on to the pro as the Stripe application fee: 2.9% + 30 cents,
// Stripe's standard rate for US cards. Never more than the deposit itself.
export const DEPOSIT_FEE_PERCENT = 2.9;
export const DEPOSIT_FEE_FIXED_CENTS = 30;
// "2.9% + 30¢", for the site and the dashboard.
export const DEPOSIT_FEE_LABEL = `${DEPOSIT_FEE_PERCENT}% + ${DEPOSIT_FEE_FIXED_CENTS}¢`;

// The card fee on a deposit, in cents: 2.9% + 30 cents ($20.00 -> 88 cents).
// Whole-number maths (tenths of a percent), so it rounds the way Stripe does.
export function depositFeeCents(depositCents) {
  const fee = Math.round((depositCents * Math.round(DEPOSIT_FEE_PERCENT * 10)) / 1000) + DEPOSIT_FEE_FIXED_CENTS;
  return Math.max(0, Math.min(depositCents, fee));
}

// Text messages to clients: 1,000 a month are included with the plan, then
// $2 for each 100 (or part of 100) after that. Counted per pro, per
// calendar month (Central time): supabase/migrations/0088, lib/textBilling.js.
export const TEXTS_INCLUDED = 1000;
export const TEXT_PACK_SIZE = 100;
export const TEXT_PACK_CENTS = 200;

// How many extra packs of 100 a month's texts come to (1,000 -> 0, 1,001 -> 1).
export function textPacks(texts) {
  const over = Math.max(0, Math.floor(Number(texts) || 0) - TEXTS_INCLUDED);
  return Math.ceil(over / TEXT_PACK_SIZE);
}
export const textOverageCents = (texts) => textPacks(texts) * TEXT_PACK_CENTS;

// One month's extra-texts charge, or null when nothing is owed.
// month: "2026-11-01". -> { packs, cents, description } for the invoice line.
export function textOverage(texts, month) {
  const packs = textPacks(texts);
  if (!packs) return null;
  const count = Math.floor(Number(texts) || 0);
  const [y, m] = String(month || "").split("-").map(Number);
  const name = y && m ? new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" }) : "last month";
  const n = (x) => x.toLocaleString("en-US");
  return {
    packs,
    cents: packs * TEXT_PACK_CENTS,
    description: `Extra texts, ${name}: ${n(count)} sent, ${n(TEXTS_INCLUDED)} included, ${n(count - TEXTS_INCLUDED)} extra (${packs} × ${TEXT_PACK_SIZE} at $${(TEXT_PACK_CENTS / 100).toFixed(2)})`,
  };
}

// Founders: the first 50 pros to start a monthly plan pay $19 a month
// instead of $25, locked for 12 months. It's a Stripe coupon ($6 off All-in
// for 12 months, 50 uses) that lib/billing.js makes and applies at checkout;
// Stripe counts the 50. Monthly billing only.
export const FOUNDERS = {
  spots: 50,
  monthlyCents: 1900,
  months: 12,
  couponId: "clientele_founders_19",
};

// Support: what the site promises (app/(home)/help, the price list).
export const SUPPORT = {
  human: "a real person within 1 hour",
  hours: "9 AM to 9 PM Central",
};

const yearly = (monthlyCents) => monthlyCents * 10;

export const PLANS = {
  allin: {
    name: "All-in",
    description:
      "Everything: booking page, deposits, reminders, Regulars First, standing appointments, the waitlist, notes, reports and portfolio.",
    monthlyCents: 2500,
  },
  team: {
    name: "Team member",
    description: "Each extra person on your team.",
    monthlyCents: 1500,
    perSeat: true,
  },
  // Shop accounts (0081 SQL, lib/shops.js): the owner pays All-in for their
  // own chair plus this for each other chair, on the same subscription.
  chair: {
    name: "Extra chair",
    description: "Each other chair in your shop: its own booking page, calendar and payouts.",
    monthlyCents: 1500,
    perSeat: true,
  },
  // Optional add-on: the dashboard Assistant (it uses Claude, which costs
  // Clientele per request). Included in the free trial; founding (comped)
  // accounts pay for it too.
  assistant: {
    name: "Assistant",
    description: "Ask about your schedule and make changes in your own words, from a chat on every dashboard page.",
    monthlyCents: 1000,
  },
};

for (const [key, plan] of Object.entries(PLANS)) {
  plan.key = key;
  plan.yearlyCents = yearly(plan.monthlyCents);
  plan.lookupKeys = { month: `clientele_${key}_month`, year: `clientele_${key}_year` };
}

// The old plans (before Nov 2026): $15 base, +$10 Regulars First, +$7
// Waitlist, $29 All-in. Their Prices are archived for new signups; anyone
// already paying keeps theirs, and gets every feature.
export const LEGACY_LOOKUP_KEYS = ["base", "regulars", "waitlist", "bundle"].flatMap((key) => [
  `clientele_${key}_month`,
  `clientele_${key}_year`,
]);
