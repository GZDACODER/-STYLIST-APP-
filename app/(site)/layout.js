import { displayFont } from "@/lib/fonts";
import Logo from "@/components/Logo";
import "./auth.css";

const display = displayFont;

export const viewport = { themeColor: "#060607" };

// Log in, sign up and password pages: a dark glass plate framed in gold
// beside the form on onyx, in the black and gold of the homepage and the
// dashboard they lead to.
export default function SiteLayout({ children }) {
  return (
    <div className={`au ${display.variable}`}>
      <aside className="au-plate">
        <div className="au-frame">
          <Logo />
          <p className="au-tag">Booking and business tools for independent pros</p>
          <ol className="au-list">
            <li>
              <span>01</span>Online booking and deposits
            </li>
            <li>
              <span>02</span>Regulars, openings and a waitlist
            </li>
            <li>
              <span>03</span>Every client, remembered
            </li>
          </ol>
        </div>
      </aside>
      <main className="au-main">
        <div className="au-sheet">{children}</div>
      </main>
    </div>
  );
}
