// Money → Taxes (0089 SQL): the year month by month (services, tips,
// other income, expenses, mileage, profit), how much to set aside, the four
// quarterly estimated tax dates with what's been paid, and the year-end
// download for a tax preparer. Not tax advice, and it says so.
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { formatPrice } from "@/lib/money";
import { nextDue, shortDay, taxYearSummary, TAX_PAID_TO_LABEL, RECEIPT_LINK_DAYS } from "@/lib/taxes";
import { loadMoneySettings, loadTaxYear } from "@/lib/taxData";
import { exampleMoney, exampleReportData, examplesOn } from "@/lib/examples";
import { ExampleTag } from "@/components/dash/Example";
import SubmitButton from "@/components/SubmitButton";
import PageGuide from "@/components/guide/PageGuide";
import { TaxPaymentForm, TaxSettingsForm } from "./TaxForms";
import { deleteTaxPayment } from "./taxActions";

const NOT_ADVICE = "Not tax advice. Ask your tax preparer.";

// A year of example numbers, worked out by the same code as real ones.
function exampleYear(year, today, now, percent) {
  const from = `${year}-01-01`;
  const to = `${year}-12-31`;
  const { bookings } = exampleReportData(from, to, today);
  const money = exampleMoney(today);
  const tips = bookings
    .filter((b, i) => i % 3 === 0 && b.status === "confirmed" && b.booking_date < today)
    .map((b, i) => ({ id: `example-tip-${i}`, kind: "tip", method: "cash", amount_cents: 1500, paid_on: b.booking_date }));
  // The example month's expenses, repeated each month so far.
  const months = Number((today < to ? today : to).slice(5, 7));
  const expenses = [];
  for (let m = 1; m <= months; m++) {
    for (const x of money.expenses) expenses.push({ ...x, spent_on: `${year}-${String(m).padStart(2, "0")}-${x.spent_on.slice(8, 10)}` });
  }
  const trips = money.trips.map((t) => ({ ...t, trip_on: `${year}-${t.trip_on.slice(5)}` }));
  return taxYearSummary({ year, bookings, payments: tips, expenses, trips, taxPayments: money.taxPayments, now, percent });
}

