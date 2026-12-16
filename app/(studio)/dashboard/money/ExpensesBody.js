// Money → Expenses (0089 SQL): what the pro spent in the period on screen,
// by category, with receipts. Clientele's own fees (the plan, and the fee on
// payments taken online) are added automatically and can't be changed here.
import { createClient } from "@/lib/supabase/server";
import { formatPrice } from "@/lib/money";
import { formatDate } from "@/lib/availability";
import { CATEGORY_LABEL, EXPENSE_CATEGORIES, EXPENSE_METHOD_LABEL } from "@/lib/taxes";
import { loadClienteleFees } from "@/lib/taxData";
import { exampleMoney, examplesOn } from "@/lib/examples";
import { ExampleTag } from "@/components/dash/Example";
import SubmitButton from "@/components/SubmitButton";
import PageGuide from "@/components/guide/PageGuide";
import AddPanel from "../shell/AddPanel";
import { ExpenseForm } from "./TaxForms";
import { deleteExpense } from "./taxActions";

export default async function ExpensesBody({ userId, period, today, tz, notePlaceholder, demo = false }) {
  const supabase = await createClient();
  const [{ data, error }, feeRows, { count }] = await Promise.all([
    supabase
      .from("expenses")
      .select("id, spent_on, paid_to, category, amount_cents, method, note, receipt_path, created_at")
      .gte("spent_on", period.from)
      .lte("spent_on", period.to)
      .order("spent_on", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(1000),
    loadClienteleFees(supabase, userId, period.from, period.to, tz),
    supabase.from("expenses").select("id", { count: "exact", head: true }),
  ]);
  const own = data || [];
  const examples = !error && !count && (await examplesOn(supabase, userId)) ? exampleMoney(today).expenses : [];

  // Receipts open through links that work for an hour.
  const paths = own.map((x) => x.receipt_path).filter(Boolean);
  const signed = paths.length ? (await supabase.storage.from("receipts").createSignedUrls(paths, 3600)).data || [] : [];
  const urlOf = Object.fromEntries(signed.filter((x) => x.signedUrl).map((x) => [x.path, x.signedUrl]));

  const rows = [...own, ...feeRows, ...examples].sort((a, b) => b.spent_on.localeCompare(a.spent_on));
  const counted = [...own, ...feeRows];
  const total = counted.reduce((a, x) => a + x.amount_cents, 0);
  const fees = feeRows.reduce((a, x) => a + x.amount_cents, 0);
  const byCategory = EXPENSE_CATEGORIES.map(([k, l]) => [l, counted.filter((x) => x.category === k).reduce((a, x) => a + x.amount_cents, 0)]).filter(([, c]) => c > 0);

  return (
    <section className="card tx-tab">
      <PageGuide guideKey="money_expenses" button={false} />
      <div className="mn-tab-head">
        <h2>Expenses</h2>
        <AddPanel id="add-expense" label="Add an expense" title="Add an expense" className="button small">
          <p className="muted small-text">Anything you spent on your business: products, rent, tools, classes, ads. Add a photo of the receipt if you have one.</p>
          <ExpenseForm userId={userId} today={today} notePlaceholder={notePlaceholder} demo={demo} />
        </AddPanel>
      </div>
      {error && <p className="message error">Expenses aren&apos;t set up yet (0089 SQL).</p>}
      <p className="muted small-text">
        {formatPrice(total)} in {period.label}
        {fees ? `, including ${formatPrice(fees)} of Clientele fees added for you` : ""}.
      </p>
      {byCategory.length > 0 && (
        <dl className="mn-lines tx-categories">
          {byCategory.map(([l, c]) => (
            <div key={l}>
              <dt>{l}</dt>
              <dd>{formatPrice(c)}</dd>
            </div>
          ))}
        </dl>
      )}
      {rows.length === 0 ? (
        <p className="muted small-text">None in {period.label}. Tap Add an expense for products, rent, tools and anything else you buy for work.</p>
      ) : (
        <ul className="rq-list">
          {rows.map((x) => (
            <li key={x.id} className={x.example ? "mn-row is-example" : "mn-row"}>
              <p className="rq-head">
                <span>
                  {x.paid_to}
                  {x.example && <ExampleTag />}
                  {x.auto && <span className="badge row-badge tx-auto">Added for you</span>}
                </span>
                <strong>{formatPrice(x.amount_cents)}</strong>
              </p>
              <p className="muted small-text">
                {formatDate(x.spent_on)}, {CATEGORY_LABEL[x.category]}, {EXPENSE_METHOD_LABEL[x.method]}.{x.note ? ` ${x.note}` : ""}
              </p>
              {x.receipt_path && (
                <p className="small-text">
                  {urlOf[x.receipt_path] ? (
                    <a href={urlOf[x.receipt_path]} target="_blank" rel="noreferrer">
                      See the receipt
                    </a>
                  ) : (
                    <span className="muted">Receipt saved</span>
                  )}
                </p>
              )}
              {!x.auto && !x.example && (
                <div className="tx-row-actions">
                  <details className="tx-edit">
                    <summary className="link-button small-text">Edit</summary>
                    <ExpenseForm userId={userId} today={today} expense={x} receiptUrl={urlOf[x.receipt_path] || null} demo={demo} />
                  </details>
                  <form action={deleteExpense}>
                    <input type="hidden" name="id" value={x.id} />
                    <SubmitButton className="link-button small-text" pendingText="Removing...">
                      Remove
                    </SubmitButton>
                  </form>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="muted small-text tx-foot">
        Clientele fees are added on their own: your plan (Software and apps) and the 3% + 30 cent fee on deposits, payment links and
        gift cards paid online (Card processing fees).
      </p>
      <p className="muted small-text">
        Clientele plan charges show here from December 2026. Add earlier months yourself under Software and apps; they&apos;re on your
        Stripe receipt emails.
      </p>
    </section>
  );
}
