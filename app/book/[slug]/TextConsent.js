"use client";

// The "Text me..." box on every booking-page form that takes a mobile
// number. Never ticked for the client: they tick it themselves. The words
// are the ones the phone carriers check (lib/texts.js CONSENT_LEAD), and the
// same words are saved with the client's choice.
import Link from "next/link";
import { CONSENT_FOOTER, CONSENT_LEAD } from "@/lib/texts";

export default function TextConsent({ kind = "booking", checked, onChange, businessName }) {
  const id = `text-consent-${kind}`;
  return (
    <div className="bk-text-consent">
      <label className="check-row" htmlFor={id}>
        <input
          id={id}
          type="checkbox"
          name="text_consent"
          checked={Boolean(checked)}
          onChange={(e) => onChange(e.target.checked)}
          aria-describedby={`${id}-note`}
        />
        <span>
          {CONSENT_LEAD[kind]}
          <span className="bk-text-consent-fine">{CONSENT_FOOTER}</span>
        </span>
      </label>
      <p className="muted small-text bk-text-consent-note" id={`${id}-note`}>
        Optional. Texts come from Clientele on behalf of {businessName || "this business"}. We don&apos;t share or sell
        your number. <Link href="/privacy#texts">Privacy</Link> · <Link href="/terms#texts">Terms</Link>
      </p>
    </div>
  );
}
