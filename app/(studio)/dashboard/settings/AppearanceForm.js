"use client";

// Settings > Appearance: light, dark, or the same as this device. Saved on
// this device only (localStorage), and applied straight away. When the
// browser won't store it (private browsing, blocked site data), the choice
// still applies and the status says it lasts until the page is closed.
import { useEffect, useState } from "react";
import { THEME_KEY } from "../theme";

const CHOICES = [
  { value: "device", label: "Same as this device", note: "Light by day, dark when your phone or computer is set to dark." },
  { value: "light", label: "Light", note: "Stone paper and ink." },
  { value: "dark", label: "Dark", note: "Charcoal, with stone words." },
];

function apply(value) {
  const root = document.documentElement;
  if (value === "light" || value === "dark") root.setAttribute("data-db-theme", value);
  else root.removeAttribute("data-db-theme");
}

export default function AppearanceForm() {
  const [value, setValue] = useState("device");
  // "saved", "blocked" (this browser won't keep it), or null.
  const [status, setStatus] = useState(null);

  useEffect(() => {
    try {
      const t = window.localStorage.getItem(THEME_KEY);
      if (t === "light" || t === "dark") setValue(t);
    } catch {
      // Storage blocked: the device setting it is.
    }
  }, []);

  const choose = (v) => {
    setValue(v);
    apply(v);
    try {
      if (v === "device") window.localStorage.removeItem(THEME_KEY);
      else window.localStorage.setItem(THEME_KEY, v);
      setStatus("saved");
    } catch {
      // Private browsing or blocked site data: it still applies, until the page closes.
      setStatus("blocked");
    }
  };

  return (
    <section className="card ap-card" aria-labelledby="ap-title">
      <h2 id="ap-title">Light or dark</h2>
      <p className="muted small-text">Saved on this device only, so your phone and your computer can differ.</p>
      <fieldset className="ap-choices">
        <legend className="visually-hidden">Appearance</legend>
        {CHOICES.map((c) => (
          <label key={c.value} className={value === c.value ? "ap-choice is-on" : "ap-choice"}>
            <input type="radio" name="appearance" value={c.value} checked={value === c.value} onChange={() => choose(c.value)} />
            <span className={`ap-swatch ap-swatch-${c.value}`} aria-hidden="true" />
            <span className="ap-text">
              <span className="ap-label">{c.label}</span>
              <span className="ap-note">{c.note}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <p className="muted small-text ap-status" role="status">
        {status === "saved"
          ? "Saved on this device."
          : status === "blocked"
            ? "Can't remember this on this device, so it lasts until you close the page."
            :" "}
      </p>
    </section>
  );
}
