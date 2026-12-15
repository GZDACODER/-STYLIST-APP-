"use client";

// A one-time note on Clients: the optional Monday client list email exists
// and is off until the pro turns it on. "Got it" hides it for good (on
// every device); turning the email on hides it too.
import { useState, useTransition } from "react";
import Link from "next/link";
import { dismissMondayNote } from "./messageActions";

export default function MondayNote() {
  const [hidden, setHidden] = useState(false);
  const [, start] = useTransition();
  if (hidden) return null;
  return (
    <aside className="rt-note" aria-label="Monday client list">
      <p>
        <strong>New: an optional Monday client list.</strong> One email on Monday mornings with who&apos;s due, who&apos;s gone
        quiet and this month&apos;s birthdays. It&apos;s off until you turn it on in Settings.
      </p>
      <div className="row">
        <Link href="/dashboard/settings/messages#monday" className="button small secondary">
          Turn it on in Settings
        </Link>
        <button
          type="button"
          className="link-button"
          onClick={() => {
            setHidden(true);
            start(() => dismissMondayNote());
          }}
        >
          Got it
        </button>
      </div>
    </aside>
  );
}
