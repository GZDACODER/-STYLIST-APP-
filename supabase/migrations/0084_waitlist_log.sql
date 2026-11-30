-- A lasting record of what the waitlist did, so Home's "Clientele this
-- month" and the Monday summary count it properly.
-- Paste this whole file into Supabase -> SQL Editor -> New query, then press Run.
-- Running it again later is safe (once or twice makes no difference).
--
-- Why: the waitlist tidies up after itself. Offers for times that have passed
-- are deleted, and an offer is wiped clean when its time is taken and opens
-- up again. That's right for the waitlist, but Home was counting those same
-- rows, so "offers sent" and "bookings from your waitlist" came up short and
-- could even go down during the month.
--
-- What this adds: one small table, waitlist_log, that the waitlist's tidying
-- never touches. The database writes to it by itself:
--  * when an offer is sent to a waitlist client (one row per time offered to
--    one client, the same thing Home counted before);
--  * when that client claims the time (the row gets the booking);
--  * when that booking becomes confirmed (straight away with no deposit, or
--    when the deposit is paid).
-- Nothing about how the waitlist offers, retries, claims or tidies changes.
--
-- What the two numbers count from here on:
--  * "offers sent to your waitlist": rows with sent_at in the month. An email
--    that failed and is tried again counts once, when it goes out. An offer
--    that never got through isn't counted.
--  * "bookings confirmed from your waitlist": rows with confirmed_at in the
--    month whose booking is still confirmed today. A hold still waiting for
--    its deposit, one that ran out, or a booking cancelled later isn't
--    counted (the booking is checked each time the number is read).
--
-- History: offers that still exist are copied in below. Offers the waitlist
-- already deleted or wiped before this was run can't be brought back, so the
-- numbers are complete from the day this is run.

-- ============ THE RECORD ============
-- One row per offer per time it opened up. If the same time is taken and
-- opens up again, the client is offered it again and that's a second row
-- (same offer_id, later opened_at).
create table if not exists public.waitlist_log (
  id bigint generated always as identity primary key,
  stylist_id uuid not null references public.stylists (id) on delete cascade,
  -- The waitlist_offers row this came from. Not a link: that row is deleted
  -- once its time has passed, and this one stays.
  offer_id uuid not null,
  -- When that time opened up (tells one round of the same offer from the next).
  opened_at timestamptz not null,
  -- When the offer went out. Empty while a failed send waits to be tried again.
  sent_at timestamptz,
  -- The booking made from the "Claim this time" link, and when.
  booking_id uuid references public.bookings (id) on delete set null,
  claimed_at timestamptz,
  -- When that booking became confirmed (empty while a deposit is unpaid).
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (offer_id, opened_at)
);

-- For "this month" and "last week" on one business.
create index if not exists waitlist_log_sent_idx on public.waitlist_log (stylist_id, sent_at);
create index if not exists waitlist_log_confirmed_idx on public.waitlist_log (stylist_id, confirmed_at);
create index if not exists waitlist_log_booking_idx on public.waitlist_log (booking_id);

alter table public.waitlist_log enable row level security;

-- A business can read its own rows. Nobody can add, change or delete rows
-- from the app: only the database functions below write here.
revoke all on public.waitlist_log from anon, authenticated;
grant select on public.waitlist_log to authenticated;

drop policy if exists "Stylists can view own waitlist log" on public.waitlist_log;
create policy "Stylists can view own waitlist log"
  on public.waitlist_log for select
  to authenticated
  using ((select auth.uid()) = stylist_id);

-- ============ KEEPING IT ============

