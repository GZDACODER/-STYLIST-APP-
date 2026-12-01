"use client";

// Home > This week: how full the week is (booked minutes against the
// openings' minutes), a bar per day, Mon to Sun. Hover, tap or arrow-key to
// a day for what's behind it (how many are booked, who and when, the time
// still open); a small marker glides to the day. Tap it again (or click, or
// press Enter) to open the calendar.
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ExampleTag } from "@/components/dash/Example";
import { useCountUp, useEntrance } from "./useEntrance";
import "./homeFill.css";

// Minutes → "6", "6.5" hours (nearest half hour).
const hours = (m) => {
  const h = Math.round((m / 60) * 2) / 2;
  return Number.isInteger(h) ? String(h) : h.toFixed(1);
};

// "14:30" → "2:30 PM".
const clock = (t) => {
  const [h, m] = String(t).split(":").map(Number);
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m || 0).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
};

// Visits named in a day's readout; the rest are "+N more". Phones have room
// for one fewer (homeFill.css swaps .hf-visit-wide for .hf-visit-narrow).
const SHOWN = 3;

// calendarHref={null}: a tap only shows the day's numbers (the landing page's
// live demo). tag: shown in the card head instead of the Example tag.
// everyVisit: play the entrance on every visit (the landing page).
export default function WeekMeter({ week, today, calendarHref = "/dashboard/bookings", tag = null, everyVisit = false }) {
  const router = useRouter();
  const mode = useEntrance(today, { everyVisit });
  const pct = useCountUp(week.pct, mode === "play");
  const [tip, setTip] = useState(null);
  // The day last looked at: its words stay while the readout fades back.
  const [last, setLast] = useState(null);
  if (tip !== null && tip !== last) setLast(tip);
  const [touch, setTouch] = useState(false);
  // Touch: the first tap shows a day's numbers, a second tap on the same day
  // opens the calendar. Mouse (hover already shows them) and keyboard open it
  // straight away. Focus alone never "arms" the second tap.
  const pointer = useRef(null);
  const tapped = useRef(null);
  const bars = useRef([]);
  const pick = (i) => {
    if (!calendarHref) return setTip(i);
    if (pointer.current === "touch" || pointer.current === "pen") {
      if (tapped.current === i) return router.push(calendarHref);
      tapped.current = i;
      setTouch(true);
      return setTip(i);
    }
    router.push(calendarHref);
  };
  const clear = () => {
    setTip(null);
    tapped.current = null;
  };
  // Arrow keys walk the days (one tab stop for the seven bars); Esc lets go.
  const todayAt = week.days.findIndex((d) => d.isToday);
  const stop = tip ?? (todayAt >= 0 ? todayAt : 0);
  const onKeyDown = (e) => {
    // A key is never a finger: an earlier touch that turned into a scroll
    // mustn't make Enter act like a first tap.
    pointer.current = null;
    const n = week.days.length;
    const at = tip ?? stop;
    let to = null;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") to = Math.min(n - 1, at + 1);
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") to = Math.max(0, at - 1);
    else if (e.key === "Home") to = 0;
    else if (e.key === "End") to = n - 1;
    else if (e.key === "Escape" && tip !== null) return clear();
    if (to === null) return;
    e.preventDefault();
    bars.current[to]?.focus();
  };

  const full = week.pct >= 100 && week.offeredMin > 0;
  const none = week.offeredMin === 0 && week.bookedMin === 0;
  const dayText = (d) =>
    d.past
      ? `${d.label}, ${d.bookedCount} booked` // past: its open time is gone
      : `${d.label}, ${d.bookedCount} booked${d.hasOpenings ? `, ${hours(Math.max(0, d.offeredMin - d.bookedMin))} hours open` : ", no open times"}`;
  // Who's in that day: "10:00 AM Maya Jones". Rows without names (the
  // landing page's sample) just give the times.
  const visitsOf = (d) => d.visits || [];
  const visitText = (v) => `${clock(v.time)}${v.name ? ` ${v.name}` : ""}`;
  const dayLabel = (d) => {
    const v = visitsOf(d);
    return v.length ? `${dayText(d)}. ${v.map(visitText).join(", ")}` : dayText(d);
  };
  const readDay = last === null ? null : week.days[last];
  const readVisits = readDay ? visitsOf(readDay) : [];

  return (
    <section className={`card hf-card hf-week${mode === "play" ? " is-play" : ""}${full ? " is-full" : ""}`} aria-label="This week">
      <div className="hf-card-head">
        <h2>This week</h2>
        {tag || (week.examples && <ExampleTag />)}
      </div>
      <p className="hf-figure">
        {pct}%<span className="hf-figure-unit">booked</span>
      </p>
      <div
        className={`hf-bars${tip !== null ? " has-tip" : ""}`}
        role="group"
        aria-label="Each day this week. Use the arrow keys to move between days."
        // Mouse only: a finger "leaves" the moment it lifts, and the day it
        // tapped should stay.
        onPointerLeave={(e) => {
          if (e.pointerType === "mouse") clear();
        }}
        onKeyDown={onKeyDown}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) clear();
        }}
      >
        {week.days.map((d, i) => (
          <button
            key={d.date}
            ref={(el) => {
              bars.current[i] = el;
            }}
            type="button"
            tabIndex={i === stop ? 0 : -1}
            className={`hf-bar${d.past ? " is-past" : ""}${d.isToday ? " is-today" : ""}${d.hasOpenings ? "" : " is-empty"}${tip === i ? " is-tip" : ""}`}
            style={{ "--h": `${d.hasOpenings || d.bookedMin ? Math.max(d.pct, 4) : 0}%`, "--i": i }}
            aria-label={dayLabel(d)}
            onPointerDown={(e) => {
              pointer.current = e.pointerType;
            }}
            onPointerCancel={() => {
              pointer.current = null;
            }}
            onPointerEnter={(e) => {
              if (e.pointerType === "mouse") setTip(i);
            }}
            onFocus={() => setTip(i)}
            onClick={() => {
              pick(i);
              pointer.current = null;
            }}
          >
            <span className="hf-bar-track">
              <span className="hf-bar-fill" />
            </span>
            <span className="hf-bar-label">{d.label}</span>
          </button>
        ))}
        {/* The marker under the day being looked at; it glides between days. */}
        <span className="hf-bars-mark" style={{ "--at": tip ?? last ?? stop }} aria-hidden="true" />
      </div>
      {/* The week's line at rest; a day's numbers while one is picked. */}
      <div className={`hf-read${tip !== null ? " is-on" : ""}`}>
        <p className="hf-sub hf-read-rest">
          {full
            ? "Fully booked this week."
            : none
              ? "No open times this week."
              : // Open time is shown in hours (spec allows hours instead of start times).
                `${week.bookedCount} booked, ${hours(week.openMinLeft)} hours still open.`}
        </p>
        <div className="hf-read-pick">
          <p className="hf-tip" aria-live="polite">
            {tip !== null && readDay ? `${dayText(readDay)}.${calendarHref && touch ? " Tap again to open your calendar." : ""}` : "\u00a0"}
          </p>
          {readVisits.length > 0 && (
            <p className="hf-read-more" aria-hidden="true">
              {readVisits.slice(0, SHOWN).map((v, i) => (
                <span key={`${readDay.date}-${i}`} className={i === SHOWN - 1 ? "hf-visit hf-visit-wide" : "hf-visit"}>
                  <b>{clock(v.time)}</b>
                  {v.name ? ` ${v.name.split(" ")[0]}` : ""}
                </span>
              ))}
              {readVisits.length > SHOWN && <span className="hf-visit hf-visit-wide">+{readVisits.length - SHOWN} more</span>}
              {readVisits.length >= SHOWN && <span className="hf-visit hf-visit-narrow">+{readVisits.length - SHOWN + 1} more</span>}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
