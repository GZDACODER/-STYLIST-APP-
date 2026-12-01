"use client";

// The hero's live phone: a phone built from HTML and CSS (no image),
// floating in 3D. On its screen a client books, on a slow loop: picks the
// 3:30, pays the deposit on a wallet-style sheet, and is confirmed. Around
// it, the pro's side: glass notifications drift in one after another.
//
// It tilts toward a mouse, and follows a finger dragged across it on touch
// (vertical drags still scroll the page). Left alone it sways a little by
// itself (CSS). The loop stops while the phone is off screen or the tab is
// hidden, and never runs with reduced motion: the server renders the
// finished booking, and that is what shows. A small pause button (shown
// once the loop can play) holds the whole hero still.
import { useEffect, useRef, useState } from "react";
import { reducedMotion } from "./motion";

// The booking, beat by beat: [step, how long it holds (ms)].
const BEATS = [
  ["pick", 1500],
  ["picked", 1300],
  ["pay", 1700],
  ["paid", 1300],
  ["done", 3600],
];
const TIMES = ["10:00", "11:30", "1:00", "3:30", "4:45", "6:00"];
const PICK = "3:30";

// The pro's side of the same afternoon.
const NOTES = [
  ["Deposit paid", "$50, Knotless braids"],
  // Not the 3:30: that's the time the client on the phone is booking.
  ["11:30 filled from your waitlist", "Leah K. took it"],
  ["Reminder sent to Maya", "For tomorrow, 10:00"],
  ["Dre rebooked for 2 weeks out", "Taper and beard"],
];
const NOTE_EVERY = 2600; // a new card this often
const NOTES_SHOWN = 3; // how many float at once

