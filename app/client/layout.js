import { stoneFonts } from "@/lib/stoneFonts";
import Link from "next/link";
import { BRAND_NAME } from "@/lib/brand";
import GuideProvider from "@/components/guide/GuideProvider";
import "../book/book.css";

// The Stone look, like the homepage and dashboard: Schibsted Grotesk and
// Newsreader (lib/stoneFonts.js) on warm stone.
export const viewport = { themeColor: "#EDE8E0" };
export const metadata = { title: `Your visits · ${BRAND_NAME}`, robots: { index: false } };

export default function ClientLayout({ children }) {
  return (
    <div className={`bk ${stoneFonts}`}>
      <div className="bk-bar">
        <span className="bk-bar-name">Your visits</span>
      </div>
      <GuideProvider mode="client" scope="client">
        <main className="bk-main cl-main">{children}</main>
      </GuideProvider>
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