export default async function TaxesBody({ userId, year }) {
  const supabase = await createClient();
  const settings = await loadMoneySettings(supabase, userId);
  const t = await loadTaxYear(supabase, userId, year, settings);
  const empty = !t.summary.totals.incomeCents && !t.expenses.length && !t.feeRows.length && !t.trips.length && !t.taxPayments.length;
  const example = empty && t.year <= Number(t.today.slice(0, 4)) && (await examplesOn(supabase, userId));
  const s = example ? exampleYear(t.year, t.today, t.now, settings.percent) : t.summary;
  const totals = s.totals;
  const upcoming = nextDue(t.today);
  const yq = (y) => `/dashboard/money?view=year&date=${y}-01-01&tab=taxes`;
  const download = `/dashboard/money/year-end?year=${t.year}`;
  const hasMonth = s.months.some((m) => m.incomeCents || m.expensesCents || m.mileageCents);

  return (
    <>
      <section className={example ? "card tx-tab is-example" : "card tx-tab"}>
        <PageGuide guideKey="money_taxes" button={false} />
        <div className="mn-tab-head">
          <h2>
            Taxes for {t.year} {example && <ExampleTag />}
          </h2>
          <div className="mn-period tx-year">
            <Link href={yq(t.year - 1)} aria-label="Year before" scroll={false}>
              ‹
            </Link>
            <strong>{t.year}</strong>
            <Link href={yq(t.year + 1)} aria-label="Year after" scroll={false}>
              ›
            </Link>
          </div>
        </div>
        <p className="message info small-text tx-advice">{NOT_ADVICE} These are simple totals of what you recorded in Clientele, to help you plan.</p>
        {!settings.ready && <p className="message error">Taxes aren&apos;t set up yet (0089 SQL).</p>}
        {example && (
          <p className="muted small-text">
            Example numbers, so you can see how it works. Yours show here once you have visits, payments or expenses this year.
          </p>
        )}

        <dl className="tx-tiles">
          <div>
            <dt>Income</dt>
            <dd>{formatPrice(totals.incomeCents)}</dd>
          </div>
          <div>
            <dt>Expenses and mileage</dt>
            <dd>{formatPrice(totals.expensesCents + totals.mileageCents)}</dd>
          </div>
          <div>
            <dt>Profit</dt>
            <dd>{formatPrice(totals.profitCents)}</dd>
          </div>
          <div>
            <dt>Set aside ({s.percent}%)</dt>
            <dd>{formatPrice(totals.setAsideCents)}</dd>
          </div>
        </dl>

        {hasMonth ? (
          <div className="table-wrap tx-table-wrap" tabIndex={0} aria-label={`Month by month, ${t.year}`}>
            <table className="rp-table tx-table">
              <thead>
                <tr>
                  <th scope="col">Month</th>
                  <th scope="col">Services</th>
                  <th scope="col">Tips</th>
                  <th scope="col">Other income</th>
                  <th scope="col">Expenses</th>
                  <th scope="col">Mileage</th>
                  <th scope="col">Profit</th>
                </tr>
              </thead>
              <tbody>
                {s.months.map((m) => (
                  <tr key={m.month}>
                    <th scope="row">{m.label.slice(0, 3)}</th>
                    <td>{formatPrice(m.servicesCents)}</td>
                    <td>{formatPrice(m.tipsCents)}</td>
                    <td>{formatPrice(m.otherIncomeCents)}</td>
                    <td>{formatPrice(m.expensesCents)}</td>
                    <td>{formatPrice(m.mileageCents)}</td>
                    <td className={m.profitCents < 0 ? "tx-loss" : ""}>{formatPrice(m.profitCents)}</td>
                  </tr>
                ))}
                <tr className="rp-total">
                  <th scope="row">Year</th>
                  <td>{formatPrice(totals.servicesCents)}</td>
                  <td>{formatPrice(totals.tipsCents)}</td>
                  <td>{formatPrice(totals.otherIncomeCents)}</td>
                  <td>{formatPrice(totals.expensesCents)}</td>
                  <td>{formatPrice(totals.mileageCents)}</td>
                  <td className={totals.profitCents < 0 ? "tx-loss" : ""}>{formatPrice(totals.profitCents)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted small-text">Nothing recorded in {t.year} yet.</p>
        )}
        <p className="muted small-text">
          Services are visits that went ahead, at their price (deposits are part of them). Tips and other income are what you recorded,
          in Wrap up or Record a payment. Deposits you kept on no-shows and late cancels are in other income. Balances paid later aren&apos;t counted again. Expenses include Clientele&apos;s fees.
        </p>
      </section>

      <section className="card tx-tab">
        <h2>Set aside for taxes</h2>
        <p className="muted small-text">
          Many self-employed pros put aside 25 to 30% of profit for income and self-employment tax. Pick what your tax preparer
          suggests. {NOT_ADVICE}
        </p>
        <TaxSettingsForm percent={settings.percent} remindersOn={settings.remindersOn} />
      </section>

      <section className="card tx-tab" id="quarters">
        <h2>Quarterly estimated taxes</h2>
        <p className="muted small-text">
          If you expect to owe tax for the year, the IRS asks for it in four parts. Log each payment here to keep track. When a due date
          falls on a weekend or holiday, it moves to the next business day.
          {!settings.remindersOn && " Want a reminder? Turn on the email above and you'll get one a week before each date."}
        </p>
        <ul className="rq-list tx-quarters">
          {s.quarters.map((q) => {
            const isNext = upcoming && upcoming.taxYear === q.taxYear && upcoming.quarter === q.quarter;
            return (
              <li key={q.quarter} className="mn-row">
                <p className="rq-head">
                  <span>
                    Due {shortDay(q.due, true)}
                    {isNext && <span className="badge row-badge tx-next">Next</span>}
                  </span>
                  <strong>{formatPrice(q.setAsideCents)}</strong>
                </p>
                <p className="muted small-text">
                  For {q.label} {q.taxYear}. Set aside {s.percent}% of {formatPrice(Math.max(0, q.profitCents))} profit.
                  {q.paidCents ? ` Paid ${formatPrice(q.paidCents)}.` : ""}
                </p>
                {q.payments.length > 0 && (
                  <ul className="tx-paid">
                    {q.payments.map((p) => (
                      <li key={p.id}>
                        <span>
                          {formatPrice(p.amount_cents)} to {TAX_PAID_TO_LABEL[p.paid_to]}, {shortDay(p.paid_on, true)}
                          {p.confirmation ? `, confirmation ${p.confirmation}` : ""}
                        </span>
                        {!example && (
                          <form action={deleteTaxPayment}>
                            <input type="hidden" name="id" value={p.id} />
                            <SubmitButton className="link-button small-text" pendingText="Removing...">
                              Remove
                            </SubmitButton>
                          </form>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
                <details className="tx-edit">
                  <summary className="link-button small-text">Log a payment</summary>
                  <TaxPaymentForm taxYear={q.taxYear} quarter={q.quarter} today={t.today} suggestedCents={example ? 0 : q.setAsideCents} />
                </details>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="card tx-tab tx-download">
        <h2>Year-end for your tax preparer</h2>
        <p className="muted small-text">
          One download with a PDF summary and a spreadsheet (opens in Excel or Numbers): income, tips, expenses by category, mileage,
          quarterly payments and links to your receipts. Receipt links work for {RECEIPT_LINK_DAYS} days; download again for new ones.
        </p>
        <p className="tx-download-links">
          <a href={download} className="button small">
            Download {t.year} (ZIP)
          </a>
          <a href={`${download}&format=pdf`} className="link-button small-text">
            PDF only
          </a>
          <a href={`${download}&format=csv`} className="link-button small-text">
            Spreadsheet only
          </a>
        </p>
      </section>
    </>
  );
}
