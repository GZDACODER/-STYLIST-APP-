# Diagrams

How Clientele works, drawn out. Open any `.html` file in a browser (double-click it, or open it from GitHub with "Raw" and save it).

| File | What it shows |
| --- | --- |
| [workflows.html](workflows.html) | Every process as an n8n-style workflow, one tab each: client books with a deposit, payment link, the every-minute job, waitlist, and the four scheduled agents (nightly autopilot, chief of staff, marketing & sales, growth strategist). Tap a step to see what it does. |
| [system-map.html](system-map.html) | One picture of the whole setup: people → website → Supabase, Stripe and Resend, with the agents underneath and what they're allowed to do. |

Live copy (private to the owner's Claude account): https://claude.ai/artifact/MeEoKQcBfmxV9qsZ5yQ5yf

## Keeping them current

The schedules and "last run" statuses are a snapshot (Nov 30, 2026). When a workflow changes (a new step, a new agent, a new schedule), ask Claude to "update the diagrams": it edits the files here and republishes the live copy.

## Where things run

- **Website:** Next.js on Vercel (`app/`), deployed from GitHub on every merge to `main`.
- **Every-minute job:** a Supabase timer calls `app/api/waitlist/run/route.js`, which sends whatever is due.
- **Payments:** Stripe; payment notices arrive at `app/api/stripe/webhook/route.js`.
- **Agents:** Claude scheduled tasks. Their reports are saved in the `agent_reports` table and shown in Admin → Briefings.
