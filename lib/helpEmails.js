// The two help-mode emails to a pro (Admin > Help requests): when Clientele
// support opens their account, and the summary when support is done. Sent by
// app/(studio)/dashboard/admin/help/[id]/enter and .../help/exit. Server only.
import { emailLayout, emailList, escapeHtml } from "@/lib/notify";

export function helpOpenedEmail(to) {
  return {
    to,
    subject: "Clientele support is helping on your account",
    html: emailLayout("Clientele support is on your account", [
      "<p>You turned on help mode, and Clientele support has opened your dashboard to help.</p>",
      "<p>Every change we make is listed in Settings, under Support, and we'll email you a summary when we're done. You can end it any time from the banner at the top of your dashboard.</p>",
    ]),
    text: "Clientele support has opened your dashboard (help mode). Every change is listed in Settings, under Support, and you can end it any time from the banner at the top of your dashboard.",
  };
}

// lines: what changed (lib/helpMode helpSummary).
export function helpDoneEmail(to, lines) {
  return {
    to,
    subject: "Clientele support is done: here's what changed",
    html: emailLayout("Here's what we did on your account", [
      "<p>Clientele support has finished helping and signed out of your account. Here's everything that changed:</p>",
      emailList(lines.map((l) => escapeHtml(l))),
      "<p>The same list is in Settings, under Support. Reply to this email if anything looks wrong.</p>",
    ]),
    text: `Clientele support has finished helping. What changed:\n${lines.map((l) => `- ${l}`).join("\n")}\n\nThe same list is in Settings, under Support.`,
  };
}