-- Runs after an offer is marked sent, un-marked (the send failed) or claimed.
-- It only ever writes to waitlist_log, and if anything goes wrong it gives up
-- quietly: the waitlist itself carries on exactly as before.
create or replace function public.waitlist_log_offer()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  begin
    if new.notified_at is not null and old.notified_at is null then
      -- Sent. A retry after a failed send fills the same row in again, so
      -- one offer is never counted twice.
      insert into public.waitlist_log as l (stylist_id, offer_id, opened_at, sent_at)
      values (new.stylist_id, new.id, new.opened_at, new.notified_at)
      on conflict (offer_id, opened_at) do update
      set sent_at = coalesce(l.sent_at, excluded.sent_at);
    elsif new.notified_at is null and old.notified_at is not null
      and new.notify_attempts > old.notify_attempts then
      -- The send failed (waitlist_unmark): it didn't go out after all.
      update public.waitlist_log l
      set sent_at = null
      where l.offer_id = new.id and l.opened_at = new.opened_at and l.booking_id is null;
    end if;

    if new.booking_id is not null and new.booking_id is distinct from old.booking_id then
      -- Claimed. With no deposit the booking is confirmed already; with a
      -- deposit, waitlist_log_booking() below notes when it's paid.
      insert into public.waitlist_log as l (
        stylist_id, offer_id, opened_at, sent_at, booking_id, claimed_at, confirmed_at
      )
      values (
        new.stylist_id, new.id, new.opened_at, new.notified_at, new.booking_id,
        coalesce(new.claimed_at, now()),
        case when exists (
          select 1 from public.bookings b where b.id = new.booking_id and b.status = 'confirmed'
        ) then now() end
      )
      on conflict (offer_id, opened_at) do update
      set booking_id = excluded.booking_id,
          claimed_at = excluded.claimed_at,
          confirmed_at = excluded.confirmed_at,
          sent_at = coalesce(l.sent_at, excluded.sent_at);
    end if;
  exception when others then
    null;
  end;
  return null;
end;
$$;

drop trigger if exists waitlist_offers_log on public.waitlist_offers;
create trigger waitlist_offers_log
  after update of notified_at, booking_id on public.waitlist_offers
  for each row
  execute function public.waitlist_log_offer();

-- Runs when a booking becomes confirmed, wherever that happens (a deposit
-- paid on Stripe, or anything else that confirms it). For a booking that
-- didn't come from the waitlist it finds nothing and does nothing. Like the
-- one above, it can't stop the booking being confirmed.
create or replace function public.waitlist_log_booking()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  begin
    update public.waitlist_log l
    set confirmed_at = now()
    where l.booking_id = new.id and l.confirmed_at is null;
  exception when others then
    null;
  end;
  return null;
end;
$$;

drop trigger if exists bookings_waitlist_log on public.bookings;
create trigger bookings_waitlist_log
  after update of status on public.bookings
  for each row
  when (new.status = 'confirmed' and old.status is distinct from 'confirmed')
  execute function public.waitlist_log_booking();

-- Internal: only the triggers above use these.
revoke execute on function public.waitlist_log_offer() from public, anon, authenticated;
revoke execute on function public.waitlist_log_booking() from public, anon, authenticated;

-- ============ WHAT'S STILL THERE ============
-- Copy in the offers that still exist (sent or claimed). Only adds rows to
-- waitlist_log; no offer, booking or client is changed. Rows already copied
-- (or written by the triggers) are left alone, so running this again adds
-- nothing twice.
insert into public.waitlist_log (
  stylist_id, offer_id, opened_at, sent_at, booking_id, claimed_at, confirmed_at
)
select
  o.stylist_id, o.id, o.opened_at, o.notified_at, o.booking_id, o.claimed_at,
  -- Confirmed when the deposit was paid, or at the claim when there was none.
  case when b.status = 'confirmed' then coalesce(b.deposit_paid_at, o.claimed_at) end
from public.waitlist_offers o
left join public.bookings b on b.id = o.booking_id
where o.notified_at is not null or o.booking_id is not null
on conflict (offer_id, opened_at) do nothing;

