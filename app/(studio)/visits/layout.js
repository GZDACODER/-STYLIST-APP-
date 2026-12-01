import { displayFont } from "@/lib/fonts";
// Same four sheets, in the same order, as the dashboard layout: if this
// page imported only some of them, the production build would split them
// differently and load gold.css before atelier/shell on every dashboard page.
import "../dashboard/dashboard.css";
import "../dashboard/atelier.css";
import "../dashboard/shell/shell.css";
import "../dashboard/gold.css";

// The wrap-up email's link opens here: the dashboard's look, without the
// menu (and without logging in; see lib/visitPass.js).
const display = displayFont;

export const viewport = { themeColor: "#060607" };

export default function VisitsLayout({ children }) {
  return (
    <div className={`db db-solo ${display.variable}`}>
      <main className="db-main">
        <div className="db-page">{children}</div>
      </main>
    </div>
  );
}
