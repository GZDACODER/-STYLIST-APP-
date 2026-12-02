"use client";

// "The day runs itself", set as a ledger: a Saturday, fully booked. Tap an
// appointment and it plays out on that row: it cancels, the waitlist offers
// the time to a regular first, the regular takes it and pays the deposit,
// and the reminder goes out. The three steps beside the book mark
// themselves off with a brass hairline as each one happens. The 3:30 plays
// once by itself the first time the book is on screen. Nothing is sent or
// saved.
//
// Each row remembers who holds it now. A filled row can be cancelled again:
// the story names whoever holds it, and the next regular on the waitlist
// (one not already holding another row) takes it. Tapping another row while
// one is still playing finishes that one at once; every other row keeps
// its state.
//
// Without JavaScript the book and the three steps are all there, still.
// With reduced motion nothing plays by itself, and a tap goes straight to
// the filled row.
import { useEffect, useRef, useState } from "react";
import { reducedMotion } from "./motion";

// More regulars than rows, so someone free is always next in line.
const WAITLIST = ["Leah K.", "Imani R.", "Noor A.", "Carmen V.", "Ari S.", "Sade O.", "Mira P."];
const AUTO_ROW = 3; // the 3:30
const PHASES = ["cancel", "offer", "paid", "remind", "full"];
const HOLD = { cancel: 1300, offer: 1500, paid: 1400, remind: 1400 };

const STEPS = [
  ["offer", "Regulars offered first", "The time goes to your waitlist, regulars before anyone else."],
  ["paid", "Deposit paid", "Whoever takes it pays the deposit as they book."],
  ["remind", "Reminder sent", "Sent for you before the appointment."],
];
const rank = (phase) => (phase ? PHASES.indexOf(phase) : -1);

const story = (phase, row, to, from) => {
  switch (phase) {
    case "cancel":
      return `${from} cancels the ${row.time}.`;
    case "offer":
      return "Your waitlist offers it to a regular first.";
    case "paid":
      return `${to} takes it. Deposit paid, $${row.deposit}.`;
    case "remind":
      return `The reminder goes out to ${to.replace(/\.$/, "")}.`;
    case "full":
      return "The book is full again.";
    default:
      return "Saturday. Five booked, no gaps.";
  }
};

export default function DayLedger({ day }) {
  const [ready, setReady] = useState(false);
  const [run, setRun] = useState(null); // { index, phase, to, from }
  // Who holds each row now: the original client, or a regular from the waitlist.
  const [holders, setHolders] = useState(() => day.map((row) => ({ client: row.client, regular: Boolean(row.regular), waitlist: false })));
  const holdersRef = useRef(holders);
  holdersRef.current = holders;
  const timers = useRef([]);
  const turn = useRef(0);
  const book = useRef(null);

  const clear = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };

  const play = (index) => {
    clear();
    const now = holdersRef.current;
    const from = now[index].client;
    // The next regular on the waitlist who isn't already holding another row.
    const taken = new Set(now.filter((h, i) => i !== index && h.waitlist).map((h) => h.client));
    let to = WAITLIST[turn.current++ % WAITLIST.length];
    for (let n = 0; n < WAITLIST.length && (taken.has(to) || to === from); n++) to = WAITLIST[turn.current++ % WAITLIST.length];
    // The row is theirs from now on (a row still playing is finished at once).
    const next = now.map((h, i) => (i === index ? { client: to, regular: true, waitlist: true } : h));
    holdersRef.current = next;
    setHolders(next);
    if (reducedMotion()) return setRun({ index, phase: "full", to, from });
    let at = 0;
    PHASES.forEach((phase) => {
      timers.current.push(setTimeout(() => setRun({ index, phase, to, from }), at));
      at += HOLD[phase] || 0;
    });
  };
  const playRef = useRef(play);
  playRef.current = play;

  useEffect(() => {
    setReady(true);
    const el = book.current;
    if (!el || reducedMotion() || typeof IntersectionObserver === "undefined") return clear;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          timers.current.push(setTimeout(() => playRef.current(AUTO_ROW), 500));
        }
      },
      { threshold: 0.6 }
    );
    io.observe(el);
    return () => {
      io.disconnect();
      clear();
    };
  }, []);

  const reached = rank(run?.phase);
  const active = run ? day[run.index] : null;

  return (
    <div className="st-ledger" ref={book}>
      <div className="st-ledger-head">
        <h3 className="st-h3">Saturday</h3>
        <p className="st-ledger-count">{run && run.phase !== "full" && reached < rank("paid") ? "Four booked, one open" : "Five booked"}</p>
      </div>
      <ol className="st-book">
        {day.map((row, i) => {
          const on = run?.index === i ? run.phase : null;
          const holder = holders[i];
          // While the cancellation plays, the row still shows who cancelled.
          const before = on && rank(on) < rank("paid");
          const who = before ? run.from : holder.client;
          const note =
            on === "cancel"
              ? "Cancelled"
              : on === "offer"
                ? "Offered to your regulars"
                : on === "paid"
                  ? `From the waitlist · Deposit paid, $${row.deposit}`
                  : holder.waitlist
                    ? "From the waitlist · Reminder sent"
                    : row.note;
          const regular = holder.regular;
          const body = (
            <>
              <span className="st-book-time">{row.time}</span>
              <span className="st-book-who">
                <span className="st-book-name">
                  {on === "offer" ? "Open" : who}
                  {regular && on !== "offer" && on !== "cancel" && <span className="st-regular">Regular</span>}
                </span>
                <span className="st-book-service">{row.service}</span>
              </span>
              <span className="st-book-note">{note}</span>
            </>
          );
          return (
            <li key={row.time} className="st-book-row" data-phase={on || undefined}>
              {ready ? (
                <button
                  type="button"
                  className="st-book-btn"
                  onClick={() => play(i)}
                  aria-label={`${row.time}, ${on === "offer" ? "open" : who}, ${row.service}. Cancel it and see the waitlist fill it.`}
                >
                  {body}
                </button>
              ) : (
                <div className="st-book-btn">{body}</div>
              )}
              <span className="st-book-fill" aria-hidden="true" />
            </li>
          );
        })}
      </ol>
      <p className="st-story" aria-live="polite">
        {story(run?.phase, active, run?.to, run?.from)}
      </p>
      <ol className="st-steps" aria-label="What happens when someone cancels">
        {STEPS.map(([phase, name, line]) => (
          <li key={phase} data-done={run && reached >= rank(phase) ? "" : undefined}>
            <span className="st-step-rule" aria-hidden="true" />
            <strong>{name}</strong>
            <span>{line}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
