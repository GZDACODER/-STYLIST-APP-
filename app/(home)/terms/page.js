// Terms of Service. Plain language, drafted from how Clientele actually
// works. Not legal advice: have a lawyer review before relying on it.
import Link from "next/link";
import LegalShell from "../LegalShell";
import { BRAND_NAME } from "@/lib/brand";
import { CONTACT_EMAIL, GOVERNING_STATE, LEGAL_ENTITY } from "@/lib/legal";
import { DEPOSIT_FEE_LABEL, FOUNDERS, PLANS, TEXTS_INCLUDED, TEXT_PACK_CENTS, TEXT_PACK_SIZE, TRIAL_DAYS } from "@/lib/plans";
import { formatPrice } from "@/lib/money";

export const metadata = {
  title: `Terms of Service · ${BRAND_NAME}`,
  description: `The terms for using ${BRAND_NAME}.`,
  alternates: { canonical: "/terms" },
};

const price = (cents) => formatPrice(cents).replace(/\.00$/, "");

export default function TermsPage() {
  const { allin, team, assistant } = PLANS;
  const us = LEGAL_ENTITY;

  return (
    <LegalShell title="Terms of Service">
      <p className="hm-legal-lede">
        These terms are an agreement between you and {us} (
        {us !== BRAND_NAME ? <>&quot;{BRAND_NAME}&quot;, </> : null}&quot;we&quot;,
        &quot;us&quot;) about using {BRAND_NAME}: the website at
        clientelesuite.com, your booking page, your dashboard and the emails we send for you. By
        creating an account or using {BRAND_NAME}, you agree to them. If you don&apos;t agree,
        please don&apos;t use {BRAND_NAME}.
      </p>

      <h2>1. Who these terms are for</h2>
      <p>
        {BRAND_NAME} is booking software for businesses that take appointments, such as
        stylists. It has two kinds of users: the stylist or business owner who signs up and pays
        a subscription (&quot;you&quot;), and their clients, who book through the business&apos;s
        booking page for free. Clients never pay {BRAND_NAME} anything to book; any deposit or
        price they pay goes to the business. These terms are mainly for businesses. Clients who book through a business&apos;s booking page agree to the parts
        that apply to them (sections 6, 7, 10 and 11), and their appointment itself is between them
        and that business.
      </p>
      <p>You must be at least 18 and able to enter a contract to create a business account.</p>

      <h2>2. Your account</h2>
      <ul>
        <li>Give accurate details, and keep your login details private. You&apos;re responsible for what happens in your account.</li>
        <li>Tell us straight away at {CONTACT_EMAIL} if you think someone else has used your account.</li>
        <li>One account is for one business. You may not resell or share access to {BRAND_NAME}.</li>
      </ul>

      <h2>3. Free trial, plans and billing</h2>
      <ul>
        <li>
          New accounts get a {TRIAL_DAYS}-day free trial with every feature on. No card is needed
          to start. If you don&apos;t choose a plan by the end of the trial, your account is
          paused until you do. Your bookings and clients are kept.
        </li>
        <li>
          {BRAND_NAME} has one plan, {allin.name}, with every feature included:{" "}
          {price(allin.monthlyCents)}/month or {price(allin.yearlyCents)}/year (10 times the
          monthly price), in US dollars. Each team member you add costs{" "}
          {price(team.monthlyCents)}/month or {price(team.yearlyCents)}/year, billed on the same
          plan; adding or removing one changes your bill for the rest of that period
          (prorated). If you subscribed to an earlier plan, you keep the price you signed up at
          and get every feature. Current prices are always on our{" "}
          <Link href="/#prices">pricing section</Link>.
        </li>
        <li>
          The optional {assistant.name} (an AI chat in your dashboard that answers questions about
          your schedule and makes the changes you confirm) is an add-on, not part of{" "}
          {allin.name}: {price(assistant.monthlyCents)}/month or {price(assistant.yearlyCents)}/year,
          billed with your plan. It&apos;s included in the free trial. Adding or removing it
          changes your bill for the rest of that period (prorated). Its answers can be wrong, so
          check each change before you confirm it.
        </li>
        <li>
          <strong>Founders price.</strong> The first {FOUNDERS.spots} businesses to start a
          monthly {allin.name} plan pay {price(FOUNDERS.monthlyCents)}/month instead of{" "}
          {price(allin.monthlyCents)}/month for their first {FOUNDERS.months} months. After that,
          or if the plan is cancelled and started again, the regular price applies. It covers{" "}
          {allin.name} only, not add-ons, extra chairs or team members.
        </li>
        <li>
          <strong>Text messages to your clients.</strong> {allin.name} includes{" "}
          {TEXTS_INCLUDED.toLocaleString("en-US")} texts each calendar month. Beyond that, texts
          cost {price(TEXT_PACK_CENTS)} for each {TEXT_PACK_SIZE} (or part of {TEXT_PACK_SIZE}),
          billed to your payment method after the month ends. Unused texts don&apos;t carry over.
        </li>
        <li>
          Payments are handled by Stripe. Your plan renews automatically at the end of each
          monthly or yearly period until you cancel.
        </li>
        <li>
          You can cancel any time from Settings → Manage billing. Your plan stays on until the end
          of the period you&apos;ve paid for, and then stops. We don&apos;t give refunds for part
          of a period, unless the law requires it.
        </li>
        <li>
          If a payment fails, Stripe tries again for a few days and everything stays on
          meanwhile. If it still fails, paid features are paused until payment goes through.
        </li>
        <li>
          We may change prices. We&apos;ll tell you by email at least 30 days before a change
          affects you, and it applies from your next billing period.
        </li>
        <li>Prices don&apos;t include any sales tax that may apply where you are.</li>
      </ul>

      <h2>4. Client deposits</h2>
      <ul>
        <li>
          If you take deposits, you connect your own Stripe account. Your clients&apos; deposits
          are processed by Stripe through {BRAND_NAME} and paid out to your Stripe account, under
          Stripe&apos;s own terms, which you agree to with Stripe.
        </li>
        <li>
          Card processing on each deposit costs Stripe&apos;s standard rate, {DEPOSIT_FEE_LABEL}.
          It&apos;s taken automatically when the deposit is paid, and {BRAND_NAME} adds nothing
          on top. It isn&apos;t returned if you refund a deposit.
        </li>
        <li>
          You set and handle your own deposit, cancellation, no-show and refund policies, and
          you&apos;re responsible for telling your clients about them and applying them. You&apos;re
          also responsible for refunds, chargebacks and disputes with your clients. {BRAND_NAME}{" "}
          doesn&apos;t refund deposits automatically and isn&apos;t responsible for disputes between
          you and your clients.
        </li>
        <li>
          <strong>Disputes and chargebacks.</strong> If a client disputes a deposit with their bank,
          Stripe may hold the disputed amount and its dispute fee from {BRAND_NAME} until the bank
          decides. We&apos;ll tell you, and we may respond to the bank on your behalf using the
          booking details, your cancellation policy and anything you send us, so please answer our
          requests promptly. If the dispute is lost, you&apos;re responsible for the disputed amount
          and Stripe&apos;s dispute fee, and you agree that we may recover them from your Stripe
          account (for example by reversing the transfer of that deposit), from future deposits,
          or by charging you. We may pause deposits for an account with frequent disputes or
          suspected fraud.
        </li>
      </ul>

      <h2>5. Your clients and your information</h2>
      <ul>
        <li>
          Your client list, bookings and notes belong to you. You can export your client list at
          any time, and we don&apos;t sell it or contact your clients for our own marketing.
        </li>
        <li>
          You&apos;re responsible for having the right to add your clients&apos; details to{" "}
          {BRAND_NAME} (for example, when you import a list from another app), and for how you use
          them.
        </li>
        <li>
          {BRAND_NAME} sends emails to your clients for you: booking confirmations, reminders,
          standing appointment notices, cancellation and deposit links, and waitlist offers. By
          using these features, you confirm your clients have given you their details for this
          kind of booking communication.
        </li>
        <li>
          You give us permission to store and process this information only to run{" "}
          {BRAND_NAME} for you, as described in our <Link href="/privacy">Privacy Policy</Link>.
        </li>
      </ul>

      <h2>6. Appointments are between you and your client</h2>
      <p>
        {BRAND_NAME} provides the booking tools. We aren&apos;t part of the appointment, and
        we&apos;re not responsible for the services a business provides, whether an appointment
        happens, or any dispute between a business and a client. Each business sets its own
        deposit, cancellation, no-show and refund policies, and is responsible for them. Clients
        should contact the business directly about their appointment, deposit or refund.
      </p>

      <h2 id="texts">7. Text messages (SMS)</h2>
      <p>
        Clients can choose to get text messages from {BRAND_NAME} about their bookings by ticking
        a &quot;Text me&quot; box on a booking page. The box is never ticked for them, and booking
        never depends on it. These terms apply to those texts:
      </p>
      <ul>
        <li>
          <strong>Program:</strong> {BRAND_NAME} appointment notifications, sent on behalf of the
          business you booked with: booking confirmations, reminders about 24 hours before,
          notices when an appointment is moved or cancelled, waitlist offers when a time opens
          up, a booking link when a request is approved, and one-time codes to confirm your
          number. No marketing.
        </li>
        <li>
          <strong>Message frequency varies</strong>, usually one to three texts per appointment.
        </li>
        <li>
          <strong>Msg &amp; data rates may apply</strong> from your mobile carrier. {BRAND_NAME}
          doesn&apos;t charge for texts.
        </li>
        <li>
          Reply <strong>STOP</strong> to any text to opt out; you&apos;ll get one message
          confirming it and no more texts. To opt back in, reply <strong>START</strong> and tick
          the &quot;Text me&quot; box again the next time you book. Reply{" "}
          <strong>HELP</strong> for help, or email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
        </li>
        <li>
          Carriers are not liable for delayed or undelivered messages. Texts can be late or not
          arrive (for example out of coverage), so the emails stay the main record of your
          booking.
        </li>
        <li>
          Mobile numbers and text consent aren&apos;t shared with or sold to third parties for
          marketing. See the <Link href="/privacy#texts">Privacy Policy</Link>.
        </li>
        <li>
          Businesses: you can&apos;t use {BRAND_NAME} to text anyone who hasn&apos;t asked for
          texts, and you can&apos;t tick the box for a client.
        </li>
      </ul>

      <h2>8. Acceptable use</h2>
      <p>Don&apos;t use {BRAND_NAME} to:</p>
      <ul>
        <li>break any law, or offer services that are illegal where you or your clients are;</li>
        <li>send spam, or email people who haven&apos;t given you their details;</li>
        <li>upload anything you don&apos;t have the right to use, or anything harmful or offensive;</li>
        <li>try to get into other accounts, or interfere with how {BRAND_NAME} works;</li>
        <li>
          offer medical, therapy or other healthcare services, or collect health information
          through {BRAND_NAME}. It isn&apos;t designed for that kind of information.
        </li>
      </ul>
      <p>We may pause or close accounts that break these rules.</p>

      <h2>9. Our service</h2>
      <ul>
        <li>
          We work to keep {BRAND_NAME} running and your information safe, but we can&apos;t
          promise it will always be available or free of errors. We may improve, change or stop
          features over time, and we&apos;ll give notice before removing anything you pay for.
        </li>
        <li>
          {BRAND_NAME} relies on other companies to run (such as hosting, payments and email).
          We&apos;re not responsible for their outages.
        </li>
        <li>The {BRAND_NAME} name, design and software belong to us.</li>
      </ul>

      <h2>10. Disclaimers</h2>
      <p>
        {BRAND_NAME} is provided &quot;as is&quot; and &quot;as available&quot;. To the extent
        the law allows, we make no other promises, including that it will suit a particular
        purpose, or that every email or text (such as a reminder) will be delivered or read.
      </p>

      <h2>11. Limit of liability</h2>
      <p>
        To the extent the law allows, we&apos;re not liable for indirect or knock-on losses, such
        as lost profits, lost bookings or lost data, and our total liability for any claim is
        limited to what you paid us in the 12 months before the claim. Nothing here limits
        liability that can&apos;t be limited by law.
      </p>

      <h2>12. Your responsibility to us</h2>
      <p>
        If someone makes a claim against us because of how you used {BRAND_NAME}, your content,
        your services or your dealings with your clients, you agree to cover our reasonable costs
        of dealing with it.
      </p>

      <h2>13. Ending things</h2>
      <ul>
        <li>You can stop using {BRAND_NAME} and cancel your plan at any time.</li>
        <li>
          To close your account and delete your information, email {CONTACT_EMAIL}. Export your
          client list first if you want to keep it.
        </li>
        <li>
          We may close an account that breaks these terms, or that hasn&apos;t been used or paid
          for in a long time, and we&apos;ll give notice by email where we reasonably can.
        </li>
        <li>Sections 4 to 12 continue to apply after an account is closed.</li>
      </ul>

      <h2>14. Changes to these terms</h2>
      <p>
        We may update these terms. If a change is important, we&apos;ll email you before it takes
        effect. Continuing to use {BRAND_NAME} after a change means you accept the new terms.
      </p>

      <h2>15. General</h2>
      <ul>
        <li>
          {GOVERNING_STATE
            ? `These terms are governed by the laws of the State of ${GOVERNING_STATE}, USA, and the laws of the United States.`
            : "These terms are governed by the laws of the United States and of the state where we are based."}
        </li>
        <li>
          If any part of these terms can&apos;t be enforced, the rest still applies. If we
          don&apos;t enforce something straight away, we can still enforce it later.
        </li>
        <li>These terms and our Privacy Policy are the whole agreement between us about {BRAND_NAME}.</li>
      </ul>

      <h2>16. Contact</h2>
      <p>
        Questions about these terms? Email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
      </p>
    </LegalShell>
  );
}
