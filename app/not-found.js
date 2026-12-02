import Link from "next/link";
import { BRAND_NAME } from "@/lib/brand";
import { NOT_FOUND_CSS } from "./notFoundStyles";

export default function NotFound() {
  return (
    <div className="nf">
      <style dangerouslySetInnerHTML={{ __html: NOT_FOUND_CSS }} />
      <main className="nf-main">
        <p className="nf-mark">{BRAND_NAME}</p>
        <h1>Page not found</h1>
        <p>If you&apos;re trying to book, check the link the business sent you.</p>
        <Link href="/" className="nf-button is-quiet">
          Go to the home page
        </Link>
      </main>
    </div>
  );
}
