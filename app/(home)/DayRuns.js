"use client";

// "The day runs itself": the book of the day, pinned to the screen while
// you scroll, and the scroll runs the afternoon. The 3:30 cancels, a gold
// thread runs to the waitlist, a regular is offered the time first, takes
// it, the deposit lands, the reminder goes out and the book is full again.
// Scroll back and it runs backwards.
//
// Every appointment is also a button: tap one and the same afternoon plays
// on that row, on a timer (nothing is sent or saved).
//
// How it stays smooth: the section is tall and its stage is position:
// sticky. One passive scroll listener asks for a frame; the frame reads the
// section's position once, moves the progress line (a transform) and sets
// the phase only when it changes. CSS transitions do the rest. The listener
// is only attached while the section is near the screen.
//
// It only pins when the whole stage fits the screen: the stage is measured
// against the screen's height (with the pinned layout), and scaled down a
// little if it's slightly too tall. If it would have to shrink more than
// that (a phone on its side, a short laptop window), it isn't pinned: it
// sits in the page and the afternoon plays by itself once it's in view.
//
// Without JavaScript the full book renders, unpinned, with the steps listed.
// With reduced motion it isn't pinned either, and a tap goes straight to the
// filled slot.
import { useEffect, useRef, useState } from "react";
import { reducedMotion } from "./motion";

const WAITLIST = ["Leah K.", "Imani R.", "Noor A.", "Carmen V."];
const SCROLL_ROW = 3; // the 3:30
// The most the pinned stage may be scaled down to fit a short screen.
// Below this the type gets too small to read, so it plays unpinned.
const MIN_FIT = 0.8;

// Phases in order, and where each starts along the scroll (0..1).
const PHASES = ["rest", "cancel", "offer", "paid", "remind", "full"];
const STARTS = [0, 0.12, 0.3, 0.48, 0.64, 0.8];
// How long each phase holds when a tap plays it (ms).
const TAP_HOLD = [0, 1600, 1900, 1700, 1700, 0];

const STEPS = [
  ["offer", "Regulars offered first"],
  ["paid", "Deposit paid"],
  ["remind", "Reminder sent"],
];

// What the screen says at each phase.
const story = (phase, row, to) => {
  switch (phase) {
    case "cancel":
      return `${row.client} cancels the ${row.time}.`;
    case "offer":
      return `Your waitlist offers it to a regular first.`;
    case "paid":
      return `${to} takes it. Deposit paid, $${row.deposit}.`;
    case "remind":
      // "Leah K." already ends the sentence: no second full stop.
      return `The reminder goes out to ${to.replace(/\.$/, "")}.`;
    case "full":
      return "The book is full again.";
    default:
      return "Saturday. Five booked, no gaps.";
  }
};

const phaseAt = (p) => {
  let i = 0;
  while (i + 1 < STARTS.length && p >= STARTS[i + 1]) i++;
  return PHASES[i];
};

