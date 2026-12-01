import { stoneFonts } from "@/lib/stoneFonts";
import Logo from "@/components/Logo";
import "./auth.css";

export const viewport = { themeColor: "#2b2a28" };

// Log in, sign up and password pages: a charcoal panel beside the form on
// warm stone, in the Stone look of the dashboard they lead to.
export default function SiteLayout({ children }) {
  return (
    <div className={`au ${stoneFonts}`}>
      <aside className="au-plate">
        <div className="au-frame">
          <Logo />
          <p className="au-tag">Booking and business tools for independent pros</p>
          <ul className="au-list">
            <li>Online booking and deposits</li>
            <li>Regulars, openings and a waitlist</li>
            <li>Every client, remembered</li>
          </ul>
        </div>
      </aside>
      <main className="au-main">
        <div className="au-sheet">{children}</div>
      </main>
    </div>
  );
}
