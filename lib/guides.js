// First-visit tips: a short guide the first time someone opens a page or
// reaches a step. All the words are here, so they're easy to change.
//
// Each guide: a key (saved as "seen" once it's been shown), who it's for
// ("pro" or "client"), and 2-4 steps. Each step has a title, text (under 25
// words) and an optional target: CSS selectors for the button or area to
// highlight, the first one found on screen wins. No target, or nothing found:
// the card shows in the middle of the screen instead.
//
// Pro guides start on their page (PageHeader's `guide`); client guides start
// when that part of the booking page shows. The "?" next to a page title
// replays its guide. Settings → Example data & tips → "Show tips again" resets them all.

export const GUIDES = {
  // ---------- Pros (dashboard) ----------
  home: {
    who: "pro",
    title: "Home",
    steps: [
      {
        title: "Welcome to your Home",
        text: "Your book and your money at a glance, and one-tap ways to fill open times.",
      },
      {
        target: [".home-setup"],
        title: "Finish setting up",
        text: "Work down this list; each step opens the right page. Clients can book once you have a service and open times.",
      },
      {
        target: [".hf-hero"],
        title: "Your week and your month",
        text: "How full this week is (tap a day for its numbers) and what you've earned, against last month by the same day.",
      },
      {
        target: [".hf-moves-wrap"],
        title: "Fill your book",
        text: "One-tap moves to fill open times and bring money in: reminders, invites back, new openings, your link.",
      },
      {
        target: [".gd-help"],
        title: "Tips any time",
        text: "Every page has a few tips like these. Tap the ? next to a page's title to see them again.",
      },
    ],
  },

  services: {
    who: "pro",
    title: "Services",
    steps: [
      {
        title: "Your services",
        text: "These are what clients can book: a name, a price and how long it takes.",
      },
      {
        target: [".examples-use"],
        optional: true,
        title: "New here? Start from examples",
        text: "Tap Use these services to add your trade's usual services, then change the prices and times to yours.",
      },
      {
        target: [".si-import-link"],
        title: "Switching apps? We'll move your menu",
        text: "Tap Import from another app (free), upload screenshots of your old menu, check what we read, and it's on your page.",
      },
      {
        target: ["#add-service", "form"],
        title: "Add a service",
        text: "Type the name, price and minutes, then tap Add service. It shows on your booking page straight away.",
      },
      {
        target: [".db-pagehead"],
        title: "Deposits come later",
        text: "Want a deposit for a service? Connect Stripe in Settings → Deposits, then set an amount per service.",
      },
    ],
  },

  availability: {
    who: "pro",
    title: "Hours & days off",
    steps: [
      {
        title: "Your working week",
        text: "Your usual week. Clients book the times you open on Openings; these hours are the quick way to open them (Openings → + Add opening → My working hours).",
      },
      {
        target: [".hours-list", "form"],
        title: "Tick your days",
        text: "Tick the days you work, choose start and end times, then tap Save working hours.",
      },
      {
        target: [".calendar-card"],
        title: "Days off",
        text: "Block a date here for a day off or vacation. Nobody can book it.",
      },
    ],
  },

  openings: {
    who: "pro",
    title: "Openings",
    steps: [
      {
        title: "Openings are your bookable times",
        text: "Clients can only book times you open here. Open a day, or a whole stretch of days at once.",
      },
      {
        target: ['[data-guide-add="add-opening"]', "#add-opening"],
        title: "Open some times",
        text: "Tap + Add opening, pick a date (or a range), use your working hours or custom times, then tap Open for booking.",
      },
      {
        target: ['[data-guide-add="add-opening"]', "[data-guide=visibility]"],
        title: "Everyone or Regulars only",
        text: "In the same form: Everyone means anyone with your link can book; Regulars only hides the time from everyone but your regulars.",
      },
      {
        target: [".op-toolbar", ".op-rows"],
        title: "See what's open",
        text: "Filter by who can book, browse by week, and tap a row to edit, close or switch it.",
      },
      {
        target: [".page-tabs"],
        title: "Your waitlist",
        text: "The Waitlist tab shows who's waiting for a time to open, and its settings.",
      },
    ],
  },

  clients: {
    who: "pro",
    title: "Clients",
    steps: [
      {
        title: "Everyone who's booked you",
        text: "Clients are added automatically when they book. You can also add someone yourself.",
      },
      {
        target: [".filter-chips", ".search"],
        title: "Find your regulars",
        text: "Search by name, or filter to see just your Regulars. Regulars get first pick of your time.",
      },
      {
        target: [".client-rows"],
        title: "Open a client",
        text: "Tap a client to see their contact details and status, their visits and notes, and their payments.",
      },
      {
        target: [".split-menu"],
        title: "Import or invite",
        text: "Bring in a list from another app, or make a private invite link for one new client. Export downloads everyone as a spreadsheet.",
      },
    ],
  },

  waitlist: {
    who: "pro",
    title: "Waitlist",
    steps: [
      {
        title: "Your waitlist fills cancellations",
        text: "Clients join from your booking page when no time suits them, choosing the days and times they'd like.",
      },
      {
        target: [".card"],
        title: "Who's waiting",
        text: "When a time opens, matching clients are emailed. Regulars hear first; the first to claim it gets it.",
      },
      {
        target: ["#waitlist-settings"],
        title: "Waitlist settings",
        text: "Turn the waitlist on or off and choose how long regulars get before everyone else.",
      },
    ],
  },

  calendar: {
    who: "pro",
    title: "Calendar",
    steps: [
      {
        title: "Your whole book",
        text: "See one day as a timeline, the whole month, or a list. Tap any booking or event to open it.",
      },
      {
        target: [".segmented", ".mc-header"],
        title: "Day, Month or List",
        text: "Day is a timeline of your hours with a gold line at the time now. Month shows how full each day is. List is everything coming up.",
      },
      {
        target: ['a[href="/dashboard/bookings?add=event"]', ".db-pagehead-actions"],
        title: "Personal events",
        text: "Add your own events, like a school run or a class. Turn on Block bookings so clients can't book then.",
      },
      {
        target: [".mc-key", ".mc-grid"],
        optional: true,
        title: "Reading the month",
        text: "Numbers are bookings, shaded days are off or blocked, dots are your events. Tap Key any time for the full legend.",
      },
    ],
  },

  admin_pros: {
    who: "pro",
    title: "Pros",
    steps: [
      { title: "Every account", text: "Every pro who signed up, with their plan, setup step, payouts and last login. Yours, demo and test accounts are hidden unless you show them." },
      { target: [".ap-search"], title: "Find someone", text: "Search by business, name or email, or filter: on trial, founding, paying, free, trial ended or stuck." },
      { target: [".ap-name"], optional: true, title: "Open a pro", text: "Tap a name to see their account and make them a founding pro, add free days, give a free account or email them." },
    ],
  },

  admin_pro: {
    who: "pro",
    title: "A pro's account",
    steps: [
      { title: "Their whole account", text: "Plan, setup, payouts and bookings in one place, with a history of every change you've made and every email you've sent." },
      { target: [".ap-actions"], title: "Actions", text: "Founding pro gives 2 months free from signup. More free days adds to their trial. Free account means they never pay. Every change is recorded below." },
    ],
  },

  service_import: {
    who: "pro",
    title: "Import your services",
    steps: [
      { title: "Free, from any app", text: "Screenshots of your menu from Booksy, GlossGenius, Square, Vagaro, Instagram or a price list. We read the names, prices and times for you." },
      { target: [".si-drop", ".si-review"], title: "Upload, then check", text: "Up to 10 screenshots. Then check each service, fill in anything flagged (like a missing time), and delete duplicates." },
      { target: [".si-go", ".si-approve"], title: "Nothing is added until you say so", text: "Your page only changes when you tap Approve and add to my page." },
    ],
  },

  admin_briefings: {
    who: "pro",
    title: "Briefings",
    steps: [
      { title: "Your AI team", text: "Chief of staff every Monday: what happened, what needs you, and this week's top 3. Marketing & sales on Tuesdays and Fridays: posts, DMs and follow-ups to approve. Growth strategist on the 1st: your funnel and what to change." },
      { target: [".ap-filters"], title: "One agent at a time", text: "Filter by agent. The newest report opens on the right. Each one is also emailed to you." },
      { title: "They draft, you decide", text: "Nothing is posted, sent or charged by an agent. Copy what you like, change what you don't." },
    ],
  },

  admin_help: {
    who: "pro",
    title: "Help requests",
    steps: [
      { title: "Live help", text: "Pros who turned on help mode (Settings → Support). You get an email when one asks." },
      { target: [".hm-row .button"], optional: true, title: "Open their account", text: "You see their whole dashboard, exactly as they do, for up to an hour. Every change is logged for them; billing, payouts and exports are locked." },
      { title: "Finish when you're done", text: "Tap Finish and go back in the banner. They get an email listing what changed, and you're back in your account." },
    ],
  },

  admin_announce: {
    who: "pro",
    title: "Email all pros",
    steps: [
      { title: "One email, many pros", text: "For new features, changes and important news. Each pro gets their own copy with their name, from hello@clientelesuite.com." },
      { target: [".an-form select"], title: "Who it's for", text: "Everyone, or a group: on trial, founding, paying, free, or not bookable yet. The number shows how many will get it." },
      { target: [".an-buttons"], title: "Test first", text: "Send me a test goes only to you. When it looks right, send it to everyone. Pros who turned off Clientele news are left out." },
    ],
  },

  admin_money: {
    who: "pro",
    title: "Money",
    steps: [
      { title: "Clientele's money", text: "Straight from Stripe: what came in this month, monthly recurring revenue, what's ready to pay out and what's on the way to your bank." },
      { target: [".am-tiles"], title: "The four numbers", text: "This month is subscriptions plus deposit fees. Monthly recurring counts yearly plans as a twelfth. New money settles in about 2 days before it can pay out." },
    ],
  },

  admin_launch: {
    who: "pro",
    title: "Launch week",
    steps: [
      {
        target: [".lw-funnel"],
        title: "Where everyone is",
        text: "Each new pro moves from signed up, to services, to open times, to a first client booking.",
      },
      {
        target: [".lw-pro.is-stuck", ".lw-pro"],
        title: "Help the stuck ones",
        text: "Two days on one step counts as stuck. Gold edge, sorted to the top.",
      },
      {
        target: [".lw-pro-actions .button"],
        title: "A note from you",
        text: "Sends a short note for their next step from hello@clientelesuite.com; replies come to you. Or write your own.",
      },
    ],
  },

  wrapup: {
    who: "pro",
    title: "Wrap up visits",
    steps: [
      {
        title: "Close out each day",
        text: "After visits, mark each one: kept, no-show, or someone else came. It takes a minute.",
      },
      {
        target: [".wrapup-visit", ".day-list"],
        title: "Mark a visit",
        text: "Choose how it went and add a balance if they still owe you. Owed balances stay flagged until paid.",
      },
      {
        title: "Daily reminder email",
        text: "You'll get a short email at the end of the day with the visits to wrap up.",
      },
    ],
  },

  notes: {
    who: "pro",
    title: "Notes",
    steps: [
      {
        title: "Your visit notes",
        text: "Formulas, preferences, anything to remember. Notes are saved on each visit and on the client.",
      },
      {
        target: [".segmented", ".card"],
        title: "By client or by day",
        text: "Browse notes by client or by day, and open one to add or edit.",
      },
    ],
  },

  deposits: {
    who: "pro",
    title: "Deposits",
    steps: [
      {
        title: "Deposits stop no-shows",
        text: "Clients pay a deposit when they book, straight into your own Stripe account.",
      },
      {
        target: [".stripe-status", ".card .button"],
        title: "Connect Stripe",
        text: "Connect Stripe once. It asks for your details and bank, and takes about ten minutes.",
      },
      {
        target: [".card"],
        title: "Amounts and your policy",
        text: "Set a dollar amount or percent per service, and write the cancellation policy clients agree to.",
      },
      { target: ["#pay-later"], optional: true, title: "Pay over time", text: "Let clients split deposits and payment links of $50 or more with Klarna, Afterpay or Affirm. You're paid in full." },
    ],
  },

  intake: {
    who: "pro",
    title: "Forms",
    steps: [
      {
        title: "Intake forms and waivers",
        text: "Ask new clients a few questions, or have them sign a waiver, before their first visit.",
      },
      {
        target: [".card"],
        title: "Your questions",
        text: "Add questions and waiver text, then choose which services need the form.",
      },
      {
        title: "Where you'll see answers",
        text: "Answers appear on the client and the booking. Bookings missing a form are flagged on Home.",
      },
    ],
  },

  reports: {
    who: "pro",
    title: "Insights",
    steps: [
      {
        title: "How business is going",
        text: "Revenue, rebooking, no-shows, busy times and top services for any period, compared with the period before.",
      },
      {
        target: [".rp-periods"],
        title: "Pick a period",
        text: "This month, last month, this year and more. Numbers come straight from your bookings.",
      },
      {
        target: [".page-tabs"],
        title: "Revenue, Clients, Schedule",
        text: "Revenue: by week, regulars vs new, top services, deposits. Clients: who comes back, top regulars, who to invite back. Schedule: bookings and your busy and quiet times.",
      },
      {
        title: "Invite clients back",
        text: "On the Clients tab: clients past their usual gap with nothing booked. One tap emails them a Book again link.",
      },
    ],
  },

  // ---------- Pros: newer pages (every page gets tips; add one for each new page) ----------
  today: {
    who: "pro",
    title: "Today",
    steps: [
      { target: [".db-today-main"], title: "Your day sheet", text: "Every appointment today in order, with the client, the service and anything to know before they arrive." },
      { target: [".db-slot-tags", ".db-today-main"], title: "Badges to watch", text: "Waiver needed, deposit status and Standing show on each visit. Photos the client added show here too." },
      { target: [".db-activity", ".db-today-main"], title: "From your clients", text: "If someone cancels, moves or says they're running late from their email link, you'll see it here." },
    ],
  },

  requests: {
    who: "pro",
    title: "Requests",
    steps: [
      { title: "Approve before they book", text: "Services set to 'Ask for a request first' send you the client's idea and photos here instead of a booking." },
      { title: "Approve or decline", text: "Approve emails them a booking link only they can use. Decline lets you add a kind note." },
      { target: ['a[href="/dashboard/services"]'], optional: true, title: "Turn it on per service", text: "On Services, each service has a button to Ask for a request first. Turn it on for the ones you want to approve." },
    ],
  },

  money: {
    who: "pro",
    title: "Money",
    steps: [
      { target: [".stat-row"], title: "What you've earned", text: "Earned, deposits paid online, what's owed to you and what Stripe can pay out. Switch Day, Week, Month or Year, and use the arrows." },
      { target: ['[data-guide-add="record"]'], title: "Cash, Zelle, Cash App", text: "Tap Record a payment for money you take outside the app, so your totals and exports are complete." },
      { target: [".page-tabs"], title: "Everything money, in tabs", text: "Payments you recorded, expenses, mileage, taxes, who owes you, payment links, Stripe payouts, gift cards and refunds." },
      { target: ['a[href*="tab=links"]'], optional: true, title: "Get paid by link", text: "Payment links: type an amount and what it's for, then share the link by text, Instagram or anywhere. They pay by card or Apple Pay, straight to your Stripe." },
      { target: [".split-menu"], title: "For your records", text: "Export downloads a spreadsheet or a PDF summary of the period, handy at tax time." },
    ],
  },

  // Money → Expenses, Mileage and Taxes (0089 SQL), started on their tab.
  money_expenses: {
    who: "pro",
    title: "Expenses",
    steps: [
      { target: ['[data-guide-add="add-expense"]'], title: "Add what you spend", text: "Products, rent, tools, classes, ads. Pick a category and snap the receipt; only you can see it." },
      { target: [".tx-categories", ".tx-tab .rq-list"], optional: true, title: "By category", text: "Totals for the period on screen, in the categories a tax preparer uses." },
      { target: [".tx-foot"], title: "Clientele fees are added for you", text: "Your plan and the fee on payments taken online show here on their own. You don't need to add them." },
    ],
  },

  money_mileage: {
    who: "pro",
    title: "Mileage",
    steps: [
      { target: ['[data-guide-add="add-trip"]'], title: "Log drives for work", text: "Supply runs, house calls, classes. Add the date, from, to, why and the miles." },
      { target: [".tx-rate"], title: "The rate per mile", text: "Set to $0.70 to start. Check the IRS rate each January and change it here." },
    ],
  },

  money_taxes: {
    who: "pro",
    title: "Taxes",
    steps: [
      { target: [".tx-table-wrap", ".tx-tiles"], title: "Your year, month by month", text: "Services, tips, other income, expenses, mileage and profit. On a phone, swipe the table sideways." },
      { target: ['input[name="tax_set_aside_percent"]'], title: "Set aside for taxes", text: "25% to start. Change it to what your tax preparer suggests. It's a guide, not tax advice." },
      { target: ['input[name="tax_reminders_on"]'], title: "An optional reminder", text: "An email a week before each quarterly due date. It's off until you turn it on." },
      { target: ["#quarters"], title: "Quarterly payments", text: "Log what you paid, the date and the confirmation number, so it's all in one place." },
      { target: [".tx-download"], title: "For your tax preparer", text: "One download with a PDF summary and a spreadsheet with every line and your receipts." },
    ],
  },

  shop: {
    who: "pro",
    title: "Shop",
    steps: [
      { title: "Every chair, one page", text: "Each barber or stylist in your shop is a chair: their own booking page, calendar, clients and Stripe payouts." },
      { target: [".sh-chairs", ".stat-row"], optional: true, title: "Your shop at a glance", text: "Today's appointments, the next 7 days and this month's money for every chair, with whose payouts are set up." },
      { target: ["#add-chair", "form"], title: "Add a chair", text: "Type their name and email. They get an invite, sign up or log in with that email, and tap Join." },
      { title: "One bill", text: "$25 a month for your chair plus $15 for each other chair, on one subscription. It changes by itself when chairs join or leave." },
    ],
  },

  shop_chair: {
    who: "pro",
    title: "Your shop",
    steps: [
      { title: "The shop pays your plan", text: "While you're a chair here, the owner pays for Clientele. You're never billed." },
      { title: "Still yours", text: "Your booking page, clients, notes and payouts are yours. The owner sees today's appointments and your totals, not your client list." },
    ],
  },

  reviews: {
    who: "pro",
    title: "Reviews",
    steps: [
      { title: "Only real visits", text: "Clients rate you after a visit that actually happened. You'll see every rating here." },
      { target: [".rv-summary"], optional: true, title: "You choose what shows", text: "Written reviews stay private until you tap Show on profile. Your star average counts every rating." },
      { title: "Reply publicly", text: "Thank people, or answer fairly. Your reply shows under the review on your profile." },
    ],
  },

  followers: {
    who: "pro",
    title: "Following you",
    steps: [
      { target: ["main .card"], title: "People waiting for openings", text: "Clients who tapped 'Notify me' on your profile. They get an email when new times open that suit them." },
      { target: ['a[href*="regulars"]'], optional: true, title: "Regulars hear first", text: "Regulars get the email right away, everyone else after your head start (Openings → Waitlist)." },
    ],
  },

  activity: {
    who: "pro",
    title: "Activity",
    steps: [
      { title: "What happened", text: "Cancellations, reschedules and running-late notes from clients, plus everything Clientele support did." },
      { title: "You're in control", text: "Support can only look or help while you've turned on Support access, and every action is emailed to you." },
    ],
  },

  projects: {
    who: "pro",
    title: "Projects",
    steps: [
      { target: ['a[href*="projects?new"]', ".db-pagehead-actions .button", "main .button.small"], optional: true, title: "Big pieces, one place", text: "A project groups every session of a sleeve or back piece, with your notes and progress." },
      { title: "Add sessions", text: "Open a project and add the client's bookings. Today then shows 'session 2 of 4' on each one." },
      { title: "Healing check-ins", text: "After each session, clients get healing tips by email on day 1, 3 and 14. Switch it in Settings → Business type." },
    ],
  },

  packages: {
    who: "pro",
    title: "Packages",
    steps: [
      { target: ["main .button.small"], optional: true, title: "Paid up front", text: "Sell a bundle, like 10 sessions. Record how they paid so your numbers stay right." },
      { title: "Counts itself", text: "Each session that goes ahead uses one. No-shows and cancellations don't. Today shows how many are left." },
      { title: "Parent notes", text: "Add a parent's email on the student's card. After each session, write a note on Wrap up and email it." },
    ],
  },

  gift_cards: {
    who: "pro",
    title: "Gift cards",
    steps: [
      { title: "Sell gift cards", text: "Turn them on and clients can buy one on your booking page. The money goes to your Stripe account." },
      { title: "Redeem by code", text: "When a client pays with one, type the code and the amount. The balance updates straight away." },
    ],
  },

  share: {
    who: "pro",
    title: "Share kit",
    steps: [
      { title: "Get booked", text: "Your booking link, a QR code and ready-made posts to share on Instagram, TikTok or by text." },
      { target: ["main .card.stack"], optional: true, title: "Your link", text: "Tap Share booking link to text it, or Copy link for your bio. Below are pictures and messages ready to post." },
      { title: "Your profile link", text: "Got a public profile? Its link works in bios too, with your reviews and work." },
    ],
  },

  feedback: {
    who: "pro",
    title: "Share feedback",
    steps: [
      { title: "Tell us how it's going", text: "A few quick questions about your trial. Your answers go straight to the people building Clientele." },
    ],
  },

  settings_business: {
    who: "pro",
    title: "Business",
    steps: [
      { title: "The basics", text: "Your business name, your first name and time zone. Times on your booking page use this time zone." },
      { target: ["#email"], title: "Client replies", text: "Choose the email address client replies go to, so you never miss a message." },
    ],
  },

  settings_help: {
    who: "pro",
    title: "Example data & tips",
    steps: [
      { target: ["#examples"], title: "Example data", text: "Turn sample bookings, clients and reports on or off. They're never saved, emailed or counted." },
      { target: ["#tips"], title: "Tips", text: "Each page shows a few tips the first time. Show tips again resets them all." },
    ],
  },

  settings_type: {
    who: "pro",
    title: "Business type",
    steps: [
      { target: [".type-cards"], title: "Your trade", text: "Pick what you do. Clientele changes its words (client, student, session) and the features to match." },
      { target: ['input[name="m_regulars"]'], optional: true, title: "Nothing is lost", text: "Switching never touches your bookings, clients or services. Turn single features on or off in Features." },
    ],
  },

  settings_booking: {
    who: "pro",
    title: "Booking page",
    steps: [
      { target: ['input[name="slug"]'], title: "Your booking link", text: "Share this link anywhere. Clients book, pay deposits and manage their visits from it." },
      { target: ['input[name="tagline"]'], optional: true, title: "Make it yours", text: "Add a tagline, cover photo, logo, brand colour and portfolio photos so clients see your work before they book." },
      { target: ['input[name="facebook"]', 'input[name="location"]'], optional: true, title: "Contact and map", text: "Add your socials, phone and email, and turn on a map. They show in a Contact section at the bottom of your booking page." },
    ],
  },

  settings_profile: {
    who: "pro",
    title: "Public profile",
    steps: [
      { target: ['input[name="profile_on"]'], optional: true, title: "A page to share", text: "Your profile shows your work, reviews, services and next open times. It's off until you switch it on." },
      { target: ['a[href^="/p/"]', 'input[name="handle"]'], title: "Preview first", text: "Save with the profile off, then tap Preview my profile to see it exactly as clients will." },
      { target: ['input[name="in_search"]'], optional: true, title: "Be found", text: "Turn on 'Show me in search' so clients can find you by name or Pro ID on Clientele." },
    ],
  },

  settings_regulars: {
    who: "pro",
    title: "Regulars",
    steps: [
      { target: ['select[name="auto_regular_after"]', 'input[name="regulars_only"]'], title: "Your regulars first", text: "Choose when a client becomes a Regular, and turn on Regulars-only when your book is full." },
      { target: ["#perks"], optional: true, title: "Head start and perks", text: "Regulars hear about new openings first (set how long on Openings → Waitlist), and you can add a perk just for them here." },
    ],
  },

  settings_rewards: {
    who: "pro",
    title: "Rewards program",
    steps: [
      {
        target: ['input[name="rewards_on"]'],
        title: "Off until you turn it on",
        text: "When it's on, each client who becomes a Regular gets one email inviting them to join your rewards.",
      },
      {
        target: ['textarea[name="rewards_invite_text"]'],
        title: "Your words",
        text: "Write the invite in your own voice. Your Regular perk and birthday treat are added for you.",
      },
      {
        target: ["#rewards"],
        title: "Their own rewards ID",
        text: "Members get an ID like R-1001, in order. Find them with the Rewards filter on Clients.",
      },
    ],
  },

  clients_rewards: {
    who: "pro",
    title: "Rewards members",
    steps: [
      {
        target: [".filter-chips"],
        title: "Rewards filter",
        text: "Tap Rewards to see your members by ID, and whose birthday is this month.",
      },
      {
        target: [".client-rows"],
        title: "On each card",
        text: "A member's card shows their rewards ID and when they joined. The app gives the ID; it can't be edited.",
      },
    ],
  },

  clients_retention: {
    who: "pro",
    title: "Who's due",
    steps: [
      {
        target: [".filter-chips"],
        title: "Due for a visit",
        text: "Tap Due for a visit to see who's past their usual gap with nothing booked, most overdue first.",
      },
      {
        target: [".rt-note"],
        optional: true,
        title: "An optional Monday email",
        text: "There's an optional Monday client list email. It's off until you turn it on in Settings, under Messages.",
      },
    ],
  },

  clients_due: {
    who: "pro",
    title: "Due for a visit",
    steps: [
      {
        target: [".rt-due-list"],
        title: "Most overdue first",
        text: "Each client's due date comes from their usual gap between visits. Tap a name to open their card.",
      },
      {
        target: [".rt-send"],
        optional: true,
        title: "One tap",
        text: "Send you're due emails your You're due message. Sending it again within a day asks first.",
      },
    ],
  },

  client_messages: {
    who: "pro",
    title: "Messages and due dates",
    steps: [
      {
        target: ["[data-guide=usual-gap]"],
        title: "When they're due",
        text: "Worked out from their visits. Tap Change to set their usual gap yourself.",
      },
      {
        target: ["[data-guide=client-messages]"],
        title: "Send a message",
        text: "Pick a message, check the filled-in words, tweak them if you like, and send it by email.",
      },
    ],
  },

  settings_messages: {
    who: "pro",
    title: "Messages",
    steps: [
      {
        target: ['input[name="retention_weekly_on"]'],
        title: "Monday client list",
        text: "An optional Monday email with who's due, who's gone quiet and birthdays. It's off until you turn it on.",
      },
      {
        target: ['input[name="review_ask_on"]'],
        title: "Review requests",
        text: "Off unless you turn it on. Each client is asked once, after their 2nd or 3rd visit.",
      },
      {
        target: ["[data-guide=templates]"],
        title: "Your own words",
        text: "Open a message to change its wording. Reset to original brings the app's words back.",
      },
    ],
  },

  settings_calendar: {
    who: "pro",
    title: "Calendar sync",
    steps: [
      { title: "Bookings in your own calendar", text: "Add your Clientele bookings to Google or iPhone Calendar. New bookings appear there automatically." },
    ],
  },

  settings_rules: {
    who: "pro",
    title: "Booking rules",
    steps: [
      { target: ['select[name="min_notice_minutes"]'], title: "When people can book", text: "Set how much notice you need and how far ahead clients can book." },
      { target: ['select[name="buffer_minutes"]'], optional: true, title: "Breathing room", text: "Add a break between appointments, choose start times, and cap how many you take in a day." },
    ],
  },

  settings_notifications: {
    who: "pro",
    title: "Notifications",
    steps: [
      { title: "Your inbox, your choice", text: "Untick any email you don't want. Important ones about payments and your account always come." },
    ],
  },

  settings_data: {
    who: "pro",
    title: "Your data",
    steps: [
      { title: "Yours to keep", text: "Download your clients, bookings and payments as spreadsheets whenever you like." },
    ],
  },

  settings_support: {
    who: "pro",
    title: "Support access",
    steps: [
      { title: "Off unless you say so", text: "The Clientele team can't see or change your account unless you turn this on." },
      { title: "You set the limits", text: "Choose view only or view and edit, for 1 hour, 24 hours or 7 days. Turn it off any time." },
      { title: "Everything is logged", text: "Each visit and change is listed here and on Activity, and we email you about it." },
      { target: ["#data"], title: "Your data", text: "Further down: download your clients, bookings and payments as spreadsheets, any time." },
    ],
  },

  plan: {
    who: "pro",
    title: "Plan & billing",
    steps: [
      {
        title: "Your plan",
        text: "Everything is included during your free trial. Pick a plan here before it ends to keep going.",
      },
      {
        target: [".card"],
        title: "Team and add-ons",
        text: "Add team members, or the Assistant add-on. Change or cancel any time.",
      },
    ],
  },

  assistant: {
    who: "pro",
    title: "Assistant",
    // Shown inside the Assistant chat (a panel), so it may start while it's open.
    allowIn: ".aw-panel",
    steps: [
      {
        title: "Ask in plain words",
        text: "Ask about your schedule or tell it what to change. It reads your real bookings and events.",
      },
      {
        target: [".aw-chips", ".aw-examples"],
        title: "Try an example",
        text: "Tap an example to send it, like “Who's booked tomorrow?” or “Block off Friday afternoon”.",
      },
      {
        target: ["#aw-text", ".aw-input"],
        title: "Nothing changes without you",
        text: "For changes, it shows exactly what it'll do. Nothing happens until you tap Confirm.",
      },
    ],
  },

  // ---------- Clients (booking pages) ----------
  book: {
    who: "client",
    title: "Booking",
    steps: [
      {
        title: "Book in a minute",
        text: "Pick a service, choose a time, then add your details. That's it.",
      },
      {
        target: [".choice-list"],
        title: "Choose a service",
        text: "Tap the service you'd like. You'll see its price, how long it takes and any deposit.",
      },
      {
        title: "Pick a day and time",
        text: "Open times appear next. Nothing suits? Join the waitlist and you'll be emailed when a time opens.",
      },
    ],
  },

  verify: {
    who: "client",
    title: "Confirm your email",
    steps: [
      {
        target: ["input[name=code]"],
        title: "Check your email",
        text: "We've emailed you a code. Type it here to confirm it's you. Check spam if it's slow.",
      },
      {
        title: "Only once",
        text: "After this, this phone remembers you, so next time you can book straight away.",
      },
    ],
  },

  waitlist_join: {
    who: "client",
    title: "Waitlist",
    steps: [
      {
        target: [".chip"],
        title: "When suits you?",
        text: "Tap the days and times of day that work. Leave them all unticked if any time works.",
      },
      {
        title: "We'll email you",
        text: "When a matching time opens, you'll get an email. The first person to claim it gets it.",
      },
    ],
  },

  deposit: {
    who: "client",
    title: "Deposit",
    steps: [
      {
        target: ["[data-guide=deposit-note]"],
        title: "A deposit holds your time",
        text: "This booking needs a deposit. The rest is paid at your appointment.",
      },
      {
        target: ["[data-guide=deposit-pay]"],
        title: "Pay securely",
        text: "You'll pay on Stripe by card, Apple Pay or Google Pay. Your time is booked once it's paid.",
      },
    ],
  },

  my_bookings: {
    who: "client",
    title: "Your appointments",
    steps: [
      {
        target: ["[data-guide=my-bookings]"],
        title: "Your appointments",
        text: "Your upcoming visits with this business are here. Reschedule or cancel them yourself.",
      },
      {
        title: "Sign in any time",
        text: "Use Your visits with this business's ID code and your phone number to rebook, move a visit or say you're late.",
      },
    ],
  },

  client_signin: {
    who: "client",
    title: "Sign in",
    steps: [
      {
        target: ["[data-guide=signin-form]"],
        title: "No password needed",
        text: "Type your pro's ID (it's in your booking emails, like CL-7KQ4) and the mobile number they have for you.",
      },
      {
        target: ["[data-guide=forgot]"],
        title: "Lost the ID?",
        text: "Tap here and we'll email it to you.",
      },
    ],
  },

  client_code: {
    who: "client",
    title: "One-time code",
    steps: [
      {
        target: ["input[name=code]"],
        title: "Check your email",
        text: "The first time on a phone, we email a code to make sure it's you. After that, your ID and number are enough.",
      },
    ],
  },

  client_rewards: {
    who: "client",
    title: "Rewards",
    steps: [
      {
        target: ["[data-guide=rewards]"],
        title: "Rewards for Regulars",
        text: "Join with your name and birthday (no year) to get your own rewards ID and a birthday treat.",
      },
      {
        target: ["[data-guide=rewards]"],
        title: "Your choice",
        text: "Tap Not now to hide this, or leave the rewards from here any time after joining.",
      },
    ],
  },

  client_home: {
    who: "client",
    title: "Your visits",
    steps: [
      {
        title: "Everything in one place",
        text: "Your visits with this business: book again, move or cancel, and keep track of your look.",
      },
      {
        target: ["[data-guide=regular]"],
        title: "Regular perks",
        text: "Regulars get first pick of openings. This shows your perks, or how many visits until you're one.",
      },
      {
        target: ["[data-guide=my-bookings]", "[data-guide=rebook]"],
        title: "Your next visit",
        text: "Add it to your calendar, move or cancel it, or tell them you're running late on the day.",
      },
      {
        target: ["[data-guide=rebook]"],
        title: "Book my usual",
        text: "One tap books the same service as last time. You just pick a time.",
      },
    ],
  },
};

export const GUIDE_KEYS = Object.keys(GUIDES);
export const isGuideKey = (key) => typeof key === "string" && Object.hasOwn(GUIDES, key);

// Which guide each Settings section's page starts (see SettingsShell).
export const SETTINGS_GUIDES = {
  business: "settings_business",
  type: "settings_type",
  booking: "settings_booking",
  profile: "settings_profile",
  regulars: "settings_regulars",
  messages: "settings_messages",
  calendar: "settings_calendar",
  support: "settings_support",
  rules: "settings_rules",
  notifications: "settings_notifications",
  data: "settings_data",
  services: "services",
  hours: "availability",
  deposits: "deposits",
  forms: "intake",
  plan: "plan",
  help: "settings_help",
};
