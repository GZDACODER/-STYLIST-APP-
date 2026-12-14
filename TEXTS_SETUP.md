# Text messages setup (Twilio)

Clientele can text clients their **booking confirmation**, a **reminder 24 hours
before**, a note when an appointment is **moved or cancelled**, **waitlist
offers**, and a **booking link when a request is approved**. It can also text
**sign-in codes** (Part 6).

Until you finish this guide, nothing is texted: clients get emails exactly as
now. Texts switch on by themselves once the three Twilio settings are in Vercel
(Part 5). Even then, a client is only texted if **they ticked the "Text me"
box** on the booking page (it's never ticked for them).

Do everything in Safari on your iPad. It takes about 30 minutes, plus a few
days to a few weeks waiting for Twilio to approve your number.

> **Never paste your Twilio Auth Token (or any other key) into a chat, an
> email or a message, including to Claude.** It only ever goes into Vercel and
> Supabase, in the boxes described below.

---

## Part 1: Run the SQL (Supabase)

1. On GitHub, open `supabase/migrations/0085_text_messages.sql`, tap **Raw**,
   select all and copy.
2. In Supabase go to **SQL Editor → New query**, paste, tap **Run**. You should
   see "Success. No rows returned". Running it twice is safe.

3. Do the same with `supabase/migrations/0086_text_fixes.sql` (after 0085).

This adds the places that remember which clients asked for texts (and when),
and which texts were already sent, so nobody gets the same text twice. 0086
adds the limit of 5 texts a day to any one number, texts for standing
appointments and for visits you move, and a fix so a deposit paid the day
before still gets "You're booked". Until both are run, the app sends no
client texts at all, even with Twilio set up.

## Part 2: Make a Twilio account and upgrade it

1. Go to **twilio.com** and tap **Sign up**. Use your business email.
2. Confirm your email, then your own mobile number with the code they text you.
3. If it asks what you're building, pick **SMS**, **Alerts & notifications**,
   **With code**. These answers don't change anything.
4. **Upgrade** the account: tap **Upgrade** at the top of the Console, add a
   card and put **$20** of credit on it. (The free trial can only text numbers
   you've verified, and adds "Sent from your Twilio trial account" to every
   text, so it can't be used for clients.)

## Part 3: Buy a toll-free number

1. In the Console, go to **Phone Numbers → Manage → Buy a number**.
2. **Country**: United States. Tap the **Toll-free** tab (or set **Number type**
   to Toll-free). Tick **SMS** under Capabilities. Tap **Search**.
3. Pick any number (one that starts with 833, 844, 855, 866, 877 or 888) and
   tap **Buy**. It costs about $2 a month.
4. Write the number down in Notes like this, with no spaces or dashes:
   `+18335550100` (yours will be different).

## Part 4: Toll-free verification (so carriers deliver your texts)

US carriers block texts from toll-free numbers that aren't verified. It's free
to apply.

**Before you start**, make sure Clientele's latest version is live (your booking
pages show a **"Text me about this booking"** box). The reviewers look at it.

1. In the Console, go to **Phone Numbers → Regulatory Compliance → Toll-free
   verifications** (some accounts show it under **Messaging → Regulatory
   Compliance**). Tap **Create new** / **Submit verification** and choose the
   number you just bought.
2. Fill in each field. Paste the words in the boxes below exactly; change only
   the parts in [square brackets].

**Business details**

| Field | What to put |
| --- | --- |
| Business name | `Clientele` (if you have an LLC, its exact legal name, like `Clientele LLC`) |
| Business website | `https://www.clientelesuite.com` |
| Business address | Your business address (the one on your EIN or business registration) |
| Business type / entity | What you are: Sole proprietor, LLC, etc. |
| Business registration number | Your **EIN** from the IRS, if it asks. If you're a sole proprietor without one, pick the sole proprietor option if offered |
| Contact first / last name, email, phone | Yours |

**Use case**

| Field | What to put |
| --- | --- |
| Use case category | **Account Notifications** (if it lets you pick more, also **Customer Care** or "Appointment reminders") |
| Estimated monthly volume | **1,000** to start (the smallest choice that covers it; you can change it later) |
| Opt-in type | **Web Form** |

**Use case summary** (paste):

```
Appointment reminders and account notifications for clients of independent beauty, barber, tattoo and tutoring businesses that book through Clientele. Clients who tick an optional, unticked-by-default "Text me about this booking" box on a business's Clientele booking page get a booking confirmation, a reminder about 24 hours before the appointment, a notice if the appointment is moved or cancelled, and waitlist offers when a time they asked for opens up. Clientele also texts one-time codes to confirm a client's phone number when they request one. No marketing or promotional messages are sent. Every message names the business and Clientele. The first message to a number says "Reply STOP to opt out, HELP for help."; STOP and HELP are honored.
```

**Opt-in workflow / description** (paste):

```
Clients opt in on the business's public Clientele booking page (for example https://www.clientelesuite.com/book/maison-demo-1f355e). After choosing a service and time, the "Your details" step shows a checkbox that is NOT ticked by default, labelled: "Text me about this booking (confirmation, reminders, schedule changes). Msg & data rates may apply. Msg frequency varies. Reply STOP to opt out, HELP for help." Under it: "Optional. Texts come from Clientele on behalf of [the business]. We don't share or sell your number." with links to the Privacy Policy and Terms. Booking does not require ticking it. The waitlist form has the same unticked box: "Text me about this waitlist (when a time opens up)." and services that need a request first have one on the request form once a mobile number is typed: "Text me about this request (when it's approved, with the link to book)." Both carry the same disclosures. We store the time of each opt-in with the wording shown. Privacy Policy (text messaging section): https://www.clientelesuite.com/privacy#texts  Terms (SMS section): https://www.clientelesuite.com/terms#texts
```

**Opt-in proof / image URL**: `https://www.clientelesuite.com/book/maison-demo-1f355e`
(the demo booking page; pick a service and a time to reach the box). If it
asks for an image instead of a link, take a screenshot on your iPad: open that
link, tap a service, then a day and a time, scroll to **"Text me about this
booking"**, press the top button and volume-up together, and upload it. Add the
Privacy Policy link too if there's a second box: `https://www.clientelesuite.com/privacy#texts`

**Sample messages** (these are copied from the app's real texts; paste one per box):

```
Studio Rowe via Clientele: You're booked for Silk press on Thu Dec 10 at 2:30 PM. Manage or cancel: https://www.clientelesuite.com/v/3f9c2a7be41d8c05a6e2f1b9d7c34e8a0b5f6d2c9e1a7b4f8c3d6e0a2b5f9c1d Reply STOP to opt out, HELP for help.
```

```
Studio Rowe via Clientele: Reminder, Silk press tomorrow at 2:30 PM. Reschedule, cancel or running late: https://www.clientelesuite.com/v/3f9c2a7be41d8c05a6e2f1b9d7c34e8a0b5f6d2c9e1a7b4f8c3d6e0a2b5f9c1d
```

```
Studio Rowe via Clientele: Fri Dec 11 at 9:00 AM opened up for Color refresh. First to claim gets it: https://www.clientelesuite.com/book/studio-rowe/claim?t=3f9c2a7be41d8c05a6e2f1b9d7c34e8a0b5f6d2c9e1a7b4f8c3d6e0a2b5f9c1d
```

| Field | What to put |
| --- | --- |
| Age-gated content | **No** |
| Embedded links | **Yes** (links to manage the appointment) |
| Embedded phone numbers | **No** |
| Additional information (if there's a box) | `Transactional appointment notifications only, sent on behalf of small businesses that use Clientele booking software. One shared toll-free number for all businesses; every message names the business.` |

3. Tap **Submit**. Approval usually takes a few days to a few weeks. Twilio
   emails you. The status shows on the same page (**Pending review →
   Verified**).

You can do Parts 5 to 7 while you wait. Texts may not be delivered until the
number is verified.

### If verification is rejected

Twilio's email says why. The usual reasons, and what to do:

- **"Opt-in not visible / can't verify consent"**: upload a screenshot of the
  "Text me about this booking" box (see "Opt-in proof" above) instead of only the
  link, and resubmit.
- **"Business can't be verified"**: make sure the business name and address
  match your EIN or state registration exactly, and the website opens.
- **"Use case not clear" or "looks like marketing"**: resubmit with the summary
  above. Make sure no sample message mentions sales or offers.
- **Missing privacy policy**: point to `https://www.clientelesuite.com/privacy#texts`.

Open the rejected request, tap **Edit and resubmit**, fix the field, and submit
again. It's free. If it's rejected twice for the same reason, reply to Twilio's
email and ask what exactly they need.

## Part 5: Add the settings to Vercel and redeploy

1. In the Twilio Console home page, scroll to **Account Info**. You'll need the
   **Account SID** (starts with `AC`) and the **Auth Token** (tap **Show**).
   Copy each one straight from there into Vercel; don't paste them anywhere else.
2. In Vercel, open the **stylist-app-uran** project → **Settings →
   Environment Variables**. Add these three, one at a time. For each one, untick
   **Preview** and **Development** so only **Production** is ticked:

   | Key | Value | Sensitive? |
   | --- | --- | --- |
   | `TWILIO_ACCOUNT_SID` | your Account SID, like `AC1234...` | no |
   | `TWILIO_AUTH_TOKEN` | your Auth Token | **yes: turn on "Sensitive"** |
   | `TWILIO_FROM` | your toll-free number, like `+18335550100` | no |

3. Go to **Deployments**, tap **⋯** on the top one → **Redeploy** → **Redeploy**.

That's it. What happens next:

- **Clients who ticked the box while Twilio was off** (the box shows from the
  day this version goes live, so verification reviewers can see it):
  - their **24-hour reminders** start going by text, for any upcoming visit;
  - they get a **"You're booked" text only if that booking was made, moved or
    confirmed in the last day**. Older bookings don't all get a late "You're
    booked" text the moment you switch texts on;
  - moved/cancelled notices and waitlist offers go by text from now on.
- **Clients who booked or joined the waitlist before the box existed** (before
  the step 0085 SQL) never ticked it, so they get emails only.
- **Standing appointments you set up for a client** get texts only if the
  client ticked "Text me about this booking" when they booked that same
  service with you themselves, before you set up the standing appointment,
  and their number hasn't changed or replied STOP since. Otherwise they're
  emails only: the client never ticked a box for them.

To switch client texts off again without deleting anything, add
`TEXT_MESSAGES` = `off` in Vercel and redeploy. Delete it (and redeploy) to
switch them back on.

## Part 6: Sign-in codes by text (optional)

Clients confirm with an **email code** today. To let them confirm with a
**text code** instead, connect the same Twilio number to Supabase:

1. In Supabase go to **Authentication → Sign In / Providers → Phone**.
2. Turn on **Enable Phone provider**. **SMS provider**: **Twilio** (not "Twilio
   Verify").
3. **Twilio Account SID**: your `AC...`. **Twilio Auth Token**: your token (copy it
   from Twilio). **Twilio Message Service SID**: your toll-free number, like
   `+18335550100`.
4. **Enable phone confirmations**: on. **SMS OTP Expiry**: `600`. **SMS OTP
   Length**: `6`.
5. **SMS Message**:
   ```
   Clientele: Your booking code is {{ .Code }}. Reply STOP to opt out.
   ```
   (Keep the word "code"; iPhones use it to offer the code above the keyboard.)
6. Tap **Save**. In **Authentication → Rate Limits**, raise **SMS messages per
   hour** to about `100`.
7. In Vercel, add `TEXT_CODES` = `on` (Production), and redeploy.

PHONE_SETUP.md has more detail and troubleshooting for sign-in codes.

## Part 7: Send yourself a test text

1. Log in to Clientele, open **Control Room** (Admin → Control Room).
2. The **Texting** card says **Twilio is set up** and which number it sends from.
   (It never shows your keys.) If it says "Not set up yet", check Part 5 and that
   you redeployed.
3. Type your own mobile number and tap **Send me a test text**. It should arrive
   within a minute. You can send 3 an hour.
4. If it shows an error, it says what it means in plain words (for example
   "Your toll-free number isn't verified yet"). Twilio's **Monitor → Logs →
   Messaging** shows each text and why it failed.

Then try the real thing: on your phone, book a test appointment on your own
booking page, tick **"Text me about this booking"**, and you should get the
confirmation text within a minute or two.

## What clients get, and when

| Text | When |
| --- | --- |
| You're booked | Within a minute or two of booking (after the deposit is paid, if there is one). Standing appointments: a week ahead. Within 24 hours of the visit it also counts as the reminder |
| Reminder | 24 hours before (not if they booked within 24 hours: the confirmation is enough). Only once per visit: again only if the client moves it, and never twice in 12 hours |
| Moved | Straight after the client reschedules, or you move a standing visit from the Calendar (it also stands in for "You're booked" if that hadn't gone yet). If the reminder had already gone, a new one goes 24 hours before the new time |
| Cancelled | Straight after you cancel their booking |
| Waitlist offer | When a time they want opens up (only if they ticked the waitlist's "Text me" box) |
| Request approved | When you approve a "request first" request (only if they ticked the box on the request) |

The very first text to a number ends with "Reply STOP to opt out, HELP for
help." If a client replies **STOP**, Twilio stops all texts to them at once and
tells Clientele the next time it tries; Clientele then clears their "Text me"
choices and keeps emailing them. To get texts again they reply **START** and
tick the "Text me" box again the next time they book (their next text repeats
the STOP and HELP line). **HELP** gets Twilio's standard help
reply; to change its words, in Twilio open **Messaging → Services** (or your
number's settings) → **Opt-out management**.

No number gets more than **5 texts in any 24 hours** from Clientele, counting
every business together, so a number someone typed in by mistake (or on
purpose) can't be flooded. A text past that is skipped (the email still goes);
a "You're booked" or reminder that's skipped isn't sent later, and a waitlist
offer to a client with no email is tried again in 15 minutes. Your Control
Room test texts don't count toward it (they have their own 3 an hour).

## What it costs

- The toll-free number: about **$2 a month**.
- Each text: about **1 cent per part** (most Clientele texts are 2 parts, so about
  2 to 3 cents each, because of the link), plus small carrier fees.
- Check current prices at **twilio.com/en-us/sms/pricing/us**.
- Set a low-balance alert and auto-recharge in Twilio (**Billing**) so texts
  don't stop when the credit runs out.
