"use client";

// A visit's tip on Wrap up (roadmap phase 3). Shows the tip with "Change",
// or "Add a tip" when there's none. Saved in Money as a Tip linked to the
// visit, apart from the service price, so it's never counted twice.
import { useState, useTransition } from "react";
import { formatPrice } from "@/lib/money";
import { METHODS, METHOD_LABEL } from "@/lib/moneyTab";
import { setVisitTip } from "./actions";

const dollars = (cents) => (cents ? (cents / 100).toFixed(2).replace(/\.00$/, "") : "");

export default function TipForm({ bookingId, tip }) {
  const [editing, setEditing] = useState(false);
  const [amount, setAmount] = useState(dollars(tip?.amount_cents));
  const [method, setMethod] = useState(tip?.method && tip.method !== "link" ? tip.method : "cash");
  const [error, setError] = useState(null);
  const [pending, startTransition] = useTransition();

  function save(e) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await setVisitTip(bookingId, amount, method);
      if (result?.error) setError(result.error);
      else setEditing(false);
    });
  }

  if (!editing) {
    return (
      <div className="visit-note tx-tip">
        {tip?.amount_cents > 0 && (
          <p className="small-text">
            Tip: <strong>{formatPrice(tip.amount_cents)}</strong>, {METHOD_LABEL[tip.method] || "Other"}.
          </p>
        )}
        <button
          type="button"
          className="link-button quiet-link"
          onClick={() => {
            setAmount(dollars(tip?.amount_cents));
            setError(null);
            setEditing(true);
          }}
        >
          {tip?.amount_cents > 0 ? "Change tip" : "Add a tip"}
        </button>
      </div>
    );
  }

  return (
    <form className="visit-note-form tx-tip-form" onSubmit={save}>
      <div className="mn-grid">
        <label>
          Tip ($)
          <input type="text" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="e.g. 15" autoFocus />
        </label>
        <label>
          Paid by
          <select value={method} onChange={(e) => setMethod(e.target.value)}>
            {METHODS.map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="muted small-text">Kept apart from the service price in Money and Taxes. Leave it empty to remove the tip.</p>
      <div className="confirm-actions">
        <button type="button" className="button small secondary" onClick={() => setEditing(false)} disabled={pending}>
          Cancel
        </button>
        <button type="submit" className="button small" disabled={pending}>
          {pending ? "Saving..." : "Save tip"}
        </button>
      </div>
      {error && <p className="message error">{error}</p>}
    </form>
  );
}
