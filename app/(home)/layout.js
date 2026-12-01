import { displayFont } from "@/lib/fonts";
import SmoothAnchors from "./SmoothAnchors";
import "./legal.css";

// The marketing site at clientelesuite.com, in black and gold: onyx, ivory
// text, gold as light and metal, Bodoni headings. The homepage's own styles
// are house.css; the pages around it (Switch, Help, Terms, Privacy) use
// legal.css. Links to a place on the same page scroll smoothly
// (SmoothAnchors.js).
const display = displayFont;

export const viewport = { themeColor: "#060607" };

export default function HomeLayout({ children }) {
  return (
    <div className={`hm ${display.variable}`}>
      <SmoothAnchors />
      {children}
    </div>
  );
}
