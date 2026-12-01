"use client";

// The pro app's frame (owner's redesign spec, Nov 24; Home first, as on the
// Stone board):
//   - 1024px and up: a fixed dark left nav, grouped (Daily, starting with
//     Home; People; Business), a folded "More" group, Settings pinned at the bottom above
//     the account email and Log out. The logo goes Home.
//   - 768-1023px: the same nav as a drawer, from a menu button.
//   - Under 768px: a bottom tab bar (Today, Calendar, Clients, Money, More),
//     a top bar with the logo and search, and a "+" for quick actions.
//   - Search and quick actions (Cmd/Ctrl+K, or the search pill): find any
//     page, tab or setting by everyday words, the pro's own clients,
//     bookings and more, and add things (shell/QuickSearch.js).
// No page addresses changed: pages not in the main groups stay reachable
// from "More", quick actions and links on related pages.
import { useCallback, useEffect, useMemo, useState } from "react";
import { buildIndex } from "@/lib/searchIndex";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTemplate } from "@/components/TemplateContext";
import { Icon } from "./Icon";
import QuickSearch from "./QuickSearch";
import { quickClients, searchMyThings } from "./actions";
import { shareBookingLink } from "./share";
import ShareMenu from "@/components/share/ShareMenu";

// "Ask the assistant" (only when the Assistant is on): in the "+" menu and
// quick actions. On phones it replaces the floating Assistant button.
const ASSISTANT_ACTION = { assistant: true, href: "#assistant", label: "Ask the assistant", icon: "ask", fab: true };

export { Icon };

// The main groups, exactly as specified. `also`: pages that light this item.
const GROUPS = [
  {
    label: "Daily",
    items: [
      { href: "/dashboard", label: "Home", icon: "home", exact: true },
      { href: "/dashboard/today", label: "Today", icon: "today", also: ["/dashboard/wrapup", "/dashboard/requests"] },
      { href: "/dashboard/bookings", label: "Calendar", icon: "calendar" },
      { href: "/dashboard/openings", label: "Openings", icon: "openings", also: ["/dashboard/waitlist"] },
    ],
  },
  {
    label: "People",
    items: [
      { href: "/dashboard/clients", label: "Clients", word: "Clients", icon: "clients", also: ["/dashboard/notes", "/dashboard/projects", "/dashboard/packages"] },
      { href: "/dashboard/reviews", label: "Reviews", icon: "reviews", also: ["/dashboard/followers"] },
    ],
  },
  {
    label: "Business",
    items: [
      { href: "/dashboard/money", label: "Money", icon: "money", also: ["/dashboard/gift-cards"] },
      { href: "/dashboard/reports", label: "Insights", icon: "reports", module: "reports" },
      { href: "/dashboard/shop", label: "Shop", icon: "clients" },
    ],
  },
];

// Everything else, still at the same addresses.
const MORE = [
  { href: "/dashboard/requests", label: "Requests", icon: "requests", module: "requests" },
  { href: "/dashboard/openings?tab=waitlist", label: "Waitlist", icon: "waitlist", module: "waitlist" },
  { href: "/dashboard/wrapup", label: "Wrap up visits", icon: "notes" },
  { href: "/dashboard/projects", label: "Projects", icon: "projects", module: "projects" },
  { href: "/dashboard/packages", label: "Packages", icon: "gift", module: "packages" },
  { href: "/dashboard/money?tab=gifts", label: "Gift cards", icon: "gift" },
  { href: "/dashboard/followers", label: "Following you", icon: "followers" },
  { href: "/dashboard/activity", label: "Activity", icon: "activity" },
  { href: "/dashboard/share", label: "Share kit", icon: "share" },
];

