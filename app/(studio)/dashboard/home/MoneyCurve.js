"use client";

// Home > This month: what's been earned so far (Money's earnings figure),
// drawn as a running total over last month's (dotted), with the change
// against last month by the same day. A dot rests on today; slide along the
// line (mouse, finger, or the arrow keys) and it glides to that day, with
// what came in that day and both months' totals by then.
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ExampleTag } from "@/components/dash/Example";
import { useCountUp, useEntrance } from "./useEntrance";
import "./homeFill.css";

const W = 320;
const H = 120;
const PAD = 6;
// How long a day's numbers stay after a finger lifts (ms).
const REST_MS = 1800;
const money = (cents) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(Math.round((cents || 0) / 100));

// moneyHref={null}: no link to Money (the landing page's live demo).
// tag: shown in the card head instead of the Example tag / Money link.
// everyVisit: play the entrance on every visit (the landing page).
export default function MoneyCurve({ month, today, moneyHref = "/dashboard/money", tag = null, everyVisit = false }) {
  const mode = useEntrance(today, { everyVisit });
  const shown = useCountUp(Math.round(month.total / 100), mode === "play");
  // The day being looked at (an index into month.points); null = at rest, on today.
  const [pick, setPick] = useState(null);
  const svg = useRef(null);
  // Touch: a finger has nothing to "leave" with, so the line goes back to
  // rest a moment after it lifts, or at once on a tap anywhere else.
  const [byTouch, setByTouch] = useState(false);
  const rest = useRef(0);
  const letGo = (e) => {
    if (e.pointerType === "mouse") return;
    clearTimeout(rest.current);
    rest.current = setTimeout(() => setPick(null), REST_MS);
  };
  useEffect(() => () => clearTimeout(rest.current), []);
  useEffect(() => {
    if (!byTouch || pick === null) return;
    const away = (e) => {
      if (svg.current?.contains(e.target)) return;
      clearTimeout(rest.current);
      setPick(null);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [byTouch, pick]);

  const daysInView = Math.max(month.lastPoints.length, 28, month.points.length);
  const top = Math.max(1, month.lastTotal, month.total);
  const x = (day) => PAD + ((day - 1) / Math.max(1, daysInView - 1)) * (W - PAD * 2);
  const y = (cum) => H - PAD - (cum / top) * (H - PAD * 2);
  const path = (pts) => pts.map((p, i) => `${i ? "L" : "M"}${x(p.day).toFixed(1)},${y(p.cum).toFixed(1)}`).join(" ");

  const n = month.points.length;
  const live = n > 1; // something to slide along
  const at = n ? Math.min(pick ?? n - 1, n - 1) : null;
  const point = at === null ? null : month.points[at];
  const lastOn = (day) => month.lastPoints[Math.min(day, month.lastPoints.length) - 1];
  const lastDay = (day) => Math.min(day, month.lastPoints.length);
  const lastPoint = point ? lastOn(point.day) : null;
  const thatDay = point ? point.cum - (at > 0 ? month.points[at - 1].cum : 0) : 0;
  const short = (label) => label.slice(0, 3);
  const soFar = (p) => `${short(month.label)} ${p.day} · ${money(p.cum)} so far`;
  const behind = (p, cents) => {
    const last = lastOn(p.day);
    return `${money(cents)} that day${last ? ` · ${short(month.lastLabel)} ${lastDay(p.day)}: ${money(last.cum)}` : ""}`;
  };
  const summary = `Earned so far: ${money(month.total)}. ${month.lastLabel}: ${money(month.lastTotal)} in all.`;

  // The day under the pointer (the line runs from day 1 to today).
  const dayAt = (e) => {
    const box = svg.current?.getBoundingClientRect();
    if (!box?.width) return null;
    const ux = ((e.clientX - box.left) / box.width) * W;
    const day = Math.round(1 + ((ux - PAD) / (W - PAD * 2)) * (daysInView - 1));
    return Math.max(0, Math.min(n - 1, day - month.points[0].day));
  };
  const onKeyDown = (e) => {
    clearTimeout(rest.current);
    const from = at ?? 0;
    let to = null;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") to = from + 1;
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") to = from - 1;
    else if (e.key === "PageUp") to = from + 7;
    else if (e.key === "PageDown") to = from - 7;
    else if (e.key === "Home") to = 0;
    else if (e.key === "End") to = n - 1;
    else if (e.key === "Escape" && pick !== null) return setPick(null);
    if (to === null) return;
    e.preventDefault();
    setPick(Math.max(0, Math.min(n - 1, to)));
  };
  // One tab stop for the whole line: a slider over the days so far.
  const slider = live
    ? {
        role: "slider",
        tabIndex: 0,
        "aria-label": `Earned by day in ${month.label}. Use the arrow keys to move between days.`,
        "aria-valuemin": month.points[0].day,
        "aria-valuemax": month.points[n - 1].day,
        "aria-valuenow": point.day,
        "aria-valuetext": `${soFar(point)}, ${behind(point, thatDay)}`,
        onKeyDown,
        onFocus: () => setPick((p) => p ?? n - 1),
        onBlur: () => setPick(null),
        onPointerDown: (e) => {
          clearTimeout(rest.current);
          setByTouch(e.pointerType !== "mouse");
          setPick(dayAt(e));
        },
        onPointerUp: letGo,
        onPointerCancel: letGo,
        onPointerMove: (e) => {
          // A mouse just by moving; a finger while it's down.
          if (e.pointerType === "mouse" || e.buttons || e.pressure > 0) setPick(dayAt(e));
        },
        onPointerLeave: (e) => {
          if (e.pointerType === "mouse") setPick(null);
        },
      }
    : { role: "img", "aria-label": summary };

  return (
    <section className={`card hf-card hf-month${mode === "play" ? " is-play" : ""}`} aria-label="This month">
      <div className="hf-card-head">
        <h2>{month.label}</h2>
        {tag || (month.examples ? <ExampleTag /> : moneyHref ? <Link href={moneyHref} className="small-text">Money →</Link> : null)}
      </div>
      <p className="hf-figure">
        ${shown.toLocaleString("en-US")}
        {month.changePct !== null && (
          <span className={month.changePct >= 0 ? "hf-chip is-up" : "hf-chip"}>
            {month.changePct >= 0 ? "↑" : "↓"} {Math.abs(month.changePct)}%
          </span>
        )}
      </p>
      <p className="hf-sub hf-sub-tight">Earned in {month.label}</p>
      {live && <p className="visually-hidden">{summary}</p>}
      <svg ref={svg} className={`hf-curve${live ? " is-live" : ""}${pick !== null ? " is-on" : ""}`} viewBox={`0 0 ${W} ${H}`} {...slider}>
        {/* Liquid gold: the line's metal and the wash under it (homeFill.css / gold.css). */}
        <defs>
          <linearGradient id="gx-line" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#8c6a2c" />
            <stop offset="0.55" stopColor="#d6b26a" />
            <stop offset="1" stopColor="#f6e7bf" />
          </linearGradient>
          <linearGradient id="gx-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#d6b26a" stopOpacity="0.32" />
            <stop offset="1" stopColor="#d6b26a" stopOpacity="0" />
          </linearGradient>
        </defs>
        {live && (
          <path
            className="hf-curve-area"
            d={`${path(month.points)} L${x(month.points[n - 1].day).toFixed(1)},${H - PAD} L${x(month.points[0].day).toFixed(1)},${H - PAD} Z`}
          />
        )}
        {month.lastPoints.length > 1 && <path className="hf-curve-last" d={path(month.lastPoints)} />}
        {live && <path className="hf-curve-glow" d={path(month.points)} pathLength="1" />}
        {live && <path className="hf-curve-this" d={path(month.points)} pathLength="1" />}
        {live && (
          <g className="hf-mark" aria-hidden="true">
            <line className="hf-mark-line" x1="0" x2="0" y1={PAD} y2={H - PAD} style={{ transform: `translate(${x(point.day).toFixed(1)}px, 0px)` }} />
            {lastPoint && (
              <g className="hf-mark-at hf-mark-last" style={{ transform: `translate(${x(lastDay(point.day)).toFixed(1)}px, ${y(lastPoint.cum).toFixed(1)}px)` }}>
                <circle r="3" />
              </g>
            )}
            <g className="hf-mark-at" style={{ transform: `translate(${x(point.day).toFixed(1)}px, ${y(point.cum).toFixed(1)}px)` }}>
              <circle className="hf-mark-ring" r="9" />
              <circle className="hf-mark-dot" r="4" />
            </g>
          </g>
        )}
      </svg>
      {/* The month's line at rest; a day's numbers while one is picked. */}
      <div className={`hf-read${live && pick !== null ? " is-on" : ""}`}>
        {/* Each sentence keeps to itself, so a narrow card breaks between
            them ("... vs October." / "$55 paid online as deposits."). */}
        <p className="hf-sub hf-read-rest">
          <span className="hf-sentence">
            {month.passedLastMonth
              ? `Best month yet vs ${month.lastLabel}.`
              : month.ahead && month.changePct !== null
                ? `Ahead of ${month.lastLabel}.`
                : month.changePct !== null
                  ? `${month.lastLabel} by now: ${money(month.lastSameDays)}.`
                  : " "}
          </span>
          {month.depositsCents > 0 && (
            <>
              {" "}
              <span className="hf-sentence hf-deposits">{money(month.depositsCents)} paid online as deposits.</span>
            </>
          )}
        </p>
        {live && (
          <div className="hf-read-pick" aria-hidden="true">
            <p className="hf-tip">{soFar(point)}</p>
            <p className="hf-read-more">{behind(point, thatDay)}</p>
          </div>
        )}
      </div>
    </section>
  );
}
