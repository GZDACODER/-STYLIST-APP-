// /monday-list/off?p=<pass>: switch the Monday client list email off with
// one tap, from the email's link. Opening the page changes nothing; the
// button does (lib/offPass.js).
import Link from "next/link";
import { BRAND_NAME } from "@/lib/brand";
import { readOffPass } from "@/lib/offPass";
import TurnOff from "./TurnOff";

export const metadata = { title: `Monday client list · ${BRAND_NAME}`, robots: { index: false } };

export default async function MondayListOffPage({ searchParams }) {
  const { p } = await searchParams;
  const pass = typeof p === "string" ? p : "";
  if (!readOffPass(pass)) {
    return (
      <section className="card">
        <h2>This link has expired</h2>
        <p className="muted">Log in and turn the Monday client list off in Settings, under Messages.</p>
        <Link href="/dashboard/settings/messages#monday" className="button">
          Open Settings
        </Link>
      </section>
    );
  }
  return (
    <section className="card">
      <h2>Monday client list</h2>
      <p className="muted">
        Stop the Monday email with who&apos;s due, who&apos;s gone quiet and this month&apos;s birthdays? You can turn it
        back on any time in Settings, under Messages.
      </p>
      <TurnOff pass={pass} />
    </section>
  );
}
