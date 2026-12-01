import { Playfair_Display } from "next/font/google";
import { markFont, textFont } from "@/lib/fonts";
import "./globals.css";
import { BRAND_NAME } from "@/lib/brand";

// Fonts are downloaded at build time and served with the site.
// The wordmark (Bodoni Moda, lib/fonts.js).
const script = markFont;
// Not preloaded: few pages use it, and preloading it slowed the homepage.
const serif = Playfair_Display({ subsets: ["latin"], variable: "--font-serif", preload: false });
const sans = textFont;

// The site's public address, so shared links and preview images use
// www.clientelesuite.com (NEXT_PUBLIC_SITE_URL in Vercel).
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://www.clientelesuite.com";
const DESCRIPTION =
  "Booking and business tools for independent pros. Your regulars come first.";

export const metadata = {
  metadataBase: new URL(SITE_URL),
  title: `${BRAND_NAME}: Booking that puts your regulars first.`,
  description: DESCRIPTION,
  applicationName: BRAND_NAME,
  openGraph: {
    siteName: BRAND_NAME,
    type: "website",
    title: `${BRAND_NAME}: Booking that puts your regulars first.`,
    description: DESCRIPTION,
  },
  twitter: {
    card: "summary_large_image",
    title: `${BRAND_NAME}: Booking that puts your regulars first.`,
    description: DESCRIPTION,
  },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0b0b0c",
};

// The header and page width live in the two layouts below this one:
// app/(site)/layout.js (home, log in, dashboard) and app/book/layout.js
// (the public booking pages, which have their own editorial look).
export default function RootLayout({ children }) {
  return (
    // suppressHydrationWarning: the dashboard sets data-db-theme on <html>
    // before React loads (app/(studio)/dashboard/theme.js).
    <html lang="en" className={`${script.variable} ${serif.variable} ${sans.variable}`} suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
