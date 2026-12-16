"use client";

// The forms on Money → Expenses, Mileage and Taxes (0089 SQL).
// A receipt goes straight from the phone to the pro's own private folder
// (photos are shrunk first, PDFs go as they are), then the expense is saved
// with where it went.
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import SubmitButton from "@/components/SubmitButton";
import FormMessage from "@/components/FormMessage";
import { createClient } from "@/lib/supabase/client";
import { DEMO_LOCKED } from "@/lib/demo";
import { shrinkPhoto } from "@/lib/shrinkPhoto";
import { EXPENSE_CATEGORIES, EXPENSE_METHODS, RECEIPT_MAX_BYTES, RECEIPT_TYPES, TAX_PAID_TO, formatRate } from "@/lib/taxes";
import { addTaxPayment, discardReceipt, saveExpense, saveMileageRate, saveTaxSettings, saveTrip } from "./taxActions";

const dollars = (cents) => (cents == null ? "" : (cents / 100).toFixed(2).replace(/\.00$/, ""));

async function uploadReceipt(userId, file) {
  let blob = file;
  let type = file.type;
  if (type !== "application/pdf") {
    try {
      blob = await shrinkPhoto(file, 2000);
      type = "image/jpeg";
    } catch {
      // Couldn't open it here (some phones' own formats): send it as it is
      // when it's a kind the folder takes.
      if (!RECEIPT_TYPES[type]) return { error: "That photo couldn't be opened. Please use a JPEG, PNG or PDF." };
    }
  }
  if (!RECEIPT_TYPES[type]) return { error: "Receipts can be a photo (JPEG, PNG, WebP) or a PDF." };
  if (blob.size > RECEIPT_MAX_BYTES) return { error: "That file is over 10 MB. Please use a smaller photo or PDF." };
  const path = `${userId}/${crypto.randomUUID()}.${RECEIPT_TYPES[type]}`;
  const { error } = await createClient().storage.from("receipts").upload(path, blob, { contentType: type, upsert: false });
  if (error) return { error: "The receipt didn't upload. Please check your connection and try again." };
  return { path };
}

