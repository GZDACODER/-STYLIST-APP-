// The homepage, in Stone: warm stone paper, charcoal, ink, and brass kept
// for small details. Schibsted Grotesk for headlines and interface,
// Newsreader for the voice. Real photographs of real trades (sources kept
// in photoCredits.js, not shown on the page).
//
// Every word on the page is rendered here, on the server, and reads in full
// without JavaScript. Motion is added on top and none of it plays with
// reduced motion:
//   - the opening: the hero photo is uncovered by a wipe as it settles, and
//     the headline rises in line by line (CSS, started by the small inline
//     script below so nothing is hidden when scripts don't run);
//   - scrolling: photos drift slower than the words, rules and captions draw
//     in, the prices count once (StoneMotion.js, CountUp.js);
//   - the day ledger plays a cancellation filling itself (DayLedger.js);
//   - the trades row swipes and drags (TradeRow.js).
// Headings: a heading that is a real sentence keeps its full stop
// ("Regulars come first."); a label doesn't ("What's included").
// The two app screens (public/home/app/) are taken from a production build
// with made-up sample data, against a local fake Supabase: scripts/capture-homepage-shots.cjs stone.
// Styles: ./home.css (everything inside .st).
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { BRAND_NAME } from "@/lib/brand";
import { DEPOSIT_FEE_LABEL, FOUNDERS, PLANS, SUPPORT, TEXTS_INCLUDED, TEXT_PACK_CENTS, TEXT_PACK_SIZE, TRIAL_DAYS } from "@/lib/plans";
import { founderSpotsLeft } from "@/lib/billing";
import { formatPrice } from "@/lib/money";
import { payLaterAvailable } from "@/lib/payLaterServer";
import { PAY_LATER_FEE_FIXED_CENTS, PAY_LATER_FEE_PERCENT, payLaterNames } from "@/lib/payLater";
import { PHOTOS } from "./photoCredits";
import Photo from "./Photo";
import CountUp from "./CountUp";
import DayLedger from "./DayLedger";
import TradeRow from "./TradeRow";
import StoneMotion from "./StoneMotion";
import "./home.css";

const TITLE = `${BRAND_NAME}: booking for pros who are booked out.`;
const DESCRIPTION =
  "Booking, deposits, clients and money for stylists, barbers, tattoo artists and tutors. Your regulars come first. 14 days free, no card.";

export const metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/" },
  openGraph: { title: TITLE, description: DESCRIPTION, siteName: BRAND_NAME, type: "website", url: "/" },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
};

// The stone of the page, for the browser chrome.
export const viewport = { themeColor: "#EDE8E0" };

// Dollars without cents when they're whole ($15, not $15.00).
const price = (cents) => formatPrice(cents).replace(/\.00$/, "");

const DEMO_PAGE = "/book/maison-demo-1f355e";

// Runs while the page is still being read, before the hero is drawn: it
// turns on the opening motion only when scripts run and the visitor hasn't
// asked for reduced motion. Without it, everything simply shows.
const MOTION_FLAG = `try{if(!matchMedia("(prefers-reduced-motion: reduce)").matches)document.documentElement.setAttribute("data-st-motion","")}catch(e){}`;

// The headline, one line per mask.
const HEADLINE = ["Your book,", "kept the way", "you keep", "your chair."];

// A Saturday, fully booked. "deposit" is what the new client pays when the
// waitlist fills a cancelled time (DayLedger.js).
const DAY = [
  { time: "10:00", client: "Maya J.", service: "Silk press", note: "Deposit paid", deposit: 30 },
  { time: "11:30", client: "Dre C.", service: "Taper and beard", note: "Standing, every 2 weeks", deposit: 15, regular: true },
  { time: "1:00", client: "Rosa L.", service: "Fine-line, forearm", note: "Reference photos sent", deposit: 80 },
  { time: "3:30", client: "Tasha B.", service: "Knotless braids", note: "Booked three weeks ago", deposit: 50 },
  { time: "6:00", client: "Jordan P.", service: "Trim and style", note: "Rebooked from her phone", deposit: 20 },
];

// The features, set like a service menu: what it is, and what it does.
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
];

const SHOP = [
  ["Every chair", "Its own page, calendar and payouts"],
  ["One page for the owner", "The whole floor, today"],
  ["One bill", "Adjusts when chairs come and go"],
];

const PERKS = MENU[1].items.slice(0, 3);

