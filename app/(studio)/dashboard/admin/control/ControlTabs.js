// The Control Room's tabs: Health (is everything running), Activity
// (what's happening across every pro), Reviews (reported reviews), Support,
// and Workflows (how everything runs, with live status).
import Link from "next/link";

export default function ControlTabs({ active }) {
  return (
    <nav className="cr-tabs" aria-label="Control Room">
      <Link href="/dashboard/admin/control" className={active === "health" ? "cr-tab active" : "cr-tab"} aria-current={active === "health" ? "page" : undefined}>
        Health
      </Link>
      <Link href="/dashboard/admin/control/activity" className={active === "activity" ? "cr-tab active" : "cr-tab"} aria-current={active === "activity" ? "page" : undefined}>
        Activity
      </Link>
      <Link href="/dashboard/admin/control/reviews" className={active === "reviews" ? "cr-tab active" : "cr-tab"} aria-current={active === "reviews" ? "page" : undefined}>
        Reviews
      </Link>
      <Link href="/dashboard/admin/control/support" className={active === "support" ? "cr-tab active" : "cr-tab"} aria-current={active === "support" ? "page" : undefined}>
        Support
      </Link>
      <Link href="/dashboard/admin/workflows" className={active === "workflows" ? "cr-tab active" : "cr-tab"} aria-current={active === "workflows" ? "page" : undefined}>
        Workflows
      </Link>
    </nav>
  );
}
