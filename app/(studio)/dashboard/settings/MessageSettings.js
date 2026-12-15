"use client";

// Settings → Messages (0088 SQL): the Monday client list, review requests,
// and the wording of each message template.
import { useActionState, useState, useTransition } from "react";
import SubmitButton from "@/components/SubmitButton";
import FormMessage from "@/components/FormMessage";
import { PLACEHOLDERS } from "@/lib/messageTemplates";
import { resetTemplate, saveMondayList, saveReviewAsk, saveTemplate } from "./messageSettingsActions";

export function MondayListForm({ on }) {
  const [state, action] = useActionState(saveMondayList, null);
  return (
    <form action={action} className="stack">
      <label className="check-row">
        <input type="checkbox" name="retention_weekly_on" defaultChecked={on} />
        <span>
          <strong>Monday client list</strong>
          <br />
          <span className="muted small-text">
            One email on Monday mornings (your time) with who&apos;s due, who&apos;s gone quiet, new Regulars and this month&apos;s
            birthdays. Off unless you turn it on. Weeks with nobody on the list are skipped.
          </span>
        </span>
      </label>
      <SubmitButton className="button small" pendingText="Saving...">
        Save
      </SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}

export function ReviewAskForm({ on, after, sent }) {
  const [state, action] = useActionState(saveReviewAsk, null);
  return (
    <form action={action} className="stack">
      <label className="check-row">
        <input type="checkbox" name="review_ask_on" defaultChecked={on} />
        <span>
          <strong>Ask for a review</strong>
          <br />
          <span className="muted small-text">
            One email per client, ever, the day after the visit you pick below. It uses your Review request wording and
            links to the page where they rate their visit. Clients who already wrote you a review, or gave a visit 3 stars or
            less, aren&apos;t asked. Only visits from when you turn this on count. Clients who already have this many
            visits are asked after their next one.
          </span>
        </span>
      </label>
      <label>
        Ask after their
        <select name="review_ask_after" defaultValue={String(after === 2 ? 2 : 3)}>
          <option value="2">2nd visit</option>
          <option value="3">3rd visit</option>
        </select>
      </label>
      {sent > 0 && <p className="small-text">{sent === 1 ? "1 client has" : `${sent} clients have`} been asked so far.</p>}
      <SubmitButton className="button small" pendingText="Saving...">
        Save
      </SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}

function TemplateForm({ t }) {
  const [state, action] = useActionState(saveTemplate, null);
  const [subject, setSubject] = useState(t.subject);
  const [body, setBody] = useState(t.body);
  const [resetState, setResetState] = useState(null);
  const [resetting, start] = useTransition();
  const changedFromDefault = subject !== t.defaultSubject || body !== t.defaultBody;
  return (
    <form action={action}>
      <input type="hidden" name="template_key" value={t.key} />
      <label>
        Subject
        <input type="text" name="subject" maxLength={120} value={subject} onChange={(e) => setSubject(e.target.value)} />
      </label>
      <label>
        Message
        <textarea name="body" rows={9} maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} />
      </label>
      <div className="rt-actions">
        <SubmitButton className="button small" pendingText="Saving...">
          Save
        </SubmitButton>
        {(t.edited || changedFromDefault) && (
          <button
            type="button"
            className="button small secondary"
            disabled={resetting}
            onClick={() =>
              start(async () => {
                const res = await resetTemplate(t.key);
                setResetState(res);
                if (!res?.error) {
                  setSubject(t.defaultSubject);
                  setBody(t.defaultBody);
                }
              })
            }
          >
            {resetting ? "Resetting..." : "Reset to original"}
          </button>
        )}
      </div>
      <FormMessage state={resetState || state} />
    </form>
  );
}

export function TemplateList({ templates, ready }) {
  return (
    <>
      <p className="muted small-text">
        Send these from a client&apos;s card in one tap, by email. Words in curly brackets are filled in for each client:
      </p>
      <ul className="rt-placeholders">
        {PLACEHOLDERS.map(([k, label]) => (
          <li key={k}>
            <code>{`{${k}}`}</code> {label.toLowerCase()}
          </li>
        ))}
      </ul>
      {!ready && <p className="message error">Run supabase/migrations/0088_retention.sql in Supabase to save your own wording.</p>}
      <ul className="rt-templates" data-guide="templates">
        {templates.map((t) => (
          <li key={t.key}>
            <details>
              <summary>
                <strong>{t.label}</strong>
                <span className="muted small-text">
                  {t.note}
                  {t.edited ? ", your wording" : ""}
                </span>
              </summary>
              <TemplateForm t={t} />
            </details>
          </li>
        ))}
      </ul>
    </>
  );
}
