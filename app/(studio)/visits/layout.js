import { displayFont } from "@/lib/fonts";
import "../dashboard/dashboard.css";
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
