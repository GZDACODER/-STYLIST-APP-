// The homepage. One idea carries it: a pro's book for the day, set like a
// fashion index (Bodoni numerals on oxblood), with a cancelled slot that
// fills itself from the waitlist. Below it, the two sides of an appointment,
// the features as a salon menu, the trades, the price list and the FAQ.
// Styles: ./house.css (everything is inside .cx).
import Link from "next/link";
import { Bodoni_Moda, Hanken_Grotesk } from "next/font/google";
import { createClient } from "@/lib/supabase/server";
import { BRAND_NAME } from "@/lib/brand";
import { DEPOSIT_FEE_FIXED_CENTS, DEPOSIT_FEE_PERCENT, PLANS, TRIAL_DAYS } from "@/lib/plans";
import { formatPrice } from "@/lib/money";
import { payLaterAvailable } from "@/lib/payLaterServer";
import { PAY_LATER_FEE_FIXED_CENTS, PAY_LATER_FEE_PERCENT, payLaterNames } from "@/lib/payLater";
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

// Dollars without cents when they're whole ($15, not $15.00).
const price = (cents) => formatPrice(cents).replace(/\.00$/, "");

const DEMO_PAGE = "/book/maison-demo-1f355e";

// The hero's day. One slot was cancelled this morning and fills from the
// waitlist as the page settles.
const DAY = [
  { time: "10:00", client: "Maya J.", service: "Silk press", note: "Deposit paid" },
  { time: "11:30", client: "Dre C.", service: "Taper and beard", note: "Regular, every 2 weeks" },
  { time: "1:00", client: "Rosa L.", service: "Fine-line, forearm", note: "Reference photos sent" },
  { time: "3:30", client: "Leah K.", service: "Knotless braids", note: "Filled from the waitlist", fills: true },
  { time: "6:00", client: "Jordan P.", service: "Trim and style", note: "Rebooked from her phone" },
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

const TRADES = [
  ["Hair", "Silk presses, color formulas, a deposit on every long service."],
  ["Barbering", "Every-two-weeks regulars, booked in one tap. Cash and tips counted."],
  ["Tattoo", "Ideas and reference photos before they book. Waivers with an age check."],
  ["Tutoring", "Packages of sessions, notes after each one, parents kept in the loop."],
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
    <div className={`cx ln ${display.variable} ${text.variable}`}>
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
              <Link href="/signup?next=import" className="cx-btn cx-btn-small">
                Start free
              </Link>
            )}
          </div>
        </div>
      </header>

      <main>
        {/* ---------- The book ---------- */}
        <section className="cx-hero">
          <div className="cx-frame cx-hero-grid">
            <div className="cx-hero-copy">
              <h1>Your book, kept the way you keep your chair.</h1>
              <p>
                Booking, deposits and regulars for stylists, barbers and tattoo artists who are booked out and want to stay that
                way.
              </p>
              <div className="cx-actions">
                <Link href="/signup?next=import" className="cx-btn">
                  Start {TRIAL_DAYS} days free
                </Link>
                <Link href={DEMO_PAGE} className="cx-link cx-link-light">
                  See a booking page
                </Link>
              </div>
              <p className="cx-small">No card. We move your menu over for you.</p>
            </div>

            <figure className="cx-day" aria-label="A Saturday in Clientele: five appointments, one filled from the waitlist">
              <figcaption>
                <span>Saturday</span>
                <span>5 booked, 0 gaps</span>
              </figcaption>
              <ol>
                {DAY.map((r, i) => (
                  <li key={r.time} className={r.fills ? "is-fill" : ""} style={{ "--i": i }}>
                    <span className="cx-time">{r.time}</span>
                    <span className="cx-who">
                      {r.fills ? (
                        <>
                          <span className="cx-gone">Cancelled at 8:12 am</span>
                          <span className="cx-came">{r.client}</span>
                        </>
                      ) : (
                        r.client
                      )}
                      <small>{r.service}</small>
                    </span>
                    <span className="cx-note">{r.note}</span>
                  </li>
                ))}
              </ol>
            </figure>
          </div>
        </section>

        {/* ---------- Both sides of an appointment ---------- */}
        <section className="cx-sides cx-frame" aria-labelledby="sides-title">
          <h2 id="sides-title">One appointment, two sides.</h2>
          <div className="cx-sides-grid">
            <figure className="cx-phone-fig">
              <div className="cx-phone">
                <img src="/home/booking.webp" alt="A Clientele booking page on a phone: a day picked and its open times" width="620" height="1056" loading="lazy" />
              </div>
              <figcaption>
                <strong>What your client sees.</strong> Your page, your prices, open times and a deposit in one tap. No app to
                download.
              </figcaption>
            </figure>
            <figure className="cx-desk-fig">
              <div className="cx-desk">
                <img src="/home/dash-today.webp" alt="Today in Clientele: appointments with regular badges, deposits paid and open times" loading="lazy" />
              </div>
              <figcaption>
                <strong>What you see.</strong> Today at a glance: who&apos;s coming, who&apos;s a regular, what&apos;s paid and
                what&apos;s still open.
              </figcaption>
            </figure>
          </div>
        </section>

        {/* ---------- The menu ---------- */}
        <section id="menu" className="cx-menu" aria-labelledby="menu-title">
          <div className="cx-frame">
            <div className="cx-menu-head">
              <h2 id="menu-title">The menu</h2>
              <p>Everything below is included in one plan. Nothing is an add-on.</p>
            </div>
            <div className="cx-menu-cols">
              {MENU.map((group) => (
                <div key={group.title} className="cx-menu-group" id={group.title === "For your shop" ? "shops" : undefined}>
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

        {/* ---------- Trades ---------- */}
        <section className="cx-trades cx-frame" aria-labelledby="trades-title">
          <h2 id="trades-title" className="visually-hidden">
            Made for your trade
          </h2>
          <ul>
            {TRADES.map(([name, line]) => (
              <li key={name}>
                <span className="cx-trade">{name}</span>
                <p>{line}</p>
              </li>
            ))}
          </ul>
          <p className="cx-small cx-trades-note">
            Pick your trade when you sign up and Clientele sets itself up for it: the words, the services, the forms.
          </p>
        </section>

        {/* ---------- Price list ---------- */}
        <section id="prices" className="cx-prices" aria-labelledby="prices-title">
          <div className="cx-frame cx-prices-grid">
            <div>
              <h2 id="prices-title">The price list</h2>
              <p>One plan with everything. {TRIAL_DAYS} days free, no card. Pay yearly and get two months free.</p>
              <div className="cx-actions">
                <Link href="/signup?next=import" className="cx-btn cx-btn-bone">
                  Start {TRIAL_DAYS} days free
                </Link>
              </div>
            </div>
            <table className="cx-list">
              <tbody>
                <tr>
                  <th scope="row">Your chair, everything included</th>
                  <td>{price(allin.monthlyCents)} a month</td>
                </tr>
                <tr>
                  <th scope="row">Each extra chair in your shop</th>
                  <td>{price(chair.monthlyCents)} a month</td>
                </tr>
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
        <section className="cx-faq cx-frame" aria-labelledby="faq-title">
          <h2 id="faq-title">Questions</h2>
          <div className="cx-faq-list">
            {faq.map((f) => (
              <details key={f.q}>
                <summary>{f.q}</summary>
                <p>{f.a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>

      <footer className="cx-foot">
        <div className="cx-frame">
          <p className="cx-foot-mark">clientele</p>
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
