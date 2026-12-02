-- Text messages to clients (booking confirmations, 24-hour reminders,
-- schedule changes and waitlist offers), sent through Twilio.
-- Paste this whole file into Supabase -> SQL Editor -> New query, then press Run.
-- Running it again later is safe (once or twice makes no difference).
--
-- Texts only ever go to a client who ticked "Text me about this booking" (or
-- the waitlist's "Text me when a time opens up") on the booking page. The
-- box is never ticked for them. This file adds the places that remember that
-- choice, and when it was made:
--  * bookings.text_consent_at: when the client asked for texts about this
--    booking. Empty means email only.
--  * waitlist_entries.text_consent_at: the same for a waitlist spot. Spots
--    made before this file was run stay email only, even if they had the old
--    "text me too" box ticked, because that box didn't carry today's wording.
--  * booking_requests.text_consent_at: the same for a "request first"
--    service's request (they get a text with the booking link when the
--    business approves it).
--  * text_consents: one row per mobile number, as a record for the phone
--    carriers: when it last agreed, on which form, with what words, whether
--    it has been sent a text before (the first one says "Reply STOP to opt
--    out"), and when it opted out.
--
-- And so a text is never sent twice:
--  * bookings.text_confirmed_at: when the "you're booked" text went.
--  * bookings.text_reminded_at: when the last reminder text went.
--  * bookings.text_reminded_for: the appointment time the 24-hour reminder
--    text was about. If the visit moves, the new time gets its own reminder.
--
-- Until this file is run, the app sends no client texts at all (email still
-- works exactly as before). Texts also stay off until Twilio's settings are
-- added in Vercel (see TEXTS_SETUP.md).

-- ============ WHO ASKED FOR TEXTS ============
alter table public.bookings add column if not exists text_consent_at timestamptz;
alter table public.bookings add column if not exists text_confirmed_at timestamptz;
alter table public.bookings add column if not exists text_reminded_for timestamptz;
alter table public.bookings add column if not exists text_reminded_at timestamptz;
alter table public.waitlist_entries add column if not exists text_consent_at timestamptz;
alter table public.booking_requests add column if not exists text_consent_at timestamptz;

-- One row per mobile number, written only by the app's server (never from
-- the browser). phone: "+15551234567".
create table if not exists public.text_consents (
  phone text primary key check (phone ~ '^\+1[0-9]{10}$'),
  -- The last time this number ticked a "Text me" box, where, and the words
  -- next to the box at the time.
  consented_at timestamptz,
  consent_source text,
  consent_text text,
  -- Twilio said this number replied STOP (error 21610). Texts stop until
  -- the client ticks a "Text me" box again later (and texts START to Twilio).
  opted_out_at timestamptz,
  -- When this number was first and last sent a text by Clientele.
  first_texted_at timestamptz,
  last_texted_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.text_consents enable row level security;

-- Nobody can read or change these from the browser. There are no policies
-- on purpose: only the app's server (with the secret key) uses this table.
revoke all on public.text_consents from anon, authenticated;

-- ============ ONLY THE CLIENT CAN SAY YES ============
-- A business can edit its own bookings, waitlist and requests from the
-- browser. It must never be able to tick "Text me" for a client (or reset
-- the "already sent" marks), or it could make Clientele's shared number
-- text anyone, again and again. So, for anything written from the browser
-- (the anon and authenticated roles):
--  * a new row never arrives with consent or "sent" marks;
--  * an edit can clear consent, never set or move it, and can't touch the
--    "sent" marks.
-- Only the app's server (after the client ticks the box) and the
-- database's own functions can save consent. A consent time in the future
-- is pulled back to now, so it can never outrank a later STOP. And when the
-- client's phone number changes, the old consent goes with it.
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
    else
      if new.text_consent_at is not null then
        new.text_consent_at := old.text_consent_at;
      end if;
      new.text_confirmed_at := old.text_confirmed_at;
      new.text_reminded_for := old.text_reminded_for;
      new.text_reminded_at := old.text_reminded_at;
    end if;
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

drop trigger if exists bookings_text_consent_guard on public.bookings;
create trigger bookings_text_consent_guard
  before insert or update on public.bookings
  for each row execute function public.bookings_text_consent_guard();

-- The same rule for waitlist spots and requests. tg_argv[0]: the column
-- that holds the client's phone number on that table.
create or replace function public.text_consent_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      new.text_consent_at := null;
    elsif new.text_consent_at is not null then
      new.text_consent_at := old.text_consent_at;
    end if;
  end if;
  if new.text_consent_at > now() then
    new.text_consent_at := now();
  end if;
  if tg_op = 'UPDATE'
    and public.phone_key(to_jsonb(new) ->> tg_argv[0]) is distinct from public.phone_key(to_jsonb(old) ->> tg_argv[0])
    and new.text_consent_at is not distinct from old.text_consent_at then
    new.text_consent_at := null;
  end if;
  return new;
end;
$$;

drop trigger if exists waitlist_entries_text_consent_guard on public.waitlist_entries;
create trigger waitlist_entries_text_consent_guard
  before insert or update on public.waitlist_entries
  for each row execute function public.text_consent_guard('phone');

drop trigger if exists booking_requests_text_consent_guard on public.booking_requests;
create trigger booking_requests_text_consent_guard
  before insert or update on public.booking_requests
  for each row execute function public.text_consent_guard('client_phone');

revoke execute on function public.bookings_text_consent_guard() from public, anon, authenticated;
revoke execute on function public.text_consent_guard() from public, anon, authenticated;

-- ============ WHICH TEXTS ARE DUE ============
-- Same timing as the booking emails (booking_due_emails in 0030):
--  * 'confirmation': soon after a booking is confirmed (straight away with
--    no deposit, or once the deposit is paid). Standing visits: a week ahead.
--    Only while that's recent (booked or confirmation-emailed in the last
--    day), and never after the client moved it: when texts are first switched on, older bookings don't all
--    get a late "You're booked" text. Their reminders still go.
--  * 'reminder': 24 hours before, if it was booked or moved before then.
-- Only for bookings whose client asked for texts, and not for a number that
-- opted out after asking. The every-minute check sends them.
--
-- Is a reminder text due? 24 hours or less before the visit, if it was
-- booked or moved before then, and either no reminder has gone yet, or the
-- client really moved the visit (rescheduled after the last reminder) and
-- that reminder was more than 12 hours ago. A business nudging the time of
-- a visit doesn't set off another reminder.
create or replace function public.text_reminder_due(
  p_starts_at timestamptz,
  p_set_at timestamptz,
  p_rescheduled_at timestamptz,
  p_reminded_for timestamptz,
  p_reminded_at timestamptz
)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p_starts_at <= now() + interval '24 hours'
    and p_set_at < p_starts_at - interval '24 hours'
    and (
      p_reminded_at is null
      or (p_reminded_for is distinct from p_starts_at
        and p_rescheduled_at > p_reminded_at
        and p_reminded_at < now() - interval '12 hours')
    )
