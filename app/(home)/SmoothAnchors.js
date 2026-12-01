"use client";

// Smooth scrolling for links to a place on the same page (#prices, #steps),
// done here rather than with CSS scroll-behavior on <html>: in Next 16 that
// CSS also slows down scrolling to the top on every page change (Next asks
// for data-scroll-behavior on the root <html>, which these pages don't
// own). Reduced motion jumps straight there, as the browser would.
import { useEffect } from "react";
import { reducedMotion } from "./motion";

export default function SmoothAnchors() {
  useEffect(() => {
    const onClick = (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target.closest?.('a[href^="#"]');
      // The skip link keeps the browser's own jump (and focus move).
      if (!a || a.classList.contains("st-skip") || a.classList.contains("hm-skip")) return;
      const id = decodeURIComponent(a.getAttribute("href").slice(1));
      const target = id && document.getElementById(id);
      if (!target) return;
      e.preventDefault();
      // The new history entry first: pushState saves the scroll position of
      // the entry being left, so Back returns to where the visitor was, not
      // to the target (an instant scroll would already be there otherwise).
      if (location.hash !== `#${id}`) history.pushState(null, "", `#${id}`);
      target.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "start" });
      // Move the keyboard's starting point there too, as a jump would.
      if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
      target.focus({ preventScroll: true });
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);
  return null;
}
