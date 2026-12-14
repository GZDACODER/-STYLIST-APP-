-- Fixes to client text messages (step 0085), before texts are switched on.
-- Paste this whole file into Supabase -> SQL Editor -> New query, then press Run.
-- Run 0085_text_messages.sql first. Running this again later is safe (once
-- or twice makes no difference).
--
-- What this changes:
--  1. "You're booked" for deposits paid later. A booking made days ago whose
--     deposit was paid less than a day before the visit got the reminder
--     text instead, and never "You're booked". Now the confirmation goes
--     first, and counts as the reminder when the visit is within 24 hours.
--  2. Visits the business moves. A standing visit moved from the Calendar
--     now gets a "moved" text (the app sends it), and a new reminder for the
--     new time if the old one already went. Only the database itself can now
--     say "this visit was moved": a business editing a booking from the
--     browser can't set that, so it can't set off extra reminders.
--  3. Standing (repeating) visits. New visits in a series keep the client's
--     "Text me" choice from the series' earlier booking, if they ticked it,
--     their number hasn't changed and they haven't replied STOP since.
--  4. At most 5 texts to one phone number in any 24 hours, from all
--     businesses together, so a number typed in by someone else can't be
--     flooded. Texts past that are skipped quietly.
--
-- Until this file is run, client texts aren't sent at all (the app checks
-- the 5-a-day limit before every text, and the limit lives here). Emails
-- work exactly as before either way.

-- ============ 2. WHO MOVED THE VISIT ============
-- bookings.text_moved_at: the last time the visit's day or time was changed
-- by the database's own functions (the client rescheduling, or the business
-- moving a standing visit). It's set automatically and can't be written from
-- the browser. The text reminders use it (and no longer trust
-- bookings.rescheduled_at, which a business could write from the browser
-- until now).
alter table public.bookings add column if not exists text_moved_at timestamptz;

-- The same guard as step 0085, plus: rows written from the browser can't
-- set or change text_moved_at or rescheduled_at (nothing in the app writes
-- them from the browser; the reschedule functions run as the database).
-- When the database itself changes a visit's day or time, text_moved_at is
-- set to now.
create or replace function public.bookings_text_consent_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      new.text_consent_at := null;
      new.text_confirmed_at := null;
      new.text_reminded_for := null;
      new.text_reminded_at := null;
      new.text_moved_at := null;
      new.rescheduled_at := null;
    else
      if new.text_consent_at is not null then
        new.text_consent_at := old.text_consent_at;
      end if;
      new.text_confirmed_at := old.text_confirmed_at;
      new.text_reminded_for := old.text_reminded_for;
      new.text_reminded_at := old.text_reminded_at;
      new.text_moved_at := old.text_moved_at;
      new.rescheduled_at := old.rescheduled_at;
    end if;
  elsif tg_op = 'UPDATE'
    and (new.booking_date is distinct from old.booking_date
      or new.start_time is distinct from old.start_time) then
    new.text_moved_at := now();
  end if;
  if new.text_consent_at > now() then
    new.text_consent_at := now();
  end if;
  if tg_op = 'UPDATE'
    and public.phone_key(new.client_phone) is distinct from public.phone_key(old.client_phone)
    and new.text_consent_at is not distinct from old.text_consent_at then
    new.text_consent_at := null;
  end if;
  return new;
end;
$$;

-- (The trigger itself is the one from step 0085; it now runs this version.)
drop trigger if exists bookings_text_consent_guard on public.bookings;
create trigger bookings_text_consent_guard
  before insert or update on public.bookings
  for each row execute function public.bookings_text_consent_guard();

revoke execute on function public.bookings_text_consent_guard() from public, anon, authenticated;