// The owner's admin pages (ADMIN_EMAILS only; the pages check too).
const ADMIN = [
  { href: "/dashboard/admin/control/activity", label: "Overview", icon: "reports" },
  { href: "/dashboard/admin/briefings", label: "Briefings", icon: "briefing" },
  { href: "/dashboard/admin/workflows", label: "Workflows", icon: "activity" },
  { href: "/dashboard/admin/pros", label: "Pros", icon: "clients" },
  { href: "/dashboard/admin/money", label: "Money", icon: "money" },
  { href: "/dashboard/admin/announce", label: "Email all pros", icon: "share" },
  { href: "/dashboard/admin/launch", label: "Launch week", icon: "flag" },
  { href: "/dashboard/admin/control", label: "Site health", icon: "activity", exact: true },
  { href: "/dashboard/admin/help", label: "Help requests", icon: "followers" },
  { href: "/dashboard/admin/control/support", label: "Support access", icon: "followers" },
  { href: "/dashboard/admin/control/reviews", label: "Reported reviews", icon: "reviews" },
  { href: "/dashboard/admin/feedback", label: "Trial feedback", icon: "notes" },
  { href: "/dashboard/admin/disputes", label: "Disputes", icon: "money" },
  { href: "/dashboard/admin/errors", label: "Errors", icon: "settings" },
];

const SETTINGS = { href: "/dashboard/settings", label: "Settings", icon: "settings", also: ["/dashboard/services", "/dashboard/availability", "/dashboard/intake"] };

// Quick actions. `fab`: also on the phone's "+" button. `share`: shares
// the booking link instead of going somewhere.
const ACTIONS = [
  { href: "/dashboard/openings#add-opening", label: "Add opening", icon: "openings", fab: true, keywords: "post opening, new slot, free time, open a time" },
  { href: "/dashboard/bookings?add=event", label: "Add event", icon: "calendar", fab: true, keywords: "block time, busy, lunch, personal, meeting, break, new booking" },
  { href: "/dashboard/clients#add-client", label: "Add client", word: "aClient", icon: "clients", fab: true, keywords: "new client, new customer, add customer, new student, add person" },
  { href: "/dashboard/money#record", label: "Record payment", icon: "money", fab: true, keywords: "add payment, log payment, tip, cash, zelle, venmo, product sale" },
  { share: true, href: "#share", label: "Share booking link", icon: "share", keywords: "share my link, copy link, send link, booking link, my link" },
  { href: "/dashboard/share", label: "Share kit (QR code and story)", icon: "share", keywords: "qr code, story, instagram, flyer, poster, print" },
  { href: "/dashboard/money?tab=gifts#redeem", label: "Redeem gift card", icon: "gift", keywords: "use gift card, voucher, gift code" },
];

