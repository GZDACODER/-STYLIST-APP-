import { stoneFonts } from "@/lib/stoneFonts";
import Link from "next/link";
import { BRAND_NAME } from "@/lib/brand";
import "../book/book.css";
import "../p/profile.css";
import "./find.css";

// The Stone look, like the homepage and dashboard: Schibsted Grotesk and
// Newsreader (lib/stoneFonts.js) on warm stone.
export const viewport = { themeColor: "#EDE8E0" };

export default function FindLayout({ children }) {
  return (
    <div className={`bk ${stoneFonts}`}>
      {children}
      <footer className="bk-foot">
        <span className="bk-bar-label">Search by</span>
        <span className="bk-signature">{BRAND_NAME}</span>
        <Link href="/privacy" className="bk-foot-privacy">
          Privacy
        </Link>
      </footer>
    </div>
  );
}
