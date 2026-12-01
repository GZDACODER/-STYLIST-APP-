"use client";

// The dashboard, shown in floating device frames: a large screen and a
// phone in front of it, layered at different depths (parallax from
// Atmosphere.js). It moves through Today, Clients, Money and Insights by
// itself, with a crossfade and a gold line filling under the current one.
// Tap a name to jump; swipe the screens sideways on touch.
//
// The gold line is a CSS animation; when it ends, the next screen comes up.
// So the timing lives in CSS: it pauses (animation-play-state) while the
// showcase is off screen, a pointer rests on it, a finger is down on it or
// the pause button is pressed, and doesn't run at all with reduced motion.
// Without JavaScript the first screen shows, and every screen's line is
// still in the page.
import { useEffect, useRef, useState } from "react";
import { reducedMotion } from "./motion";

// How long after an auto-advance a new finger still counts as being on the
// screen before it (ms).
const GRACE = 300;

export default function DashShow({ screens }) {
  const [at, setAt] = useState(0);
  const [run, setRun] = useState(false);
  const [held, setHeld] = useState(false); // a finger is down on the screens
  const [paused, setPaused] = useState(false); // the pause button
  const [canPlay, setCanPlay] = useState(false);
  const root = useRef(null);
  const swipe = useRef(null);
  // The last auto-advance: when, and the screen it left. A finger that lands
  // just after one (before the crossfade has really shown the new screen)
  // swipes from the screen the visitor was looking at, so one swipe is
  // always one visible step, never two.
  const advanced = useRef({ t: -1e9, from: 0 });
  const n = screens.length;
  const go = (i) => setAt(((i % n) + n) % n);

  // Run only while on screen.
  useEffect(() => {
    const el = root.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    // Nothing advances by itself with reduced motion, so no pause button.
    setCanPlay(!reducedMotion());
    const io = new IntersectionObserver(([e]) => setRun(e.isIntersecting), { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // A swipe is one step from the screen it started on: the timer holds
  // while the finger is down (so it can't advance mid-gesture), and moving
  // to a new screen starts its timer over.
  const onDown = (e) => {
    if (e.pointerType === "mouse") return;
    const a = advanced.current;
    const from = performance.now() - a.t < GRACE ? a.from : at;
    // Undo an advance that landed just before the finger did, so its screen
    // doesn't fade in under the swipe and back out again.
    if (from !== at) setAt(from);
    swipe.current = { x: e.clientX, y: e.clientY, from };
    setHeld(true);
  };
  const onUp = (e) => {
    const s = swipe.current;
    swipe.current = null;
    setHeld(false);
    if (!s) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.3) go(s.from + (dx < 0 ? 1 : -1));
  };
  const onCancel = () => {
    swipe.current = null;
    setHeld(false);
  };

  const live = run && !held && !paused;

  return (
    <div className="cx-dash" ref={root} data-run={live ? "on" : "off"}>
      <div
        className="cx-dash-stage"
        onPointerDown={onDown}
        onPointerUp={onUp}
        onPointerCancel={onCancel}
        data-reveal
      >
        <div className="cx-dash-glow" aria-hidden="true" />
        <div className="cx-dash-desk" data-parallax="-0.04">
          <div className="cx-dash-bezel">
            {screens.map((s, i) => (
              <img
                key={s.key}
                src={`/home/dash-${s.key}.webp`}
                alt={i === at ? s.alt : ""}
                aria-hidden={i === at ? undefined : "true"}
                className={i === at ? "is-on" : ""}
                width="1600"
                height="1000"
                loading="lazy"
                decoding="async"
              />
            ))}
          </div>
        </div>
        <div className="cx-dash-phone" data-parallax="0.07">
          <div className="cx-dash-phone-in">
            {screens.map((s, i) => (
              <img
                key={s.key}
                src={`/home/dash-${s.key}-phone.webp`}
                alt=""
                aria-hidden="true"
                className={i === at ? "is-on" : ""}
                width="620"
                height="1056"
                loading="lazy"
                decoding="async"
              />
            ))}
          </div>
        </div>
        {canPlay && (
          <button
            type="button"
            className="cx-motion cx-motion-dash"
            onPointerDown={(e) => e.stopPropagation()}
            onPointerUp={(e) => e.stopPropagation()}
            onClick={() => setPaused((p) => !p)}
            aria-pressed={paused}
            aria-label="Pause the slideshow"
            title={paused ? "Play the slideshow" : "Pause the slideshow"}
          >
            <span className={paused ? "cx-motion-icon is-play" : "cx-motion-icon"} aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="cx-dash-tabs" role="group" aria-label="Dashboard screens">
        {screens.map((s, i) => (
          <button
            key={s.key}
            type="button"
            className={i === at ? "cx-dash-tab is-on" : "cx-dash-tab"}
            aria-pressed={i === at}
            onClick={() => go(i)}
          >
            <span className="cx-dash-label">{s.label}</span>
            <span className="cx-dash-line">{s.line}</span>
            <span className="cx-dash-bar" aria-hidden="true">
              {/* Remounted per screen so the fill starts over; ending it advances. */}
              {i === at && (
                <span
                  key={`${s.key}-${at}`}
                  onAnimationEnd={() => {
                    advanced.current = { t: performance.now(), from: at };
                    go(at + 1);
                  }}
                />
              )}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
