import { stoneFonts } from "@/lib/stoneFonts";
import Link from "next/link";
import { BRAND_NAME } from "@/lib/brand";
import "./book.css";

// The Stone look, like the homepage and dashboard: Schibsted Grotesk and
// Newsreader (lib/stoneFonts.js) on warm stone.
export const viewport = { themeColor: "#EDE8E0" };

export default function BookLayout({ children }) {
  return (
    <div className={`bk ${stoneFonts}`}>
      {/* The top bar (the stylist's name and links) and <main> come from
          [slug]/layout.js, which knows whose page this is. */}
      {children}
      <footer className="bk-foot">
        <span className="bk-bar-label">Booking by</span>
        {/* The app's cursive wordmark, used as a signature. */}
        <span className="bk-signature">{BRAND_NAME}</span>
        {/* Clients' details are stored by Clientele for the business. */}
        <Link href="/privacy" className="bk-foot-privacy">
          Privacy
        </Link>
      </footer>
    </div>
  );
}
