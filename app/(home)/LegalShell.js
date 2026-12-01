// The frame for the Help, Terms and Privacy pages: the homepage's top bar
// and footer, in Stone, around a readable column of text.
import Link from "next/link";
import { BRAND_NAME } from "@/lib/brand";
import { CONTACT_EMAIL, LEGAL_UPDATED } from "@/lib/legal";

export default function LegalShell({ title, children, kicker }) {
  return (
    <>
      <header className="hm-nav">
        <div className="hm-nav-inner">
          <Link href="/" className="hm-logo" aria-label={`${BRAND_NAME} home`}>
            {BRAND_NAME}
          </Link>
          <nav className="hm-nav-links" aria-label="Main">
            <Link href="/login">Log in</Link>
            <Link href="/signup" className="hm-button hm-button-small">
              Start free trial
            </Link>
          </nav>
        </div>
      </header>

      <main className="hm-legal">
        <h1>{title}</h1>
        <p className="hm-kicker">{kicker || `Last updated ${LEGAL_UPDATED}`}</p>
        {children}
      </main>

      <footer className="hm-footer">
        <span className="hm-logo hm-logo-small">{BRAND_NAME}</span>
        <nav aria-label="Footer">
          <Link href="/help">Help</Link>
          <Link href="/terms">Terms</Link>
          <Link href="/privacy">Privacy</Link>
          <a href={`mailto:${CONTACT_EMAIL}`}>Email {CONTACT_EMAIL}</a>
        </nav>
        <p>© {new Date().getFullYear()} {BRAND_NAME}</p>
      </footer>
    </>
  );
}
