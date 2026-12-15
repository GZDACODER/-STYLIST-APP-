"use client";

// Retention on the Clients page (roadmap phase 2, 0088 SQL):
//  * UsualGap: "Due on ..." / "Due now" / "Overdue by X days" on a card, the
//    usual gap and where it came from, and changing it by hand.
//  * MessagePanel: pick a template, see it filled in, tweak it, send it by
//    email in one tap. Shows what was sent and when.
//  * DueList: Clients → "Due for a visit", most overdue first, with
//    one-tap "Send you're due".
// The words are filled in here for the preview; the server fills them again
// (and adds the review link) when it sends. See lib/messageTemplates.js.
import { useState, useTransition } from "react";
import { saveUsualGap, sendClientMessage } from "./messageActions";
import { dayDate, gapSourceWords, gapWords, shortDate } from "@/lib/retention";
import { fillTemplate, firstNameOf, missingWords, templateByKey, visitWhen } from "@/lib/messageTemplates";

// "today" or "Dec 3".
const sentDay = (iso, today) => {
  if (!iso) return "";
  const d = new Date(iso);
  const local = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return local === today ? "today" : `on ${shortDate(local, today)}`;
};
const labelOf = (key) => templateByKey(key)?.label || "A message";

// The placeholder values for one client, from what the page already knows.
export function valuesFor(client, messaging, today) {
  const r = client.retention || {};
  return {
    first_name: firstNameOf(client.name),
    business: messaging?.business,
    last_service: r.lastService,
    last_visit: r.lastVisit ? shortDate(r.lastVisit, today) : "",
    due_date: r.due?.dueDate ? dayDate(r.due.dueDate) : "",
    next_visit: r.next ? visitWhen(r.next.date, r.next.time) : "",
    booking_link: messaging?.bookingLink,
  };
}

// The usual gap and when they're next due.
export function UsualGap({ client, example = false }) {
  const r = client.retention;
  const [editing, setEditing] = useState(false);
  const [weeks, setWeeks] = useState(() => String(Math.max(1, Math.round((r?.gap?.days || 42) / 7))));
  const [message, setMessage] = useState(null);
  const [pending, start] = useTransition();
  if (!r) return null;

  const save = (value) =>
    start(async () => {
      setMessage(null);
      const res = await saveUsualGap(client.id, value);
      if (res?.error) setMessage({ error: res.error });
      else {
        setMessage({ success: res.success });
        setEditing(false);
      }
    });

  const due = r.due;
  return (
    <div className="rt-gap" data-guide="usual-gap">
      {due && (
        <p className={`rt-due rt-${due.state}`}>
          <span className="rt-due-dot" aria-hidden="true" />
          {due.text}
        </p>
      )}
      {!due && <p className="rt-due rt-none">No visits yet, so not due.</p>}
      <p className="muted small-text">
        Usually every {gapWords(r.gap.days)} ({gapSourceWords(r.gap, r.visits)}).{" "}
        {!example && !editing && (
          <button type="button" className="link-button" onClick={() => setEditing(true)}>
            Change
          </button>
        )}
      </p>
      {editing && (
        <form
          className="rt-gap-form"
          onSubmit={(e) => {
            e.preventDefault();
            save(weeks);
          }}
        >
          <label>
            Every
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={104}
              value={weeks}
              onChange={(e) => setWeeks(e.target.value)}
              aria-label="Usual gap in weeks"
            />
            weeks
          </label>
          <button type="submit" className="button small" disabled={pending}>
            {pending ? "Saving..." : "Save"}
          </button>
          {r.gap.source === "set" && (
            <button type="button" className="button small secondary" disabled={pending} onClick={() => save(null)}>
              Use automatic
            </button>
          )}
          <button type="button" className="link-button" onClick={() => setEditing(false)}>
            Cancel
          </button>
        </form>
      )}
      {message?.error && <p className="message error">{message.error}</p>}
      {message?.success && <p className="small-text muted">{message.success}</p>}
    </div>
  );
}

