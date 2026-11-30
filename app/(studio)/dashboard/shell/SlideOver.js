"use client";

// A frosted panel from the right for "add" forms (wide screens); a
// full-height bottom sheet with a drag handle on phones (drag down or tap
// outside to close). Esc closes it. It glides in, and on closing glides
// back out the way it came (straight away with reduced motion).
import { useEffect, useRef, useState } from "react";

const OUT_MS = 280; // the closing glide (shell.css .so-layer.is-closing)

export default function SlideOver({ open, onClose, title, children }) {
  const panel = useRef(null);
  const drag = useRef(null);
  // Leaving: still drawn (and out of reach) while it glides away. Worked out
  // as `open` changes, in the same render, so the panel is never taken away
  // and put back between being open and leaving.
  const [leaving, setLeaving] = useState(false);
  const [wasOpen, setWasOpen] = useState(open);
  // Counts each opening: what's inside starts fresh every time it opens,
  // even when it's reopened before it has finished gliding away.
  const [opening, setOpening] = useState(0);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setOpening((n) => n + 1);
    setLeaving(!open && !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  }
  // What it held when it was last open, so it doesn't empty on the way out.
  const held = useRef(children);
  // The latest onClose, so a new function each render doesn't re-run the
  // effect below (which would move focus back to the first field).
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
    if (open) held.current = children;
  });
  useEffect(() => {
    if (!leaving) return;
    const t = setTimeout(() => setLeaving(false), OUT_MS);
    return () => clearTimeout(t);
  }, [leaving]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && closeRef.current();
    window.addEventListener("keydown", onKey);
    // Whatever opened it gets the focus back when it closes.
    const opener = document.activeElement;
    // A drag that closed it last time mustn't steer this close.
    panel.current?.style.removeProperty("--so-from");
    const first = panel.current?.querySelector("input, select, textarea, button:not(.so-close)");
    first?.focus({ preventScroll: true });
    document.documentElement.classList.add("so-lock");
    return () => {
      window.removeEventListener("keydown", onKey);
      document.documentElement.classList.remove("so-lock");
      if (opener instanceof HTMLElement && opener !== document.body && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, [open]);
  if (!open && !leaving) return null;
  const down = (e) => {
    drag.current = { y: e.clientY, dy: 0 };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const move = (e) => {
    if (!drag.current) return;
    drag.current.dy = Math.max(0, e.clientY - drag.current.y);
    if (panel.current) panel.current.style.transform = `translateY(${drag.current.dy}px)`;
  };
  const up = () => {
    const dy = drag.current?.dy || 0;
    drag.current = null;
    if (dy > 90) {
      // Carries on down from where the finger left it.
      panel.current?.style.setProperty("--so-from", `${dy}px`);
      onClose();
    }
    if (panel.current) panel.current.style.transform = "";
  };
  return (
    <div
      inert={!open}
      className={open ? "so-layer" : "so-layer is-closing"}
      role="dialog"
      aria-modal={open ? "true" : undefined}
      aria-hidden={open ? undefined : "true"}
      aria-label={title}
    >
      <button type="button" className="sh-scrim so-scrim" aria-label="Close" tabIndex={open ? undefined : -1} onClick={onClose} />
      <section className="so-panel" ref={panel}>
        <div className="so-grip" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          <span className="sh-handle" aria-hidden="true" />
        </div>
        <header className="so-head">
          <h2>{title}</h2>
          <button type="button" className="sh-top-btn so-close" aria-label="Close" onClick={onClose}>
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </header>
        <div className="so-body" key={opening}>
          {open ? children : held.current}
        </div>
      </section>
    </div>
  );
}
