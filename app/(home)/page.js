// The homepage, in black and gold. Built as a launch page: a liquid-gold
// hero (a hand-written WebGL shader) with a live phone in 3D, a pinned
// section where scrolling runs one day of the book, the features as living
// glass panels, the trades, the dashboard, the price list and the FAQ.
//
// Every word on the page is rendered here, on the server, and reads in full
// without JavaScript. The client components only add motion on top, and
// none of it plays with reduced motion. Styles: ./house.css (inside .cx).
import Link from "next/link";
import { Bodoni_Moda, Hanken_Grotesk } from "next/font/google";
import { createClient } from "@/lib/supabase/server";
import { BRAND_NAME } from "@/lib/brand";
import { DEPOSIT_FEE_FIXED_CENTS, DEPOSIT_FEE_PERCENT, PLANS, TRIAL_DAYS } from "@/lib/plans";
import { formatPrice } from "@/lib/money";
import { payLaterAvailable } from "@/lib/payLaterServer";
import { PAY_LATER_FEE_FIXED_CENTS, PAY_LATER_FEE_PERCENT, payLaterNames } from "@/lib/payLater";
import GoldShader from "./GoldShader";
import HeroPhone from "./HeroPhone";
import DayRuns from "./DayRuns";
import FeaturePanels from "./FeaturePanels";
import DashShow from "./DashShow";
import CountUp from "./CountUp";
import Atmosphere from "./Atmosphere";
import "./house.css";

