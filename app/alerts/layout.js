import { displayFont } from "@/lib/fonts";
import Link from "next/link";
import { BRAND_NAME } from "@/lib/brand";
import "../book/book.css";

// Opening alert pages (/alerts): the booking pages' look.
const display = displayFont;

export const viewport = { themeColor: "#ECEBE6" };
export const metadata = { title: `Opening alerts · ${BRAND_NAME}`, robots: { index: false, follow: false } };

export default function AlertsLayout({ children }) {
  return (
    <div className={`bk ${display.variable}`}>
      <div className="bk-bar">
        <span className="bk-bar-name">Opening alerts</span>
      </div>
      <main className="bk-main cl-main">{children}</main>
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
