"use client";

// Settings → Help: "Ask the helper". A simple chat with the support helper
// (./actions.js). The chat lives only in this tab; nothing is saved.
import { useEffect, useRef, useState, useTransition } from "react";
import { askHelper } from "./actions";

const STARTERS = ["How do I take deposits?", "How do I move my clients from another app?", "How many texts are included?"];

export default function HelpChat({ ready, email, human, hours }) {
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [error, setError] = useState(null);
  const [busy, startTransition] = useTransition();
  const endRef = useRef(null);

  useEffect(() => {
    if (messages.length) endRef.current?.scrollIntoView({ block: "nearest" });
  }, [messages, busy]);

  function send(question) {
    const q = String(question || "").trim();
    if (!q || busy) return;
    const history = messages;
    setError(null);
    setText("");
    setMessages([...history, { who: "me", text: q }]);
    startTransition(async () => {
      const result = await askHelper(history, q).catch(() => ({ error: `The helper couldn't answer just now. Please email ${email}.` }));
      if (result.error) setError(result.error);
      else setMessages((now) => [...now, { who: "helper", text: result.answer }]);
    });
  }

  return (
    <section className="card hc" id="helper" aria-labelledby="hc-title">
      <h2 id="hc-title">Ask the helper</h2>
      <p className="muted">
        An AI helper that knows how Clientele works. Ask it a how-to question and it answers straight away, any time. It
        can&apos;t see or change your account.
      </p>
      {ready ? (
        <>
          <div className="hc-log" aria-live="polite">
            {messages.length === 0 && (
              <div className="hc-starters">
                {STARTERS.map((s) => (
                  <button key={s} type="button" className="button secondary small" onClick={() => send(s)} disabled={busy}>
                    {s}
                  </button>
                ))}
              </div>
            )}
            {messages.map((m, i) => (
              <p key={i} className={`hc-msg ${m.who}`}>
                <span className="visually-hidden">{m.who === "me" ? "You: " : "Helper: "}</span>
                {m.text}
              </p>
            ))}
            {busy && <p className="hc-msg helper muted">Thinking…</p>}
            <span ref={endRef} />
          </div>
          {error && <p className="message error small-text">{error}</p>}
          <form
            className="hc-form"
            data-no-savebar
            onSubmit={(e) => {
              e.preventDefault();
              send(text);
            }}
          >
            <label className="visually-hidden" htmlFor="hc-text">
              Your question
            </label>
            <input
              id="hc-text"
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={1000}
              placeholder="Ask how to do something"
              autoComplete="off"
              enterKeyHint="send"
            />
            <button type="submit" className="button small" disabled={busy || !text.trim()}>
              Ask
            </button>
          </form>
          {messages.length > 0 && (
            <p>
              <button type="button" className="button secondary small" onClick={() => { setMessages([]); setError(null); }} disabled={busy}>
                New chat
              </button>
            </p>
          )}
        </>
      ) : (
        <p className="message info small-text">The helper isn&apos;t switched on yet.</p>
      )}
      <p className="muted small-text">
        Want a person? Email <a href={`mailto:${email}`}>{email}</a>. {human[0].toUpperCase() + human.slice(1)} answers,{" "}
        {hours}, every day. The helper can be wrong, so check anything important with us.
      </p>
    </section>
  );
}
