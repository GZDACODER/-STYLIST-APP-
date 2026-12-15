import { stoneFonts } from "@/lib/stoneFonts";
import { ThemeScript } from "../dashboard/theme";
// Same four sheets, in the same order, as the dashboard layout: if this
// page imported only some of them, the production build would split them
// differently and load stone.css before atelier/shell on every dashboard page.
import "../dashboard/dashboard.css";
import "../dashboard/atelier.css";
import "../dashboard/shell/shell.css";
import "../dashboard/stone.css";

// The Monday client list email's "Turn it off" link opens here: the
// dashboard's look, without the menu (and without logging in; see
// lib/offPass.js).
export const viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ede8e0" },
    { media: "(prefers-color-scheme: dark)", color: "#1c1b19" },
  ],
};

export default function MondayListLayout({ children }) {
  return (
    <>
      <ThemeScript />
      <div className={`db db-solo ${stoneFonts}`}>
        <main className="db-main">
          <div className="db-page">{children}</div>
        </main>
      </div>
    </>
  );
}