function isActive(item, pathname) {
  if (item.exact) return pathname === item.href;
  return [item.href, ...(item.also || [])].some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

function NavLink({ item, pathname, onClick }) {
  const active = isActive(item, pathname);
  return (
    <Link href={item.href} className={active ? "sh-link active" : "sh-link"} aria-current={active ? "page" : undefined} onClick={onClick}>
      <Icon name={item.icon} />
      <span>{item.label}</span>
    </Link>
  );
}

export default function AppShell({ businessName, slug, email, logout, assistant = false, admin = false }) {
  const pathname = usePathname();
  const router = useRouter();
  const { words, modules } = useTemplate();
  const [drawer, setDrawer] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [quick, setQuick] = useState(null); // null | "all" | "actions"
  const [isMac, setIsMac] = useState(true);

  const on = useCallback((i) => !i.module || modules[i.module] !== false, [modules]);
  const label = useCallback((i) => (i.word ? (i.word === "aClient" ? `Add ${words.client}` : words[i.word]) || i.label : i.label), [words]);
  const groups = useMemo(
    () => GROUPS.map((g) => ({ ...g, items: g.items.filter(on).map((i) => ({ ...i, label: label(i) })) })),
    [on, label]
  );
  const more = useMemo(() => MORE.filter(on), [on]);
  const adminItems = admin ? ADMIN : [];
  const adminOpen = pathname.startsWith("/dashboard/admin");
  const moreOpen = more.some((i) => isActive(i, pathname));
  // Every page, tab and setting the search can find (lib/searchIndex.js),
  // in the pro's words, without switched-off features, admin pages for admins.
  const index = useMemo(() => buildIndex({ words, modules, admin }), [words, modules, admin]);
  const actions = useMemo(
    () => [...ACTIONS, ...(assistant ? [ASSISTANT_ACTION] : [])].map((a) => ({ ...a, label: label(a) })),
    [label, assistant]
  );

  // Close everything when the page changes.
  useEffect(() => {
    setDrawer(false);
    setSheet(false);
    setQuick(null);
  }, [pathname]);

  // Cmd/Ctrl+K opens quick actions; Esc closes whatever is open.
  useEffect(() => {
    setIsMac(/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent));
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setQuick((q) => (q ? null : "all"));
      } else if (e.key === "Escape") {
        setDrawer(false);
        setSheet(false);
        setQuick(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const bookingUrl = `https://www.clientelesuite.com/book/${slug}`;
  const [toast, setToast] = useState(null);
  const go = async (item) => {
    setQuick(null);
    if (item.assistant) {
      // Opens the Assistant panel (AssistantWidget listens for this).
      window.dispatchEvent(new Event("clientele:assistant"));
      return;
    }
    if (item.share) {
      const r = await shareBookingLink(bookingUrl, businessName);
      if (r === "copied") setToast("Booking link copied");
      else if (r === "failed") setToast(bookingUrl);
      if (r === "copied" || r === "failed") setTimeout(() => setToast(null), 2600);
      return;
    }
    router.push(item.href);
  };

  const navBody = (onClick) => (
    <>
      <Link href="/dashboard" className="sh-brand" onClick={onClick}>
        <span className="sh-brand-name">{businessName}</span>
        <span className="sh-brand-mark">Clientele</span>
      </Link>
      <nav className="sh-groups" aria-label="Main">
        {groups.map((g) => (
          <div key={g.label} className="sh-group">
            <p className="sh-group-label">{g.label}</p>
            {g.items.map((i) => (
              <NavLink key={i.href} item={i} pathname={pathname} onClick={onClick} />
            ))}
          </div>
        ))}
        <details className="sh-group sh-more" open={moreOpen || undefined}>
          <summary className="sh-group-label">
            More <Icon name="chevron" size={12} className="sh-chev" />
          </summary>
          {more.map((i) => (
            <NavLink key={i.href} item={i} pathname={pathname} onClick={onClick} />
          ))}
        </details>
        {adminItems.length > 0 && (
          <details className="sh-group sh-more sh-admin" open={adminOpen || undefined}>
            <summary className="sh-group-label">
              Admin <Icon name="chevron" size={12} className="sh-chev" />
            </summary>
            {adminItems.map((i) => (
              <NavLink key={i.href} item={i} pathname={pathname} onClick={onClick} />
            ))}
          </details>
        )}
      </nav>
      <div className="sh-foot">
        <NavLink item={SETTINGS} pathname={pathname} onClick={onClick} />
        <span className="sh-email">{email}</span>
        <form action={logout}>
          <button type="submit" className="sh-logout">
            Log out
          </button>
        </form>
      </div>
    </>
  );

  const tabs = [
    { href: "/dashboard/today", label: "Today", icon: "today", also: ["/dashboard/wrapup", "/dashboard/requests"] },
    { href: "/dashboard/bookings", label: "Calendar", icon: "calendar" },
    { href: "/dashboard/clients", label: words.Clients || "Clients", icon: "clients", also: ["/dashboard/notes", "/dashboard/projects", "/dashboard/packages"] },
    { href: "/dashboard/money", label: "Money", icon: "money", also: ["/dashboard/gift-cards"] },
  ];
  // The phone's More sheet: Home and the main pages without a tab.
  const byHref = (h) => GROUPS.flatMap((g) => g.items).find((i) => i.href === h);
  const sheetMain = [
    byHref("/dashboard"),
    byHref("/dashboard/openings"),
    byHref("/dashboard/reviews"),
    ...GROUPS[2].items.slice(1).filter(on),
    SETTINGS,
  ];
  const moreActive = !tabs.some((t) => isActive(t, pathname));

  return (
    <>
      {/* Wide screens: the nav. Tablets: the same nav as a drawer. */}
      <aside className={drawer ? "sh-side open" : "sh-side"} aria-label="Navigation">
        {navBody(() => setDrawer(false))}
      </aside>
      {drawer && <button type="button" className="sh-scrim" aria-label="Close menu" onClick={() => setDrawer(false)} />}

      {/* Tablets and phones: the top bar. */}
      <header className="sh-top">
        <button type="button" className="sh-top-btn sh-menu" aria-label="Open menu" onClick={() => setDrawer(true)}>
          <Icon name="menu" size={22} />
        </button>
        <Link href="/dashboard" className="sh-top-brand">
          {businessName}
        </Link>
        {/* Search pill (with the keyboard hint), or just the icon on phones. */}
        <button type="button" className="sh-pill" onClick={() => setQuick("all")}>
          <Icon name="search" size={16} />
          <span>Search clients, bookings, settings…</span>
          <kbd className="sh-kbd">{isMac ? "⌘K" : "Ctrl K"}</kbd>
        </button>
        <button type="button" className="sh-top-btn sh-search-icon" aria-label="Search clients, bookings, settings and quick actions" onClick={() => setQuick("all")}>
          <Icon name="search" size={22} />
        </button>
        {/* Every page: share the booking link (phone share sheet, or a menu). */}
        <ShareMenu
          url={bookingUrl}
          businessName={businessName}
          trigger={({ onClick, open }) => (
            <button type="button" className="sh-share" aria-haspopup="menu" aria-expanded={open} onClick={onClick}>
              <Icon name="share" size={17} />
              <span>Share my link</span>
            </button>
          )}
        />
      </header>
      {toast && (
        <p className="sh-toast" role="status">
          {toast}
        </p>
      )}

      {/* Phones: the bottom tab bar and the "+" button. */}
      <nav className="sh-tabs" aria-label="Main">
        {tabs.map((t) => {
          const active = isActive(t, pathname);
          return (
            <Link key={t.href} href={t.href} className={active ? "sh-tab active" : "sh-tab"} aria-current={active ? "page" : undefined}>
              <Icon name={t.icon} size={22} />
              <span>{t.label}</span>
            </Link>
          );
        })}
        <button type="button" className={moreActive ? "sh-tab active" : "sh-tab"} onClick={() => setSheet(true)} aria-haspopup="dialog">
          <Icon name="more" size={22} />
          <span>More</span>
        </button>
      </nav>
      <button type="button" className="sh-fab" aria-label="Quick actions" onClick={() => setQuick("actions")}>
        <Icon name="plus" size={26} />
      </button>

      {sheet && (
        <div className="sh-layer" role="dialog" aria-modal="true" aria-label="More">
          <button type="button" className="sh-scrim" aria-label="Close" onClick={() => setSheet(false)} />
          <div className="sh-sheet">
            <span className="sh-handle" aria-hidden="true" />
            <div className="sh-sheet-list">
              {sheetMain.map((i) => (
                <NavLink key={i.href} item={i} pathname={pathname} onClick={() => setSheet(false)} />
              ))}
            </div>
            <p className="sh-group-label sh-sheet-label">Also</p>
            <div className="sh-sheet-list">
              {more.map((i) => (
                <NavLink key={i.href} item={i} pathname={pathname} onClick={() => setSheet(false)} />
              ))}
            </div>
            {adminItems.length > 0 && (
              <>
                <p className="sh-group-label sh-sheet-label">Admin</p>
                <div className="sh-sheet-list">
                  {adminItems.map((i) => (
                    <NavLink key={i.href} item={i} pathname={pathname} onClick={() => setSheet(false)} />
                  ))}
                </div>
              </>
            )}
            <div className="sh-sheet-foot">
              <span className="sh-email">{email}</span>
              <form action={logout}>
                <button type="submit" className="sh-logout">
                  Log out
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {quick && (
        <QuickSearch
          mode={quick}
          actions={quick === "actions" ? actions.filter((a) => a.fab) : actions}
          index={quick === "actions" ? [] : index}
          clientsWord={words.Clients || "Clients"}
          packagesOn={modules.packages !== false}
          loadClients={quickClients}
          search={searchMyThings}
          onGo={go}
          onClose={() => setQuick(null)}
        />
      )}
    </>
  );
}
