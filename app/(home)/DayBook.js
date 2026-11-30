"use client";

// The hero's book of the day, and the page's one loud moment. Every
// appointment is a button: tap one to cancel it and watch what Clientele
// does next. A regular on the waitlist is offered the time first, takes it,
// the deposit is paid and the reminder goes out. It plays once by itself
// when the page settles (unless the visitor got there first) and never
// loops. Nothing is sent or saved.
//
// The server renders a full, finished day, so the book is complete without
// JavaScript (the rows are plain until the browser can play them). With
// reduced motion a tap goes straight to the filled slot. A row's name for a
// screen reader is what the row shows; changes are said once, politely.
import { useEffect, useRef, useState } from "react";
import { reducedMotion } from "./motion";

// Regulars waiting for a time, in the order they're offered one.
const WAITLIST = ["Leah K.", "Imani R.", "Noor A.", "Carmen V.", "Tess W.", "Bea O."];
const FILLED_NOTE = "Filled from the waitlist";

// How long each beat holds before the next (ms). Slow on purpose.
const HOLD = { cancel: 1700, offer: 1900, paid: 1800, remind: 1900 };
const ORDER = ["cancel", "offer", "paid", "remind"];
const AUTOPLAY_ROW = 3;
const AUTOPLAY_AFTER_MS = 2200;

const STEPS = [
  ["offer", "Regulars offered first"],
  ["paid", "Deposit paid"],
  ["remind", "Reminder sent"],
];

