"use client";

// The search and quick actions panel (Cmd/Ctrl+K, the "Search…" pill, or
// the phone's "+"). Typing finds, in groups:
//   - pages, tabs and settings by name or everyday words ("refund", "hours",
//     "logo"), searched right here from lib/searchIndex.js
//   - the pro's clients by name (loaded once when the panel opens)
//   - their bookings (by name, service or a date like "dec 5" or "friday"),
//     services, gift cards, payment links, packages and reviews: one
//     read-only server action, 200ms after typing stops; older answers are
//     dropped when a newer search has started
//   - the quick "Add" actions
// A combobox: arrows move through every group, Enter opens, Esc closes.
import { useEffect, useMemo, useRef, useState } from "react";
import { normalize, scoreEntry, searchEntries, SUGGESTED_IDS } from "@/lib/searchIndex";
import { Icon } from "./Icon";

const DATA_GROUPS = [
  ["bookings", "Bookings", "calendar"],
  ["services", "Services", "settings"],
  ["gifts", "Gift cards", "gift"],
  ["links", "Payment links", "money"],
  ["packages", "Packages", "gift"],
  ["reviews", "Reviews", "reviews"],
];
const RECENT_KEY = "cl-search-recent";
const DEBOUNCE = 200;

function readRecent() {
  try {
    const list = JSON.parse(window.localStorage.getItem(RECENT_KEY) || "[]");
    return Array.isArray(list) ? list.filter((x) => x && typeof x.href === "string" && x.href.startsWith("/")).slice(0, 3) : [];
  } catch {
    return [];
  }
}

// Only pages and settings are remembered: never a client, booking, review or
// package (their labels carry clients' names, and a salon device is shared).
function remember(item, index) {
  if (!item.href?.startsWith("/") || item.share || item.assistant) return;
  if (!index.some((e) => e.id === item.id && e.href === item.href)) return;
  try {
    const next = [{ href: item.href, label: item.label, where: item.where || "", icon: item.icon || "search" }, ...readRecent().filter((x) => x.href !== item.href)];
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(next.slice(0, 3)));
  } catch {
    // No storage (private window): nothing to remember.
  }
}

