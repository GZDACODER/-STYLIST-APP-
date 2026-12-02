"use client";

// Shown when a page crashes. Browser-side crashes are reported to the owner
// (server-side ones already are, by instrumentation.js).
import { useEffect } from "react";
import Link from "next/link";
import { reportClientError } from "./reportClientError";
import { BRAND_NAME } from "@/lib/brand";
import { NOT_FOUND_CSS } from "./notFoundStyles";

export default function ErrorPage({ error, retry }) {
  useEffect(() => {
    const fromServer = error && typeof error === "object" && "digest" in error && error.digest;
    if (fromServer) return;
    const message = error instanceof Error ? error.message : String(error);
    reportClientError(message, window.location.pathname, error instanceof Error ? error.stack : "").catch(() => {});
  }, [error]);

  return (
    <div className="nf">
      <style dangerouslySetInnerHTML={{ __html: NOT_FOUND_CSS }} />
      <main className="nf-main">
        <p className="nf-mark">{BRAND_NAME}</p>
        <h1>Something went wrong</h1>
        <p>Sorry about that. We&apos;ve been told about it. Try again, or come back in a minute.</p>
        <div className="nf-actions">
          <button type="button" className="nf-button" onClick={() => retry()}>
            Try again
          </button>
          <Link href="/" className="nf-button is-quiet">
            Go to the home page
          </Link>
        </div>
      </main>
    </div>
  );
}
