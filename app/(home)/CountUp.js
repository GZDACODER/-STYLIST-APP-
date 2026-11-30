"use client";

// A price that counts up to itself once, the first time it's on screen.
// The server renders the finished text ("$25 a month"); only a whole number
// inside it is animated, and nothing moves with reduced motion.
import { useEffect, useRef } from "react";
import { useSeen } from "./motion";

const MS = 1300;

export default function CountUp({ text }) {
  const el = useRef(null);
  const view = useSeen(el, 0.9);
  const match = /^(\D*)(\d+)(\D.*)?$/.exec(text);

  useEffect(() => {
    const node = el.current;
    if (!node || !match || view === "idle") return;
    const [, before, digits, after = ""] = match;
    const to = Number(digits);
    if (view === "armed") {
      node.textContent = `${before}0${after}`;
      return;
    }
    let frame = 0;
    const start = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - start) / MS);
      const eased = 1 - Math.pow(1 - t, 4);
      node.textContent = `${before}${Math.round(to * eased)}${after}`;
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      node.textContent = text;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, text]);

  return <span ref={el}>{text}</span>;
}
