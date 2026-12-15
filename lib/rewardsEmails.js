// Rewards program emails (supabase/migrations/0087_rewards.sql). Server only.
//   - The invite: "You're a Regular! Want to join <business>'s rewards?",
//     once per client, ever, when they become a Regular while the business
//     has rewards on. Sent by the every-minute job (app/api/waitlist/run).
//   - "You're in": their rewards ID, right after they join on the client
//     home (app/client/actions.js).
// Both from the app's normal address (EMAIL_FROM), replies to the business.
import { createAdminClient } from "@/lib/supabase/admin";
import { emailButton, emailCard, emailCode, emailConfigured, emailLayout, emailNote, escapeHtml, sendEmails } from "@/lib/notify";
import { clientReplyEmails } from "@/lib/waitlist";
import { publicSiteUrl } from "@/lib/siteUrl";
import { reportError } from "@/lib/errorAlerts";
import { birthdayWords, inviteWords } from "@/lib/rewards";

const site = () => publicSiteUrl("https://www.clientelesuite.com");
const firstName = (name) => String(name || "").trim().split(/\s+/)[0];
const hello = (name) => (firstName(name) ? `Hi ${escapeHtml(firstName(name))},` : "Hi,");
const homeLink = (r) => (r.pro_code ? `${site()}/client?code=${r.pro_code}` : `${site()}/book/${r.slug}`);

// The invite. r: a row from rewards_invites_claim().
export function rewardsInviteEmail(r, replyTo) {
  const words = inviteWords(r.invite_text);
  const perks = [String(r.regular_perks || "").trim(), String(r.birthday_perk || "").trim() ? `On your birthday: ${String(r.birthday_perk).trim()}` : ""].filter(Boolean);
  const link = homeLink(r);
  return {
    to: r.client_email,
    replyTo,
    subject: `You're a Regular! Want to join ${r.business_name}'s rewards?`,
    html: emailLayout("You're a Regular", [
      `<p>${hello(r.client_name)}</p>`,
      `<p>You're now one of ${escapeHtml(r.business_name)}'s Regulars. Want to join their rewards?</p>`,
      emailCard(escapeHtml(words), { preLine: true }),
      perks.length ? `<p>${perks.map((p) => escapeHtml(p)).join("<br>")}</p>` : "",
      `<p>${emailButton(link, "Join rewards")}</p>`,
      r.pro_code
        ? emailNote(`Sign in with ${escapeHtml(r.business_name)}'s ID, <strong>${escapeHtml(r.pro_code)}</strong>, and your mobile number. Joining takes your name and birthday (month and day, never the year).`)
        : "",
      emailNote("Not for you? Just ignore this email. We only ask once."),
    ]),
    text: `${firstName(r.client_name) ? `Hi ${firstName(r.client_name)},` : "Hi,"}\n\nYou're now one of ${r.business_name}'s Regulars. Want to join their rewards?\n\n${words}\n\n${perks.length ? `${perks.join("\n")}\n\n` : ""}Join: ${link}${r.pro_code ? `\nID: ${r.pro_code}` : ""}\n\nNot for you? Just ignore this email. We only ask once.`,
  };
}

// The same invite as a short text, for when texts are on. Not sent yet:
// see the note in runRewardsInvites.
export function rewardsInviteText(r) {
  return `${r.business_name}: you're a Regular! Want to join their rewards? ${homeLink(r)}`;
}

// "You're in". r: a row from client_rewards_join().
export function rewardsWelcomeEmail(r, replyTo) {
  const link = homeLink(r);
  const perk = String(r.birthday_perk || "").trim();
  const day = birthdayWords(r.birthday);
  return {
    to: r.client_email,
    replyTo,
    subject: `You're in: ${r.business_name} rewards`,
    html: emailLayout("You're in", [
      `<p>${hello(r.client_name)}</p>`,
      `<p>Welcome to ${escapeHtml(r.business_name)}'s rewards. Here's your rewards ID:</p>`,
      emailCode(r.rewards_id),
      perk && day
        ? `<p>On your birthday (${escapeHtml(day)}) we'll email you your treat: <strong>${escapeHtml(perk)}</strong>.</p>`
        : day
          ? `<p>We've saved your birthday: ${escapeHtml(day)}.</p>`
          : "",
      `<p>${emailButton(link, "See your visits")}</p>`,
      emailNote("Your ID is also on your client home. You can leave the rewards there at any time."),
    ]),
    text: `${firstName(r.client_name) ? `Hi ${firstName(r.client_name)},` : "Hi,"}\n\nWelcome to ${r.business_name}'s rewards. Your rewards ID: ${r.rewards_id}\n\n${perk && day ? `On your birthday (${day}) we'll email you your treat: ${perk}\n\n` : ""}Your visits: ${link}\n\nYou can leave the rewards from your client home at any time.`,
  };
}

// The every-minute job: invites waiting to go. Each is taken in the same
// step it's read (rewards_invites_claim), so it's sent once even if two
// runs overlap. A failed email is put back for the next run (3 tries).
// Quietly does nothing before the 0087 SQL is run or while email is off.
export async function runRewardsInvites() {
  if (!emailConfigured() || !process.env.SUPABASE_SECRET_KEY) return { sent: 0 };
  const admin = createAdminClient();
  const { data: rows, error } = await admin.rpc("rewards_invites_claim", { p_limit: 25 });
  if (error) {
    if (!/rewards_invites_claim/.test(error.message)) await reportError("Rewards invites", new Error(error.message));
    return { sent: 0 };
  }
  if (!rows?.length) return { sent: 0 };
  const replyTo = await clientReplyEmails(admin, rows.map((r) => r.stylist_id));
  const results = await sendEmails(rows.map((r) => rewardsInviteEmail(r, replyTo[r.stylist_id])));
  let sent = 0;
  for (const [i, r] of rows.entries()) {
    if (results[i]?.ok) {
      await admin.rpc("rewards_invite_sent", { p_client_id: r.client_id, p_channel: "email" });
      sent += 1;
    } else {
      await admin.rpc("rewards_invite_release", { p_client_id: r.client_id });
    }
    // Texts: once Twilio is live and a client has agreed to marketing
    // texts from this business, the same invite can go by text here:
    //   await sendClientText({ phone: r.client_phone, body: rewardsInviteText(r), consentAt, kind: "rewards" })
    // (lib/textsServer.js), then rewards_invite_sent(client, "text") when
    // no email went. Today's "Text me" consent only covers booking texts,
    // so nothing is texted yet.
  }
  return { sent };
}
