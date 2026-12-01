"use client";

// The page-wide atmosphere, in one place so the homepage has one scroll
// loop instead of many:
//
// - reveals: [data-reveal] elements get data-shown the first time they come
//   on screen (the CSS draws the mask wipe and light sweep). Hidden states
//   only apply once this has run (data-fx on .cx), and anything already on
//   screen is marked shown first, so nothing waits on JavaScript; and
//   anything that takes keyboard focus is shown at once;
// - [data-live] elements get data-in while on screen, so their CSS
//   animations only run when they can be seen;
// - one scroll frame: the gold progress line, the header turning to glass,
//   and parallax for [data-parallax] elements that are on screen;
// - [data-tilt]: a 3D tilt and a gold sheen that follow a pointer or finger;
// - [data-magnetic]: buttons that lean toward a mouse (not touch);
// - a soft gold glow that follows the mouse (desktop only);
// - gold dust: one small canvas of slow particles, thinned or stopped on a
//   slow device.
//
// With reduced motion only the header glass and the progress line run.
import { useEffect, useRef } from "react";
import { reducedMotion } from "./motion";

const fine = () => !!window.matchMedia?.("(hover: hover) and (pointer: fine)").matches;

export default function Atmosphere() {
  const dustRef = useRef(null);
  const glowRef = useRef(null);

  useEffect(() => {
    const root = document.querySelector(".cx");
    if (!root) return;
    const calm = reducedMotion();
    const cleanups = [];
    const vh = () => window.innerHeight;

    // ----- Reveals -----
    const reveals = [...root.querySelectorAll("[data-reveal]")];
    if (!calm && typeof IntersectionObserver !== "undefined") {
      // Already on screen (or above it): shown now, before hiding anything.
      for (const el of reveals) {
        if (el.getBoundingClientRect().top < vh() * 0.95) el.dataset.shown = "";
      }
      root.dataset.fx = "on";
      const io = new IntersectionObserver(
        (entries) => {
          for (const e of entries) {
            if (e.isIntersecting) {
              e.target.dataset.shown = "";
              io.unobserve(e.target);
            }
          }
        },
        { rootMargin: "0px 0px -8% 0px", threshold: 0.12 }
      );
      reveals.forEach((el) => "shown" in el.dataset || io.observe(el));
      cleanups.push(() => io.disconnect());

      // Keyboard focus never lands on something hidden or half faded:
      // whatever holds the focused element is shown at once, with no fade
      // (data-shown="now", house.css).
      const onFocus = (e) => {
        for (let el = e.target.closest?.("[data-reveal]"); el; el = el.parentElement?.closest("[data-reveal]")) {
          // Not yet shown, or still fading in: finish it now.
          if (el.dataset.shown === "now") continue;
          el.dataset.shown = "now";
          io.unobserve(el);
        }
      };
      root.addEventListener("focusin", onFocus);
      cleanups.push(() => root.removeEventListener("focusin", onFocus));

      // ----- Live animations, only while seen -----
      const live = new IntersectionObserver((entries) => {
        for (const e of entries) e.target.dataset.in = e.isIntersecting ? "on" : "off";
      });
      root.querySelectorAll("[data-live]").forEach((el) => live.observe(el));
      cleanups.push(() => live.disconnect());
    }

    // ----- One scroll frame: progress line, header glass, parallax -----
    const bar = root.querySelector(".cx-progress span");
    const parallax = new Set();
    const allParallax = calm ? [] : [...root.querySelectorAll("[data-parallax]")];
    let pio = null;
    if (allParallax.length && typeof IntersectionObserver !== "undefined") {
      pio = new IntersectionObserver((entries) => {
        for (const e of entries) e.isIntersecting ? parallax.add(e.target) : parallax.delete(e.target);
        onScroll();
      });
      allParallax.forEach((el) => pio.observe(el.parentElement));
    }
    let raf = 0;
    let glass = null;
    const frame = () => {
      raf = 0;
      const y = window.scrollY;
      const max = document.documentElement.scrollHeight - vh();
      // Reads first...
      const moves = [];
      for (const host of parallax) {
        const el = host.querySelector(":scope > [data-parallax]");
        if (!el) continue;
        const box = host.getBoundingClientRect();
        const mid = box.top + box.height / 2 - vh() / 2;
        moves.push([el, -mid * Number(el.dataset.parallax)]);
      }
      // ...then writes (transforms only).
      if (bar) bar.style.transform = `scaleX(${max > 0 ? Math.min(1, y / max).toFixed(4) : 0})`;
      const g = y > 24;
      if (g !== glass) {
        glass = g;
        root.dataset.scrolled = g ? "on" : "off";
      }
      for (const [el, d] of moves) el.style.transform = `translate3d(0, ${d.toFixed(1)}px, 0)`;
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(frame);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    onScroll();
    cleanups.push(() => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      cancelAnimationFrame(raf);
      pio?.disconnect();
    });
    if (calm) return () => cleanups.forEach((f) => f());

    // ----- Tilt and sheen ([data-tilt]) -----
    for (const el of root.querySelectorAll("[data-tilt]")) {
      let f = 0;
      let px = 0.5;
      let py = 0.5;
      let w = 0;
      let h = 0;
      let on = false;
      const write = () => {
        f = 0;
        el.style.setProperty("--rx", on ? `${((0.5 - py) * 9).toFixed(2)}deg` : "0deg");
        el.style.setProperty("--ry", on ? `${((px - 0.5) * 12).toFixed(2)}deg` : "0deg");
        // The sheen is moved by transform, in pixels.
        el.style.setProperty("--sx", `${(px * w).toFixed(1)}px`);
        el.style.setProperty("--sy", `${(py * h).toFixed(1)}px`);
        el.dataset.lit = on ? "on" : "off";
      };
      const move = (e) => {
        const b = el.getBoundingClientRect();
        w = b.width;
        h = b.height;
        px = Math.min(1, Math.max(0, (e.clientX - b.left) / b.width));
        py = Math.min(1, Math.max(0, (e.clientY - b.top) / b.height));
        on = true;
        if (!f) f = requestAnimationFrame(write);
      };
      const leave = () => {
        on = false;
        if (!f) f = requestAnimationFrame(write);
      };
      el.addEventListener("pointermove", move, { passive: true });
      el.addEventListener("pointerdown", move, { passive: true });
      el.addEventListener("pointerleave", leave, { passive: true });
      el.addEventListener("pointercancel", leave, { passive: true });
      el.addEventListener("pointerup", (e) => e.pointerType !== "mouse" && leave(), { passive: true });
      cleanups.push(() => {
        cancelAnimationFrame(f);
        el.removeEventListener("pointermove", move);
        el.removeEventListener("pointerdown", move);
        el.removeEventListener("pointerleave", leave);
        el.removeEventListener("pointercancel", leave);
      });
    }

    // ----- Magnetic buttons, and the cursor glow (mouse only) -----
    if (fine()) {
      for (const el of root.querySelectorAll("[data-magnetic]")) {
        let f = 0;
        let dx = 0;
        let dy = 0;
        const write = () => {
          f = 0;
          el.style.transform = dx || dy ? `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)` : "";
        };
        const move = (e) => {
          const b = el.getBoundingClientRect();
          dx = (e.clientX - (b.left + b.width / 2)) * 0.22;
          dy = (e.clientY - (b.top + b.height / 2)) * 0.32;
          if (!f) f = requestAnimationFrame(write);
        };
        const leave = () => {
          dx = 0;
          dy = 0;
          if (!f) f = requestAnimationFrame(write);
        };
        el.addEventListener("pointermove", move, { passive: true });
        el.addEventListener("pointerleave", leave, { passive: true });
        cleanups.push(() => {
          cancelAnimationFrame(f);
          el.removeEventListener("pointermove", move);
          el.removeEventListener("pointerleave", leave);
        });
      }

      const glow = glowRef.current;
      if (glow) {
        const cur = { x: -999, y: -999 };
        const to = { x: -999, y: -999 };
        let f = 0;
        const step = () => {
          cur.x += (to.x - cur.x) * 0.14;
          cur.y += (to.y - cur.y) * 0.14;
          glow.style.transform = `translate3d(${cur.x.toFixed(1)}px, ${cur.y.toFixed(1)}px, 0)`;
          f = Math.abs(to.x - cur.x) + Math.abs(to.y - cur.y) > 0.5 ? requestAnimationFrame(step) : 0;
        };
        const move = (e) => {
          if (e.pointerType !== "mouse") return;
          if (cur.x < -900) {
            cur.x = e.clientX;
            cur.y = e.clientY;
          }
          to.x = e.clientX;
          to.y = e.clientY;
          glow.dataset.on = "on";
          if (!f) f = requestAnimationFrame(step);
        };
        const out = () => (glow.dataset.on = "off");
        window.addEventListener("pointermove", move, { passive: true });
        document.documentElement.addEventListener("pointerleave", out);
        cleanups.push(() => {
          cancelAnimationFrame(f);
          window.removeEventListener("pointermove", move);
          document.documentElement.removeEventListener("pointerleave", out);
        });
      }
    }

    // ----- Gold dust -----
    const canvas = dustRef.current;
    const ctx = canvas?.getContext("2d");
    if (ctx) {
      const small = window.innerWidth < 700;
      let count = small ? 16 : 40;
      let W = 0;
      let H = 0;
      const size = () => {
        W = canvas.width = window.innerWidth;
        H = canvas.height = window.innerHeight;
      };
      size();
      const motes = Array.from({ length: count }, () => ({
        x: Math.random(),
        y: Math.random(),
        r: 0.5 + Math.random() * 1.4,
        vx: (Math.random() - 0.5) * 0.000035,
        vy: -0.00002 - Math.random() * 0.00005,
        a: 0.15 + Math.random() * 0.45,
        tw: Math.random() * 6.28,
      }));
      // One pre-drawn glowing dot, stamped for every mote (cheaper than
      // a gradient or shadow per mote per frame).
      const dot = document.createElement("canvas");
      dot.width = dot.height = 16;
      const d = dot.getContext("2d");
      const g = d.createRadialGradient(8, 8, 0, 8, 8, 8);
      g.addColorStop(0, "rgba(246,231,191,1)");
      g.addColorStop(0.35, "rgba(214,178,106,0.55)");
      g.addColorStop(1, "rgba(214,178,106,0)");
      d.fillStyle = g;
      d.fillRect(0, 0, 16, 16);

      let f = 0;
      let prev = 0;
      let slow = 0;
      let frames = 0;
      const tick = (now) => {
        f = requestAnimationFrame(tick);
        const dt = prev ? Math.min(64, now - prev) : 16;
        prev = now;
        // A slow device: thin the dust, then stop it.
        frames++;
        if (dt > 24) slow++;
        if (frames === 90) {
          if (slow > 30) {
            count = Math.floor(count / 2);
            if (count < 8) {
              cancelAnimationFrame(f);
              f = 0;
              ctx.clearRect(0, 0, W, H);
              canvas.dataset.off = "";
              return;
            }
          }
          frames = 0;
          slow = 0;
        }
        ctx.clearRect(0, 0, W, H);
        const t = now / 1000;
        for (let i = 0; i < count; i++) {
          const m = motes[i];
          m.x += m.vx * dt;
          m.y += m.vy * dt;
          if (m.y < -0.02) {
            m.y = 1.02;
            m.x = Math.random();
          }
          if (m.x < -0.02) m.x = 1.02;
          if (m.x > 1.02) m.x = -0.02;
          ctx.globalAlpha = m.a * (0.6 + 0.4 * Math.sin(t * 0.8 + m.tw));
          const s = m.r * 6;
          ctx.drawImage(dot, m.x * W - s / 2, m.y * H - s / 2, s, s);
        }
      };
      const start = () => {
        if (!f && !("off" in canvas.dataset) && !document.hidden) {
          prev = 0;
          f = requestAnimationFrame(tick);
        }
      };
      const stop = () => {
        cancelAnimationFrame(f);
        f = 0;
      };
      // The hero's pause button (HeroPhone.js) holds the dust too.
      let held = false;
      const onVis = () => (document.hidden || held ? stop() : start());
      const onPause = (e) => {
        held = !!e.detail?.paused;
        onVis();
      };
      document.addEventListener("visibilitychange", onVis);
      root.addEventListener("cx-pause", onPause);
      window.addEventListener("resize", size, { passive: true });
      start();
      cleanups.push(() => {
        stop();
        document.removeEventListener("visibilitychange", onVis);
        root.removeEventListener("cx-pause", onPause);
        window.removeEventListener("resize", size);
      });
    }

    return () => cleanups.forEach((f) => f());
  }, []);

  return (
    <>
      <canvas className="cx-dust" ref={dustRef} aria-hidden="true" />
      <div className="cx-grain" aria-hidden="true" />
      <div className="cx-glow" ref={glowRef} aria-hidden="true" />
    </>
  );
}