-- ============ 1 AND 2. WHICH TEXTS ARE DUE ============
-- Same timing as the booking emails:
--  * 'confirmation': soon after a booking is confirmed (straight away with
--    no deposit, or once the deposit is paid). Standing visits: a week ahead.
--    Only while that's recent (booked, deposit paid or confirmation-emailed
--    in the last day; for a standing visit, also when it has just come
--    within a week), and never after the visit was moved (the "moved" text
--    did that job): when texts are first switched on, older bookings don't
--    all get a late "You're booked" text. Their reminders still go.
--    When both are due, the confirmation goes, and within 24 hours of the
--    visit it counts as the reminder too.
--  * 'reminder': 24 hours before, if it was booked or moved before then.
--    A visit moved after its reminder went gets a new one for the new time
--    (not within 12 hours of the last one).
-- moved_at: when the database last moved the visit (text_moved_at), or the
-- client's last reschedule from before this file (rescheduled_at).
create or replace function public.booking_due_texts()
returns table (
  booking_id uuid,
  kind text,
  stylist_id uuid,
  slug text,
  business_name text,
  timezone text,
  client_name text,
  client_phone text,
  service_name text,
  booking_date date,
  start_time time,
  cancel_token text,
  starts_at timestamptz,
  text_consent_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  with due as (
    select b.*, s.slug, s.business_name, s.timezone,
      (b.booking_date + b.start_time) at time zone s.timezone as starts_at,
      greatest(b.text_moved_at, b.rescheduled_at) as moved_at,
      greatest(b.created_at, b.text_moved_at, b.rescheduled_at) as set_at,
      greatest(b.created_at, b.confirmation_sent_at, b.deposit_paid_at) as confirmed_lately_at
    from public.bookings b
    join public.stylists s on s.id = b.stylist_id
    where b.status = 'confirmed'
      and b.text_consent_at is not null
      and b.text_consent_at <= now()
      and coalesce(b.client_phone, '') <> ''
      and b.booking_date >= (now() at time zone s.timezone)::date - 1
      and not exists (
        select 1 from public.text_consents t
        where t.phone = '+' || public.phone_key(b.client_phone)
          and t.opted_out_at is not null
          and t.opted_out_at >= b.text_consent_at
      )
  ),
  checked as (
    select d.*,
      public.text_reminder_due(d.starts_at, d.set_at, d.moved_at, d.text_reminded_for, d.text_reminded_at) as reminder_due,
      (d.text_confirmed_at is null
        and d.moved_at is null
        and case
          when d.standing_series_id is null
            then d.confirmed_lately_at > now() - interval '1 day'
          -- Standing visits: a week ahead (or straight away when the series
          -- was set up, or the deposit paid, in the last day).
          else d.starts_at <= now() + interval '7 days'
            and (d.confirmed_lately_at > now() - interval '1 day'
              or d.starts_at > now() + interval '6 days')
        end) as confirmation_due
    from due d
    where d.starts_at > now()
  )
  select c.id,
    case when c.confirmation_due then 'confirmation' else 'reminder' end,
    c.stylist_id, c.slug, c.business_name, c.timezone, c.client_name, c.client_phone,
    c.service_name, c.booking_date, c.start_time, c.cancel_token, c.starts_at, c.text_consent_at
  from checked c
  where c.confirmation_due or c.reminder_due
  order by c.starts_at
  limit 100
$$;

-- Marks a text as sent BEFORE it goes, so two every-minute checks running
-- at once can't both send it. Returns true only to the one that should send.
-- A confirmation sent within 26 hours of the visit also counts as its
-- reminder (however long ago the booking was made), so a reminder never
-- follows straight after it.
create or replace function public.booking_claim_text(p_booking_id uuid, p_kind text)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  update public.bookings b
  set text_confirmed_at = coalesce(b.text_confirmed_at, now()),
      text_reminded_for = case
        when p_kind = 'reminder'
          or (b.booking_date + b.start_time) at time zone s.timezone <= now() + interval '26 hours'
          then (b.booking_date + b.start_time) at time zone s.timezone
        else b.text_reminded_for
      end,
      text_reminded_at = case
        when p_kind = 'reminder'
          or (b.booking_date + b.start_time) at time zone s.timezone <= now() + interval '26 hours'
          then now()
        else b.text_reminded_at
      end
  from public.stylists s
  where b.id = p_booking_id
    and s.id = b.stylist_id
    and b.text_consent_at is not null
    and case
      when p_kind = 'reminder'
        then public.text_reminder_due(
          (b.booking_date + b.start_time) at time zone s.timezone,
          greatest(b.created_at, b.text_moved_at, b.rescheduled_at),
          greatest(b.text_moved_at, b.rescheduled_at),
          b.text_reminded_for, b.text_reminded_at)
      else b.text_confirmed_at is null
    end
  returning b.id into v_id;
  return v_id is not null;
end;
$$;

revoke execute on function public.booking_due_texts() from public, anon, authenticated;
revoke execute on function public.booking_claim_text(uuid, text) from public, anon, authenticated;
grant execute on function public.booking_due_texts() to service_role;
grant execute on function public.booking_claim_text(uuid, text) to service_role;

-- ============ 3. STANDING VISITS KEEP THE CLIENT'S "TEXT ME" ============
-- When the client asked for texts on the series' earlier booking, the next
-- visits in the series can be texted too. The earlier booking is either a
-- visit already in the series, or the booking the series grew out of: the
-- client's own booking of the same service with this business, made before
-- the series was set up. Only if:
--  * it's the same phone number as the new visit's, and
--  * that number hasn't replied STOP since it agreed.
-- Returns when they agreed (kept as it was, so a later STOP still wins), or
-- nothing (email only).
create or replace function public.standing_text_consent(p_series_id uuid, p_phone text)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select b.text_consent_at
  from public.standing_series ss
  join public.bookings b on b.stylist_id = ss.stylist_id
  where ss.id = p_series_id
    and public.phone_key(p_phone) is not null
    and b.text_consent_at is not null
    and b.text_consent_at <= now()
    and public.phone_key(b.client_phone) = public.phone_key(p_phone)
    and (
      b.standing_series_id = ss.id
      or (b.standing_series_id is null
        and b.client_id = ss.client_id
        and b.service_id = ss.service_id
        and b.created_at <= ss.created_at)
    )
    and not exists (
      select 1 from public.text_consents t
      where t.phone = '+' || public.phone_key(p_phone)
        and t.opted_out_at is not null
        and t.opted_out_at >= b.text_consent_at
    )
  order by b.text_consent_at desc
  limit 1
$$;

revoke execute on function public.standing_text_consent(uuid, text) from public, anon, authenticated;
grant execute on function public.standing_text_consent(uuid, text) to service_role;

-- Holding the next 3 months of a series (the same as step 31, 0036), and
-- each new visit keeps the client's "Text me" choice (above). This runs as
-- the database, so the guard lets it save that choice; a business still
-- can't tick the box from the browser.
create or replace function public.standing_fill(p_series_id uuid default null)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_series public.standing_series;
  v_stylist public.stylists;
  v_service public.services;
  v_client public.clients;
  v_local timestamp;
  v_today date;
  v_last date;
  v_step integer;
  v_date date;
  v_k integer;
  v_deposit integer;
  v_end time;
  v_held integer := 0;
  v_text_consent timestamptz;
begin
  for v_series in
    select * from public.standing_series ss
    where ss.status = 'active'
      and (
        (p_series_id is not null and ss.id = p_series_id)
        or (p_series_id is null and (ss.filled_at is null or ss.filled_at < now() - interval '6 hours'))
      )
    order by ss.filled_at nulls first
    limit case when p_series_id is null then 50 else 1 end
  loop
    update public.standing_series set filled_at = now() where id = v_series.id;

    select * into v_stylist from public.stylists where id = v_series.stylist_id;
    select * into v_service from public.services where id = v_series.service_id;
    select * into v_client from public.clients where id = v_series.client_id;
    if v_client.status <> 'regular'
       or not public.stylist_has_feature(v_series.stylist_id, 'regulars') then
      continue;
    end if;

    -- Same lock as create_booking, so a client can't book the time meanwhile.
    perform pg_advisory_xact_lock(hashtext(v_stylist.id::text));

    v_local := now() at time zone v_stylist.timezone;
    v_today := v_local::date;
    v_last := least(coalesce(v_series.end_date, v_today + 91), v_today + 91);
    v_step := v_series.interval_weeks * 7;
    v_end := v_series.start_time + make_interval(mins => v_service.duration_minutes);
    -- A visit can't run past midnight.
    if v_end <= v_series.start_time then
      continue;
    end if;

    -- Did the client ask for texts on this series' earlier booking?
    v_text_consent := public.standing_text_consent(v_series.id, coalesce(v_client.phone, ''));

    -- The first visit from today on.
    v_k := greatest(0, ceil((v_today - v_series.first_date)::numeric / v_step)::integer);
    v_date := v_series.first_date + v_k * v_step;

    while v_date <= v_last loop
      if v_date + v_series.start_time > v_local + interval '1 hour'
         and not exists (
           select 1 from public.bookings b
           where b.standing_series_id = v_series.id and b.standing_date = v_date
         )
         and not exists (
           select 1 from public.standing_clashes c
           where c.series_id = v_series.id and c.standing_date = v_date and c.dismissed
         )
      then
        v_deposit := case
          when v_series.deposit_mode = 'each' then public.service_deposit_cents(v_stylist, v_service)
          else 0
        end;
        -- A "Block bookings" event covers this time (step 29): don't book it.
        -- Noted like a clash, and tried again next time (so it's booked once
        -- the event is gone).
        if public.calendar_blocks(v_stylist.id, v_date + v_series.start_time, v_date + v_end) then
          insert into public.standing_clashes (series_id, standing_date, reason)
          values (v_series.id, v_date, 'event')
          on conflict (series_id, standing_date) do update set reason = 'event';
          v_date := v_date + v_step;
          continue;
        end if;
        begin
          insert into public.bookings (
            stylist_id, service_id, client_id, service_name, price_cents,
            booking_date, start_time, end_time, client_name, client_email, client_phone,
            status, deposit_cents, deposit_status, cancellation_policy,
            standing_series_id, standing_date, text_consent_at
          )
          values (
            v_stylist.id, v_service.id, v_client.id, v_service.name, v_service.price_cents,
            v_date, v_series.start_time, v_end, v_client.name,
            lower(coalesce(v_client.email, '')), coalesce(v_client.phone, ''),
            'confirmed', v_deposit, case when v_deposit > 0 then 'unpaid' else 'none' end,
            coalesce(v_stylist.cancellation_policy, ''),
            v_series.id, v_date, v_text_consent
          );
          delete from public.standing_clashes
          where series_id = v_series.id and standing_date = v_date;
          v_held := v_held + 1;
        exception
          when exclusion_violation then
            insert into public.standing_clashes (series_id, standing_date, reason)
            values (v_series.id, v_date, 'booked')
            on conflict (series_id, standing_date) do update set reason = 'booked';
        end;
      end if;
      v_date := v_date + v_step;
    end loop;
  end loop;
  return v_held;
end;
$$;

revoke execute on function public.standing_fill(uuid) from public, anon, authenticated;

-- Upcoming standing visits already held before this file: the same rule.
-- (Only fills in an empty choice; never changes one.)
update public.bookings b
set text_consent_at = public.standing_text_consent(b.standing_series_id, b.client_phone)
where b.standing_series_id is not null
  and b.status = 'confirmed'
  and b.text_consent_at is null
  and b.booking_date >= current_date - 1
  and public.standing_text_consent(b.standing_series_id, b.client_phone) is not null;

-- ============ 4. AT MOST 5 TEXTS A DAY TO ONE NUMBER ============
-- One row per client text Clientele tried to send (any business), kept for
-- a day. phone: "+15551234567". Only the app's server uses this table:
-- nobody can read or change it from the browser (no policies on purpose).
create table if not exists public.text_send_log (
  id bigint generated always as identity primary key,
  phone text not null,
  sent_at timestamptz not null default now()
);

create index if not exists text_send_log_phone_sent_idx on public.text_send_log (phone, sent_at);
create index if not exists text_send_log_sent_idx on public.text_send_log (sent_at);

alter table public.text_send_log enable row level security;
revoke all on public.text_send_log from anon, authenticated;
revoke all on sequence public.text_send_log_id_seq from anon, authenticated;

-- Called just before each client text. If this number has had fewer than
-- p_max texts in the last 24 hours, notes this one and says yes; otherwise
-- says no (and the text isn't sent). Two texts to the same number at the
-- same moment wait for each other here, so the limit can't be slipped past.
create or replace function public.text_number_cap_ok(p_phone text, p_max integer default 5)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_key text := public.phone_key(p_phone);
  v_phone text;
  v_count integer;
begin
  if v_key is null then
    return false;
  end if;
  v_phone := '+' || v_key;
  perform pg_advisory_xact_lock(hashtext('text_send_log:' || v_phone));
  -- Tidy up rows more than a day old as we go (any number).
  delete from public.text_send_log where sent_at < now() - interval '24 hours';
  select count(*) into v_count from public.text_send_log
  where phone = v_phone and sent_at >= now() - interval '24 hours';
  if v_count >= greatest(coalesce(p_max, 5), 0) then
    return false;
  end if;
  insert into public.text_send_log (phone) values (v_phone);
  return true;
end;
$$;

revoke execute on function public.text_number_cap_ok(text, integer) from public, anon, authenticated;
grant execute on function public.text_number_cap_ok(text, integer) to service_role;
grant all on public.text_send_log to service_role;