// What was sent to this client, newest first.
export function SentLog({ log = [], today, max = 3 }) {
  if (!log.length) return null;
  return (
    <ul className="rt-log">
      {log.slice(0, max).map((m) => (
        <li key={`${m.key}-${m.sent_at}`}>
          {m.sent_by === "auto" ? "Sent automatically: " : "Sent "}&lsquo;{labelOf(m.key)}&rsquo; {sentDay(m.sent_at, today)}
        </li>
      ))}
    </ul>
  );
}

// Sending, with the "Send again?" step when the same message went in the
// last 24 hours. Returns [state, send(confirmed), reset].
function useSend(client, onSent) {
  const [state, setState] = useState(null);
  const [pending, start] = useTransition();
  const send = (args, confirmed = false) =>
    start(async () => {
      const res = await sendClientMessage({ clientId: client.id, ...args, confirmed });
      if (res?.confirm) setState({ confirm: true, sentAt: res.sentAt, args });
      else if (res?.error) setState({ error: res.error });
      else {
        setState({ success: res.success });
        onSent?.({ key: args.key, sent_at: res.sentAt || new Date().toISOString(), sent_by: "pro" });
      }
    });
  return [state, send, pending, () => setState(null)];
}

function ConfirmAgain({ state, client, today, onYes, onNo, pending }) {
  return (
    <div className="rt-confirm" role="alert">
      <p className="small-text">
        You sent &lsquo;{labelOf(state.args.key)}&rsquo; to {firstNameOf(client.name) || "them"} {sentDay(state.sentAt, today)}. Send it again?
      </p>
      <div className="row">
        <button type="button" className="button small" disabled={pending} onClick={onYes}>
          {pending ? "Sending..." : "Send again"}
        </button>
        <button type="button" className="button small secondary" onClick={onNo}>
          Don&apos;t send
        </button>
      </div>
    </div>
  );
}

