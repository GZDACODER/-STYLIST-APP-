# Diagrams

How Clientele works, drawn out, in the Stone look. The owner sees both in Admin, Control Room, Workflows (`app/(studio)/dashboard/admin/workflows/`), each in a sandboxed iframe (scripts only), under a live status strip. You can also open either `.html` file straight in a browser.

| File | What it shows |
| --- | --- |
| [workflows.html](workflows.html) | Every process as a workflow, one tab each: client books with a deposit, pro refunds a deposit, payment link, waitlist (with its lasting record), the every-minute job, pro joins and picks a plan, and the four scheduled agents (nightly autopilot, chief of staff, marketing and sales, growth strategist). Tap a step to see what it does and where it is in the code. |
| [system-map.html](system-map.html) | One picture of the whole setup: people, the website, and Supabase, Stripe and Resend, with the agents underneath and what they're allowed to do, plus prices and the pro agreement. |

## Keeping them current

The diagrams show how things work, not whether they ran: live status (each agent's last report, the every-minute job, errors, payments) is on the Workflows page above them. They were last checked against the code on Dec 2, 2026. When a workflow changes (a new step, a new agent, a new schedule), ask Claude to "update the diagrams". Agent schedules live in `lib/workflowStatus.js` (`AGENT_SCHEDULES`); change them there and in both files.

Rules for editing: each file stays one self-contained HTML file (inline CSS and JS, Google Fonts with system fallbacks) that works in an iframe with `sandbox="allow-scripts"`, so no storage, cookies or top navigation.

## Where things run

- **Website:** Next.js on Vercel (`app/`), deployed from GitHub on every merge to `main`.
- **Every-minute job:** a Supabase timer calls `app/api/waitlist/run/route.js`, which sends whatever is due.
- **Payments:** Stripe; payment notices arrive at `app/api/stripe/webhook/route.js`.
- **Agents:** Claude scheduled tasks. The nightly autopilot's reports are saved in `ops_reports` (Admin, Control Room, Health); the other three save to `agent_reports` (Admin, Briefings).
