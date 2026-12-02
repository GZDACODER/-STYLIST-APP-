import { stoneFonts } from "@/lib/stoneFonts";
import Link from "next/link";
import { BRAND_NAME } from "@/lib/brand";
import "./pay.css";

// The Stone look, like the homepage and dashboard: Schibsted Grotesk and
// Newsreader (lib/stoneFonts.js) on warm stone.
export const viewport = { themeColor: "#EDE8E0" };

export default function PayLayout({ children }) {
  return (
    <div className={`py ${stoneFonts}`}>
      <main className="py-main">{children}</main>
      <footer className="py-foot">
        <span>Payments by Stripe</span>
        <span className="py-signature">{BRAND_NAME}</span>
        <Link href="/privacy">Privacy</Link>
      </footer>
    </div>
  );
}