const display = Bodoni_Moda({ subsets: ["latin"], weight: ["400", "500"], style: ["normal", "italic"], variable: "--cx-display" });
const text = Hanken_Grotesk({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--cx-text" });

const TITLE = `${BRAND_NAME}: booking for pros who are booked out.`;
const DESCRIPTION =
  "Booking, deposits, clients and money for hair stylists, barbers, tattoo artists and tutors. Your regulars come first. 14 days free, no card.";

export const metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/" },
  openGraph: { title: TITLE, description: DESCRIPTION, siteName: BRAND_NAME, type: "website", url: "/" },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
};

// The homepage's own colour for the browser chrome (the layout's is the same).
export const viewport = { themeColor: "#060607" };

// Dollars without cents when they're whole ($15, not $15.00).
const price = (cents) => formatPrice(cents).replace(/\.00$/, "");

const DEMO_PAGE = "/book/maison-demo-1f355e";

// The day that runs itself: a full book. The 3:30 cancels as you scroll and
// a regular on the waitlist takes it (DayRuns.js); the visitor can tap any
// other. "deposit" is the dollars the new client pays.
const DAY = [
  { time: "10:00", client: "Maya J.", service: "Silk press", note: "Deposit paid", deposit: 30 },
  { time: "11:30", client: "Dre C.", service: "Taper and beard", note: "Regular, every 2 weeks", deposit: 15 },
  { time: "1:00", client: "Rosa L.", service: "Fine-line, forearm", note: "Reference photos sent", deposit: 80 },
  { time: "3:30", client: "Tasha B.", service: "Knotless braids", note: "Booked three weeks ago", deposit: 50 },
  { time: "6:00", client: "Jordan P.", service: "Trim and style", note: "Rebooked from her phone", deposit: 20 },
];

// The features, set like a service menu: what it is, and what it costs you.
const MENU = [
  {
    title: "For your clients",
    items: [
      ["Your own booking page", "Your name, work and prices"],
      ["Deposits", "Apple Pay, Google Pay or card"],
      ["Reschedule and cancel", "By themselves, inside your rules"],
      ["Waivers and intake forms", "Signed on their phone"],
      ["Aftercare and reminders", "Sent for you"],
      ["Gift cards", "Bought from your page"],
    ],
  },
  {
    title: "For you",
    items: [
      ["Regulars-only times", "Hours nobody else can see"],
      ["Standing appointments", "Held months ahead"],
      ["The waitlist", "Fills cancellations on its own"],
      ["Payment links", "Send by text or Instagram"],
      ["Money", "Cash, Zelle and tips, all counted"],
      ["Clients and notes", "Formulas, photos, history"],
    ],
  },
  {
    title: "For your shop",
    items: [
      ["Every chair", "Its own page, calendar and payouts"],
      ["One page for the owner", "The whole floor, today"],
      ["One bill", "Adjusts when chairs come and go"],
    ],
  },
];

// The six menu items that get a living panel of their own, and the small
// animation each one plays (FeaturePanels.js). Words come from MENU.
const SHOWCASE = [
  ["Your own booking page", "calendar"],
  ["Deposits", "deposit"],
  ["The waitlist", "waitlist"],
  ["Aftercare and reminders", "reminder"],
  ["Money", "money"],
  ["Regulars-only times", "regulars"],
];
const lookup = Object.fromEntries(MENU.flatMap((g) => g.items));
const PANELS = SHOWCASE.map(([name, kind]) => ({ name, kind, what: lookup[name] }));

const TRADES = [
  ["Hair", "Silk presses, color formulas, a deposit on every long service.", "/home/trade-stylist.webp", "A stylist's service menu on a Clientele booking page"],
  ["Barbering", "Every-two-weeks regulars, booked in one tap. Cash and tips counted.", "/home/trade-barber.webp", "A barber's service menu on a Clientele booking page"],
  ["Tattoo", "Ideas and reference photos before they book. Waivers with an age check.", "/home/trade-tattoo.webp", "A tattoo artist's service menu on a Clientele booking page"],
  ["Tutoring", "Packages of sessions, notes after each one, parents kept in the loop.", "/home/trade-tutor.webp", "A tutor's service menu on a Clientele booking page"],
];
const MARQUEE = ["Stylists", "Barbers", "Tattoo artists", "Tutors"];

// The dashboard, one screen at a time (DashShow.js).
const SCREENS = [
  {
    key: "today",
    label: "Today",
    line: "Who's coming, who's a regular, what's paid and what's still open.",
    alt: "Today in Clientele: appointments with regular badges, deposits paid and open times",
  },
  {
    key: "clients",
    label: "Clients",
    line: "Formulas, photos and history for every client.",
    alt: "Clients in Clientele: a client list with visits and notes",
  },
  {
    key: "money",
    label: "Money",
    line: "Cash, Zelle and tips, all counted.",
    alt: "Money in Clientele: the month's earnings, deposits and tips",
  },
  {
    key: "insights",
    label: "Insights",
    line: "Your month in numbers, and the regulars who keep coming back.",
    alt: "Insights in Clientele: revenue, visits and how clients come back",
  },
];

const FAQ = [
  {
    q: "Do my clients need an app?",
    a: "No. They book from your link in any browser, pay a deposit if you ask for one, and manage their visit from the confirmation email.",
  },
  {
    q: "What does taking deposits cost?",
    a: `${DEPOSIT_FEE_PERCENT}% + ${DEPOSIT_FEE_FIXED_CENTS}¢ per deposit, which covers card processing. It goes straight to your own Stripe account. Your clients never pay booking fees.`,
  },
  {
    q: "I'm on Booksy, GlossGenius or Square. How hard is it to move?",
    a: "Send us screenshots of your menu and we set up your services for you, free. Import your client list from a spreadsheet. Keep your old app until you're ready.",
  },
  {
    q: "What are regulars?",
    a: "The clients who keep your book full. Give them times nobody else sees, standing appointments held months ahead, and first pick of new openings.",
  },
  {
    q: "Does it work for a shop?",
    a: `Yes. ${price(PLANS.allin.monthlyCents)} a month for your chair and ${price(PLANS.chair.monthlyCents)} for each other one, on one bill. Every chair gets its own booking page, calendar and payouts.`,
  },
  {
    q: "Can I leave?",
    a: "Any time, from Settings, with no fee. Download your clients, bookings and payments first.",
  },
];

// One endless line of words (two copies, so the loop has no seam).
function Marquee({ words, layer }) {
  return (
    <div className={`cx-marquee-track ${layer}`}>
      {[0, 1].map((copy) => (
        <span key={copy} className="cx-marquee-run">
          {words.map((w) => (
            <span key={w} className="cx-marquee-word">
              {w}
              <i className="cx-marquee-dot" />
            </span>
          ))}
        </span>
      ))}
    </div>
  );
}

export default async function HomePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const account = user ? { href: "/dashboard", label: "Your dashboard" } : { href: "/login", label: "Log in" };
  const { allin, chair } = PLANS;
  const later = await payLaterAvailable().catch(() => []);
  const faq = later.length
    ? [
        ...FAQ.slice(0, 2),
        {
          q: "Can clients pay over time?",
          a: `If you turn it on. Deposits and payment links of $50 or more can be split with ${payLaterNames(later)}. You're paid in full; the fee on those payments is ${PAY_LATER_FEE_PERCENT}% + ${PAY_LATER_FEE_FIXED_CENTS}¢.`,
        },
        ...FAQ.slice(2),
      ]
    : FAQ;

  return (
    <div className={`cx ${display.variable} ${text.variable}`}>
      <a href="#main" className="cx-skip">
        Skip to the page
      </a>
      {/* The page-wide effects: gold dust, grain, cursor glow, scroll line,
          reveals, parallax, magnetic buttons, the header turning to glass. */}
      <Atmosphere />
      <div className="cx-progress" aria-hidden="true">
        <span />
      </div>

      <header className="cx-nav">
        <div className="cx-frame cx-nav-row">
          <Link href="/" className="cx-mark" aria-label={`${BRAND_NAME} home`}>
            clientele
          </Link>
          <nav className="cx-nav-links" aria-label="Main">
            <a href="#menu">What&apos;s included</a>
            <a href="#shops">Shops</a>
            <a href="#prices">Pricing</a>
            <Link href="/find">Find your pro</Link>
          </nav>
          <div className="cx-nav-end">
            <Link href={account.href} className="cx-link">
              {account.label}
            </Link>
            {!user && (
              <Link href="/signup?next=import" className="cx-btn cx-btn-small" data-magnetic>
                <span>Start free</span>
              </Link>
            )}
          </div>
        </div>
      </header>

      <main id="main">
        {/* ---------- Hero: liquid gold, and a phone that books itself ---------- */}
        <section className="cx-hero" aria-labelledby="hero-title">
          <GoldShader />
          <div className="cx-hero-scrim" aria-hidden="true" />
          <div className="cx-frame cx-hero-grid">
            <div className="cx-hero-copy">
              <h1 id="hero-title" className="cx-hero-title">
                <span className="cx-line">
                  <span>Your book, kept</span>
                </span>{" "}
                <span className="cx-line">
                  <span>the way you keep</span>
                </span>{" "}
                <span className="cx-line">
                  <span>your chair.</span>
                </span>
              </h1>
              <p className="cx-hero-sub">
                Booking, deposits and regulars for stylists, barbers and tattoo artists who are booked out and want to stay that
                way.
              </p>
              <div className="cx-actions">
                <Link href="/signup?next=import" className="cx-btn" data-magnetic>
                  <span>Start {TRIAL_DAYS} days free</span>
                </Link>
                <Link href={DEMO_PAGE} className="cx-btn cx-btn-glass" data-magnetic>
                  <span>See a booking page</span>
                </Link>
              </div>
              <p className="cx-small">No card. We move your menu over for you.</p>
            </div>
            <HeroPhone />
          </div>
        </section>

        {/* ---------- The day runs itself (pinned, scroll-driven) ---------- */}
        <DayRuns
          day={DAY}
          label="A Saturday in Clientele: five appointments. Cancel one and a regular on the waitlist fills it."
        />

        {/* ---------- Both sides: the dashboard ---------- */}
        <section className="cx-sides" aria-labelledby="sides-title">
          <div className="cx-frame">
            <div className="cx-head" data-reveal>
              <h2 id="sides-title" className="cx-gold-type cx-display">
                One appointment, two sides.
              </h2>
              <div className="cx-sides-copy">
                <p>
                  <strong>What your client sees.</strong> Your page, your prices, open times and a deposit in one tap. No app to
                  download.
                </p>
                <p>
                  <strong>What you see.</strong> Today at a glance: who&apos;s coming, who&apos;s a regular, what&apos;s paid and
                  what&apos;s still open.
                </p>
              </div>
            </div>
            <DashShow screens={SCREENS} />
          </div>
        </section>

        {/* ---------- The menu: living glass panels, then the whole list ---------- */}
        <section id="menu" className="cx-menu" aria-labelledby="menu-title">
          <div className="cx-frame">
            <div className="cx-head" data-reveal>
              <h2 id="menu-title" className="cx-gold-type cx-display">
                The menu
              </h2>
              <p className="cx-lede">Everything below is included in one plan. Nothing is an add-on.</p>
            </div>
            <FeaturePanels panels={PANELS} />
            <div className="cx-menu-cols">
              {MENU.map((group) => (
                <div
                  key={group.title}
                  className="cx-menu-group cx-glass"
                  id={group.title === "For your shop" ? "shops" : undefined}
                  data-reveal
                >
                  <h3>{group.title}</h3>
                  <dl>
                    {group.items.map(([name, what]) => (
                      <div key={name}>
                        <dt>{name}</dt>
                        <dd>{what}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ---------- Trades: the marquee and the four menus ---------- */}
        <section className="cx-trades" aria-labelledby="trades-title">
          <h2 id="trades-title" className="visually-hidden">
            Made for your trade
          </h2>
          {/* Decorative: the same four words are the list below. */}
          <div className="cx-marquee" aria-hidden="true">
            <Marquee words={MARQUEE} layer="is-outline" />
            {/* The gold copy, seen only through a window at the centre. */}
            <div className="cx-marquee-window">
              <Marquee words={MARQUEE} layer="is-fill" />
            </div>
          </div>
          <div className="cx-frame">
            <ul className="cx-trade-list">
              {TRADES.map(([name, line, img, alt], i) => (
                <li key={name} data-reveal style={{ "--i": i }}>
                  <div className="cx-trade-shot" data-parallax={[0.06, -0.05, 0.08, -0.04][i]}>
                    <img src={img} alt={alt} width="620" height="1056" loading="lazy" decoding="async" />
                  </div>
                  <div className="cx-trade-copy">
                    <h3 className="cx-trade">{name}</h3>
                    <p>{line}</p>
                  </div>
                </li>
              ))}
            </ul>
            <p className="cx-small cx-trades-note">
              Pick your trade when you sign up and Clientele sets itself up for it: the words, the services, the forms.
            </p>
          </div>
        </section>

        {/* ---------- Price list ---------- */}
        <section id="prices" className="cx-prices" aria-labelledby="prices-title">
          <div className="cx-frame">
            <div className="cx-head" data-reveal>
              <h2 id="prices-title" className="cx-gold-type cx-display">
                The price list
              </h2>
              <p className="cx-lede">One plan with everything. {TRIAL_DAYS} days free, no card. Pay yearly and get two months free.</p>
            </div>
            <div className="cx-price-cards">
              <article className="cx-price-card is-main" data-reveal data-tilt>
                <div className="cx-price-in">
                  <h3>Your chair, everything included</h3>
                  <p className="cx-price">
                    <CountUp text={`${price(allin.monthlyCents)} a month`} />
                  </p>
                  <p className="cx-price-note">Every item on the menu. {TRIAL_DAYS} days free, no card.</p>
                  <Link href="/signup?next=import" className="cx-btn" data-magnetic>
                    <span>Start {TRIAL_DAYS} days free</span>
                  </Link>
                </div>
              </article>
              <article className="cx-price-card" data-reveal data-tilt>
                <div className="cx-price-in">
                  <h3>Each extra chair in your shop</h3>
                  <p className="cx-price">
                    <CountUp text={`${price(chair.monthlyCents)} a month`} />
                  </p>
                  <p className="cx-price-note">Its own page, calendar and payouts, on one bill.</p>
                  <a href="#shops" className="cx-btn cx-btn-glass" data-magnetic>
                    <span>For your shop</span>
                  </a>
                </div>
              </article>
            </div>
            <table className="cx-list" data-reveal>
              <caption className="visually-hidden">Fees and set-up</caption>
              <tbody>
                <tr>
                  <th scope="row">Deposits and payments online</th>
                  <td>
                    {DEPOSIT_FEE_PERCENT}% + {DEPOSIT_FEE_FIXED_CENTS}¢
                  </td>
                </tr>
                <tr>
                  <th scope="row">Booking fees charged to your clients</th>
                  <td>None</td>
                </tr>
                <tr>
                  <th scope="row">Setting up your services</th>
                  <td>Free, we do it</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* ---------- Questions ---------- */}
        <section className="cx-faq" aria-labelledby="faq-title">
          <div className="cx-frame cx-faq-grid">
            <div data-reveal>
              <h2 id="faq-title" className="cx-gold-type cx-display">
                Questions
              </h2>
            </div>
            <div className="cx-faq-list">
              {faq.map((f) => (
                <details key={f.q} data-reveal>
                  <summary>{f.q}</summary>
                  <div className="cx-faq-a">
                    <p>{f.a}</p>
                  </div>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* ---------- Last word ---------- */}
        <section className="cx-final" aria-labelledby="final-title">
          <div className="cx-frame" data-reveal>
            <h2 id="final-title" className="cx-gold-type cx-display">
              Keep your book full.
            </h2>
            <div className="cx-actions cx-actions-center">
              <Link href="/signup?next=import" className="cx-btn" data-magnetic>
                <span>Start {TRIAL_DAYS} days free</span>
              </Link>
              <Link href={DEMO_PAGE} className="cx-btn cx-btn-glass" data-magnetic>
                <span>See a booking page</span>
              </Link>
            </div>
            <p className="cx-small">No card. We move your menu over for you.</p>
          </div>
        </section>
      </main>

      <footer className="cx-foot">
        <div className="cx-frame">
          <p className="cx-foot-mark cx-gold-type" aria-hidden="true">
            clientele
          </p>
          <div className="cx-foot-row">
            <p>Booking for stylists, barbers, tattoo artists and tutors.</p>
            <nav aria-label="Footer">
              <Link href="/find">Find your pro</Link>
              <Link href="/switch">Switching</Link>
              <Link href="/help">Help</Link>
              <Link href="/terms">Terms</Link>
              <Link href="/privacy">Privacy</Link>
              <Link href={account.href}>{account.label}</Link>
            </nav>
          </div>
        </div>
      </footer>
    </div>
  );
}
