# Clientele roadmap: rewards, retention and money tools

Owner request (Dec 14, 2026): build everything below in phases, so nothing is left out and the owner never has to paste instructions again. To pick up the work, the owner only has to say "continue the roadmap".

## How to work this file

1. Start every session by reading this file. Work on the **first phase that still has unticked boxes**, one phase at a time.
2. Before building, check what already exists and build on it rather than making a second version. Regular status, perks (Settings → Regulars → `PerksForm`), client birthdays (`saveBirthday`, client home), the Money page, the Share kit, the deposit policy and the Invite back cards are all live already.
3. Each phase gets its own branch and pull request. Use the next numbered SQL migration (the last one was `0089_money_taxes.sql`), and tell the owner exactly when to run it in Supabase, or run it through `scripts/sb-sql.sh` if that is allowed.
4. Test on the live site with test accounts only, add a row to `docs/BUILD_LOG.md`, then tick the boxes here in the same PR.
5. **At the end of each phase, stop.** Tell the owner in plain words what shipped and what is next, and wait for a go-ahead before starting the next phase.
6. The owner approves anything that costs money, touches live Stripe, emails real clients, or posts publicly. Never turn those on without asking.
7. Mobile first. Every new screen must be as fast on a phone as the rest of the app, with no sideways scroll.
8. Every new feature gets first-visit tips and example data, like the existing pages.

---

## Phase 1: Rewards program (turned on by the pro)

When a client becomes a Regular, invite them to join the pro's rewards program. They enter their name and birthday, and get their own rewards ID.

- [x] Settings → Regulars: a "Rewards program" switch (off by default), plus editable invite wording. Reuse the existing perk and birthday treat fields; don't duplicate them.
- [x] Trigger: when a client becomes a Regular (automatically after the pro's set number of visits, or added by hand), send a "You're a Regular! Want to join [Business]'s rewards?" email from hello@clientelesuite.com. Build it so a text can be sent the same way once Twilio is live. Send it once only.
- [x] Client home: a "Join rewards" banner until they join or dismiss it.
- [x] Join form: full name (pre-filled if known) and birthday, month and day only, never the year. Reuse the existing client birthday field.
- [x] Rewards ID: unique for each pro and numbered in order (R-1001, R-1002 …). Show it on the client home, in a "You're in" email, and on the pro's client card.
- [x] Pro side: a Rewards member badge on client cards, a Rewards filter in Clients, and a "Birthdays this month" list.
- [x] Birthday perk: members get the existing birthday treat email. Don't send a second email.
- [x] Clients can leave from their client home, which removes them from the program.
- [x] Security (RLS): pros see only their own members, and clients see only their own membership. Never show birthdays on public pages.
- [x] Example data: one example member with a rewards ID.
- [x] Live test: mark a test client Regular → invite arrives → join → ID shows for both the client and the pro → leave works. (Dec 16, Maison Demo test account.)

## Phase 2: Retention tools in the app (from the Client Retention Kit)

- [x] Message templates library for pros (Settings or the client card): thank you, rebook nudge, "you're due", day-before reminder, aftercare, "we miss you", birthday, review request, and cancellation follow-up. Pros can edit the wording and send in one tap by email (by text once Twilio is live). Fill in the client's name, service and dates automatically.
- [x] A "usual gap" for each client, worked out from their visit history and editable by the pro. Use it to set the "Due" / "Overdue by X days" shown on the client card and to drive the Invite back cards.
- [x] Clients → a "Due for a visit" view sorted by days overdue, with one-tap "Send you're due".
- [x] Weekly retention nudge for pros (an optional Monday email): who is due, who has gone quiet, new Regulars to invite to rewards, and this month's birthdays.
- [x] A review request after the 2nd or 3rd completed visit (optional, pro switch), linking to the pro's public profile reviews.

## Phase 3: Money and taxes for pros (from the Stylist Money and Tax Kit)

The Money page already tracks payments. Add the other half, so everything is ready at tax time.

- [x] Money → Expenses tab: date, paid to, category (Products and supplies, Booth or suite rent, Tools and equipment, Software and apps, Card processing fees, Licenses and education, Marketing and ads, Phone and internet, Insurance, Other), amount, paid by, a receipt photo upload, and notes.
- [x] Clientele's own fees (subscription and deposit fees) are added as expenses automatically.
- [x] Money → Mileage tab: date, from, to, reason, miles. The rate is a setting (default $0.70 a mile), with a note to check the current IRS rate each January.
- [x] Tips recorded separately from service income (in Wrap up and Record a payment).
- [x] Money → Taxes tab: a monthly table of services, tips, expenses, mileage deduction and profit, plus a "set aside for taxes" percentage (default 25%, pro can change it, labelled as not tax advice).
- [x] Quarterly estimated taxes: the four due dates (Apr 15, Jun 15, Sep 15, Jan 15 of the next year), how much is set aside for each, and boxes to log the amount paid, the date paid and the confirmation number. Email reminders 7 days before each date.
- [x] Year-end export for the tax preparer: one download (PDF summary, plus CSV or Excel) with income, tips, expenses by category, mileage, quarterly payments and receipt links.
- [x] Example data and first-visit tips on each new tab.

## Phase 4: Business tools for pros

- [ ] Pricing calculator: for each service, enter product cost and time (prefilled from the service), and see the true profit per service and per hour after product, Clientele and card fees, and the tax set-aside. Suggest a price for a target hourly rate.
- [ ] Booth rent vs commission calculator: compare take-home pay under each setup from the pro's own numbers.
- [ ] No-show and cancellation policy templates: 3 ready-made policies (gentle, standard, strict) that the pro picks and edits, shown at booking and on the cancel page. Build on the existing default deposit policy.
- [ ] Social content calendar in the Share kit: a monthly plan of post ideas for their trade (openings, before/after, aftercare tips, birthday month, reviews), linked to their booking page.

## Phase 5: Sell the kits as digital products (owner approval needed)

- [ ] Turn the Client Retention Kit (Claude Doc) and the Stylist Money and Tax Kit (Claude Sheet) into downloadable files: a branded PDF guide and an Excel workbook. Bundle them as a "Run your chair like a business" kit with the pricing calculator, booth rent vs commission sheet, policy templates and content calendar. Suggested price: $27 per kit, $37–47 for the bundle.
- [ ] A landing page at clientelesuite.com/kit with checkout (Stripe or a storefront the owner picks) and instant download.
- [ ] Every kit links to a Clientele free trial ("Clientele does all of this for you automatically").
- [ ] A free lead magnet (for example, the money tracker on its own) in exchange for an email address, followed by a short email series pointing to Clientele.

## Earlier ideas already noted (check whether built before adding to a phase)

- Connect Square as a deposit option next to Stripe.
- AI text agent: a pro texts "block off Friday afternoon" and Clientele makes the change after confirming (premium add-on, needs Twilio).
- YouTube, Snapchat and X handle fields on the booking page.
- Opt-in marketplace (search by service, area and price; "booking now" or "waitlist only").
- Client referral perk (a Regular's friend skips the waitlist) and a pro-to-pro referral discount (for example 20% off the next month, capped).
- Service addresses and crew scheduling for on-site businesses (cleaning, landscaping).
- Car rental template.
- 14-day trial feedback questionnaire.
- Public pro profile with stars and reviews.