// Pick a template, see it filled in, tweak it, send it.
export function MessagePanel({ client, messaging, today }) {
  const templates = messaging?.templates || [];
  const pickFirst = client.retention?.due && (client.retention.due.state === "due" || client.retention.due.state === "overdue") ? "due" : "thank_you";
  const [key, setKey] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [log, setLog] = useState(client.messages || []);
  const [state, send, pending, reset] = useSend(client, (m) => setLog((l) => [m, ...l]));

  if (!messaging) return null;
  const values = valuesFor(client, messaging, today);
  const choose = (k) => {
    reset();
    setKey(k);
    const t = templates.find((x) => x.key === k);
    if (!t) return;
    setSubject(fillTemplate(t.subject, values, { keep: ["review_link"] }).text);
    setBody(fillTemplate(t.body, values, { keep: ["review_link"] }).text);
  };
  const missing = key ? fillTemplate(`${subject}\n${body}`, values, { keep: ["review_link"] }).missing : [];
  const hasEmail = String(client.email || "").includes("@");

  return (
    <section className="rt-messages" data-guide="client-messages">
      <h3 className="list-title">Send a message</h3>
      <SentLog log={log} today={today} />
      {!messaging.ready ? (
        <p className="muted small-text">Messages are almost ready: run the 0088 SQL in Supabase to turn them on.</p>
      ) : !hasEmail ? (
        <p className="muted small-text">Add their email to send them a message.</p>
      ) : (
        <>
          <label className="rt-pick">
            <span className="sr-only">Message</span>
            <select value={key} onChange={(e) => choose(e.target.value)} aria-label={`Message for ${client.name}`}>
              <option value="">Choose a message{pickFirst === "due" ? " (they're due)" : ""}</option>
              {templates.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
          {key && (
            <form
              className="rt-compose"
              onSubmit={(e) => {
                e.preventDefault();
                send({ key, subject, body });
              }}
            >
              <label>
                Subject
                <input type="text" value={subject} maxLength={120} onChange={(e) => setSubject(e.target.value)} />
              </label>
              <label>
                Message
                <textarea rows={9} value={body} maxLength={2000} onChange={(e) => setBody(e.target.value)} />
              </label>
              {body.includes("{review_link}") && (
                <p className="muted small-text">The review link for their last visit is added when it sends.</p>
              )}
              {missing.length > 0 && (
                <p className="message error">
                  {missingWords(missing[0], firstNameOf(client.name))}. Edit the message or pick another.
                </p>
              )}
              {state?.confirm ? (
                <ConfirmAgain
                  state={state}
                  client={client}
                  today={today}
                  pending={pending}
                  onYes={() => send(state.args, true)}
                  onNo={reset}
                />
              ) : (
                <button type="submit" className="button small" disabled={pending || missing.length > 0}>
                  {pending ? "Sending..." : "Send by email"}
                </button>
              )}
              <p className="muted small-text">
                From the app&apos;s address to {client.email}. Replies come to you. Texts come later.
              </p>
              {state?.error && <p className="message error">{state.error}</p>}
              {state?.success && <p className="message success">{state.success}</p>}
            </form>
          )}
        </>
      )}
    </section>
  );
}

// One "Send you're due" button for a row in the Due list.
function SendDue({ client, messaging, today }) {
  const [log, setLog] = useState(client.messages || []);
  const [state, send, pending, reset] = useSend(client, (m) => setLog((l) => [m, ...l]));
  const t = (messaging?.templates || []).find((x) => x.key === "due");
  const lastDue = log.find((m) => m.key === "due");
  if (!messaging?.ready || !t) return null;
  if (!String(client.email || "").includes("@")) return <span className="muted small-text">No email</span>;
  const values = valuesFor(client, messaging, today);
  const subject = fillTemplate(t.subject, values, { keep: ["review_link"] });
  const body = fillTemplate(t.body, values, { keep: ["review_link"] });
  if (subject.missing.length || body.missing.length) return <span className="muted small-text">Open the card to send</span>;
  const args = { key: "due", subject: subject.text, body: body.text };

  if (state?.confirm) {
    return <ConfirmAgain state={state} client={client} today={today} pending={pending} onYes={() => send(args, true)} onNo={reset} />;
  }
  if (state?.success) return <span className="rt-sent small-text">Sent {sentDay(lastDue?.sent_at, today)}</span>;
  return (
    <span className="rt-send">
      <button type="button" className="button small secondary" disabled={pending} onClick={() => send(args)}>
        {pending ? "Sending..." : "Send you're due"}
      </button>
      {lastDue && <span className="muted small-text">Sent {sentDay(lastDue.sent_at, today)}</span>}
      {state?.error && <span className="message error small-text">{state.error}</span>}
    </span>
  );
}

// Clients → "Due for a visit": most overdue first.
export function DueList({ clients, messaging, today, onOpen }) {
  return (
    <div className="rt-due-view" data-guide="due-list">
      <p className="muted small-text">
        Clients past their usual gap with nothing booked, most overdue first. &lsquo;Send you&apos;re due&rsquo; emails them your
        &lsquo;You&apos;re due&rsquo; message (change it in Settings, Messages).
      </p>
      <ul className="rt-due-list">
        {clients.map((c) => (
          <li key={c.id} className={c.example ? "is-example" : undefined}>
            <div className="rt-due-main">
              <button type="button" className="link-button rt-due-name" onClick={() => onOpen(c.id)}>
                {c.name}
              </button>
              <span className={`rt-due rt-${c.retention.due.state}`}>
                <span className="rt-due-dot" aria-hidden="true" />
                {c.retention.due.text}
              </span>
              <span className="muted small-text rt-due-last">
                Last: {c.retention.lastService ? `${c.retention.lastService}, ` : ""}
                {shortDate(c.retention.lastVisit, today)}. Usually every {gapWords(c.retention.gap.days)}.
              </span>
            </div>
            {c.example ? (
              <span className="muted small-text">Example</span>
            ) : (
              <SendDue client={c} messaging={messaging} today={today} />
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
