"use client";

// Settings → Regulars: the rewards program (0087 SQL). Off until the pro
// turns it on. Clients who become Regulars after that get one email
// inviting them to join; joining gives them a rewards ID (R-1001, R-1002
// and so on). The perk and birthday treat come from Perks above.
import { useActionState, useState } from "react";
import { saveRewards } from "../clientFeatureActions";
import SubmitButton from "@/components/SubmitButton";
import FormMessage from "@/components/FormMessage";
import { REWARDS_INVITE_DEFAULT, REWARDS_INVITE_MAX } from "@/lib/rewards";

export default function RewardsForm({ on, inviteText, members, businessName }) {
  const [state, action] = useActionState(saveRewards, null);
  const [text, setText] = useState(inviteText || REWARDS_INVITE_DEFAULT);
  return (
    <form action={action} className="stack">
      <label className="check-row">
        <input type="checkbox" name="rewards_on" defaultChecked={on} />
        <span>
          <strong>Rewards program</strong>
          <br />
          <span className="muted small-text">
            When a client becomes a Regular, they get one email inviting them to join. Joining asks for their full name and
            birthday (month and day only), and gives them a rewards ID. Clients who are already Regulars aren&apos;t emailed.
          </span>
        </span>
      </label>
      <label>
        Invite wording
        <textarea
          name="rewards_invite_text"
          rows={4}
          maxLength={REWARDS_INVITE_MAX}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <p className="muted small-text">
        Shown under &quot;You&apos;re a Regular! Want to join {businessName ? `${businessName}'s` : "your"} rewards?&quot; in the email and on
        their client home. {REWARDS_INVITE_MAX - text.length} characters left. Your Regular perk and birthday treat above are
        added for you.
      </p>
      {members > 0 && (
        <p className="small-text">
          {members === 1 ? "1 member" : `${members} members`}.{" "}
          <a href="/dashboard/clients?filter=rewards">See them on Clients</a>
        </p>
      )}
      <SubmitButton className="button small" pendingText="Saving...">
        Save rewards
      </SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}