// Add (no expense) or change (expense) one expense.
export function ExpenseForm({ userId, today, expense = null, receiptUrl = null, notePlaceholder = "", demo = false }) {
  const [state, setState] = useState(null);
  const [pending, startTransition] = useTransition();
  const [fileName, setFileName] = useState("");
  const [removeReceipt, setRemoveReceipt] = useState(false);
  const form = useRef(null);
  const editing = Boolean(expense);

  function submit(e) {
    e.preventDefault();
    // The shared demo never uploads (nothing would ever clean it up).
    if (demo) {
      setState({ error: DEMO_LOCKED });
      return;
    }
    const fd = new FormData(e.currentTarget);
    const file = fd.get("receipt");
    fd.delete("receipt");
    setState(null);
    startTransition(async () => {
      let uploaded = null;
      if (file && typeof file === "object" && file.size > 0) {
        const up = await uploadReceipt(userId, file);
        if (up.error) {
          setState({ error: up.error });
          return;
        }
        uploaded = up.path;
        fd.set("receipt_path", uploaded);
      }
      if (removeReceipt) fd.set("remove_receipt", "1");
      const result = await saveExpense(null, fd);
      if (result?.error && uploaded) await discardReceipt(uploaded);
      setState(result);
      if (result?.savedAt && !editing) {
        form.current?.reset();
        setFileName("");
      }
    });
  }

  return (
    <form ref={form} onSubmit={submit} className="stack mn-form tx-form">
      {editing && <input type="hidden" name="id" value={expense.id} />}
      <div className="mn-grid">
        <label>
          Date
          <input name="spent_on" type="date" defaultValue={expense?.spent_on || today} required />
        </label>
        <label>
          Amount
          <input name="amount" inputMode="decimal" placeholder="$0.00" defaultValue={dollars(expense?.amount_cents)} required />
        </label>
      </div>
      <label>
        Paid to
        <input name="paid_to" maxLength={100} placeholder="Like Sally Beauty or your suite owner" defaultValue={expense?.paid_to || ""} required />
      </label>
      <div className="mn-grid">
        <label>
          Category
          <select name="category" defaultValue={expense?.category || "supplies"}>
            {EXPENSE_CATEGORIES.map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label>
          Paid by
          <select name="method" defaultValue={expense?.method || "card"}>
            {EXPENSE_METHODS.map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label>
        Notes (optional)
        <input name="note" maxLength={300} placeholder={notePlaceholder} defaultValue={expense?.note || ""} />
      </label>
      <div className="tx-receipt">
        <label>
          Receipt (optional)
          <input
            name="receipt"
            type="file"
            accept="image/*,application/pdf"
            onChange={(e) => {
              setFileName(e.target.files?.[0]?.name || "");
              setRemoveReceipt(false);
            }}
          />
        </label>
        <p className="muted small-text">
          A photo or PDF, up to 10 MB. Only you can see it.
          {fileName ? ` Adding ${fileName}.` : ""}
        </p>
        {editing && expense.receipt_path && !fileName && (
          <p className="small-text">
            {receiptUrl && !removeReceipt && (
              <>
                <a href={receiptUrl} target="_blank" rel="noreferrer">
                  See the receipt
                </a>{" "}
              </>
            )}
            <label className="check-row tx-inline-check">
              <input type="checkbox" checked={removeReceipt} onChange={(e) => setRemoveReceipt(e.target.checked)} />
              <span>Remove the receipt</span>
            </label>
          </p>
        )}
      </div>
      <button type="submit" className="button" disabled={pending}>
        {pending ? "Saving..." : editing ? "Save changes" : "Save expense"}
      </button>
      <FormMessage state={state} />
    </form>
  );
}

// Add (no trip) or change (trip) one drive.
export function TripForm({ today, trip = null, rateText }) {
  const [state, action] = useActionState(saveTrip, null);
  const form = useRef(null);
  useEffect(() => {
    if (state?.savedAt && !trip) form.current?.reset();
  }, [state?.savedAt, trip]);
  return (
    <form action={action} ref={form} className="stack mn-form tx-form">
      {trip && <input type="hidden" name="id" value={trip.id} />}
      <div className="mn-grid">
        <label>
          Date
          <input name="trip_on" type="date" defaultValue={trip?.trip_on || today} required />
        </label>
        <label>
          Miles
          <input name="miles" inputMode="decimal" placeholder="12.5" defaultValue={trip ? String(Number(trip.miles)) : ""} required />
        </label>
      </div>
      <div className="mn-grid">
        <label>
          From
          <input name="from_place" maxLength={120} placeholder="Home" defaultValue={trip?.from_place || ""} required />
        </label>
        <label>
          To
          <input name="to_place" maxLength={120} placeholder="Sally Beauty" defaultValue={trip?.to_place || ""} required />
        </label>
      </div>
      <label>
        Reason
        <input name="reason" maxLength={200} placeholder="Supply run, a house call, a class" defaultValue={trip?.reason || ""} required />
      </label>
      {!trip && <p className="muted small-text">Worked out at {rateText} a mile. Drives to and from your usual workplace don&apos;t count.</p>}
      <SubmitButton pendingText="Saving...">{trip ? "Save changes" : "Save trip"}</SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}

export function MileageRateForm({ rate }) {
  const [state, action] = useActionState(saveMileageRate, null);
  return (
    <form action={action} className="tx-inline-form">
      <label>
        Rate per mile ($)
        <input name="mileage_rate" inputMode="decimal" defaultValue={formatRate(rate).slice(1)} />
      </label>
      <SubmitButton className="button small secondary" pendingText="Saving...">
        Save rate
      </SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}

export function TaxSettingsForm({ percent, remindersOn }) {
  const [state, action] = useActionState(saveTaxSettings, null);
  return (
    <form action={action} className="stack tx-settings">
      <label className="tx-percent">
        Set aside for taxes (%)
        <input name="tax_set_aside_percent" type="number" min={0} max={60} step={1} inputMode="numeric" defaultValue={percent} />
      </label>
      <label className="check-row">
        <input type="checkbox" name="tax_reminders_on" defaultChecked={remindersOn} />
        <span>
          <strong>Email me a week before each due date</strong>
          <br />
          <span className="muted small-text">
            One email 7 days before Apr 15, Jun 15, Sep 15 and Jan 15, with what you&apos;ve set aside for that quarter. Off unless you
            turn it on. Skipped when you&apos;ve already logged a payment to the IRS for that quarter.
          </span>
        </span>
      </label>
      <SubmitButton className="button small" pendingText="Saving...">
        Save
      </SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}

export function TaxPaymentForm({ taxYear, quarter, today, suggestedCents }) {
  const [state, action] = useActionState(addTaxPayment, null);
  const form = useRef(null);
  useEffect(() => {
    if (state?.savedAt) form.current?.reset();
  }, [state?.savedAt]);
  return (
    <form action={action} ref={form} className="stack mn-form tx-form">
      <input type="hidden" name="tax_year" value={taxYear} />
      <input type="hidden" name="quarter" value={quarter} />
      <div className="mn-grid">
        <label>
          Amount paid
          <input name="amount" inputMode="decimal" placeholder={suggestedCents ? `$${dollars(suggestedCents)}` : "$0.00"} required />
        </label>
        <label>
          Date paid
          <input name="paid_on" type="date" defaultValue={today} required />
        </label>
      </div>
      <div className="mn-grid">
        <label>
          Paid to
          <select name="paid_to" defaultValue="federal">
            {TAX_PAID_TO.map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label>
          Confirmation number (optional)
          <input name="confirmation" maxLength={60} autoComplete="off" />
        </label>
      </div>
      <SubmitButton pendingText="Saving...">Log payment</SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}
