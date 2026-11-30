"use client";

// "One appointment, two sides": the client's phone and the pro's Today.
// The first time the pair is on screen, the same booking lands on both
// sides, one after the other: the client is booked, then the pro sees the
// deposit. With a mouse, the two frames lean a little toward the pointer.
// Without JavaScript or with reduced motion both notes simply show.
import { useEffect, useRef } from "react";
import { reducedMotion, useSeen } from "./motion";

export default function TwoSides() {
  const grid = useRef(null);
  const view = useSeen(grid, 0.45);

  // Lean toward a mouse pointer (not touch): two numbers from -1 to 1,
  // read by the CSS. One write per frame at most.
  useEffect(() => {
    const el = grid.current;
    if (!el || reducedMotion() || !window.matchMedia?.("(hover: hover) and (pointer: fine)").matches) return;
    let frame = 0;
    let x = 0;
    let y = 0;
    const write = () => {
      frame = 0;
      el.style.setProperty("--lean-x", x.toFixed(3));
      el.style.setProperty("--lean-y", y.toFixed(3));
    };
    const move = (e) => {
      if (e.pointerType && e.pointerType !== "mouse") return;
      const box = el.getBoundingClientRect();
      x = Math.max(-1, Math.min(1, ((e.clientX - box.left) / box.width) * 2 - 1));
      y = Math.max(-1, Math.min(1, ((e.clientY - box.top) / box.height) * 2 - 1));
      if (!frame) frame = requestAnimationFrame(write);
    };
    const leave = () => {
      x = 0;
      y = 0;
      if (!frame) frame = requestAnimationFrame(write);
    };
    el.addEventListener("pointermove", move, { passive: true });
    el.addEventListener("pointerleave", leave, { passive: true });
    return () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div className="cx-sides-grid" ref={grid} data-view={view}>
      <figure className="cx-phone-fig">
        <div className="cx-phone-wrap">
          <div className="cx-phone">
            <img src="/home/booking.webp" alt="A Clientele booking page on a phone: a day picked and its open times" width="620" height="1056" loading="lazy" />
          </div>
          <p className="cx-chip cx-chip-phone">
            <strong>You&apos;re booked.</strong>
            <span>Deposit paid with Apple Pay</span>
          </p>
        </div>
        <figcaption>
          <strong>What your client sees.</strong> Your page, your prices, open times and a deposit in one tap. No app to download.
        </figcaption>
      </figure>
      <figure className="cx-desk-fig">
        <div className="cx-desk-wrap">
          <div className="cx-desk">
            <img src="/home/dash-today.webp" alt="Today in Clientele: appointments with regular badges, deposits paid and open times" width="1600" height="1000" loading="lazy" />
          </div>
          <p className="cx-chip cx-chip-desk">
            <strong>New booking, deposit paid.</strong>
            <span>$20 on its way to your bank</span>
          </p>
        </div>
        <figcaption>
          <strong>What you see.</strong> Today at a glance: who&apos;s coming, who&apos;s a regular, what&apos;s paid and what&apos;s still
          open.
        </figcaption>
      </figure>
    </div>
  );
}
