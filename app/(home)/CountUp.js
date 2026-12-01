"use client";

// A price that counts up to itself once, the first time it's on screen.
// The server renders the finished text ("$25 a month") and it stays the
// text of the page: until the price is in view nothing is touched, and
// while the digits count, the real price is still there underneath (for
// screen readers, find-in-page, copying and print) and alone holds the
// size; the counting digits are drawn over it by CSS and are never part of
// the text.
// Nothing moves with reduced motion.
import { useEffect, useRef, useState } from "react";
import { useSeen } from "./motion";

const MS = 1300;

export default function CountUp({ text }) {
  const el = useRef(null);
  const view = useSeen(el, 0.9);
  const match = /^(\D*)(\d+)(\D.*)?$/.exec(text);
  // The number shown while counting; null = at rest (just the real text).
  const [shown, setShown] = useState(null);

  useEffect(() => {
    if (!match || view !== "seen") return;
    const to = Number(match[2]);
    let frame = 0;
    const start = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - start) / MS);
      if (t >= 1) return setShown(null);
      setShown(Math.round(to * (1 - Math.pow(1 - t, 4))));
      frame = requestAnimationFrame(tick);
    };
    setShown(0);
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      setShown(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, text]);

  // One shape from the server on: the real price is always the text in the
  // flow and alone sets the size, so counting never moves anything. The
  // counting copy is laid over it (absolutely positioned), with its digits
  // in a slot as wide as the final number's, so it wraps where the real
  // price wraps and the words after it don't slide about.
  const counting = shown !== null && !!match;
  return (
    <span ref={el} className="cx-countup" data-on={counting ? "on" : undefined}>
      <span className="cx-countup-real">{text}</span>
      {counting && (
        // Drawn by CSS from the attributes, so the counting digits are never
        // page text: selecting, copying or reading the price gives the real one.
        <span className="cx-countup-live" aria-hidden="true">
          <span data-t={match[1]} />
          <span className="cx-countup-num">
            <span data-t={match[2]} />
            <span data-t={String(shown)} />
          </span>
          <span data-t={match[3] || ""} />
        </span>
      )}
    </span>
  );
}