// The app itself, from a production build of Clientele with made-up sample
// data (two pictures, each in two widths). Captions say what each one is.
const APP_SHOTS = [
  {
    file: "home-ipad",
    shape: "wide",
    widths: [1200, 2000],
    width: 2000,
    height: 1397,
    sizes: "(max-width: 1100px) 100vw, 62vw",
    alt: "Clientele's Home screen on an iPad in landscape, with sample data: 5 appointments today, the week 89% booked, and $2,680 earned in November, drawn as a line against October's",
    caption: "Home, on an iPad. Your week and your month, at a glance.",
  },
  {
    file: "today-iphone",
    shape: "tall",
    widths: [480, 786],
    width: 786,
    height: 1704,
    sizes: "(max-width: 600px) 72vw, (max-width: 1100px) 40vw, 24vw",
    alt: "Clientele's Today screen on an iPhone, with sample data: 5 appointments today with 3 still to come, two visits to wrap up, and the first appointments in time order with regulars marked and a deposit paid",
    caption: "Today, on an iPhone. Both screens show sample\u00a0data.",
  },
];

// Every photo in the row is cut to the same shape (4:5, home.css), so the
// captions line up; pos keeps each subject in frame.
const TRADES = [
  { name: "Hair", line: "Silk presses, color formulas, a deposit on every long service.", photo: PHOTOS.braids, pos: "45% 40%" },
  { name: "Barbering", line: "Every-two-weeks regulars, booked in one tap. Cash and tips counted.", photo: PHOTOS.barberComb, pos: "50% 50%" },
  { name: "Tattoo", line: "Ideas and reference photos before they book. Waivers with an age check.", photo: PHOTOS.tattoo, pos: "50% 45%" },
  { name: "Tutoring", line: "Packages of sessions, notes after each one, parents kept in the loop.", photo: PHOTOS.tutor, pos: "47% 50%" },
];

const FAQ = [
  {
    q: "Do my clients need an app?",
    a: "No. They book from your link in any browser, pay a deposit if you ask for one, and manage their visit from the confirmation email.",
  },
  {
    q: "What does taking deposits cost?",
    a: `Only Stripe's own card rate, ${DEPOSIT_FEE_LABEL} per deposit. Clientele adds nothing on top. The deposit goes straight to your own Stripe account, and your clients never pay booking fees.`,
  },
  {
    q: "Are text reminders included?",
    a: `Yes. ${TEXTS_INCLUDED.toLocaleString("en-US")} texts a month are included with your plan. If you ever send more, it's ${price(TEXT_PACK_CENTS)} for each extra ${TEXT_PACK_SIZE}. Emails are always free.`,
  },
  {
    q: "How do I get help?",
    a: `Ask the AI helper in your dashboard for an answer straight away, any time. Or email us and ${SUPPORT.human} answers, ${SUPPORT.hours}, every day.`,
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
    a: `Yes. ${price(PLANS.allin.monthlyCents)} a month for your chair and ${price(PLANS.chair.monthlyCents)} for each extra chair, on one bill. Every chair gets its own booking page, calendar and payouts.`,
  },
  {
    q: "Can I leave?",
    a: "Any time, from Settings, with no fee. Download your clients, bookings and payments first.",
  },
];

// A ruled list of name and what it does; each rule draws in on scroll.
// For pros moving from another booking app: what changes, and the three
// steps of moving (the full walk-through is /switch). Prices come from
// lib/plans.js, so this can't drift from the price list.
const SWITCH_POINTS = [
  [
    "One price, everything in.",
    `${price(PLANS.allin.monthlyCents)} a month for your chair. No tiers to climb, and clients never pay a booking fee. ${TEXTS_INCLUDED.toLocaleString("en-US")} texts a month included.`,
  ],
  ["The clients you bring stay yours.", "No marketplace and no cut of new clients."],
  ["Your deposits go to your Stripe.", "You pay Stripe\u2019s standard rate, and we add nothing on top."],
  [
    "A real person, fast.",
    `Instant answers from the in-app helper, and a person replies within an hour, ${SUPPORT.hours}.`,
  ],
];
const SWITCH_STEPS = [
  ["Send us your menu and client list.", "Screenshots and your old app\u2019s client export are enough; we set it up free."],
  ["Open your times.", "Mark regulars-only hours and block times already booked elsewhere."],
  ["Share your link with regulars first, then your bio.", "Old appointments finish in your old app."],
];