export default function QuickSearch({ mode, actions, index, clientsWord = "Clients", packagesOn = true, loadClients, search, onGo, onClose }) {
  const [q, setQ] = useState("");
  const [at, setAt] = useState(0);
  const [clients, setClients] = useState([]);
  const [found, setFound] = useState({ term: "", groups: null });
  const [recent, setRecent] = useState([]);
  const input = useRef(null);
  const latest = useRef(0);
  const term = q.trim();
  const isAll = mode === "all";

  // Clients to jump to, and recent picks (when the search opens).
  useEffect(() => {
    if (!isAll) return;
    setRecent(readRecent());
    let live = true;
    loadClients?.()
      .then((c) => live && setClients(c || []))
      .catch(() => {});
    input.current?.focus();
    return () => {
      live = false;
    };
  }, [isAll, loadClients]);

  // The pro's own things: once typing pauses; a newer search wins.
  useEffect(() => {
    const ticket = ++latest.current;
    if (!isAll || !search || term.length < 2) return;
    const timer = setTimeout(() => {
      search(term)
        .then((groups) => ticket === latest.current && setFound({ term, groups }))
        .catch(() => ticket === latest.current && setFound({ term, groups: {} }));
    }, DEBOUNCE);
    return () => clearTimeout(timer);
  }, [term, isAll, search]);

  const groups = useMemo(() => {
    const out = [];
    const actionKind = (a) => (a.share ? "Share" : a.assistant ? "Ask" : "Add");
    if (!isAll) {
      out.push({ key: "actions", label: null, items: actions.map((a) => ({ ...a, kind: actionKind(a) })) });
      return out;
    }
    const actionHrefs = new Set(actions.map((a) => a.href));
    if (!term) {
      const picks = recent.map((r) => ({ ...r, kind: "Recent" }));
      for (const id of SUGGESTED_IDS) {
        const e = index.find((x) => x.id === id);
        if (e && !picks.some((p) => p.href === e.href)) picks.push({ ...e, kind: e.where });
      }
      const share = actions.find((a) => a.share);
      if (share) picks.push({ ...share, label: "Share my link", kind: "Share" });
      out.push({ key: "suggested", label: recent.length ? "Recent and suggested" : "Suggested", items: picks });
      out.push({ key: "actions", label: "Actions", items: actions.filter((a) => !a.share).map((a) => ({ ...a, kind: actionKind(a) })) });
      return out;
    }
    // Pages and settings (an "Add" that's also an action shows once, as the action).
    const pages = searchEntries(index, term, 6).filter((e) => !actionHrefs.has(e.href));
    out.push({ key: "pages", label: "Pages and settings", items: pages.map((e) => ({ ...e, kind: e.where })) });
    const n = normalize(term);
    const people = n
      ? clients
          .map((c) => ({ c, name: normalize(c.name) }))
          .filter((x) => x.name.includes(n))
          .sort((a, b) => Number(!a.name.startsWith(n)) - Number(!b.name.startsWith(n)))
          .slice(0, 5)
      : [];
    out.push({
      key: "clients",
      label: clientsWord,
      items: people.map(({ c }) => ({ href: `/dashboard/clients?client=${c.id}`, label: c.name, icon: "clients", kind: "" })),
    });
    const data = found.term === term ? found.groups || {} : {};
    for (const [key, label, icon] of DATA_GROUPS) {
      if (key === "packages" && !packagesOn) continue;
      out.push({ key, label, items: (data[key] || []).slice(0, 5).map((x) => ({ ...x, icon, kind: x.detail || "" })) });
    }
    const acts = actions
      .map((a, i) => ({ a, i, s: scoreEntry({ label: a.label, where: "", keywords: a.keywords || "" }, term) }))
      .filter((x) => x.s > 0)
      .sort((x, y) => y.s - x.s || x.i - y.i)
      .map(({ a }) => ({ ...a, kind: actionKind(a) }));
    out.push({ key: "actions", label: "Actions", items: acts });
    return out.filter((g) => g.items.length);
  }, [isAll, term, actions, index, recent, clients, clientsWord, found, packagesOn]);

  const list = useMemo(() => groups.flatMap((g) => g.items), [groups]);
  const waiting = isAll && term.length >= 2 && found.term !== term;
  const empty = isAll && term && list.length === 0 && !waiting;

  useEffect(() => setAt(0), [term]);
  useEffect(() => {
    if (at > list.length - 1) setAt(Math.max(0, list.length - 1));
  }, [list.length, at]);
  useEffect(() => {
    if (!isAll) return;
    document.getElementById(`qs-opt-${at}`)?.scrollIntoView?.({ block: "nearest" });
  }, [at, isAll]);

  const pick = (x) => {
    remember(x, index);
    onGo(x);
  };
  const onKey = (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setAt((i) => Math.min(list.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setAt((i) => Math.max(0, i - 1));
    } else if (e.key === "Home" && e.ctrlKey) {
      e.preventDefault();
      setAt(0);
    } else if (e.key === "End" && e.ctrlKey) {
      e.preventDefault();
      setAt(Math.max(0, list.length - 1));
    } else if (e.key === "Enter" && list[at]) {
      e.preventDefault();
      pick(list[at]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    }
  };

  let n = -1;
  const row = (x) => {
    n += 1;
    const i = n;
    const inner = (
      <>
        <span className="sh-quick-ico">
          <Icon name={x.kind === "Add" ? "plus" : x.icon || "search"} size={16} />
        </span>
        <span className="sh-quick-label">{x.label}</span>
        <span className="sh-quick-kind">{x.kind === "Add" ? "" : x.kind}</span>
      </>
    );
    const key = `${x.href}${x.label}${i}`;
    if (!isAll) {
      // The "+" menu: plain buttons (no search box to steer from).
      return (
        <li key={key}>
          <button type="button" className={i === at ? "sh-quick-item active" : "sh-quick-item"} onMouseEnter={() => setAt(i)} onClick={() => pick(x)}>
            {inner}
          </button>
        </li>
      );
    }
    return (
      <div
        key={key}
        id={`qs-opt-${i}`}
        role="option"
        aria-selected={i === at}
        className={i === at ? "sh-quick-item active" : "sh-quick-item"}
        onMouseEnter={() => setAt(i)}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => pick(x)}
      >
        {inner}
      </div>
    );
  };

  return (
    <div className="sh-layer sh-quick-layer" role="dialog" aria-modal="true" aria-label={isAll ? "Search" : "Quick actions"}>
      <button type="button" className="sh-scrim" aria-label="Close" onClick={onClose} />
      <div className={isAll ? "sh-quick" : "sh-quick is-actions"}>
        <span className="sh-handle" aria-hidden="true" />
        {isAll ? (
          <div className="sh-quick-search">
            <Icon name="search" size={18} />
            <input
              ref={input}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={onKey}
              placeholder="Search clients, bookings, settings…"
              aria-label="Search clients, bookings, settings and pages"
              role="combobox"
              aria-expanded="true"
              aria-controls="qs-list"
              aria-autocomplete="list"
              aria-activedescendant={list[at] ? `qs-opt-${at}` : undefined}
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="go"
            />
            <button type="button" className="sh-top-btn" aria-label="Close" onClick={onClose}>
              <Icon name="close" size={20} />
            </button>
          </div>
        ) : (
          <p className="sh-quick-title">Quick actions</p>
        )}
        {isAll ? (
          <div className="sh-quick-list" id="qs-list" role="listbox" aria-label="Results">
            {groups.map((g) => (
              <div key={g.key} role="group" aria-labelledby={`qs-g-${g.key}`} className="sh-quick-group">
                <div className="sh-quick-group-label" id={`qs-g-${g.key}`}>
                  {g.label}
                </div>
                {g.items.map(row)}
              </div>
            ))}
            {empty && (
              <p className="sh-quick-empty">
                Nothing matches “{term}”. Try a {clientsWord === "Clients" ? "client" : clientsWord.toLowerCase().replace(/s$/, "")}&apos;s name, a service, or a word like refund or hours.
              </p>
            )}
            {waiting && list.length === 0 && <p className="sh-quick-empty">Searching…</p>}
          </div>
        ) : (
          <ul className="sh-quick-list">{groups.flatMap((g) => g.items).map(row)}</ul>
        )}
        <p className="sh-sr" aria-live="polite">
          {isAll && term ? (waiting ? "Searching" : `${list.length} ${list.length === 1 ? "result" : "results"}`) : ""}
        </p>
      </div>
    </div>
  );
}
