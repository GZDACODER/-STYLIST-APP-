"use client";
// Admin → Workflows: the two diagrams (docs/diagrams/) as tabs, each in a
// sandboxed iframe (scripts only, no access to the site), with a link to
// open it full screen. Arrow keys, Home and End move between the tabs.
import { useRef, useState } from "react";
import { DIAGRAMS, DIAGRAM_NAMES, diagramHref } from "@/lib/diagrams";

export default function DiagramTabs() {
  const [active, setActive] = useState(DIAGRAM_NAMES[0]);
  const tabs = useRef({});

  function onKeyDown(e) {
    const i = DIAGRAM_NAMES.indexOf(active);
    const last = DIAGRAM_NAMES.length - 1;
    const to = { ArrowRight: i === last ? 0 : i + 1, ArrowLeft: i === 0 ? last : i - 1, Home: 0, End: last }[e.key];
    if (to == null) return;
    e.preventDefault();
    const name = DIAGRAM_NAMES[to];
    setActive(name);
    tabs.current[name]?.focus();
  }

  const d = DIAGRAMS[active];
  const src = diagramHref(active);

  return (
    <section className="wf-diagrams" aria-label="Diagrams">
      <div className="cr-tabs wf-dtabs" role="tablist" aria-label="Diagrams" onKeyDown={onKeyDown}>
        {DIAGRAM_NAMES.map((name) => (
          <button
            key={name}
            ref={(el) => {
              tabs.current[name] = el;
            }}
            type="button"
            role="tab"
            id={`wf-tab-${name}`}
            aria-selected={active === name}
            aria-controls="wf-panel"
            tabIndex={active === name ? 0 : -1}
            className={active === name ? "cr-tab active" : "cr-tab"}
            onClick={() => setActive(name)}
          >
            {DIAGRAMS[name].label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id="wf-panel" aria-labelledby={`wf-tab-${active}`}>
        <div className="wf-dbar">
          <p className="muted small-text">Live status is above. The diagrams show how each process works and its schedule.</p>
          <a href={src} target="_blank" rel="noopener noreferrer" className="button small secondary">
            Open full screen<span className="visually-hidden"> ({d.label}, new tab)</span>
          </a>
        </div>
        <iframe key={active} src={src} title={`${d.label}: ${d.title}`} className="wf-frame" sandbox="allow-scripts" referrerPolicy="no-referrer" />
      </div>
    </section>
  );
}