function Ruled({ items, className = "" }) {
  return (
    <dl className={`st-ruled ${className}`}>
      {items.map(([name, what], i) => (
        <div key={name} style={{ "--d": `${i * 70}ms` }}>
          <span className="st-rule" data-reveal="rule" aria-hidden="true" />
          <dt>{name}</dt>
          <dd>{what}</dd>
        </div>
      ))}
    </dl>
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
  // Founders price ($19 for the first 50): shown while spots are left.
  const founderSpots = await founderSpotsLeft().catch(() => 0);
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

  const navLinks = (
    <>
      <a className="st-link" href="#menu">
        What&apos;s included
      </a>
      <a className="st-link" href="#shops">
        Shops
      </a>
      <a className="st-link" href="#prices">
        Pricing
      </a>
      <Link className="st-link" href="/find">
        Find your pro
      </Link>
    </>
  );

  return (
    <div className="st">
      <script dangerouslySetInnerHTML={{ __html: MOTION_FLAG }} />
      <a href="#main" className="st-skip">
        Skip to the page
      </a>
      <StoneMotion />

      <header className="st-head">
        <div className="st-frame st-head-row">
          <Link href="/" className="st-wordmark" aria-label={`${BRAND_NAME} home`}>
            {BRAND_NAME}
          </Link>
          <nav className="st-nav" aria-label="Main">
            {navLinks}
          </nav>
          <div className="st-head-end">
            <Link href={account.href} className="st-link">
              {account.label}
            </Link>
            {!user && (
              <Link href="/signup?next=import" className="st-btn st-btn-small">
                Start free
              </Link>
            )}
            {/* Phones and iPad portrait: the same links behind one word. */}
            <details className="st-menu">
              <summary>Menu</summary>
              <nav className="st-menu-list" aria-label="Main, small screens">
                {navLinks}
              </nav>
            </details>
          </div>
        </div>
      </header>

      <main id="main">
        {/* ---------- Hero ---------- */}
        <section className="st-hero" aria-labelledby="hero-title">
          <div className="st-hero-copy">
            <h1 id="hero-title" className="st-h1">
              {HEADLINE.map((line, i) => (
                <span key={line} className="st-line" style={{ "--i": i }}>
                  <span>{line}</span>{" "}
                </span>
              ))}
            </h1>
            <p className="st-sub st-in" style={{ "--i": 0 }}>
              Booking, deposits and regulars for stylists, barbers, tattoo artists and tutors who are booked out and want to stay that&nbsp;way.
            </p>
            <div className="st-actions st-in" style={{ "--i": 1 }}>
              <Link href="/signup?next=import" className="st-btn st-btn-brass">
                Start {TRIAL_DAYS} days free
              </Link>
              <Link href={DEMO_PAGE} className="st-textlink">
                See a booking page
              </Link>
            </div>
            <p className="st-note st-in" style={{ "--i": 2 }}>
              No card. We move your menu over for you.
            </p>
            <dl className="st-terms st-in" style={{ "--i": 3 }}>
              <span className="st-brass-rule" aria-hidden="true" />
              <div>
                <dt>{price(allin.monthlyCents)}</dt>
                <dd>a month for your chair, the whole menu included</dd>
              </div>
              <div>
                <dt>{price(chair.monthlyCents)}</dt>
                <dd>a month for each extra chair in your shop</dd>
              </div>
            </dl>
          </div>
          <Photo
            photo={PHOTOS.beardTrim}
            className="st-hero-photo"
            sizes="(max-width: 1100px) 100vw, 60vw"
            priority
          />
        </section>

        {/* ---------- What you see: the app itself ---------- */}
        <section className="st-app" aria-labelledby="app-title">
          <div className="st-frame">
            <div className="st-section-head">
              <h2 id="app-title" className="st-h2" data-reveal>
                What you see
              </h2>
              <p className="st-lede" data-reveal style={{ "--d": "80ms" }}>
                Today at a glance: who&apos;s coming, who&apos;s a regular, what&apos;s paid and what&apos;s still open.
              </p>
              <span className="st-rule st-head-rule" data-reveal="rule" aria-hidden="true" />
            </div>
            <div className="st-grid st-app-grid">
              {APP_SHOTS.map((s) => (
                <figure key={s.file} className={`st-shot is-${s.shape}`}>
                  <div className="st-shot-frame" data-reveal>
                    <img
                      src={`/home/app/${s.file}-${s.widths[0]}.webp`}
                      srcSet={s.widths.map((w) => `/home/app/${s.file}-${w}.webp ${w}w`).join(", ")}
                      sizes={s.sizes}
                      width={s.width}
                      height={s.height}
                      alt={s.alt}
                      loading="lazy"
                      decoding="async"
                    />
                  </div>
                  <figcaption className="st-cap" data-reveal="cap">
                    {s.caption}
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>

        {/* ---------- Regulars come first ---------- */}
        <section className="st-regulars st-dark" aria-labelledby="regulars-title">
          <div className="st-frame st-grid">
            <Photo
              photo={PHOTOS.barberLaughing}
              className="st-regulars-photo"
              sizes="(max-width: 1100px) 100vw, 40vw"
              drift={0.08}
            />
            <div className="st-regulars-copy">
              <h2 id="regulars-title" className="st-h2" data-reveal>
                Regulars come first.
              </h2>
              <p className="st-lede" data-reveal style={{ "--d": "80ms" }}>
                The clients who keep your book full. Give them times nobody else sees, standing appointments held months ahead,
                and first pick of new openings.
              </p>
              <Ruled items={PERKS} className="st-perks" />
              <blockquote className="st-pull" data-reveal>
                <p>When the 3:30 cancels, a regular on your waitlist takes it before you&apos;ve put the clippers&nbsp;down.</p>
              </blockquote>
            </div>
          </div>
        </section>

        {/* ---------- The day runs itself ---------- */}
        <section className="st-day" aria-labelledby="day-title">
          <div className="st-frame">
            <div className="st-section-head">
              <h2 id="day-title" className="st-h2" data-reveal>
                The day runs itself.
              </h2>
              <p className="st-lede" data-reveal style={{ "--d": "80ms" }}>
                Here is a Saturday, fully booked. Tap any appointment to cancel it and watch what Clientele does next.
                Nothing is sent; it&apos;s only a sample.
              </p>
              <span className="st-rule st-head-rule" data-reveal="rule" aria-hidden="true" />
            </div>
            <div className="st-grid st-day-grid">
              <DayLedger day={DAY} />
              <aside className="st-day-aside">
                <Photo photo={PHOTOS.curling} className="st-day-photo" sizes="(max-width: 1100px) 100vw, 34vw" drift={0.05} />
                <div className="st-sides">
                  <p data-reveal>
                    <strong>What your client sees.</strong> Your page, your prices, open times and a deposit in one tap. No app
                    to download.
                  </p>
                </div>
              </aside>
            </div>
          </div>
        </section>

        {/* ---------- The menu ---------- */}
        <section id="menu" className="st-menu-section" aria-labelledby="menu-title">
          <div className="st-frame">
            <div className="st-section-head st-menu-head">
              <h2 id="menu-title" className="st-h2" data-reveal>
                What&apos;s included
              </h2>
              <p className="st-lede" data-reveal style={{ "--d": "80ms" }}>
                Everything below comes in one&nbsp;plan.
              </p>
              <Photo
                photo={PHOTOS.scissors}
                className="st-menu-photo"
                sizes="(max-width: 600px) 100vw, (max-width: 1100px) 60vw, 34vw"
              />
              <span className="st-rule st-head-rule" data-reveal="rule" aria-hidden="true" />
            </div>
            <div className="st-grid st-menu-cols">
              {MENU.map((group) => (
                <div key={group.title} className="st-menu-group">
                  <h3 className="st-h3" data-reveal>
                    {group.title}
                  </h3>
                  <Ruled items={group.items} />
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ---------- Shops ---------- */}
        <section id="shops" className="st-shops" aria-labelledby="shops-title">
          <Photo photo={PHOTOS.barbershop} className="st-shops-photo" sizes="100vw" drift={0.1} wide />
          <div className="st-frame st-grid st-shops-body">
            <div className="st-shops-copy">
              <h2 id="shops-title" className="st-h2" data-reveal>
                For your shop
              </h2>
              <p className="st-lede" data-reveal style={{ "--d": "80ms" }}>
                Every chair gets its own booking page, calendar and payouts. You see the whole floor, and pay one bill.
              </p>
            </div>
            <Ruled items={SHOP} className="st-shops-list" />
          </div>
        </section>

        {/* ---------- Made for your trade ---------- */}
        <section className="st-trades" aria-labelledby="trades-title">
          <div className="st-frame">
            <div className="st-section-head">
              <h2 id="trades-title" className="st-h2" data-reveal>
                Made for your trade
              </h2>
              <p className="st-lede" data-reveal style={{ "--d": "80ms" }}>
                Pick your trade when you sign up and Clientele sets itself up for it: the words, the services, the forms.
              </p>
              <span className="st-rule st-head-rule" data-reveal="rule" aria-hidden="true" />
            </div>
          </div>
          <TradeRow>
            {TRADES.map((t) => (
              <li key={t.name} className="st-trade" style={{ "--pos": t.pos }}>
                <Photo photo={t.photo} className="st-trade-photo" sizes="(max-width: 600px) 80vw, 32vw">
                  <h3 className="st-trade-name">{t.name}</h3>
                  <p className="st-trade-line">{t.line}</p>
                </Photo>
              </li>
            ))}
          </TradeRow>
        </section>

        {/* ---------- Switching from another app ---------- */}
        <section id="switching" className="st-switch" aria-labelledby="switch-title">
          <div className="st-frame">
            <span className="st-rule" data-reveal="rule" aria-hidden="true" />
            <div className="st-grid st-switch-top">
              <div className="st-switch-copy">
                <p className="st-eyebrow" data-reveal>
                  Switching from Booksy or GlossGenius
                </p>
                <h2 id="switch-title" className="st-h2" data-reveal style={{ "--d": "60ms" }}>
                  Bring your regulars. Leave the fees behind.
                </h2>
                <p className="st-lede" data-reveal style={{ "--d": "120ms" }}>
                  One plan with everything in it, no cut of the clients you bring, and deposits that land in your own Stripe
                  account. Moving takes about an hour, and you keep your old app until its last appointment is done.
                </p>
                <div className="st-actions" data-reveal style={{ "--d": "180ms" }}>
                  <Link href="/signup?next=import" className="st-btn">
                    Start free
                  </Link>
                  <Link href="/switch" className="st-textlink">
                    See the switching steps
                  </Link>
                </div>
                <p className="st-note" data-reveal style={{ "--d": "220ms" }}>
                  {TRIAL_DAYS} days free. No card needed.
                </p>
              </div>
              <Ruled items={SWITCH_POINTS} className="st-switch-points" />
            </div>

            <h3 className="st-h3 st-switch-how" data-reveal>
              How switching works
            </h3>
            <ol className="st-switch-steps">
              {SWITCH_STEPS.map(([name, what], i) => (
                <li key={name} data-reveal style={{ "--d": `${i * 90}ms` }}>
                  <span className="st-switch-num" aria-hidden="true">
                    {i + 1}
                  </span>
                  <strong>{name}</strong>
                  <span>{what}</span>
                </li>
              ))}
            </ol>

            {founderSpots > 0 && (
              <p className="st-switch-founders" data-reveal>
                Be one of our first {FOUNDERS.spots} founding pros and pay{" "}
                <strong>{price(FOUNDERS.monthlyCents)} a month</strong>, locked in for {FOUNDERS.months} months.
              </p>
            )}
          </div>
        </section>

        {/* ---------- Price list ---------- */}
        <section id="prices" className="st-prices st-tint" aria-labelledby="prices-title">
          <div className="st-frame">
            <div className="st-section-head">
              <h2 id="prices-title" className="st-h2" data-reveal>
                The price list
              </h2>
              <p className="st-lede" data-reveal style={{ "--d": "80ms" }}>
                One plan with everything on the menu. {TRIAL_DAYS}&nbsp;days free, no card. Pay yearly and get two months free.
              </p>
              <span className="st-rule st-head-rule" data-reveal="rule" aria-hidden="true" />
            </div>
            <div className="st-grid st-price-cols">
              <article className="st-price">
                <p className="st-figure">
                  <CountUp text={price(allin.monthlyCents)} />
                  <span> a month</span>
                </p>
                <h3 className="st-h3">Your chair, the whole menu included</h3>
                <p className="st-price-note">Every item on the menu. {TRIAL_DAYS} days free, no card.</p>
                {founderSpots > 0 && (
                  <p className="st-price-note st-founders">
                    <strong>Founders price: {price(FOUNDERS.monthlyCents)} a month</strong> for the first {FOUNDERS.spots} pros,
                    locked for {FOUNDERS.months} months.
                    {founderSpots < FOUNDERS.spots && ` ${founderSpots} left.`}
                  </p>
                )}
                <Link href="/signup?next=import" className="st-btn">
                  Start {TRIAL_DAYS} days free
                </Link>
              </article>
              <article className="st-price">
                <p className="st-figure">
                  <CountUp text={price(chair.monthlyCents)} />
                  <span> a month</span>
                </p>
                <h3 className="st-h3">Each extra chair in your shop</h3>
                <p className="st-price-note">Its own page, calendar and payouts, on one bill.</p>
                <a href="#shops" className="st-textlink">
                  How it works for a shop
                </a>
              </article>
              <table className="st-fees">
                <caption>Fees and setup</caption>
                <tbody>
                  <tr>
                    <th scope="row">Deposits and payments online</th>
                    <td>
                      Stripe&apos;s rate, {DEPOSIT_FEE_LABEL}
                      <small>Clientele adds nothing</small>
                    </td>
                  </tr>
                  <tr>
                    <th scope="row">Text reminders</th>
                    <td>
                      {TEXTS_INCLUDED.toLocaleString("en-US")} a month included
                      <small>
                        then {price(TEXT_PACK_CENTS)} per {TEXT_PACK_SIZE}
                      </small>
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
                  <tr>
                    <th scope="row">Support</th>
                    <td>
                      Instant AI helper
                      <small>
                        and {SUPPORT.human}, {SUPPORT.hours}
                      </small>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div className="st-grid st-price-foot">
              <p className="st-price-note st-price-extra">
                Optional: the Assistant, {price(PLANS.assistant.monthlyCents)} a month. Ask about your schedule and make changes
                in your own&nbsp;words.
              </p>
              <Photo
                photo={PHOTOS.tip}
                className="st-price-photo"
                sizes="(max-width: 600px) 100vw, (max-width: 1100px) 50vw, 32vw"
              />
            </div>
          </div>
        </section>

        {/* ---------- Questions ---------- */}
        <section className="st-faq" aria-labelledby="faq-title">
          <div className="st-frame st-grid">
            <h2 id="faq-title" className="st-h2 st-faq-title" data-reveal>
              Questions
            </h2>
            <div className="st-faq-list">
              {faq.map((f, i) => (
                <details key={f.q}>
                  <summary>
                    <span className="st-rule" data-reveal="rule" style={{ "--d": `${i * 60}ms` }} aria-hidden="true" />
                    {f.q}
                    <i className="st-plus" aria-hidden="true" />
                  </summary>
                  <p>{f.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* ---------- Last word ---------- */}
        <section className="st-final" aria-labelledby="final-title">
          <div className="st-frame st-grid">
            <Photo photo={PHOTOS.barberChair} className="st-final-photo" sizes="(max-width: 1100px) 100vw, 40vw" drift={0.07} />
            <div className="st-final-copy">
              <h2 id="final-title" className="st-h1 st-final-title" data-reveal>
                Keep your book full.
              </h2>
              <div className="st-actions" data-reveal style={{ "--d": "80ms" }}>
                <Link href="/signup?next=import" className="st-btn">
                  Start {TRIAL_DAYS} days free
                </Link>
                <Link href={DEMO_PAGE} className="st-textlink">
                  See a booking page
                </Link>
              </div>
              <p className="st-note" data-reveal style={{ "--d": "140ms" }}>
                No card. We move your menu over for you.
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="st-foot st-dark">
        <div className="st-frame">
          <div className="st-foot-row">
            <p className="st-foot-mark">{BRAND_NAME}</p>
            <p className="st-foot-line">Booking for stylists, barbers, tattoo artists and tutors.</p>
            <nav className="st-foot-nav" aria-label="Footer">
              <Link className="st-link" href="/find">
                Find your pro
              </Link>
              <Link className="st-link" href="/switch">
                Switching
              </Link>
              <Link className="st-link" href="/help">
                Help
              </Link>
              <Link className="st-link" href="/terms">
                Terms
              </Link>
              <Link className="st-link" href="/privacy">
                Privacy
              </Link>
              <Link className="st-link" href={account.href}>
                {account.label}
              </Link>
            </nav>
          </div>
          <p className="st-foot-legal">© 2026 {BRAND_NAME}</p>
        </div>
      </footer>
    </div>
  );
}
