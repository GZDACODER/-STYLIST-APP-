// Rewards program (roadmap phase 1): the wording helpers, birthdays (month
// and day only), the invite and "You're in" emails, the once-only send,
// the client's join/leave buttons, and the SQL's safety rules
// (supabase/migrations/0087_rewards.sql). Nothing is sent. Run: npm test
import "./support/registerEmailLoader.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const rewards = await import("../lib/rewards.js");
const { renderEmailSamples } = await import("./support/emailSamples.mjs");
const samples = await renderEmailSamples();
const byName = Object.fromEntries(samples.map((s) => [s.name, s]));
const sql = readFileSync(new URL("../supabase/migrations/0087_rewards.sql", import.meta.url), "utf8");
const visible = (html) => html.replace(/<head>[\s\S]*?<\/head>/i, "").replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");

test("birthdays are month and day only, and real days", () => {
  assert.equal(rewards.monthDay(3, 7), "03-07");
  assert.equal(rewards.monthDay("12", "31"), "12-31");
  assert.equal(rewards.monthDay(2, 29), "02-29");
  assert.equal(rewards.monthDay(2, 30), null);
  assert.equal(rewards.monthDay(4, 31), null);
  assert.equal(rewards.monthDay(13, 1), null);
  assert.equal(rewards.monthDay("", ""), null);
  assert.equal(rewards.birthdayWords("03-07"), "March 7");
  assert.equal(rewards.birthdayWords("1990-03-07"), "");
});

test("invite wording: the pro's words, tidied and capped, or the default", () => {
  assert.equal(rewards.inviteWords(""), rewards.REWARDS_INVITE_DEFAULT);
  assert.equal(rewards.inviteWords("   "), rewards.REWARDS_INVITE_DEFAULT);
  assert.equal(rewards.cleanInviteText("  Hi\r\n\r\n\r\n\r\nthere  "), "Hi\n\nthere");
  assert.equal(rewards.cleanInviteText("x".repeat(900)).length, rewards.REWARDS_INVITE_MAX);
  assert.ok(rewards.REWARDS_INVITE_DEFAULT.length <= rewards.REWARDS_INVITE_MAX);
});

test("birthdays this month: members only, soonest first", () => {
  const clients = [
    { id: "a", name: "Ana", birthday: "12-20", rewards: { id: "R-1002" } },
    { id: "b", name: "Bo", birthday: "12-03", rewards: { id: "R-1001" } },
    { id: "c", name: "Cy", birthday: "12-01" },
    { id: "d", name: "Di", birthday: "11-30", rewards: { id: "R-1003" } },
  ];
  assert.deepEqual(rewards.birthdaysThisMonth(clients, "2026-12-14").map((c) => c.id), ["b", "a"]);
  assert.deepEqual(rewards.birthdaysThisMonth(clients, "2026-01-02"), []);
  assert.ok(rewards.rewardsNumber("R-1002") > rewards.rewardsNumber("R-1001"));
  assert.ok(rewards.rewardsNumber("R-10000") > rewards.rewardsNumber("R-9999"));
});

test("the invite email: subject, the pro's perks, one link to the client home", () => {
  const e = byName["rewards-invite"];
  assert.equal(e.subject, "You're a Regular! Want to join Maya Cuts's rewards?");
  assert.equal(e.to, "taura@example.com");
  assert.equal(e.reply_to, "maya@example.com");
  assert.equal(e.from, "Clientele <hello@example.invalid>");
  const t = visible(e.html);
  assert.ok(t.includes(rewards.REWARDS_INVITE_DEFAULT), "default wording");
  assert.match(t, /A free deep condition every 5th visit/);
  assert.match(t, /On your birthday: 15% off any visit this month/);
  assert.match(t, /never the year/);
  assert.match(t, /We only ask once/);
  assert.ok(e.html.includes("https://www.clientelesuite.com/client?code=MAYA42"));
  const own = byName["rewards-invite-own-words"];
  assert.match(visible(own.html), /free fringe trim/);
  assert.ok(!visible(own.html).includes(rewards.REWARDS_INVITE_DEFAULT));
});

test("'You're in' shows the rewards ID and the birthday treat, never a year", () => {
  const e = byName["rewards-welcome"];
  assert.equal(e.subject, "You're in: Maya Cuts rewards");
  const t = visible(e.html);
  assert.match(t, /R-1001/);
  assert.match(t, /On your birthday \(March 7\)/);
  assert.match(e.text, /Your rewards ID: R-1001/);
  assert.ok(!/\b(19|20)\d\d\b/.test(t.replace(/\d{4}-\d{2}-\d{2}/g, "")), "no year anywhere");
});

test("members get the existing birthday email, with their ID (no second email)", () => {
  assert.match(visible(byName["birthday-rewards-member"].html), /Your rewards ID: R-1004/);
  assert.ok(!/rewards ID/.test(visible(byName.birthday.html)));
  const birthdayEmails = samples.filter((s) => /birthday/i.test(s.subject));
  assert.deepEqual(birthdayEmails.map((s) => s.name).sort(), ["birthday", "birthday-rewards-member"]);
});

