// The site's typefaces, shared by every layout: Bodoni Moda (headings,
// numerals and the wordmark, with optical sizes so it stays crisp small)
// and Hanken Grotesk (everything you read).
import { Bodoni_Moda, Hanken_Grotesk } from "next/font/google";

// Two weights only: headings asked for 600 get 500 (globals.css turns off
// fake bold), so Bodoni never looks heavy.
export const displayFont = Bodoni_Moda({
  subsets: ["latin"],
  weight: ["400", "500"],
  style: ["normal", "italic"],
  variable: "--font-display",
});

// The wordmark (was a script face): the same Bodoni.
export const markFont = Bodoni_Moda({
  subsets: ["latin"],
  weight: ["400"],
  variable: "--font-script",
  preload: false,
});

export const textFont = Hanken_Grotesk({ subsets: ["latin"], variable: "--font-sans" });
