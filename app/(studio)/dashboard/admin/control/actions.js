"use server";

// The Control Room's "Send me a test text" (Texting card). Owner only, a
// few an hour, to one number the owner types. It never texts a client.
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAdmin } from "@/lib/admin";
import { sendText } from "@/lib/notify";
import { OPT_OUT_LINE, maskPhone, testText, textablePhone, twilioConfigured } from "@/lib/texts";

const PER_HOUR = 3;
// Used when the rate_ok SQL isn't there: per server, which is close enough.
const recent = new Map();

async function underLimit(userId) {
  try {
    const { data, error } = await createAdminClient().rpc("rate_ok", {
      p_bucket: `text-test:${userId}`,
      p_max: PER_HOUR,
      p_window: "1 hour",
    });
    if (!error) return data !== false;
  } catch {}
  const now = Date.now();
  const times = (recent.get(userId) || []).filter((t) => now - t < 60 * 60 * 1000);
  if (times.length >= PER_HOUR) return false;
  recent.set(userId, [...times, now]);
  return true;
}

// What Twilio's error numbers mean, in plain words.
const TWILIO_HELP = {
  20003: "Twilio didn't accept the Account SID or Auth Token. Check both in Vercel, then redeploy.",
  21211: "Twilio says that isn't a valid phone number.",
  21408: "Texting that country is switched off in Twilio (Messaging → Settings → Geo permissions).",
  21606: "TWILIO_FROM isn't a number on your Twilio account that can send texts.",
  21608: "Your Twilio account is still a free trial, which only texts verified numbers. Upgrade it (TEXTS_SETUP.md, step 2).",
  21610: "That number replied STOP to your Twilio number. Text START to it from that phone, then try again.",
  21612: "Twilio can't send to that number from your Twilio number.",
  21614: "That number isn't a mobile number, so it can't get texts.",
  30032: "Your toll-free number isn't verified yet. Texts start working once Twilio approves it.",
};

export async function sendTestText(prev, formData) {
  const {
    data: { user },
  } = await (await createClient()).auth.getUser();
  if (!user || !isAdmin(user)) return { error: "Not allowed." };
  if (!twilioConfigured()) {
    return { error: "Twilio isn't set up yet. Add the three Twilio settings in Vercel and redeploy (TEXTS_SETUP.md)." };
  }
  const to = textablePhone(formData.get("phone"));
  if (!to) return { error: "Type a US or Canadian mobile number, like (312) 555-0199." };
  if (!(await underLimit(user.id))) return { error: `That's ${PER_HOUR} test texts this hour. Try again later.` };
  try {
    await sendText(to, `${testText()} ${OPT_OUT_LINE}`);
    return { success: `Sent to ${maskPhone(to)}. It should arrive within a minute.` };
  } catch (error) {
    const help = TWILIO_HELP[error?.twilioCode];
    return { error: help ? `${help} (Twilio error ${error.twilioCode})` : `Twilio didn't send it: ${error?.message || "unknown problem"}` };
  }
}
