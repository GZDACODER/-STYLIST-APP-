// The every-minute waitlist check. Supabase calls this address every minute
// (see supabase/waitlist_every_minute.sql) with the CRON_SECRET, so nobody
// else can set it off.
import { runWaitlist, waitlistConfigured } from "@/lib/waitlist";
import { createAdminClient } from "@/lib/supabase/admin";
import { runPlanReminders } from "@/lib/planReminders";
import { runBookingEmails } from "@/lib/bookingEmails";
import { runBookingTexts } from "@/lib/textsServer";
import { runWrapups } from "@/lib/wrapupEmails";
import { runWeeklySummaries } from "@/lib/weeklySummary";
import { reportError } from "@/lib/errorAlerts";
import { runOnboardingEmails } from "@/lib/onboardingEmails";
import { runClientEmails } from "@/lib/clientEmails";
import { runRewardsInvites } from "@/lib/rewardsEmails";
import { runReviewRequests } from "@/lib/messageEmails";
import { runRetentionWeekly } from "@/lib/retentionWeekly";
import { runTaxReminders } from "@/lib/taxReminders";
import { runOwnerSummary } from "@/lib/ownerSummary";
import { runFollowerAlerts } from "@/lib/followers";

export async function POST(request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Not allowed", { status: 401 });
  }
  // Add-ons that have lapsed (trial over or not paid): switch off
  // Regulars-only mode and the waitlist. Ignored until the plans SQL is run.
  try {
    if (process.env.SUPABASE_SECRET_KEY) {
      const { error } = await createAdminClient().rpc("plan_apply_limits", {});
      if (error && !/plan_apply_limits/.test(error.message)) {
        await reportError("Every-minute job", new Error(`Couldn't apply plan limits: ${error.message}`));
      }
    }
  } catch (error) {
    await reportError("Every-minute job", error, { extra: "Couldn't apply plan limits" });
  }

  // Trial-ending and "plan paused" reminder emails to stylists.
  let reminders = { sent: 0 };
  try {
    reminders = await runPlanReminders();
  } catch (error) {
    await reportError("Every-minute job", error, { extra: "Plan reminders failed" });
  }

  // Clients: after-visit emails (aftercare + feedback) and birthday perks.
  let clientEmails = { afterVisit: 0, birthdays: 0 };
  try {
    clientEmails = await runClientEmails();
  } catch (error) {
    await reportError("Every-minute job", error, { extra: "Client emails failed" });
  }

  // Rewards invites (0087 SQL): once per client, when they become a
  // Regular while their business has rewards on.
  let rewardsInvites = { sent: 0 };
  try {
    rewardsInvites = await runRewardsInvites();
  } catch (error) {
    await reportError("Every-minute job", error, { extra: "Rewards invites failed" });
  }

  // Review requests (0088 SQL): once per client, ever, the day after their
  // 2nd or 3rd visit, for pros who turned them on.
  let reviewRequests = { sent: 0 };
  try {
    reviewRequests = await runReviewRequests();
  } catch (error) {
    await reportError("Every-minute job", error, { extra: "Review requests failed" });
  }

  // The optional Monday client list (0088 SQL), Monday mornings in each
  // pro's own time zone, for pros who turned it on.
  let mondayLists = { sent: 0 };
  try {
    mondayLists = await runRetentionWeekly();
  } catch (error) {
    await reportError("Every-minute job", error, { extra: "Monday client lists failed" });
  }

  // Quarterly estimated tax reminders (0089 SQL), 7 days before each due
  // date in each pro's own time zone, for pros who turned them on.
  let taxReminders = { sent: 0 };
  try {
    taxReminders = await runTaxReminders();
  } catch (error) {
    await reportError("Every-minute job", error, { extra: "Tax reminders failed" });
  }

  // The owner's Monday summary.
  try {
    await runOwnerSummary();
  } catch (error) {
    await reportError("Every-minute job", error, { extra: "Owner summary failed" });
  }

  // Getting-started tips for new pros during their trial.
  let onboarding = { sent: 0 };
  try {
    onboarding = await runOnboardingEmails();
  } catch (error) {
    await reportError("Every-minute job", error, { extra: "Getting-started emails failed" });
  }

  // Standing appointments roll forward, then confirmation and 24-hour
  // reminder emails to clients.
  let bookingEmails = { held: 0, sent: 0 };
  try {
    bookingEmails = await runBookingEmails();
  } catch (error) {
    await reportError("Every-minute job", error, { extra: "Booking emails failed" });
  }

  // 8 PM: "How did today go?" to each business with visits to mark.
  let wrapups = { sent: 0 };
  try {
    wrapups = await runWrapups();
  } catch (error) {
    await reportError("Every-minute job", error, { extra: "Wrap-up emails failed" });
  }

  // Mondays from 8 AM: last week's summary to each business.
  let weekly = { sent: 0 };
  try {
    weekly = await runWeeklySummaries();
  } catch (error) {
    await reportError("Every-minute job", error, { extra: "Weekly summaries failed" });
  }

  // Packages (step 68 SQL): count sessions that have started.
  try {
    if (process.env.SUPABASE_SECRET_KEY) {
      const { error } = await createAdminClient().rpc("package_apply_due");
      if (error && !/package_apply_due/.test(error.message)) await reportError("Every-minute job", new Error(`Packages: ${error.message}`));
    }
  } catch (error) {
    await reportError("Every-minute job", error, { extra: "Packages failed" });
  }

  // Opening alerts for clients following a pro's profile (step 60 SQL).
  try {
    await runFollowerAlerts();
  } catch (error) {
    if (!/follower|profile_followers/.test(String(error?.message))) {
      await reportError("Every-minute job", error, { extra: "Opening alerts failed" });
    }
  }

  // The same confirmations and reminders as texts, for clients who asked
  // for them. Nothing happens until Twilio is set up (TEXTS_SETUP.md).
  // This runs after every email job above (plan reminders, client emails,
  // rewards invites, review requests, Monday lists, tax reminders, booking emails, wrap-ups, summaries, packages, opening alerts) and is
  // capped at 25 texts or 20 seconds, so a slow Twilio can't hold those up.
  // Only the waitlist check below comes after it; it sends its emails first,
  // then its own texts (with the same cap).
  let bookingTexts = { sent: 0 };
  try {
    bookingTexts = await runBookingTexts();
  } catch (error) {
    await reportError("Every-minute job", error, { extra: "Booking texts failed" });
  }

  if (!waitlistConfigured()) {
    return Response.json({ skipped: "Email isn't set up yet (see WAITLIST_SETUP.md)." });
  }

  try {
    const result = await runWaitlist(null, new URL(request.url).origin);
    return Response.json({
      ...result,
      planReminders: reminders.sent,
      onboardingEmails: onboarding.sent,
      afterVisitEmails: clientEmails.afterVisit,
      birthdayEmails: clientEmails.birthdays,
      rewardsInvites: rewardsInvites.sent,
      reviewRequests: reviewRequests.sent,
      mondayLists: mondayLists.sent,
      taxReminders: taxReminders.sent,
      standingHeld: bookingEmails.held,
      bookingEmails: bookingEmails.sent,
      bookingTexts: bookingTexts.sent,
      wrapups: wrapups.sent,
      weeklySummaries: weekly.sent,
    });
  } catch (error) {
    await reportError("Every-minute job", error, { extra: "Waitlist check failed" });
    return new Response("Waitlist check failed", { status: 500 });
  }
}