-- ============ THE MONDAY SUMMARY ============
-- weekly_summary_due() again (from 0024), unchanged except "times filled from
-- your waitlist": it now counts waitlist bookings that became confirmed last
-- week and are still confirmed, from the lasting record. (It used to count
-- claims on offers that hadn't been tidied away yet, including ones whose
-- deposit was never paid.)
create or replace function public.weekly_summary_due()
returns table (
  stylist_id uuid,
  business_name text,
  first_name text,
  week_start date,
  week_end date,
  visits integer,
  booked_cents bigint,
  deposits_cents bigint,
  no_shows integer,
  replaced integer,
  cancellations integer,
  waitlist_fills integer,
  new_clients integer,
  unmarked integer,
  owed_count integer,
  owed_cents bigint,
  this_week integer,
  this_week_cents bigint,
  this_week_unpaid integer
)
language sql
stable
security definer
set search_path = ''
as $$
  with due as (
    select s.*, (now() at time zone s.timezone)::date as today
    from public.stylists s
    where extract(isodow from (now() at time zone s.timezone)) = 1
      and (now() at time zone s.timezone)::time >= time '08:00'
      and s.weekly_summary_sent_on is distinct from (now() at time zone s.timezone)::date
    limit 100
  )
  select d.id, d.business_name, d.first_name, d.today - 7, d.today - 1,
    -- Last week's visits that went ahead (not no-shows or someone else).
    (select count(*)::integer from public.bookings b
     where b.stylist_id = d.id and b.status = 'confirmed'
       and b.booking_date between d.today - 7 and d.today - 1
       and coalesce(b.outcome, '') not in ('no_show', 'replaced')),
    (select coalesce(sum(b.price_cents), 0)::bigint from public.bookings b
     where b.stylist_id = d.id and b.status = 'confirmed'
       and b.booking_date between d.today - 7 and d.today - 1
       and coalesce(b.outcome, '') not in ('no_show', 'replaced')),
    -- Deposits paid during last week (in the business's own time).
    (select coalesce(sum(b.deposit_cents), 0)::bigint from public.bookings b
     where b.stylist_id = d.id and b.deposit_status = 'paid'
       and (b.deposit_paid_at at time zone d.timezone)::date between d.today - 7 and d.today - 1),
    (select count(*)::integer from public.bookings b
     where b.stylist_id = d.id and b.status = 'confirmed' and b.outcome = 'no_show'
       and b.booking_date between d.today - 7 and d.today - 1),
    (select count(*)::integer from public.bookings b
     where b.stylist_id = d.id and b.status = 'confirmed' and b.outcome = 'replaced'
       and b.booking_date between d.today - 7 and d.today - 1),
    (select count(*)::integer from public.bookings b
     where b.stylist_id = d.id and b.status = 'cancelled'
       and b.booking_date between d.today - 7 and d.today - 1),
    -- Waitlist bookings confirmed last week (and still confirmed).
    (select count(*)::integer from public.waitlist_log l
     join public.bookings b on b.id = l.booking_id
     where l.stylist_id = d.id and b.status = 'confirmed'
       and (l.confirmed_at at time zone d.timezone)::date between d.today - 7 and d.today - 1),
    (select count(*)::integer from public.clients c
     where c.stylist_id = d.id
       and (c.created_at at time zone d.timezone)::date between d.today - 7 and d.today - 1),
    -- Visits from the last 14 days still to wrap up.
    (select count(*)::integer from public.bookings b
     where b.stylist_id = d.id and b.status = 'confirmed' and b.outcome is null
       and b.booking_date between d.today - 14 and d.today - 1),
    -- Balances owed (any date): the price, less a paid deposit.
    (select count(*)::integer from public.bookings b
     where b.stylist_id = d.id and b.status = 'confirmed' and b.outcome = 'completed_owed'),
    (select coalesce(sum(greatest(0, b.price_cents
       - case when b.deposit_status = 'paid' then b.deposit_cents else 0 end)), 0)::bigint
     from public.bookings b
     where b.stylist_id = d.id and b.status = 'confirmed' and b.outcome = 'completed_owed'),
    -- This week (Monday to Sunday).
    (select count(*)::integer from public.bookings b
     where b.stylist_id = d.id and b.status = 'confirmed'
       and b.booking_date between d.today and d.today + 6),
    (select coalesce(sum(b.price_cents), 0)::bigint from public.bookings b
     where b.stylist_id = d.id and b.status = 'confirmed'
       and b.booking_date between d.today and d.today + 6),
    (select count(*)::integer from public.bookings b
     where b.stylist_id = d.id and b.status = 'confirmed' and b.deposit_status = 'unpaid'
       and b.booking_date between d.today and d.today + 6)
  from due d
$$;

revoke execute on function public.weekly_summary_due() from public, anon, authenticated;
grant execute on function public.weekly_summary_due() to service_role;
