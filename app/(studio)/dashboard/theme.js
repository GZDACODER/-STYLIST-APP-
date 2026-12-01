// The dashboard's light or dark look (Settings > Appearance). Kept per
// device in localStorage, never in the database: "light", "dark", or
// nothing for "the same as this device" (prefers-color-scheme, in CSS).
// The choice is written on <html data-db-theme> by THEME_SCRIPT before the
// page paints (an inline script at the top of the dashboard), so a dark
// dashboard never flashes light. Only .db and its body read it.
export const THEME_KEY = "cl-theme";

export const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem("${THEME_KEY}"),d=document.documentElement;if(t==="light"||t==="dark")d.setAttribute("data-db-theme",t);else d.removeAttribute("data-db-theme")}catch(e){}})();`;

// Server component: the inline script, first thing inside the dashboard.
export function ThemeScript() {
  return <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />;
}
