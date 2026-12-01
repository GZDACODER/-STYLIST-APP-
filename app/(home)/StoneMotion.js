"use client";

// The homepage's scroll motion, all of it transform and opacity:
//   - [data-reveal]: headings, captions and copy rise in, and hairline rules
//     ([data-reveal="rule"]) draw across from the left, the first time each
//     comes on screen. Anything already on screen when this starts is
//     marked done straight away, so nothing that's showing ever blinks out.
//   - [data-drift]: photographs move a little slower than the page, inside
//     their frames. One passive scroll listener asks for one frame; the frame
//     reads only the photos near the screen and writes one transform each.
// Nothing is hidden until this has run (the hiding CSS waits for
// data-st-reveal on <html>), and none of it runs with reduced motion.
// Before printing, every question is opened so the answers print too.
import { useEffect } from "react";
import { reducedMotion } from "./motion";

export default function StoneMotion() {
  useEffect(() => {
    const root = document.documentElement;
    const openAll = () => document.querySelectorAll(".st details").forEach((d) => (d.open = true));
    window.addEventListener("beforeprint", openAll);
    if (reducedMotion() || typeof IntersectionObserver === "undefined") {
      return () => window.removeEventListener("beforeprint", openAll);
    }

    // ----- Reveals -----
    const items = [...document.querySelectorAll(".st [data-reveal]")];
    const vh = window.innerHeight;
    for (const el of items) {
      const r = el.getBoundingClientRect();
      if (r.top < vh && r.bottom > 0) el.classList.add("is-in");
    }
    root.setAttribute("data-st-reveal", "");
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            e.target.classList.add("is-in");
            io.unobserve(e.target);
          }
        }
      },
      { rootMargin: "0px 0px -8% 0px" }
    );
    items.filter((el) => !el.classList.contains("is-in")).forEach((el) => io.observe(el));

    // ----- Drift -----
    const drifts = [...document.querySelectorAll(".st [data-drift]")];
    const near = new Set();
    const nio = new IntersectionObserver(
      (entries) => {
        for (const e of entries) e.isIntersecting ? near.add(e.target) : near.delete(e.target);
        ask();
      },
      { rootMargin: "20% 0px 20% 0px" }
    );
    drifts.forEach((el) => nio.observe(el));
    let raf = 0;
    let h = window.innerHeight;
    const frame = () => {
      raf = 0;
      for (const el of near) {
        const box = el.parentElement.getBoundingClientRect();
        // -1 when the frame's middle is at the bottom of the screen, +1 at the top.
        const t = Math.max(-1, Math.min(1, (h / 2 - (box.top + box.height / 2)) / (h / 2 + box.height / 2)));
        const y = t * Number(el.dataset.drift) * box.height;
        el.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`;
      }
    };
    const ask = () => {
      if (!raf) raf = requestAnimationFrame(frame);
    };
    const onResize = () => {
      h = window.innerHeight;
      ask();
    };
    window.addEventListener("scroll", ask, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });
    ask();

    return () => {
      io.disconnect();
      nio.disconnect();
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", ask);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("beforeprint", openAll);
      root.removeAttribute("data-st-reveal");
    };
  }, []);
  return null;
}
