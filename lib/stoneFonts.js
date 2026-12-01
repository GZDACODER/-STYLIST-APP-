// The dashboard's and sign-in's typefaces (the Stone look): Schibsted
// Grotesk for headings and the interface, Newsreader for the voice
// (sub-lines, dates, captions and big figures like 86% and $4,862).
// They take over --font-sans and --font-display inside .db and .au only, so
// the booking pages and the homepage keep their own fonts.
import { Newsreader, Schibsted_Grotesk } from "next/font/google";

export const stoneSans = Schibsted_Grotesk({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-sans",
});

export const stoneSerif = Newsreader({
  subsets: ["latin"],
  style: ["normal", "italic"],
  axes: ["opsz"],
  variable: "--font-display",
});

export const stoneFonts = `${stoneSans.variable} ${stoneSerif.variable}`;
