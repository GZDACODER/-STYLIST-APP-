// The year-end download for a tax preparer (Money → Taxes, 0089 SQL):
// one ZIP with a PDF summary and a spreadsheet (CSV) of every line, or
// either on its own (?format=pdf or csv). Receipt links in the spreadsheet
// are signed links that work for RECEIPT_LINK_DAYS days; downloading again
// makes new ones.
import { blockedRouteInHelpMode } from "@/lib/helpModeServer";
import { createClient } from "@/lib/supabase/server";
import { loadMoneySettings, loadTaxYear } from "@/lib/taxData";
import { RECEIPT_LINK_DAYS, yearEndCsv } from "@/lib/taxes";
import { yearEndPdf } from "@/lib/taxPdf";
import { METHOD_LABEL } from "@/lib/moneyTab";
import { makeZip } from "@/lib/zip";

export async function GET(request) {
  const helpBlock = await blockedRouteInHelpMode();
  if (helpBlock) return helpBlock;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new Response("Please log in.", { status: 401 });
  const url = new URL(request.url);
  const asked = Number(url.searchParams.get("year"));
  const settings = await loadMoneySettings(supabase, user.id);
  const t = await loadTaxYear(supabase, user.id, asked >= 2000 && asked <= 2100 ? asked : null, settings);
  const format = url.searchParams.get("format");

  // Receipt links for the spreadsheet.
  const paths = t.expenses.map((x) => x.receipt_path).filter(Boolean);
  let urlOf = {};
  if (paths.length && format !== "pdf") {
    const { data } = await supabase.storage.from("receipts").createSignedUrls(paths, RECEIPT_LINK_DAYS * 86400);
    urlOf = Object.fromEntries((data || []).filter((x) => x.signedUrl).map((x) => [x.path, x.signedUrl]));
  }
  const until = new Date(Date.now() + RECEIPT_LINK_DAYS * 86400000).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: settings.timezone });
  const name = `clientele-${t.year}-taxes`;

  const csv = () =>
    yearEndCsv({
      s: t.summary,
      businessName: settings.businessName,
      visits: t.visits,
      payments: t.payments.map((p) => ({ ...p, methodLabel: METHOD_LABEL[p.method] })),
      expenses: [...t.expenses.map((x) => ({ ...x, receiptUrl: urlOf[x.receipt_path] || "" })), ...t.feeRows],
      trips: t.trips,
      taxPayments: t.taxPayments,
      linksUntil: until,
    });
  const pdf = () =>
    yearEndPdf({
      s: t.summary,
      businessName: settings.businessName,
      mileageRate: settings.mileageRate,
      tripCount: t.trips.length,
      receiptCount: paths.length,
    });
  const headers = (type, file) => ({ "Content-Type": type, "Content-Disposition": `attachment; filename="${file}"`, "Cache-Control": "no-store" });

  if (format === "csv") return new Response(csv(), { headers: headers("text/csv; charset=utf-8", `${name}.csv`) });
  if (format === "pdf") return new Response(await pdf(), { headers: headers("application/pdf", `${name}-summary.pdf`) });
  const zip = makeZip([
    { name: `${name}-summary.pdf`, data: await pdf() },
    { name: `${name}-details.csv`, data: csv() },
  ]);
  return new Response(zip, { headers: headers("application/zip", `${name}.zip`) });
}