test("the every-minute job marks each invite sent once, and puts failures back", async () => {
  const { runRewardsInvites } = await import("@/lib/rewardsEmails");
  const calls = [];
  const row = (id, email) => ({ client_id: id, stylist_id: "p1", client_email: email, client_name: "A B", business_name: "Shop", slug: "shop", pro_code: "CL-AAAA" });
  globalThis.__emailDb = {
    tables: { stylists: [{ id: "p1", reply_email: "pro@example.com" }] },
    rpc: {
      rewards_invites_claim: [row("c1", "one@example.com"), row("c2", "two@example.com")],
      rewards_invite_sent: (a) => calls.push(["sent", a.p_client_id, a.p_channel]),
      rewards_invite_release: (a) => calls.push(["release", a.p_client_id]),
    },
  };
  // Resend takes the first and refuses the second.
  globalThis.fetch = async (url, init) => {
    const body = JSON.parse(init.body);
    // A batch with the bad address fails as a whole, as Resend's does.
    return [].concat(body).some((m) => m.to[0] === "two@example.com")
      ? new Response("bad address", { status: 422 })
      : new Response(JSON.stringify({ id: "x" }), { status: 200 });
  };
  const saved = console.error;
  const savedLog = console.log;
  console.error = console.log = () => {};
  try {
    const out = await runRewardsInvites();
    assert.equal(out.sent, 1);
  } finally {
    console.error = saved;
    console.log = savedLog;
  }
  assert.deepEqual(calls, [
    ["sent", "c1", "email"],
    ["release", "c2"],
  ]);
});

test("join checks the name and birthday before asking the database", async () => {
  const { joinRewards } = await import("@/app/client/actions");
  let asked = false;
  globalThis.__emailDb = { rpc: { client_rewards_join: () => ((asked = true), []) } };
  assert.match((await joinRewards("CL-7KQ4", "  ", 3, 7)).error, /full name/);
  assert.match((await joinRewards("CL-7KQ4", "Taura Jones", 2, 30)).error, /birthday/);
  assert.match((await joinRewards("CL-7KQ4", "Taura Jones", "", "")).error, /birthday/);
  assert.equal(asked, false);
});

test("SQL: safe to run twice, and nobody can write members or numbers from the browser", () => {
  assert.doesNotMatch(sql, /create table (?!if not exists)/i);
  assert.doesNotMatch(sql, /create (unique )?index (?!if not exists)/i);
  assert.doesNotMatch(sql, /create function/i, "create or replace only");
  for (const t of ["rewards_members", "rewards_invites", "rewards_counters"]) {
    assert.match(sql, new RegExp(`alter table public\\.${t} enable row level security`));
    assert.match(sql, new RegExp(`revoke all on public\\.${t} from anon, authenticated`));
    assert.doesNotMatch(sql, new RegExp(`grant (insert|update|delete|all)[^;]*on public\\.${t} to authenticated`));
  }
  assert.doesNotMatch(sql, /grant select on public\.rewards_counters to authenticated/);
  for (const t of ["rewards_members", "rewards_invites"]) {
    assert.match(sql, new RegExp(`create policy "[^"]+" on public\\.${t} for select to authenticated\\s+using \\(\\(select auth\\.uid\\(\\)\\) = stylist_id\\)`));
  }
  // Every function runs with an empty search path, and the server-only
  // ones are closed to the browser.
  const fns = [...sql.matchAll(/create or replace function public\.(\w+)\(/g)].map((m) => m[1]);
  assert.ok(fns.length >= 9, fns.join(", "));
  for (const f of fns) {
    const body = sql.slice(sql.indexOf(`function public.${f}(`));
    assert.match(body.slice(0, 900), /set search_path = ''/, `${f}: search_path`);
    assert.match(sql, new RegExp(`revoke execute on function public\\.${f}\\([^)]*\\) from public`), `${f}: revoked`);
  }
  for (const f of ["rewards_invites_claim", "rewards_invite_sent", "rewards_invite_release"]) {
    assert.match(sql, new RegExp(`revoke execute on function public\\.${f}\\([^)]*\\) from public, anon, authenticated`));
    assert.doesNotMatch(sql, new RegExp(`grant execute on function public\\.${f}\\([^)]*\\) to authenticated`));
  }
  // Clients only reach their own membership: every client function checks
  // the signed-in client with my_client_for.
  for (const f of ["client_rewards", "client_rewards_join", "client_rewards_dismiss", "client_rewards_leave"]) {
    const start = sql.indexOf(`function public.${f}(`);
    const body = sql.slice(start, sql.indexOf("$$;", sql.indexOf("$$", start) + 2));
    assert.match(body, /public\.my_client_for\(/, `${f} checks who is signed in`);
  }
  // Numbers: from the per-business counter that only goes up; never reused.
  assert.match(sql, /on conflict \(stylist_id\) do update set last_number = k\.last_number \+ 1/);
  assert.match(sql, /unique \(stylist_id, number\)/);
  assert.match(sql, /rewards_id text generated always as \('R-' \|\| number::text\) stored/);
  // A membership must be that business's own client.
  assert.match(sql, /foreign key \(client_id, stylist_id\) references public\.clients \(id, stylist_id\)/);
  // Off by default; only one-at-a-time adds set off an invite on insert.
  assert.match(sql, /rewards_on boolean not null default false/);
  assert.match(sql, /\(select count\(\*\) from added_rows\) = 1/);
  // The claim takes and marks invites in one step.
  assert.match(sql, /for update of i skip locked/);
});

test("rewards and birthdays stay off public booking pages", () => {
  const walk = (dir) =>
    readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(join(dir, d.name)) : [join(dir, d.name)]));
  const files = walk(fileURLToPath(new URL("../app/book", import.meta.url))).filter((f) => f.endsWith(".js"));
  assert.ok(files.length > 10);
  for (const f of files) {
    const text = readFileSync(f, "utf8");
    assert.ok(!/rewards|\.birthday\b|birthday_perk|"birthday"/.test(text), `${f} reads rewards or birthdays`);
  }
});
