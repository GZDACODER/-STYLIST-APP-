"use client";

// The dashboard's small motions, in one cheap client component (stone.css
// draws them; transform and opacity only):
// - the brass rule that glides to the page you're on, in the sidebar and
//   over the phone's tab bar;
// - hairlines that draw in as panels come into view: panels already on
//   screen draw in with the page (CSS); ones further down wait (data-wait)
//   and draw when they're scrolled to.
// Nothing here changes what's on the page. With reduced motion the rule
// jumps and the lines are simply there (CSS).
import { useEffect, useLayoutEffect } from "react";
import { usePathname } from "next/navigation";
import { THEME_KEY } from "./theme";

const PANELS = ".db-page .card, .db-page .hf-did, .db-page .hf-moves-wrap";

function mark(host, cls) {
  let m = host.querySelector(`:scope > .${cls}`);
  if (!m) {
    m = document.createElement("span");
    m.className = cls;
    m.setAttribute("aria-hidden", "true");
    host.appendChild(m);
  }
  return m;
}

function placeRules() {
  const side = document.querySelector(".db .sh-side");
  if (side) {
    const rule = mark(side, "st-rule");
    const a = side.querySelector(".sh-link.active");
    if (a && a.offsetParent) {
      const top = a.getBoundingClientRect().top - side.getBoundingClientRect().top + side.scrollTop + a.offsetHeight / 2;
      rule.style.transform = `translate3d(0, ${Math.round(top)}px, 0)`;
      rule.dataset.on = "on";
      requestAnimationFrame(() => (rule.dataset.ready = "on"));
    } else {
      rule.dataset.on = "off";
    }
  }
  const tabs = document.querySelector(".db .sh-tabs");
  if (tabs) {
    const rule = mark(tabs, "st-tabrule");
    const t = tabs.querySelector(".sh-tab.active");
    if (t && t.offsetParent) {
      const left = t.getBoundingClientRect().left - tabs.getBoundingClientRect().left + t.offsetWidth / 2;
      rule.style.transform = `translate3d(${Math.round(left)}px, 0, 0)`;
      rule.dataset.on = "on";
      requestAnimationFrame(() => (rule.dataset.ready = "on"));
    } else {
      rule.dataset.on = "off";
    }
  }
}

export default function StoneFx() {
  const path = usePathname();

  // The light/dark choice (theme.js). The inline script sets it before the
  // first paint of a page load; arriving here by client navigation (from
  // log in, say) runs no script, so set it again before this frame paints.
  useLayoutEffect(() => {
    try {
      const t = window.localStorage.getItem(THEME_KEY);
      if (t === "light" || t === "dark") document.documentElement.setAttribute("data-db-theme", t);
      else document.documentElement.removeAttribute("data-db-theme");
    } catch {
      // Storage blocked: the device setting it is.
    }
  }, []);

  // Once: keep the rules in place when groups fold and the window resizes.
  useEffect(() => {
    const again = () => requestAnimationFrame(placeRules);
    window.addEventListener("resize", again);
    document.addEventListener("toggle", again, true);
    return () => {
      window.removeEventListener("resize", again);
      document.removeEventListener("toggle", again, true);
    };
  }, []);

  // Each page: move the rules, and hold back the hairlines of panels below
  // the fold until they're scrolled to.
  useEffect(() => {
    placeRules();
    if (!("IntersectionObserver" in window)) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const fold = window.innerHeight;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          e.target.removeAttribute("data-wait");
          io.unobserve(e.target);
        }
      },
      { rootMargin: "0px 0px -8% 0px" }
    );
    // After this page's first frame, so panels on screen keep their entrance.
    const frame = requestAnimationFrame(() => {
      for (const el of document.querySelectorAll(PANELS)) {
        if (el.getBoundingClientRect().top > fold) {
          el.setAttribute("data-wait", "");
          io.observe(el);
        }
      }
    });
    return () => {
      cancelAnimationFrame(frame);
      io.disconnect();
    };
  }, [path]);

  return null;
}