$$;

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
      greatest(b.created_at, coalesce(b.rescheduled_at, b.created_at)) as set_at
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
  )
  select d.id,
    case
      when public.text_reminder_due(d.starts_at, d.set_at, d.rescheduled_at, d.text_reminded_for, d.text_reminded_at)
        then 'reminder'
      else 'confirmation'
    end,
    d.stylist_id, d.slug, d.business_name, d.timezone, d.client_name, d.client_phone,
    d.service_name, d.booking_date, d.start_time, d.cancel_token, d.starts_at, d.text_consent_at
  from due d
  where d.starts_at > now()
    and (
      public.text_reminder_due(d.starts_at, d.set_at, d.rescheduled_at, d.text_reminded_for, d.text_reminded_at)
      -- The confirmation: never for a visit the client has moved (they got
      -- the "moved" text), and only while the booking is recent.
      or (d.text_confirmed_at is null
        and d.rescheduled_at is null
        and (d.standing_series_id is null or d.starts_at <= now() + interval '7 days')
        and greatest(d.created_at, coalesce(d.confirmation_sent_at, d.created_at)) > now() - interval '1 day')
    )
  order by d.starts_at
  limit 100
$$;

-- Marks a text as sent BEFORE it goes, so two every-minute checks running
-- at once can't both send it. Returns true only to the one that should send.
-- A confirmation for a visit within 24 hours also counts as its reminder
-- (the same rule as the emails).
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
          or greatest(b.created_at, coalesce(b.rescheduled_at, b.created_at))
             >= (b.booking_date + b.start_time) at time zone s.timezone - interval '24 hours'
          then (b.booking_date + b.start_time) at time zone s.timezone
        else b.text_reminded_for
      end,
      text_reminded_at = case
        when p_kind = 'reminder'
          or greatest(b.created_at, coalesce(b.rescheduled_at, b.created_at))
             >= (b.booking_date + b.start_time) at time zone s.timezone - interval '24 hours'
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
          greatest(b.created_at, coalesce(b.rescheduled_at, b.created_at)),
          b.rescheduled_at, b.text_reminded_for, b.text_reminded_at)
      else b.text_confirmed_at is null
    end
  returning b.id into v_id;
  return v_id is not null;
end;
$$;

-- Twilio says this number replied STOP: note it, and stop asking to text it
-- (every booking, waitlist spot and request with that number goes back to
-- email only). If they tick a box again later, their next text is treated as
-- a first text again, so it repeats how to opt out.
create or replace function public.text_opt_out(p_phone text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_key text := public.phone_key(p_phone);
begin
  if v_key is null then
    return;
  end if;
  insert into public.text_consents (phone, opted_out_at, updated_at)
  values ('+' || v_key, now(), now())
  on conflict (phone) do update
    set opted_out_at = now(), first_texted_at = null, updated_at = now();
  update public.bookings set text_consent_at = null
  where text_consent_at is not null and public.phone_key(client_phone) = v_key;
  update public.waitlist_entries set text_consent_at = null
  where text_consent_at is not null and public.phone_key(phone) = v_key;
  update public.booking_requests set text_consent_at = null
  where text_consent_at is not null and public.phone_key(client_phone) = v_key;
exception
  when check_violation then
    -- Not a US or Canadian number: nothing was ever texted to it.
    return;
end;
$$;

-- A "moved" text went: that also counts as the booking's confirmation, so
-- a late "You're booked" never follows it.
create or replace function public.booking_moved_texted(p_booking_id uuid)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  update public.bookings set text_confirmed_at = coalesce(text_confirmed_at, now())
  where id = p_booking_id
$$;

-- Only the app's server can use these.
revoke execute on function public.booking_due_texts() from public, anon, authenticated;
revoke execute on function public.booking_claim_text(uuid, text) from public, anon, authenticated;
revoke execute on function public.text_opt_out(text) from public, anon, authenticated;
grant execute on function public.booking_due_texts() to service_role;
revoke execute on function public.booking_moved_texted(uuid) from public, anon, authenticated;
grant execute on function public.booking_moved_texted(uuid) to service_role;
revoke execute on function public.text_reminder_due(timestamptz, timestamptz, timestamptz, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.text_reminder_due(timestamptz, timestamptz, timestamptz, timestamptz, timestamptz) to service_role;
grant execute on function public.booking_claim_text(uuid, text) to service_role;
grant execute on function public.text_opt_out(text) to service_role;
grant all on public.text_consents to service_role;
