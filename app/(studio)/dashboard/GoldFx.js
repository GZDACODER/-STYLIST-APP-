"use client";

// The dashboard's small bits of life, all in one cheap client component
// (gold.css draws them):
// - a soft disc of gold light that follows a pointer or finger across a
//   panel (moved by transform, one panel at a time, throttled to frames);
// - the top bar turning to glass once the page scrolls;
// - the gold marker in the sidebar and the phone tab bar, which glides to
//   the page you're on;
// - the glow behind Home's week and month, running only while on screen.
// Nothing here changes what's on the page. With reduced motion the light
// and the glow stay off and the marker jumps instead of gliding (CSS).
import { useEffect } from "react";
import { usePathname } from "next/navigation";

const LIT = ".card, .stat-tile, .hf-move, .type-card";

function placeMarkers() {
  const side = document.querySelector(".db .sh-side");
  if (side) {
    let mark = side.querySelector(":scope > .gx-mark");
    if (!mark) {
      mark = document.createElement("span");
      mark.className = "gx-mark";
      mark.setAttribute("aria-hidden", "true");
      side.appendChild(mark);
    }
    const a = side.querySelector(".sh-link.active");
    if (a && a.offsetParent) {
      const top = a.getBoundingClientRect().top - side.getBoundingClientRect().top + side.scrollTop;
      mark.style.transform = `translate3d(0, ${Math.round(top)}px, 0)`;
      mark.style.height = `${a.offsetHeight}px`;
      mark.dataset.on = "on";
      requestAnimationFrame(() => (mark.dataset.ready = "on"));
    } else {
      mark.dataset.on = "off";
    }
  }
  const tabs = document.querySelector(".db .sh-tabs");
  if (tabs) {
    let mark = tabs.querySelector(":scope > .gx-tabmark");
    if (!mark) {
      mark = document.createElement("span");
      mark.className = "gx-tabmark";
      mark.setAttribute("aria-hidden", "true");
      tabs.appendChild(mark);
    }
    const t = tabs.querySelector(".sh-tab.active");
    if (t && t.offsetParent) {
      const left = t.getBoundingClientRect().left - tabs.getBoundingClientRect().left;
      mark.style.transform = `translate3d(${Math.round(left)}px, 0, 0)`;
      mark.style.width = `${t.offsetWidth}px`;
      mark.dataset.on = "on";
      requestAnimationFrame(() => (mark.dataset.ready = "on"));
    } else {
      mark.dataset.on = "off";
    }
  }
}

export default function GoldFx() {
  const path = usePathname();

  // Once: the pointer light and the top bar.
  useEffect(() => {
    const root = document.querySelector(".db");
    if (!root) return;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    let lit = null;
    let frame = 0;
    let px = 0;
    let py = 0;
    const place = () => {
      frame = 0;
      if (!lit) return;
      const r = lit.getBoundingClientRect();
      lit.style.setProperty("--sx", `${Math.round(px - r.left)}px`);
      lit.style.setProperty("--sy", `${Math.round(py - r.top)}px`);
    };
    const drop = () => {
      if (lit) lit.removeAttribute("data-lit");
      lit = null;
    };
    const move = (e) => {
      if (reduced?.matches) return;
      const card = e.target instanceof Element ? e.target.closest(LIT) : null;
      if (card !== lit) {
        drop();
        if (card && root.contains(card)) {
          lit = card;
          lit.setAttribute("data-lit", "on");
        }
      }
      px = e.clientX;
      py = e.clientY;
      if (lit && !frame) frame = requestAnimationFrame(place);
    };
    const up = (e) => {
      if (e.pointerType !== "mouse") setTimeout(drop, 450);
    };
    const out = (e) => {
      if (!e.relatedTarget) drop();
    };
    document.addEventListener("pointermove", move, { passive: true });
    document.addEventListener("pointerdown", move, { passive: true });
    document.addEventListener("pointerup", up, { passive: true });
    document.addEventListener("pointercancel", drop, { passive: true });
    document.addEventListener("pointerout", out, { passive: true });

    let scrolled = null;
    const onScroll = () => {
      const s = window.scrollY > 8;
      if (s !== scrolled) {
        scrolled = s;
        root.dataset.scrolled = s ? "on" : "off";
      }
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });

    // The nav markers follow folding groups and the window's size.
    const replace = () => requestAnimationFrame(placeMarkers);
    window.addEventListener("resize", replace);
    document.addEventListener("toggle", replace, true);

    return () => {
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerdown", move);
      document.removeEventListener("pointerup", up);
      document.removeEventListener("pointercancel", drop);
      document.removeEventListener("pointerout", out);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", replace);
      document.removeEventListener("toggle", replace, true);
      cancelAnimationFrame(frame);
    };
  }, []);

  // Each page: move the markers, and run Home's glow only while it's seen.
  useEffect(() => {
    placeMarkers();
    const hero = document.querySelector(".db .hf-hero");
    if (!hero || !("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver(([e]) => {
      hero.dataset.glow = e.isIntersecting ? "on" : "off";
    });
    io.observe(hero);
    return () => io.disconnect();
  }, [path]);

  return null;
}