export default function HeroPhone() {
  // Server and no-JS: the finished booking, the first two notes showing.
  const [step, setStep] = useState("done");
  const [note, setNote] = useState(1); // the newest card showing
  // The pause button (WCAG 2.2.2): only once the loop can play at all.
  const [canPlay, setCanPlay] = useState(false);
  const [paused, setPaused] = useState(false);
  const stage = useRef(null);
  const tilt = useRef(null);
  const control = useRef(null); // { run, pause } from the loop below

  // ----- The booking loop and the notes, only while on screen -----
  useEffect(() => {
    const el = stage.current;
    if (!el || reducedMotion() || typeof IntersectionObserver === "undefined") return;
    setCanPlay(true);
    let beat = 0;
    let beatTimer = 0;
    let noteTimer = 0;
    let running = false;
    let onScreen = false;
    let held = false;

    const nextBeat = () => {
      beat = (beat + 1) % BEATS.length;
      setStep(BEATS[beat][0]);
      beatTimer = setTimeout(nextBeat, BEATS[beat][1]);
    };
    const run = () => {
      if (running || held || !onScreen || document.hidden) return;
      running = true;
      setStep(BEATS[beat][0]);
      beatTimer = setTimeout(nextBeat, BEATS[beat][1]);
      noteTimer = setInterval(() => setNote((n) => n + 1), NOTE_EVERY);
    };
    const pause = () => {
      running = false;
      clearTimeout(beatTimer);
      clearInterval(noteTimer);
    };
    control.current = {
      hold: (on) => {
        held = on;
        on ? pause() : run();
      },
    };

    beat = 0;
    const io = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      onScreen ? run() : pause();
    });
    io.observe(el);
    const onVis = () => (document.hidden ? pause() : run());
    document.addEventListener("visibilitychange", onVis);
    return () => {
      pause();
      control.current = null;
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  // Pause or play the hero: the booking loop, the cards, the phone's sway,
  // the headline's light and the gold (GoldShader.js listens on the hero),
  // and the page's dust and grain with them.
  const toggle = () => {
    const next = !paused;
    setPaused(next);
    control.current?.hold(next);
    const hero = stage.current?.closest(".cx-hero");
    if (hero) {
      hero.dataset.paused = next ? "on" : "off";
      // Bubbles up to .cx too, where Atmosphere.js holds the gold dust.
      hero.dispatchEvent(new CustomEvent("cx-pause", { bubbles: true, detail: { paused: next } }));
    }
  };

  // ----- Tilt: toward a mouse, or with a dragged finger -----
  useEffect(() => {
    const el = stage.current;
    const body = tilt.current;
    if (!el || !body || reducedMotion()) return;
    const hero = el.closest(".cx-hero") || el;
    const fine = window.matchMedia?.("(hover: hover) and (pointer: fine)").matches;
    const cur = { x: 0, y: 0 };
    const to = { x: 0, y: 0 };
    let raf = 0;
    let drag = null;

    // One loop that eases toward the target and stops when it gets there.
    const step = () => {
      cur.x += (to.x - cur.x) * 0.1;
      cur.y += (to.y - cur.y) * 0.1;
      body.style.transform = `rotateX(${cur.y.toFixed(2)}deg) rotateY(${cur.x.toFixed(2)}deg)`;
      raf = Math.abs(to.x - cur.x) + Math.abs(to.y - cur.y) > 0.05 ? requestAnimationFrame(step) : 0;
    };
    const kick = () => {
      if (!raf) raf = requestAnimationFrame(step);
    };

    const onMouse = (e) => {
      if (e.pointerType !== "mouse") return;
      const box = hero.getBoundingClientRect();
      to.x = ((e.clientX - box.left) / box.width - 0.5) * 30;
      to.y = -((e.clientY - box.top) / box.height - 0.5) * 18;
      kick();
    };
    const onLeave = () => {
      to.x = 0;
      to.y = 0;
      kick();
    };
    const onDown = (e) => {
      if (e.pointerType === "mouse") return;
      drag = { x: e.clientX, y: e.clientY, bx: to.x, by: to.y };
    };
    const onMove = (e) => {
      if (!drag || e.pointerType === "mouse") return;
      to.x = Math.max(-35, Math.min(35, drag.bx + (e.clientX - drag.x) * 0.35));
      to.y = Math.max(-20, Math.min(20, drag.by - (e.clientY - drag.y) * 0.2));
      kick();
    };
    const onUp = () => {
      if (!drag) return;
      drag = null;
      to.x = 0;
      to.y = 0;
      kick();
    };

    if (fine) {
      hero.addEventListener("pointermove", onMouse, { passive: true });
      hero.addEventListener("pointerleave", onLeave, { passive: true });
    }
    el.addEventListener("pointerdown", onDown, { passive: true });
    el.addEventListener("pointermove", onMove, { passive: true });
    el.addEventListener("pointerup", onUp, { passive: true });
    el.addEventListener("pointercancel", onUp, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      hero.removeEventListener("pointermove", onMouse);
      hero.removeEventListener("pointerleave", onLeave);
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onUp);
    };
  }, []);

  const at = (s) => BEATS.findIndex(([b]) => b === s);
  const now = at(step);
  const picked = now >= at("picked");
  const sheet = step === "pay" || step === "paid";

  return (
    <div className="cx-stage" ref={stage} data-paused={paused ? "on" : undefined}>
      <div className="cx-stage-glow" aria-hidden="true" />
      <div
        className="cx-scene"
        role="img"
        aria-label="A client books the 3:30 on her phone, pays a $50 deposit and is confirmed. On your side: deposit paid, the 11:30 filled from your waitlist, a reminder sent to Maya, and Dre rebooked for two weeks out."
      >
      <div className="cx-tilt" ref={tilt} aria-hidden="true">
        <div className="cx-float">
          <div className="cx-device" data-step={step}>
            {/* Edges stacked behind the face give the body its depth. */}
            <span className="cx-device-edge" />
            <span className="cx-device-edge cx-device-edge-2" />
            <div className="cx-device-face">
              <div className="cx-screen">
                <span className="cx-island" />
                <div className="cx-bk">
                  <p className="cx-bk-pro">Maison Demo</p>
                  <p className="cx-bk-svc">Knotless braids</p>
                  <p className="cx-bk-meta">5 hr · $50 deposit</p>
                  <div className="cx-bk-day">
                    <span>Fri 4</span>
                    <span className="is-on">Sat 5</span>
                    <span>Sun 6</span>
                  </div>
                  <div className="cx-bk-times">
                    {TIMES.map((t) => (
                      <span key={t} className={t === PICK && picked ? "is-picked" : t === "11:30" || t === "6:00" ? "is-gone" : ""}>
                        {t}
                      </span>
                    ))}
                  </div>
                  <span className={`cx-bk-go${picked ? " is-on" : ""}`}>Continue</span>
                </div>

                {/* The wallet sheet. */}
                <div className={`cx-sheet${sheet ? " is-up" : ""}`}>
                  <span className="cx-sheet-grab" />
                  <p className="cx-sheet-to">Maison Demo</p>
                  <p className="cx-sheet-row">
                    <span>Deposit</span>
                    <span>$50.00</span>
                  </p>
                  <p className="cx-sheet-row cx-sheet-card">
                    <span>Card</span>
                    <span>•••• 4242</span>
                  </p>
                  <div className={`cx-sheet-pay${step === "paid" ? " is-paid" : ""}`}>
                    <span className="cx-sheet-hint">Double-click to pay</span>
                    <span className="cx-sheet-done">
                      <svg viewBox="0 0 24 24" width="22" height="22">
                        <circle cx="12" cy="12" r="10.5" />
                        <path d="M7 12.4l3.2 3.1L17.2 8.6" />
                      </svg>
                      Done
                    </span>
                  </div>
                </div>

                {/* Confirmed. */}
                <div className={`cx-done${step === "done" ? " is-on" : ""}`}>
                  <span className="cx-done-ring">
                    <svg viewBox="0 0 24 24" width="34" height="34">
                      <path d="M6.5 12.5l3.6 3.5 7.4-8" />
                    </svg>
                  </span>
                  <p className="cx-done-title">You&apos;re booked.</p>
                  <p className="cx-done-line">Sat 5 · 3:30 · Knotless braids</p>
                  <p className="cx-done-paid">Deposit paid, $50</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* The pro's notifications, floating in depth around the phone. */}
        <ul className="cx-pings">
          {NOTES.map(([title, line], i) => {
            // Which of the visible slots this card is in (0 = newest), or none.
            const age = (((note - i) % NOTES.length) + NOTES.length) % NOTES.length;
            const shown = age < NOTES_SHOWN;
            return (
              <li key={title} className={`cx-ping${shown ? " is-on" : ""}`} data-slot={shown ? age : "off"} data-n={i}>
                <span className="cx-ping-icon" />
                <span className="cx-ping-text">
                  <strong>{title}</strong>
                  <span>{line}</span>
                </span>
                <span className="cx-ping-time">now</span>
              </li>
            );
          })}
        </ul>
      </div>
      </div>
      {canPlay && (
        <button
          type="button"
          className="cx-motion cx-motion-hero"
          onClick={toggle}
          aria-pressed={paused}
          aria-label="Pause the animation"
          title={paused ? "Play the animation" : "Pause the animation"}
        >
          <span className={paused ? "cx-motion-icon is-play" : "cx-motion-icon"} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
