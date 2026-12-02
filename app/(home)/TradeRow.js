"use client";

// "Made for your trade": one row of photographs that runs off the edge of
// the page. On a phone or iPad it's the browser's own scrolling, so a swipe
// has real momentum and settles on a photo (CSS scroll snap). With a mouse
// it can also be dragged, and thrown: on release it glides on in the
// direction it was moving and settles on the nearest photo. The arrow
// buttons, and the arrow keys once the row has focus, go one photo at a
// time. A brass hairline under the row shows how far along you are, and the
// photo most in view eases in a little, its caption lifting. Only the photo
// in view shows its words (data-ready lets home.css hide the others' captions,
// so a neighbour peeking in at the edge never shows half a sentence).
//
// Without JavaScript it's a plain scrolling row. With reduced motion the
// buttons jump instead of gliding.
import { useEffect, useRef, useState } from "react";
import { reducedMotion } from "./motion";

export default function TradeRow({ children }) {
  const row = useRef(null);
  const bar = useRef(null);
  const [ready, setReady] = useState(false);
  const [edge, setEdge] = useState({ start: true, end: false });

  const cards = () => [...(row.current?.children || [])];
  // Left edges the row can settle on (the row's scroll padding included).
  const stops = () => {
    const el = row.current;
    const pad = parseFloat(getComputedStyle(el).scrollPaddingLeft) || 0;
    const max = el.scrollWidth - el.clientWidth;
    // The row is the cards' offsetParent (position: relative in home.css).
    return cards().map((c) => Math.min(max, Math.max(0, c.offsetLeft - pad)));
  };
  const nearest = (x) => stops().reduce((best, s) => (Math.abs(s - x) < Math.abs(best - x) ? s : best), 0);
  const go = (left) => row.current.scrollTo({ left, behavior: reducedMotion() ? "auto" : "smooth" });

  const step = (dir) => {
    const el = row.current;
    const list = stops();
    const x = el.scrollLeft;
    const next = dir > 0 ? list.find((s) => s > x + 4) : [...list].reverse().find((s) => s < x - 4);
    go(next ?? (dir > 0 ? el.scrollWidth : 0));
  };

  useEffect(() => {
    setReady(true);
    const el = row.current;
    if (!el) return;

    // Progress line and the ends (for the buttons).
    let raf = 0;
    const frame = () => {
      raf = 0;
      const max = el.scrollWidth - el.clientWidth;
      const p = max > 0 ? el.scrollLeft / max : 1;
      if (bar.current) bar.current.style.transform = `scaleX(${Math.max(0.04, p).toFixed(4)})`;
      const start = el.scrollLeft < 4;
      const end = el.scrollLeft > max - 4;
      setEdge((e) => (e.start === start && e.end === end ? e : { start, end }));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(frame);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    frame();

    // The photo in view (all of it, give or take a few pixels).
    let io;
    if (typeof IntersectionObserver !== "undefined") {
      io = new IntersectionObserver(
        (entries) => {
          for (const e of entries) e.target.classList.toggle("is-current", e.intersectionRatio >= 0.98);
        },
        { root: el, threshold: [0, 0.75, 0.98, 1] }
      );
      [...el.children].forEach((c) => io.observe(c));
    }

    // Drag and throw, for a mouse (touch and pens scroll natively).
    let drag = null;
    let glide = 0;
    const down = (e) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      cancelAnimationFrame(glide);
      drag = { x: e.clientX, left: el.scrollLeft, moved: false, samples: [[e.clientX, performance.now()]] };
    };
    const move = (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x;
      if (!drag.moved && Math.abs(dx) < 5) return;
      if (!drag.moved) {
        drag.moved = true;
        el.setPointerCapture?.(e.pointerId);
        el.classList.add("is-dragging");
      }
      el.scrollLeft = drag.left - dx;
      drag.samples.push([e.clientX, performance.now()]);
      if (drag.samples.length > 5) drag.samples.shift();
    };
    const up = () => {
      if (!drag) return;
      const d = drag;
      drag = null;
      if (!d.moved) return;
      // Pixels per ms over the last few moves.
      const [x0, t0] = d.samples[0];
      const [x1, t1] = d.samples[d.samples.length - 1];
      const v = t1 > t0 ? (x1 - x0) / (t1 - t0) : 0;
      const target = nearest(el.scrollLeft - v * 320);
      if (reducedMotion()) {
        el.scrollLeft = target;
        el.classList.remove("is-dragging");
        return;
      }
      // Glide to the stop with an ease-out, then hand back to snapping.
      const from = el.scrollLeft;
      const dist = target - from;
      const ms = Math.min(900, 380 + Math.abs(dist) * 0.6);
      const start = performance.now();
      const tick = (now) => {
        const t = Math.min(1, (now - start) / ms);
        el.scrollLeft = from + dist * (1 - Math.pow(1 - t, 3));
        if (t < 1) glide = requestAnimationFrame(tick);
        else el.classList.remove("is-dragging");
      };
      glide = requestAnimationFrame(tick);
    };
    // A drag isn't a click on a link inside.
    const click = (e) => {
      if (el.classList.contains("is-dragging")) e.preventDefault();
    };
    el.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    el.addEventListener("click", click, true);

    return () => {
      cancelAnimationFrame(raf);
      cancelAnimationFrame(glide);
      io?.disconnect();
      el.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      el.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      el.removeEventListener("click", click, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onKey = (e) => {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      step(e.key === "ArrowRight" ? 1 : -1);
    }
  };

  return (
    <div className="st-row-wrap">
      <ul
        className="st-row"
        ref={row}
        data-ready={ready ? "" : undefined}
        tabIndex={0}
        role="list"
        aria-label="The four trades. Swipe, drag, or use the arrow keys."
        onKeyDown={onKey}
      >
        {children}
      </ul>
      <div className="st-frame st-row-foot">
        <span className="st-row-track" aria-hidden="true">
          <span className="st-row-bar" ref={bar} />
        </span>
        {ready && (
          <div className="st-row-buttons">
            <button type="button" className="st-arrow" onClick={() => step(-1)} disabled={edge.start} aria-label="Previous trade">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M15 5l-7 7 7 7" />
              </svg>
            </button>
            <button type="button" className="st-arrow" onClick={() => step(1)} disabled={edge.end} aria-label="Next trade">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M9 5l7 7-7 7" />
              </svg>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
