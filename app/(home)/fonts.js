// The marketing site's two typefaces (homepage, Switch, Help, Terms,
// Privacy): Schibsted Grotesk for headlines and everything you operate, and
// Newsreader for the voice: sub-lines, captions, quotes and big figures.
// Both are variable fonts, downloaded at build time and served with the site.
import { Newsreader, Schibsted_Grotesk } from "next/font/google";

export const grotesk = Schibsted_Grotesk({
  subsets: ["latin"],
  weight: "variable",
  variable: "--st-sans",
  display: "swap",
});

export const newsreader = Newsreader({
  subsets: ["latin"],
  weight: "variable",
  style: ["normal", "italic"],
  axes: ["opsz"],
  variable: "--st-serif",
  display: "swap",
});
