import { stoneFonts } from "@/lib/stoneFonts";
import Link from "next/link";
import { BRAND_NAME } from "@/lib/brand";
import "../book/book.css";

// The Stone look, like the homepage and dashboard: Schibsted Grotesk and
// Newsreader (lib/stoneFonts.js) on warm stone.
export const viewport = { themeColor: "#EDE8E0" };

export default function MyLayout({ children }) {
  return (
    <div className={`bk ${stoneFonts}`}>
      <div className="bk-bar">
        <span className="bk-bar-name">My Pros</span>
      </div>
      <main className="bk-main my-main">{children}</main>
      <footer className="bk-foot">
        <span className="bk-bar-label">Booking by</span>
        <span className="bk-signature">{BRAND_NAME}</span>
        <Link href="/privacy" className="bk-foot-privacy">
          Privacy
        </Link>
      </footer>
    </div>
  );
}
