import { displayFont } from "@/lib/fonts";
import "./home.css";

// The marketing site at clientelesuite.com, in the app's look: warm cream
// with a gold gradient, frosted glass, Cormorant headings, Inter text,
// Great Vibes logo.
const display = displayFont;

export const viewport = { themeColor: "#ECEBE6" };

export default function HomeLayout({ children }) {
  return <div className={`hm ${display.variable}`}>{children}</div>;
}