export default function DayBook({ day, label }) {
  const [rows, setRows] = useState(day);
  // The slot that's playing: { index, phase, from, fromNote, to }.
  const [active, setActive] = useState(null);
  const [filled, setFilled] = useState(-1);
  const [ready, setReady] = useState(false);
  const [announce, setAnnounce] = useState("");
  const figure = useRef(null);
  const timers = useRef([]);
  const next = useRef(0);
  const touched = useRef(false);
  const busy = useRef(false);
  const rowsRef = useRef(rows);
  rowsRef.current = rows;

  const later = (fn, ms) => timers.current.push(setTimeout(fn, ms));
  const clearTimers = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };

  // The next regular on the waitlist who isn't already in the book.
  const nextRegular = () => {
    const booked = new Set(rowsRef.current.map((r) => r.client));
    for (let n = 0; n < WAITLIST.length; n++) {
      const name = WAITLIST[(next.current + n) % WAITLIST.length];
      if (!booked.has(name)) {
        next.current = (next.current + n + 1) % WAITLIST.length;
        return name;
      }
    }
    return WAITLIST[0];
  };

  const play = (index) => {
    if (busy.current) return;
    const row = rowsRef.current[index];
    const to = nextRegular();
    const fill = () => setRows((all) => all.map((r, i) => (i === index ? { ...r, client: to, note: FILLED_NOTE } : r)));
    const said = `${to}, a regular, took the ${row.time} from your waitlist. Deposit paid and reminder sent. ${day.length} booked, 0 gaps.`;

    if (reducedMotion()) {
      fill();
      setFilled(index);
      setAnnounce(`${row.client} cancelled the ${row.time}. ${said}`);
      return;
    }

    busy.current = true;
    setAnnounce(`${row.client} cancelled the ${row.time}.`);
    setActive({ index, phase: "cancel", from: row.client, fromNote: row.note, to });
    fill();

    let at = 0;
    ORDER.forEach((phase, n) => {
      at += HOLD[phase];
      const following = ORDER[n + 1];
      later(() => {
        if (following) {
          setActive((a) => (a ? { ...a, phase: following } : a));
          if (following === "paid") setFilled(index);
        } else {
          setActive(null);
          busy.current = false;
          setAnnounce(said);
        }
      }, at);
    });
  };

  // Once, when the book is on screen and the rows have arrived.
  useEffect(() => {
    setReady(true);
    const el = figure.current;
    if (!el || reducedMotion() || typeof IntersectionObserver === "undefined") return clearTimers;
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        io.disconnect();
        later(() => {
          if (!touched.current) play(AUTOPLAY_ROW);
        }, AUTOPLAY_AFTER_MS);
      },
      { threshold: 0.55 }
    );
    io.observe(el);
    return () => {
      io.disconnect();
      clearTimers();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const phase = active?.phase;
  const gap = phase === "cancel" || phase === "offer";
  const count = day.length;

  return (
    <figure className="cx-day" ref={figure} aria-label={label} data-phase={phase || "rest"}>
      <figcaption>
        <span>Saturday</span>
        <span className="cx-stack cx-count">
          <span className={gap ? "cx-layer" : "cx-layer is-on"} aria-hidden={gap ? "true" : undefined}>
            {count} booked, 0 gaps
          </span>
          <span className={gap ? "cx-layer is-on" : "cx-layer"} aria-hidden={gap ? undefined : "true"}>
            {count - 1} booked, 1 gap
          </span>
        </span>
      </figcaption>
      <ol>
        {rows.map((r, i) => {
          const on = active?.index === i ? phase : null;
          // Before the regular takes it, the row still reads as it did.
          const early = on === "cancel" || on === "offer";
          const who = early ? active.from : r.client;
          const note = on === "cancel" ? active.fromNote : r.note;
          const cls = ["cx-row", ready ? "" : "is-plain", on ? `is-${on}` : "", filled === i ? "is-filled" : ""].filter(Boolean).join(" ");
          // A plain row until the browser is running; then a button.
          const Row = ready ? "button" : "div";
          const press = ready
            ? {
                type: "button",
                "aria-disabled": active ? true : undefined,
                onClick: () => {
                  touched.current = true;
                  play(i);
                },
              }
            : {};
          // Only the layer that's showing is read out.
          const layer = (shown, extra = "") => ({
            className: `cx-layer${extra ? ` ${extra}` : ""}${shown ? " is-on" : ""}`,
            "aria-hidden": shown ? undefined : "true",
          });
          return (
            <li key={r.time} style={{ "--i": i }}>
              <Row className={cls} {...press}>
                <span className="cx-time">{r.time}</span>
                <span className="cx-who">
                  <span className="cx-stack">
                    <span {...layer(on !== "offer", "cx-name")}>{who}</span>
                    {on && <span {...layer(on === "offer", "cx-offer")}>Offered to {active.to}</span>}
                  </span>
                  <small>{r.service}</small>
                </span>
                <span className="cx-stack cx-note">
                  <span {...layer(!on, "cx-note-rest")}>{note}</span>
                  <span className="cx-layer cx-note-hint" aria-hidden="true">
                    Cancel this one
                  </span>
                  {on && (
                    <>
                      <span {...layer(on === "cancel")}>Cancelled just now</span>
                      <span {...layer(on === "offer")}>A regular, first in line</span>
                      <span {...layer(on === "paid")}>Deposit paid, ${r.deposit}</span>
                      <span {...layer(on === "remind")}>Reminder sent</span>
                    </>
                  )}
                </span>
                {ready && !on && <span className="visually-hidden">Cancel this one and watch it fill</span>}
              </Row>
            </li>
          );
        })}
      </ol>
      <div className="cx-day-foot">
        <p className={ready ? "cx-day-hint is-ready" : "cx-day-hint"}>Tap any appointment to cancel it, and watch.</p>
        <ul className="cx-day-steps" aria-label="What happens when someone cancels">
          {STEPS.map(([key, text]) => {
            const reached = phase && ORDER.indexOf(phase) >= ORDER.indexOf(key);
            return (
              <li key={key} className={reached ? "is-on" : ""}>
                {text}
              </li>
            );
          })}
        </ul>
      </div>
      <p className="visually-hidden" role="status" aria-live="polite">
        {announce}
      </p>
    </figure>
  );
}
