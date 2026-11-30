"use client";

// Small helpers for the homepage's motion. Everything on the page is
// rendered complete on the server; these only add movement once the browser
// is running, and never when the visitor asked for reduced motion.
import { useEffect, useState } from "react";

export const reducedMotion = () =>
  typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// "idle" on the server and with reduced motion (everything shows as is),
// "armed" once the browser is ready to play, "seen" the first time the
// element is properly on screen. It only ever goes forward.
export function useSeen(ref, threshold = 0.4) {
  const [view, setView] = useState("idle");
  useEffect(() => {
    const el = ref.current;
    if (!el || reducedMotion() || typeof IntersectionObserver === "undefined") return;
    setView("armed");
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setView("seen");
          io.disconnect();
        }
      },
      { threshold }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [ref, threshold]);
  return view;
}
