"use client";

// The dashboard, shown in floating device frames: a large screen and a
// phone in front of it, layered at different depths (parallax from
// Atmosphere.js). It moves through Today, Clients, Money and Insights by
// itself, with a crossfade and a gold line filling under the current one.
// Tap a name to jump; swipe the screens sideways on touch.
//
// The gold line is a CSS animation; when it ends, the next screen comes up.
// So the timing lives in CSS: it pauses (animation-play-state) while the
// showcase is off screen or a pointer rests on it, and doesn't run at all
// with reduced motion. Without JavaScript the first screen shows, and every
// screen's line is still in the page.
import { useEffect, useRef, useState } from "react";

export default function DashShow({ screens }) {
  const [at, setAt] = useState(0);
  const [run, setRun] = useState(false);
  const root = useRef(null);
  const swipe = useRef(null);
  const n = screens.length;
  const go = (i) => setAt(((i % n) + n) % n);

  // Run only while on screen.
  useEffect(() => {
    const el = root.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setRun(e.isIntersecting), { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const onDown = (e) => {
    if (e.pointerType === "mouse") return;
    swipe.current = { x: e.clientX, y: e.clientY };
  };
  const onUp = (e) => {
    const s = swipe.current;
    swipe.current = null;
    if (!s) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.3) go(at + (dx < 0 ? 1 : -1));
  };

  return (
    <div className="cx-dash" ref={root} data-run={run ? "on" : "off"}>
      <div
        className="cx-dash-stage"
        onPointerDown={onDown}
        onPointerUp={onUp}
        onPointerCancel={() => (swipe.current = null)}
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
              {i === at && <span key={`${s.key}-${at}`} onAnimationEnd={() => go(at + 1)} />}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
