// The Refunds tab on Money (/dashboard/money?tab=refunds): paid deposits the
// pro can refund, and ones already refunded. Refunding goes through the one
// refund path (RefundDepositButton → refundBookingDeposit in
// bookings/actions.js), and lib/refunds.js applies the same rules it does,
// so nothing is offered that it would refuse. Read only: the database's
// security rules keep it to the pro's own bookings.
//
// Not tied to the period picker: a deposit stays refundable whatever month
// you're looking at, so both lists cover any date.
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { formatPrice } from "@/lib/money";
import { formatDate } from "@/lib/availability";
import { paymentsConfigured } from "@/lib/stripe";
import { DEPOSIT_FEE_FIXED_CENTS, DEPOSIT_FEE_PERCENT } from "@/lib/plans";
import { DEMO_LOCKED } from "@/lib/demo";
import { exampleData, examplesOn } from "@/lib/examples";
import { getMyTemplate } from "@/lib/templates/server";
import { REFUND_COLS, REFUND_STATUSES, splitRefunds, visitState } from "@/lib/refunds";
import { ExampleTag } from "@/components/dash/Example";
import EmptyState from "@/components/dash/EmptyState";
import RefundDepositButton from "../bookings/RefundDepositButton";

const REFUNDED_SHOWN = 50;

export default async function RefundsBody({ userId, today, tz, demo }) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("bookings")
    .select(REFUND_COLS)
    .in("deposit_status", REFUND_STATUSES)
    .gt("deposit_cents", 0)
    .order("deposit_paid_at", { ascending: false, nullsFirst: false })
    .limit(1000);
  const rows = data || [];
  let { refundable, refunded } = splitRefunds(rows);

  // Example data (lib/examples.js), only until there's a real deposit here.
  // Shown read-only: no refund button.
  const examples = !error && rows.length === 0 && (await examplesOn(supabase, userId));
  if (examples) {
    refundable = exampleData(today, await getMyTemplate()).bookings.filter((b) => b.deposit_status === "paid" && b.deposit_cents > 0);
  }

  return (
    <RefundsView
      refundable={refundable}
      refunded={refunded}
      examples={examples}
      error={Boolean(error)}
      demo={demo}
      ready={paymentsConfigured()}
      today={today}
      tz={tz}
    />
  );
}

// What the tab shows, from rows already loaded.
export function RefundsView({ refundable, refunded, examples, error, demo, ready, today, tz }) {
  const paidDay = (iso) =>
    iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: tz || "America/Chicago" }) : null;

  return (
    <>
      {error && <p className="message error">Couldn&apos;t load deposits just now. Try again in a minute.</p>}

      <section className="card">
        <h2>Deposits you can refund</h2>
        <p className="muted small-text">
          A refund sends the whole deposit back to the client&apos;s card (5 to 10 business days) and comes out of your
          Stripe balance. Clientele&apos;s fee ({DEPOSIT_FEE_PERCENT}% + {DEPOSIT_FEE_FIXED_CENTS}¢) isn&apos;t returned.
          The booking itself doesn&apos;t change. You can also refund from a booking&apos;s details in{" "}
          <Link href="/dashboard/bookings">Bookings</Link>.
        </p>
        {examples && (
          <p className="examples-note">These are example deposits. They go away once clients pay real ones.</p>
        )}
        {demo && <p className="message info small-text">{DEMO_LOCKED}</p>}
        {!demo && !ready && !examples && refundable.length > 0 && (
          <p className="message info small-text">Deposits aren&apos;t set up on this site, so nothing can be refunded here.</p>
        )}
        {refundable.length === 0 ? (
          <EmptyState
            icon="check"
            title="No paid deposits to refund right now"
            text="Deposits clients pay show up here, past and upcoming, any date."
          />
        ) : (
          <ul className="rq-list">
            {refundable.map((b) => {
              const state = visitState(b, today);
              const paid = paidDay(b.deposit_paid_at);
              return (
                <li key={b.id} className="mn-row">
                  <p className="rq-head">
                    <span>
                      {b.client_name}
                      {b.example && (
                        <>
                          {" "}
                          <ExampleTag />
                        </>
                      )}
                    </span>
                    <strong>{formatPrice(b.deposit_cents)}</strong>
                  </p>
                  <p className="muted small-text">
                    {b.service_name}, {formatDate(b.booking_date)}. {state}.
                    {paid ? ` Deposit paid ${paid}.` : ""}
                  </p>
                  {!b.example && !demo && ready && (
                    <div className="refund-row">
                      <RefundDepositButton
                        id={b.id}
                        clientName={b.client_name}
                        depositCents={b.deposit_cents}
                        stillBooked={b.status === "confirmed" && b.booking_date >= today}
                      />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="card">
        <h2>Refunded</h2>
        {refunded.length === 0 ? (
          <p className="muted small-text">No refunds yet. Deposits you refund show here, so you can see they went through.</p>
        ) : (
          <>
            <p className="muted small-text">
              {formatPrice(refunded.reduce((a, b) => a + b.deposit_cents, 0))} refunded across {refunded.length}{" "}
              {refunded.length === 1 ? "deposit" : "deposits"}
              {refunded.length > REFUNDED_SHOWN ? `. The latest ${REFUNDED_SHOWN} are shown` : ""}.
            </p>
            <ul className="rq-list">
              {refunded.slice(0, REFUNDED_SHOWN).map((b) => {
                const paid = paidDay(b.deposit_paid_at);
                return (
                  <li key={b.id} className="mn-row">
                    <p className="rq-head">
                      <span>{b.client_name}</span>
                      <strong>{formatPrice(b.deposit_cents)}</strong>
                    </p>
                    <p className="muted small-text">
                      <span className="badge">{b.deposit_status === "refund_pending" ? "Refund in progress" : "Refunded"}</span>{" "}
                      {b.service_name}, {formatDate(b.booking_date)}.
                      {paid ? ` Deposit paid ${paid}.` : ""}
                    </p>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>
    </>
  );
}
