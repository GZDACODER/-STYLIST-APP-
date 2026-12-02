"use client";

// The Control Room's Texting card: is Twilio set up, and a button that
// sends one test text to a number you type. Shows no keys.
import { useActionState } from "react";
import SubmitButton from "@/components/SubmitButton";
import FormMessage from "@/components/FormMessage";
import { sendTestText } from "./actions";

export default function TextingCard({ configured, from, switchedOff, codesOn }) {
  const [state, action] = useActionState(sendTestText, null);
  const status = configured ? "ok" : "warn";
  return (
    <section className="card cr-demo cr-texting" aria-labelledby="cr-texting-title">
      <h2 id="cr-texting-title">Texting</h2>
      <p className="cr-report-head">
        <span className={`cr-dot ${status}`} aria-hidden="true" />
        <strong>{configured ? "Twilio is set up" : switchedOff ? "Switched off" : "Not set up yet"}</strong>
        <span className="muted small-text">
          {configured
            ? `Sending from ${from}`
            : switchedOff
              ? "TEXT_MESSAGES is off in Vercel"
              : "Clients get emails only until you add Twilio"}
        </span>
      </p>
      <p>
        {configured
          ? "Clients who tick “Text me” on a booking page get their confirmation, a 24-hour reminder, schedule changes and waitlist offers by text, as well as email."
          : "When you add TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_FROM in Vercel and redeploy, clients who tick “Text me” start getting texts. Until then, nothing is texted. TEXTS_SETUP.md has the steps."}
      </p>
      <p className="muted small-text">Sign-in codes by text: {codesOn ? "on" : "off"} (TEXT_CODES, set up in Supabase).</p>
      <form action={action} className="cr-demo-link cr-text-test">
        <label className="cr-text-test-label">
          Your mobile number
          <input name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="(312) 555-0199" maxLength={30} required />
        </label>
        <SubmitButton className="button small" pendingText="Sending..." disabled={!configured}>
          Send me a test text
        </SubmitButton>
      </form>
      <FormMessage state={state} />
      <p className="muted small-text">Up to 3 test texts an hour. Each costs about a cent on Twilio.</p>
    </section>
  );
}
