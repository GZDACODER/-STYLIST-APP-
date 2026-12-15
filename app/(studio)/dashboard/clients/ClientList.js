"use client";

// "Your clients": search, filters, then a table (name, phone, last visit,
// next visit, tag); stacked cards on a phone. Tapping a row opens the full
// card in a panel: full screen on a phone, centered on iPad and computer.
import EmptyState from "@/components/dash/EmptyState";
import ShowMore from "@/components/dash/ShowMore";
import { useEffect, useMemo, useState } from "react";
import { CLIENT_STATUSES, findDuplicateGroups } from "@/lib/clients";
import { clockTime, parseDateString } from "@/lib/availability";
import { displayPhone } from "@/lib/phone";
import ClientCard from "./ClientCard";
import RegularStar from "@/components/RegularStar";
import Sheet from "@/components/Sheet";
import { ExampleCard, ExampleTag } from "@/components/dash/Example";
import Words from "@/components/Words";
import PageGuide from "@/components/guide/PageGuide";
import { birthdayWords, birthdaysThisMonth, rewardsNumber } from "@/lib/rewards";
import { gapSourceWords, gapWords, isDue } from "@/lib/retention";
import { DueList, SentLog } from "./Retention";

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

// Rewards members whose birthday is this month (members only: a birthday a
// client added without joining isn't listed here).
function BirthdaysThisMonth({ clients, today, onOpen }) {
  const list = birthdaysThisMonth(clients, today);
  const month = MONTH_NAMES[Number(String(today || "").slice(5, 7)) - 1] || "This month";
  return (
    <div className="rw-birthdays" data-guide="rewards-birthdays">
      <h3 className="list-title">Birthdays in {month}</h3>
      <p className="muted small-text">Rewards members only. They get your birthday treat email on the day.</p>
      {list.length === 0 ? (
        <p className="muted small-text">No member birthdays this month.</p>
      ) : (
        <ul className="rw-birthday-list">
          {list.map((c) => (
            <li key={c.id}>
              <button type="button" className="link-button" onClick={() => onOpen(c.id)}>
                {c.name}
              </button>
              <span className="muted small-text">
                {birthdayWords(c.birthday)}, {c.rewards.id}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// Lowercase, and also keep just the digits so "555-1234" matches "5551234".
function matches(client, search) {
  const text = [client.name, client.phone, client.email, client.notes, client.rewards?.id]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  if (text.includes(search)) return true;

  const searchDigits = search.replace(/\D/g, "");
  const phoneDigits = (client.phone || "").replace(/\D/g, "");
  return searchDigits.length >= 3 && phoneDigits.includes(searchDigits);
}

// "Today, 2:00 PM", "Tomorrow, 9:30 AM", "Tue, Nov 18, 2:00 PM".
function nextVisitText(visit, today) {
  const time = clockTime(visit.time);
  const day = parseDateString(visit.date);
  const diff = Math.round((day - parseDateString(today)) / 86400000);
  if (diff === 0) return `Today, ${time}`;
  if (diff === 1) return `Tomorrow, ${time}`;
  const date = day.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    ...(day.getFullYear() !== parseDateString(today).getFullYear() && { year: "numeric" }),
  });
  return `${date}, ${time}`;
}

// "Today", "3 weeks ago"... for the last visit column.
function lastVisitText(date, today) {
  if (!date) return "—";
  const days = Math.round((parseDateString(today) - parseDateString(date)) / 86400000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 14) return `${days} days ago`;
  if (days < 60) return `${Math.round(days / 7)} weeks ago`;
  if (days < 730) return `${Math.round(days / 30)} months ago`;
  return `${Math.round(days / 365)} years ago`;
}

// One row of the table: name, phone, last visit, next visit, tag. On a
// phone the same row stacks into a card.
function ClientRow({ client, next, last, today, duplicate, onOpen }) {
  return (
    <li>
      <button type="button" className={client.example ? "client-row is-example" : "client-row"} onClick={onOpen} aria-haspopup="dialog">
        <span className="ct-cell ct-name">
          {client.name}
          {client.rewards && <span className="ct-reward"> {client.rewards.id}</span>}
          {client.example && <> <ExampleTag /></>}
          {duplicate && <span className="dup-dot" title="Possible duplicate" aria-label="Possible duplicate" />}
        </span>
        <span className="ct-cell ct-phone">
          {client.phone ? displayPhone(client.phone) : client.email || <span className="ct-muted">No phone</span>}
        </span>
        <span className="ct-cell ct-last">
          <span className="sr-only">Last visit: </span>
          {lastVisitText(last, today)}
        </span>
        <span className="ct-cell ct-next">
          {next ? (
            <>
              <span className="sr-only">Next visit: </span>
              {nextVisitText(next, today)}
            </>
          ) : (
            <span className="ct-muted">No upcoming visit</span>
          )}
        </span>
        <span className="ct-cell ct-tag">
          {client.status === "regular" && (
            <span className="badge regular row-badge">
              <RegularStar label={null} size={9} /> Regular
            </span>
          )}
          {client.status === "blocked" && <span className="badge blocked row-badge">Blocked</span>}
          {client.status !== "regular" && client.status !== "blocked" && client.invited_at && (
            <span className="badge invited row-badge">Invited</span>
          )}
        </span>
        <svg className="client-row-chevron" width="8" height="14" viewBox="0 0 8 14" aria-hidden="true">
          <path d="M1 1l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      </button>
    </li>
  );
}

// examples: example clients (lib/examples.js), shown only while there are
// no real ones.
export default function ClientList({
  clients: realClients,
  standing,
  nextVisits = {},
  lastVisits = {},
  upcomingCounts = {},
  examples = [],
  openId = null,
  rewardsOn = false,
  messaging = null,
  initialFilter = "all",
}) {
  const exampleMode = realClients.length === 0 && examples.length > 0;
  const clients = exampleMode ? examples : realClients;
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState(initialFilter);
  // The open card: { id, mergeWith } or null.
  // ?client=<id> (from quick-actions search) opens that client's card.
  const [open, setOpen] = useState(openId ? { id: openId, mergeWith: null } : null);

  // "Invited" isn't a status: invited clients are New (or Regular later).
  // "Rewards": members of the rewards program (0087 SQL).
  // "Due for a visit": past their usual gap with nothing booked (0088 SQL
  // for gaps set by hand; worked out from visits either way).
  const inFilter = (c, value) =>
    value === "all" ||
    (value === "invited"
      ? Boolean(c.invited_at)
      : value === "rewards"
        ? Boolean(c.rewards)
        : value === "due"
          ? c.status !== "blocked" && isDue(c.retention?.due)
          : c.status === value);

  const filters = [{ value: "all", label: "All" }, ...CLIENT_STATUSES];
  if (clients.some((c) => c.invited_at)) filters.push({ value: "invited", label: "Invited" });
  const showRewards = rewardsOn || clients.some((c) => c.rewards);
  if (showRewards) filters.push({ value: "rewards", label: "Rewards" });
  filters.push({ value: "due", label: "Due for a visit" });

  const counts = {};
  for (const f of filters) counts[f.value] = clients.filter((c) => inFilter(c, f.value)).length;

  const query = search.trim().toLowerCase();
  const shown = clients.filter((c) => inFilter(c, filter) && (!query || matches(c, query)));
  // Members in rewards ID order.
  if (filter === "rewards") shown.sort((a, b) => rewardsNumber(a.rewards?.id) - rewardsNumber(b.rewards?.id));
  // Most overdue first.
  if (filter === "due") shown.sort((a, b) => b.retention.due.over - a.retention.due.over || String(a.name).localeCompare(String(b.name)));

  const duplicateGroups = useMemo(() => findDuplicateGroups(clients), [clients]);
  const duplicateIds = useMemo(
    () => new Set(duplicateGroups.flatMap((g) => g.clients.map((c) => c.id))),
    [duplicateGroups]
  );

  // The open card was deleted or merged away: close the panel.
  const openClient = open ? clients.find((c) => c.id === open.id) : null;
  useEffect(() => {
    if (open && !openClient) setOpen(null);
  }, [open, openClient]);

  return (
    <>
      <input
        type="search"
        className="search"
        placeholder="Search clients"
        aria-label="Search clients"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />

      {showRewards && <PageGuide guideKey="clients_rewards" button={false} />}
      <PageGuide guideKey="clients_retention" button={false} />
      {filter === "due" && <PageGuide guideKey="clients_due" button={false} />}
      <div className="filter-chips">
        {filters.map((f) => (
          <button
            key={f.value}
            type="button"
            className={filter === f.value ? "chip active" : "chip"}
            aria-pressed={filter === f.value}
            onClick={() => setFilter(f.value)}
          >
            {f.value === "regular" && (
              <>
                <RegularStar label={null} />{" "}
              </>
            )}
            {f.label} ({counts[f.value]})
          </button>
        ))}
      </div>

      {duplicateGroups.length > 0 && (
        <details className="dup-notice">
          <summary>
            <span className="dup-dot" aria-hidden="true" />
            {duplicateGroups.length === 1
              ? "1 client may have more than one card"
              : `${duplicateGroups.length} clients may have more than one card`}
          </summary>
          <p className="muted small-text">
            These cards share an email or phone number. If they&apos;re the same person, merge them.
            Review merges two at a time; review again if there are more.
          </p>
          <ul className="dup-list">
            {duplicateGroups.map(({ clients: group, reason }) => (
              <li key={group.map((c) => c.id).join("|")}>
                <span>
                  {group.map((c, i) => (
                    <span key={c.id}>
                      {i > 0 && (i === group.length - 1 ? " & " : ", ")}
                      <strong>{c.name}</strong>
                    </span>
                  ))}
                  <span className="muted small-text" style={{ display: "block" }}>
                    {group.length} cards. {reason}
                  </span>
                </span>
                <button
                  type="button"
                  className="button small secondary"
                  onClick={() => setOpen({ id: group[0].id, mergeWith: group[1].id })}
                >
                  Review
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}

      {filter === "rewards" && (
        <BirthdaysThisMonth clients={clients} today={standing?.today} onOpen={(id) => setOpen({ id, mergeWith: null })} />
      )}

      {exampleMode && (
        <p className="examples-note">
          <Words>{"These are example clients. Add your own (or take your first booking) and they'll go away."}</Words>
        </p>
      )}
      {clients.length === 0 && (
        <EmptyState
          icon="people"
          title="No clients yet"
          text="Clients appear here when they book, or add them yourself."
          action={
            <a href="/dashboard/clients#add-client" className="button small">
              <Words>+ Add client</Words>
            </a>
          }
        />
      )}
      {clients.length > 0 && shown.length === 0 && filter === "due" && !query && (
        <EmptyState
          icon="people"
          title="Nobody's due right now"
          text="Clients show here once they're past their usual gap with nothing booked."
        />
      )}
      {clients.length > 0 && shown.length === 0 && (filter !== "due" || query) && (
        <EmptyState
          icon="search"
          title="No clients match"
          text="Try a different search or filter."
          action={
            <button
              type="button"
              className="button small secondary"
              onClick={() => {
                setSearch("");
                setFilter("all");
              }}
            >
              Show all clients
            </button>
          }
        />
      )}

      {filter === "due" && shown.length > 0 && (
        <DueList clients={shown} messaging={messaging} today={standing?.today} onOpen={(id) => setOpen({ id, mergeWith: null })} />
      )}
      {filter !== "due" && shown.length > 0 && (
        <div className="client-table-head" aria-hidden="true">
          <span>Name</span>
          <span>Phone</span>
          <span>Last visit</span>
          <span>Next visit</span>
          <span>Tag</span>
          <span />
        </div>
      )}
      {filter !== "due" && (
      <ShowMore className="client-rows client-table" noun="more clients" key={`${filter}|${query}`}>
        {shown.map((client) => (
          <ClientRow
            key={client.id}
            client={client}
            next={nextVisits[client.id]}
            last={lastVisits[client.id] || (client.example ? null : undefined)}
            today={standing?.today}
            duplicate={duplicateIds.has(client.id)}
            onOpen={() => setOpen({ id: client.id, mergeWith: null })}
          />
        ))}
      </ShowMore>
      )}

      {openClient?.example && (
        <Sheet key={openClient.id} label={openClient.name} backLabel="All clients" onClose={() => setOpen(null)}>
          <ExampleCard
            title={openClient.name}
            facts={[
              ["Status", openClient.invited_at ? "Invited (private link sent)" : openClient.status === "regular" ? "Regular" : "New"],
              ["Phone", displayPhone(openClient.phone)],
              ["Email", openClient.email],
              ["Visits", String(openClient.visits)],
              ...(openClient.rewards ? [["Rewards", `Member, ID ${openClient.rewards.id}`]] : []),
              ...(openClient.birthday ? [["Birthday", birthdayWords(openClient.birthday)]] : []),
              ...(openClient.retention?.due
                ? [
                    ["Due", openClient.retention.due.text],
                    ["Usual gap", `Every ${gapWords(openClient.retention.gap.days)} (${gapSourceWords(openClient.retention.gap, openClient.retention.visits)})`],
                  ]
                : []),
              ["Next visit", nextVisits[openClient.id] ? nextVisitText(nextVisits[openClient.id], standing?.today) : "None booked"],
              ["Notes", openClient.notes],
            ]}
            addHref="/dashboard/clients#add-client"
            addLabel="+ Add your own client"
          >
            {openClient.messages?.length > 0 && <SentLog log={openClient.messages} today={standing?.today} />}
            {openClient.intake && (
              <div className="example-intake">
                <h3 className="list-title">Intake form</h3>
                <dl className="booking-facts">
                  {openClient.intake.answers.map(([q, a]) => (
                    <div key={q}>
                      <dt>{q}</dt>
                      <dd>{a}</dd>
                    </div>
                  ))}
                  <div>
                    <dt>Waiver</dt>
                    <dd>Signed by {openClient.intake.signed}</dd>
                  </div>
                </dl>
              </div>
            )}
          </ExampleCard>
        </Sheet>
      )}
      {openClient && !openClient.example && (
        <Sheet
          key={`${open.id}|${open.mergeWith || ""}`}
          label={openClient.name}
          backLabel="All clients"
          onClose={() => setOpen(null)}
        >
          <ClientCard
            client={openClient}
            mergeWith={open.mergeWith}
            standing={standing}
            clients={clients}
            upcomingCounts={upcomingCounts}
            messaging={messaging}
          />
        </Sheet>
      )}
    </>
  );
}
