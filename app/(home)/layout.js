import { grotesk, newsreader } from "./fonts";
import SmoothAnchors from "./SmoothAnchors";
import "./legal.css";

// The marketing site at clientelesuite.com, in Stone: warm stone paper,
// charcoal and ink, with brass kept for small details. Schibsted Grotesk
// for headlines and interface, Newsreader for the voice (fonts.js). The
// homepage's own styles are home.css; the pages around it (Switch, Help,
// Terms, Privacy) use legal.css. Links to a place on the same page scroll
// smoothly (SmoothAnchors.js).
export const viewport = { themeColor: "#EDE8E0" };

export default function HomeLayout({ children }) {
  return (
    <div className={`hm ${grotesk.variable} ${newsreader.variable}`}>
      <SmoothAnchors />
      {children}
    </div>
  );
}
