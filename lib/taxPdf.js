// The year-end summary PDF for a tax preparer (Money → Taxes, 0089 SQL):
// income, tips, expenses by category, mileage, profit, month by month, and
// the quarterly estimated tax payments. The spreadsheet in the same
// download has every line and the receipt links. Server only.
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { clean, wrap } from "@/lib/agreementPdf";
import { formatPrice } from "@/lib/money";
import { EXPENSE_CATEGORIES, formatRate, shortDay, TAX_PAID_TO_LABEL } from "@/lib/taxes";

const INK = rgb(0.17, 0.16, 0.16);
const MUTED = rgb(0.42, 0.4, 0.36);
const BRASS = rgb(0.61, 0.48, 0.27);
const RULE = rgb(0.85, 0.82, 0.77);

/**
 * s: taxYearSummary(). businessName, mileageRate (today's), trips count,
 * receipts: how many expenses have a receipt. Returns Uint8Array.
 */
export async function yearEndPdf({ s, businessName = "", mileageRate, tripCount = 0, receiptCount = 0, made = new Date() }) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Money and taxes ${s.year}`);
  pdf.setProducer("Clientele");
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const serif = await pdf.embedFont(StandardFonts.TimesRoman);
  const W = 612;
  const H = 792;
  const M = 56;
  let page = pdf.addPage([W, H]);
  let y = H - M;

  const room = (h) => {
    if (y - h < M + 24) {
      page = pdf.addPage([W, H]);
      y = H - M;
    }
  };
  const text = (t, { size = 10.5, f = font, color = INK, x = M } = {}) => page.drawText(clean(t), { x, y, size, font: f, color });
  const right = (t, x, { size = 10.5, f = font, color = INK } = {}) => {
    const c = clean(t);
    page.drawText(c, { x: x - f.widthOfTextAtSize(c, size), y, size, font: f, color });
  };
  const row = (left, value, opts = {}) => {
    const size = opts.size || 10.5;
    room(size + 8);
    text(left, opts);
    right(value, W - M, opts);
    y -= size + 7;
  };
  const heading = (t) => {
    room(40);
    y -= 12;
    page.drawRectangle({ x: M, y: y + 14, width: W - 2 * M, height: 0.6, color: RULE });
    text(t, { f: bold, size: 11 });
    y -= 19;
  };
  const para = (t, { size = 9, color = MUTED } = {}) => {
    for (const l of wrap(clean(t), font, size, W - 2 * M)) {
      room(size + 4);
      text(l, { size, color });
      y -= size + 4;
    }
  };

  const t = s.totals;
  page.drawRectangle({ x: M, y: y - 2, width: 28, height: 1, color: BRASS });
  y -= 26;
  text(`Money and taxes, ${s.year}`, { size: 24, f: serif });
  y -= 18;
  text(`${businessName ? `${businessName}, ` : ""}January 1 to December 31, ${s.year}`, { color: MUTED });
  y -= 14;
  text(`Made ${made.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })} from what was recorded in Clientele. Not tax advice.`, { color: MUTED, size: 9 });
  y -= 26;

  heading("Income");
  row(`Services (${t.visits} ${t.visits === 1 ? "visit" : "visits"})`, formatPrice(t.servicesCents));
  row("Tips", formatPrice(t.tipsCents));
  row("Product sales", formatPrice(t.productCents));
  row("Other income", formatPrice(t.otherCents));
  if (t.keptDepositsCents) row(`Kept deposits (${s.keptDeposits.length} no-shows and late cancels)`, formatPrice(t.keptDepositsCents));
  row("Total income", formatPrice(t.incomeCents), { f: bold });

  heading("Expenses by category");
  const cats = EXPENSE_CATEGORIES.filter(([k]) => s.byCategory[k]);
  if (!cats.length) row("No expenses recorded", formatPrice(0), { color: MUTED });
  for (const [k, l] of cats) row(l, formatPrice(s.byCategory[k]));
  row("Total expenses", formatPrice(t.expensesCents), { f: bold });
  if (s.clienteleFeesCents) para(`Includes ${formatPrice(s.clienteleFeesCents)} of Clientele fees added automatically: the Clientele plan and an estimated 3% + 30 cents on each payment taken online. Stripe has the exact amounts.`);
  if (receiptCount) para(`${receiptCount} ${receiptCount === 1 ? "expense has a receipt" : "expenses have receipts"}; the links are in the spreadsheet.`);

  heading("Mileage");
  row(`${t.miles.toLocaleString("en-US")} miles on ${tripCount} ${tripCount === 1 ? "trip" : "trips"}`, formatPrice(t.mileageCents));
  para(`Each trip at the rate per mile it was saved with (now ${formatRate(mileageRate)} a mile).`);

  heading("Profit");
  row("Income less expenses and mileage", formatPrice(t.profitCents), { f: bold });
  row(`Set aside for taxes at ${s.percent}%`, formatPrice(t.setAsideCents));

  heading("Month by month");
  const cols = [
    ["Income", 300],
    ["Expenses", 385],
    ["Mileage", 470],
    ["Profit", W - M],
  ];
  room(20);
  text("Month", { size: 9, f: bold, color: MUTED });
  for (const [l, x] of cols) right(l, x, { size: 9, f: bold, color: MUTED });
  y -= 16;
  for (const m of [...s.months, { label: "Year", incomeCents: t.incomeCents, expensesCents: t.expensesCents, mileageCents: t.mileageCents, profitCents: t.profitCents, total: true }]) {
    room(16);
    const f = m.total ? bold : font;
    text(m.label, { size: 9.5, f });
    right(formatPrice(m.incomeCents), cols[0][1], { size: 9.5, f });
    right(formatPrice(m.expensesCents), cols[1][1], { size: 9.5, f });
    right(formatPrice(m.mileageCents), cols[2][1], { size: 9.5, f });
    right(formatPrice(m.profitCents), cols[3][1], { size: 9.5, f });
    y -= 15;
  }

  heading("Quarterly estimated taxes");
  for (const q of s.quarters) {
    row(`${q.label} ${q.taxYear}, due ${shortDay(q.due, true)}`, `Set aside ${formatPrice(q.setAsideCents)}`);
    if (!q.payments.length) {
      room(14);
      text("No payment logged", { size: 9, color: MUTED, x: M + 12 });
      y -= 14;
    }
    for (const p of q.payments) {
      room(14);
      text(`Paid ${formatPrice(p.amount_cents)} to ${TAX_PAID_TO_LABEL[p.paid_to] || "Other"} on ${shortDay(p.paid_on, true)}${p.confirmation ? `, confirmation ${p.confirmation}` : ""}`.slice(0, 110), { size: 9, x: M + 12 });
      y -= 14;
    }
    y -= 4;
  }
  row("Total paid", formatPrice(t.paidCents), { f: bold });

  y -= 10;
  para("Services count visits that went ahead, at their listed price (online deposits are part of them). Tips and other income are what was recorded in Clientele. Balances paid after a visit aren't counted twice. Not tax advice: please check everything with your tax preparer.", { size: 7.5 });

  return pdf.save();
}