export default function DayRuns({ day, label }) {
  // Scroll-driven phase, and a tapped row's own run (which wins while set).
  const [scrollPhase, setScrollPhase] = useState("rest");
  const [tap, setTap] = useState(null); // { index, phase, to }
  const [ready, setReady] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [announce, setAnnounce] = useState("");
  const [thread, setThread] = useState(null); // SVG path for the gold thread
  const section = useRef(null);
  const bar = useRef(null);
  const board = useRef(null);
  const timers = useRef([]);
  const turn = useRef(1);
  const tapRef = useRef(null);
  tapRef.current = tap;
  const playRef = useRef(null);

  const clearTimers = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };

  // ----- Pinned if it fits; then scroll drives the phase -----
  useEffect(() => {
    setReady(true);
    const el = section.current;
    if (!el || reducedMotion() || typeof IntersectionObserver === "undefined") return clearTimers;
    const stage = el.querySelector(".cx-run-stage");
    const grid = el.querySelector(".cx-run-grid");
    const boardEl = board.current;
    let pinnedNow = false;

    // Measure the stage's content with the pinned layout applied (it's
    // tighter than the unpinned one), against the room the pinned stage
    // has. Only on load, resize and once the fonts are in, never on scroll.
    const fit = () => {
      const was = el.dataset.pin;
      el.dataset.pin = "on";
      const cs = getComputedStyle(stage);
      const room = stage.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
      const need = grid.offsetHeight; // layout height: the scale doesn't change it
      const s = need > 0 ? Math.min(1, room / need) : 1;
      const ok = s >= MIN_FIT;
      grid.style.setProperty("--fit", ok ? s.toFixed(3) : "1");
      if (ok) {
        // The empty band under the book once the pin lets go; the section
        // pulls the next one up over it (house.css), so no big gap.
        const slack = stage.getBoundingClientRect().bottom - grid.getBoundingClientRect().bottom;
        el.style.setProperty("--run-slack", `${Math.max(0, Math.round(slack))}px`);
      } else {
        el.dataset.pin = was;
        el.style.removeProperty("--run-slack");
      }
      pinnedNow = ok;
      setPinned(ok);
      return ok;
    };

    // Pinning makes the section four screens tall, after the page has
    // loaded. A visitor who arrived on a link to a place below it
    // (/#menu, /#prices, from another page or a fresh load) was already
    // scrolled there by the browser or Next, so keep that place where it
    // was on screen while the layout changes under it, until they scroll
    // for themselves.
    let touched = false;
    const touch = () => {
      touched = true;
    };
    const touchEvents = ["wheel", "touchstart", "keydown", "pointerdown"];
    touchEvents.forEach((t) => window.addEventListener(t, touch, { passive: true, once: true }));
    const hashTarget = () => {
      if (touched || !location.hash) return null;
      let id = "";
      try {
        id = decodeURIComponent(location.hash.slice(1));
      } catch {
        return null;
      }
      const t = id && document.getElementById(id);
      // Only a place after this section moves when it grows.
      return t && el.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_FOLLOWING ? t : null;
    };
    const keepHash = (change) => {
      const t = hashTarget();
      if (!t) return change();
      const want = t.getBoundingClientRect().top;
      // Only hold the target in place once the page has landed on it. Coming
      // back with Back/Forward it's still far off screen here (the browser
      // restores the scroll after this), and holding that stale spot would
      // pull the page away from where it was restored.
      if (want < -1 || want > window.innerHeight) return change();
      const out = change();
      const settle = () => {
        if (touched) return;
        const d = t.getBoundingClientRect().top - want;
        if (Math.abs(d) > 1) window.scrollBy(0, d);
      };
      settle();
      // Once more after the frame, in case the browser's own scroll
      // anchoring or Next's hash scroll moved it again.
      requestAnimationFrame(() => {
        settle();
        requestAnimationFrame(settle);
      });
      return out;
    };

    let raf = 0;
    let last = "rest";
    const frame = () => {
      raf = 0;
      if (!pinnedNow) return;
      const box = el.getBoundingClientRect();
      const run = box.height - window.innerHeight;
      const p = run > 0 ? Math.min(1, Math.max(0, -box.top / run)) : 0;
      if (bar.current) bar.current.style.transform = `scaleX(${p.toFixed(4)})`;
      const phase = phaseAt(p);
      if (phase !== last) {
        last = phase;
        setScrollPhase(phase);
        // Scrolling takes back over from a finished tap.
        if (tapRef.current && !tapRef.current.playing) setTap(null);
      }
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(frame);
    };
    let fitRaf = 0;
    const refit = () => {
      fitRaf = 0;
      const was = pinnedNow;
      keepHash(fit);
      // Back to the scroll's phase when it pins; unpinned, it rests.
      if (was !== pinnedNow) {
        last = "rest";
        setScrollPhase("rest");
      }
      onScroll();
    };
    const onResize = () => {
      if (!fitRaf) fitRaf = requestAnimationFrame(refit);
    };
    keepHash(fit);
    document.fonts?.ready.then(() => onResize());

    const io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        window.addEventListener("scroll", onScroll, { passive: true });
        onScroll();
      } else {
        window.removeEventListener("scroll", onScroll);
      }
    });
    io.observe(el);

    // Unpinned: the afternoon plays on the 3:30 by itself each time the book
    // comes properly into view (a tap still plays any row).
    let played = false;
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) {
          played = false;
          return;
        }
        if (pinnedNow || played || tapRef.current?.playing) return;
        played = true;
        playRef.current?.(SCROLL_ROW);
      },
      { threshold: 0.5 }
    );
    if (boardEl) seen.observe(boardEl);

    window.addEventListener("resize", onResize);
    return () => {
      io.disconnect();
      seen.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      touchEvents.forEach((t) => window.removeEventListener(t, touch));
      cancelAnimationFrame(raf);
      cancelAnimationFrame(fitRaf);
      clearTimers();
    };
  }, []);

  // ----- A tap plays the afternoon on that row -----
  const play = (index) => {
    if (tapRef.current?.playing) return;
    clearTimers();
    const to = WAITLIST[turn.current++ % WAITLIST.length];
    const row = day[index];
    if (reducedMotion()) {
      setTap({ index, phase: "full", to, playing: false });
      setAnnounce(`${row.client} cancelled the ${row.time}. ${to}, a regular, took it from your waitlist. Deposit paid and reminder sent. ${day.length} booked, 0 gaps.`);
      return;
    }
    setAnnounce(`${row.client} cancelled the ${row.time}.`);
    let at = 0;
    PHASES.slice(1).forEach((phase, n) => {
      const last = phase === "full";
      timers.current.push(
        setTimeout(() => {
          setTap({ index, phase, to, playing: !last });
          if (last) setAnnounce(`${to}, a regular, took the ${row.time} from your waitlist. Deposit paid and reminder sent. ${day.length} booked, 0 gaps.`);
        }, at)
      );
      at += TAP_HOLD[n + 1];
    });
  };
  playRef.current = play;

  const index = tap ? tap.index : SCROLL_ROW;
  const phase = tap ? tap.phase : scrollPhase;
  const to = tap ? tap.to : WAITLIST[0];
  const step = PHASES.indexOf(phase);
  const gap = phase === "cancel" || phase === "offer";
  const taken = step >= PHASES.indexOf("paid");
  const count = day.length;

  // ----- The thread: from the active row to the head of the waitlist -----
  // Measured when the row or the layout changes, never per frame.
  useEffect(() => {
    const host = board.current;
    if (!host || !ready) return;
    const measure = () => {
      const row = host.querySelector(`[data-row="${index}"]`);
      const head = host.querySelector(".cx-wait-first");
      const bookEl = host.querySelector(".cx-day");
      if (!row || !head || !bookEl) return;
      // In the board's own (unscaled) units: the pinned stage may be scaled
      // to fit a short screen, and the SVG is drawn inside that scale.
      const b = host.getBoundingClientRect();
      const k = b.width / (host.offsetWidth || b.width) || 1;
      const at = (el) => {
        const x = el.getBoundingClientRect();
        return { l: (x.left - b.left) / k, r: (x.right - b.left) / k, t: (x.top - b.top) / k, h: x.height / k, w: x.width / k };
      };
      const r = at(row);
      const h = at(head);
      const book = at(bookEl);
      const side = h.l > r.r - 40; // waitlist beside the book, or below it
      let d;
      if (side) {
        // From the book's edge (clear of the row's words) across the gap.
        const x1 = book.r - 1;
        const y1 = r.t + r.h / 2;
        const x2 = h.l + 6;
        const y2 = h.t + h.h / 2;
        const mx = (x1 + x2) / 2;
        d = `M${x1} ${y1} C${mx} ${y1} ${mx} ${y2} ${x2} ${y2}`;
      } else {
        // Stacked: down the book's right edge (in its padding, clear of the
        // row's words), along the gap above the waitlist, then into the
        // regular at its head.
        const x = book.r - 5;
        const y1 = r.t + r.h / 2;
        const panel = at(head.closest(".cx-wait"));
        const g = panel.t - 9;
        const cx = h.l + h.w / 2;
        const y2 = h.t + 2;
        d = `M${x} ${y1} L${x} ${g - 10} Q${x} ${g} ${x - 10} ${g} L${cx + 10} ${g} Q${cx} ${g} ${cx} ${g + 10} L${cx} ${y2}`;
      }
      setThread({ d, w: host.offsetWidth, h: host.offsetHeight });
    };
    measure();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    ro?.observe(host);
    return () => ro?.disconnect();
  }, [index, ready]);

  return (
    <section
      className="cx-run"
      ref={section}
      aria-labelledby="run-title"
      data-pin={pinned ? "on" : "off"}
      data-phase={phase}
    >
      <div className="cx-run-stage">
        <div className="cx-frame cx-run-grid">
          <div className="cx-run-copy">
            <h2 id="run-title" className="cx-gold-type cx-display">
              The day runs itself.
            </h2>
            {/* The narration: one line per phase, crossfading. */}
            <p className="cx-run-story" aria-hidden="true">
              {PHASES.map((p) => (
                <span key={p} className={p === phase ? "is-on" : ""}>
                  {story(p, day[index], to)}
                </span>
              ))}
            </p>
            <ol className="cx-run-steps" aria-label="What happens when someone cancels">
              {STEPS.map(([key, text]) => (
                <li key={key} className={step >= PHASES.indexOf(key) ? "is-on" : ""}>
                  {text}
                </li>
              ))}
            </ol>
            <div className="cx-run-rail" aria-hidden="true">
              <span ref={bar} />
            </div>
            <p className={ready ? "cx-run-hint is-ready" : "cx-run-hint"}>Tap any appointment to cancel it, and watch.</p>
          </div>

          <div className="cx-run-board" ref={board}>
            <figure className="cx-day cx-glass" aria-label={label}>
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
                {day.map((r, i) => {
                  const on = i === index && step > 0 ? phase : null;
                  const who = on && taken ? to : r.client;
                  const cls = ["cx-row", ready ? "" : "is-plain", on ? `is-${on}` : "", on && taken ? "is-filled" : ""]
                    .filter(Boolean)
                    .join(" ");
                  const Row = ready ? "button" : "div";
                  const press = ready
                    ? { type: "button", "aria-disabled": tap?.playing ? true : undefined, onClick: () => play(i) }
                    : {};
                  const layer = (shown, extra = "") => ({
                    className: `cx-layer${extra ? ` ${extra}` : ""}${shown ? " is-on" : ""}`,
                    "aria-hidden": shown ? undefined : "true",
                  });
                  // Every row carries all of its lines, stacked in one cell
                  // and faded in and out, so a row is always as tall as its
                  // longest line and never jumps when the words change.
                  return (
                    <li key={r.time} style={{ "--i": i }}>
                      <Row className={cls} data-row={i} {...press}>
                        <span className="cx-time">{r.time}</span>
                        <span className="cx-who">
                          <span className="cx-stack">
                            <span {...layer(on !== "offer", "cx-name")}>{who}</span>
                            <span {...layer(on === "offer", "cx-offer")}>Offered to {to}</span>
                            {/* Invisible: every name and offer this row could show, so
                                it's as tall as the longest of them whoever is offered. */}
                            {WAITLIST.map((n) => (
                              <span key={n} className="cx-size" aria-hidden="true">
                                <span className="cx-name">{n}</span>
                                <span className="cx-offer">Offered to {n}</span>
                              </span>
                            ))}
                          </span>
                          <small>{r.service}</small>
                        </span>
                        <span className="cx-stack cx-note">
                          <span {...layer(!on)}>{r.note}</span>
                          <span {...layer(on === "cancel")}>Cancelled just now</span>
                          <span {...layer(on === "offer")}>A regular, first in line</span>
                          <span {...layer(on === "paid")}>Deposit paid, ${r.deposit}</span>
                          <span {...layer(on === "remind")}>Reminder sent</span>
                          <span {...layer(on === "full")}>Filled from the waitlist</span>
                        </span>
                        {ready && !on && <span className="visually-hidden">Cancel this one and watch it fill</span>}
                      </Row>
                    </li>
                  );
                })}
              </ol>
            </figure>

            <div className="cx-wait cx-glass" role="group" aria-label="Your waitlist, regulars first">
              <p className="cx-wait-title">Waitlist</p>
              <ol>
                {[to, ...WAITLIST.filter((n) => n !== to)].slice(0, 3).map((name, i) => (
                  <li key={name} className={i === 0 ? "cx-wait-first" : ""}>
                    <span className="cx-wait-star" aria-hidden="true">
                      ★
                    </span>
                    <span className="cx-wait-name">{name}</span>
                    <span className="cx-wait-tag">{i === 0 && taken ? "Booked" : "Regular"}</span>
                  </li>
                ))}
              </ol>
            </div>

            {/* The gold thread of light, drawn between the two. */}
            {thread && (
              <svg className="cx-thread" viewBox={`0 0 ${thread.w} ${thread.h}`} width={thread.w} height={thread.h} aria-hidden="true">
                <path className="cx-thread-glow" d={thread.d} pathLength="1" />
                <path className="cx-thread-line" d={thread.d} pathLength="1" />
              </svg>
            )}
          </div>
        </div>
      </div>
      <p className="visually-hidden" role="status" aria-live="polite">
        {announce}
      </p>
    </section>
  );
}
