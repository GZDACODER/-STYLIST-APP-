-- Money and taxes for pros (roadmap phase 3).
-- Paste this whole file into Supabase -> SQL Editor -> New query, then press Run.
-- Run 0088_retention.sql first. Running this again later is safe (once or
-- twice makes no difference).
--
-- What this adds:
--  * Expenses (Money -> Expenses): date, paid to, category, amount, how it
--    was paid, notes and an optional receipt (a photo or PDF in a private
--    storage folder, "receipts", one folder per business).
--  * Mileage (Money -> Mileage): date, from, to, reason and miles. Each trip
--    keeps the rate per mile it was saved with, so changing the rate next
--    January doesn't change last year's trips.
--  * Quarterly estimated tax payments the pro logs (amount, date paid,
--    confirmation number), for the four due dates.
--  * Three settings on the business: the mileage rate (default $0.70 a
--    mile), the "set aside for taxes" percentage (default 25, 0 to 60) and
--    the quarterly reminder email switch (OFF until the pro turns it on).
--  * Clientele's own subscription charges, recorded when Stripe says an
--    invoice was paid (the Stripe webhook, server only), so they can show
--    as an expense automatically. Deposit and payment link fees aren't
--    stored: the app works them out from the payments already recorded.
--  * set_visit_tip(): a visit's tip from Wrap up, saved in one step (the
--    old tip out, the new one in), so a visit never ends up with two.
--  * Help mode's support log names the new tables (log_help_change() from
--    0078, redefined unchanged apart from those names).
--  * The reminder email: 7 days before each due date (Apr 15, Jun 15,
--    Sep 15, Jan 15), 9 AM or later in the pro's own time zone. Each one is
--    claimed and marked in one step, so it can only go once per business
--    per due date.
--
-- Who can see what:
--  * A business sees and changes only its own expenses, trips, tax
--    payments and receipts, and sees (never changes) its own Clientele
--    charges. Nothing here is on a public page. Signed-out visitors get
--    nothing.
--  * The shared demo accounts can't upload receipts.

-- ============ SETTINGS ON THE BUSINESS ============
alter table public.stylists add column if not exists mileage_rate numeric(5, 3) not null default 0.700;
alter table public.stylists add column if not exists tax_set_aside_percent smallint not null default 25;
alter table public.stylists add column if not exists tax_reminders_on boolean not null default false;
alter table public.stylists drop constraint if exists stylists_mileage_rate_check;
alter table public.stylists add constraint stylists_mileage_rate_check check (mileage_rate >= 0 and mileage_rate <= 5);
alter table public.stylists drop constraint if exists stylists_tax_set_aside_percent_check;
alter table public.stylists add constraint stylists_tax_set_aside_percent_check check (tax_set_aside_percent between 0 and 60);
grant update (mileage_rate, tax_set_aside_percent, tax_reminders_on) on public.stylists to authenticated;

-- ============ RECEIPTS (private storage) ============
-- <business id>/<random id>.jpg|png|webp|pdf, up to 10 MB. Shown to the
-- pro through short-lived links only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipts', 'receipts', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "receipts: own folder read" on storage.objects;
create policy "receipts: own folder read" on storage.objects
  for select to authenticated
  using (bucket_id = 'receipts' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- The shared demo accounts (lib/demo.js) can't upload: anyone can open the
-- demo, and nothing would ever clean their files up.
drop policy if exists "receipts: own folder upload" on storage.objects;
create policy "receipts: own folder upload" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and lower(coalesce((select auth.jwt()) ->> 'email', '')) not in (
      'demo@clientelesuite.com', 'demo-barber@clientelesuite.com', 'demo-tattoo@clientelesuite.com', 'demo-tutor@clientelesuite.com'
    )
  );

drop policy if exists "receipts: own folder delete" on storage.objects;
create policy "receipts: own folder delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'receipts' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ============ EXPENSES ============
create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  stylist_id uuid not null references public.stylists (id) on delete cascade,
  spent_on date not null,
  paid_to text not null check (char_length(paid_to) between 1 and 100),
  category text not null check (category in ('supplies', 'rent', 'tools', 'software', 'card_fees', 'licenses', 'marketing', 'phone', 'insurance', 'other')),
  amount_cents integer not null check (amount_cents > 0 and amount_cents <= 10000000),
  method text not null check (method in ('card', 'cash', 'bank', 'zelle', 'cashapp', 'venmo', 'paypal', 'check', 'other')),
  note text check (note is null or char_length(note) <= 300),
  -- Only a file in the business's own receipts folder.
  receipt_path text check (
    receipt_path is null
    or receipt_path ~ ('^' || stylist_id::text || '/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$')
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (spent_on between date '2000-01-01' and date '2100-12-31')
);
create index if not exists expenses_stylist_day_idx on public.expenses (stylist_id, spent_on desc);
alter table public.expenses enable row level security;
revoke all on public.expenses from anon;
grant select, insert, update, delete on public.expenses to authenticated;
drop policy if exists "expenses: own read" on public.expenses;
create policy "expenses: own read" on public.expenses for select to authenticated using ((select auth.uid()) = stylist_id);
drop policy if exists "expenses: own add" on public.expenses;
create policy "expenses: own add" on public.expenses for insert to authenticated with check ((select auth.uid()) = stylist_id);
drop policy if exists "expenses: own change" on public.expenses;
create policy "expenses: own change" on public.expenses for update to authenticated
  using ((select auth.uid()) = stylist_id) with check ((select auth.uid()) = stylist_id);
drop policy if exists "expenses: own remove" on public.expenses;
create policy "expenses: own remove" on public.expenses for delete to authenticated using ((select auth.uid()) = stylist_id);

-- ============ MILEAGE ============
create table if not exists public.mileage_trips (
  id uuid primary key default gen_random_uuid(),
  stylist_id uuid not null references public.stylists (id) on delete cascade,
  trip_on date not null,
  from_place text not null check (char_length(from_place) between 1 and 120),
  to_place text not null check (char_length(to_place) between 1 and 120),
  reason text not null check (char_length(reason) between 1 and 200),
  miles numeric(7, 1) not null check (miles > 0 and miles <= 2000),
  rate_per_mile numeric(5, 3) not null check (rate_per_mile >= 0 and rate_per_mile <= 5),
  created_at timestamptz not null default now(),
  check (trip_on between date '2000-01-01' and date '2100-12-31')
);
create index if not exists mileage_trips_stylist_day_idx on public.mileage_trips (stylist_id, trip_on desc);
alter table public.mileage_trips enable row level security;
revoke all on public.mileage_trips from anon;
grant select, insert, update, delete on public.mileage_trips to authenticated;
drop policy if exists "mileage: own read" on public.mileage_trips;
create policy "mileage: own read" on public.mileage_trips for select to authenticated using ((select auth.uid()) = stylist_id);
drop policy if exists "mileage: own add" on public.mileage_trips;
create policy "mileage: own add" on public.mileage_trips for insert to authenticated with check ((select auth.uid()) = stylist_id);
drop policy if exists "mileage: own change" on public.mileage_trips;
create policy "mileage: own change" on public.mileage_trips for update to authenticated
  using ((select auth.uid()) = stylist_id) with check ((select auth.uid()) = stylist_id);
drop policy if exists "mileage: own remove" on public.mileage_trips;
create policy "mileage: own remove" on public.mileage_trips for delete to authenticated using ((select auth.uid()) = stylist_id);

-- ============ QUARTERLY ESTIMATED TAX PAYMENTS ============
-- tax_year + quarter: Q1 Jan-Mar (due Apr 15), Q2 Apr-May (Jun 15),
-- Q3 Jun-Aug (Sep 15), Q4 Sep-Dec (Jan 15 of the next year). More than one
-- per quarter is fine (federal and state, say).
create table if not exists public.tax_payments (
  id uuid primary key default gen_random_uuid(),
  stylist_id uuid not null references public.stylists (id) on delete cascade,
  tax_year smallint not null check (tax_year between 2000 and 2100),
  quarter smallint not null check (quarter between 1 and 4),
  paid_to text not null default 'federal' check (paid_to in ('federal', 'state', 'other')),
  amount_cents integer not null check (amount_cents > 0 and amount_cents <= 100000000),
  paid_on date not null check (paid_on between date '2000-01-01' and date '2101-12-31'),
  confirmation text check (confirmation is null or char_length(confirmation) <= 60),
  created_at timestamptz not null default now()
);
create index if not exists tax_payments_stylist_year_idx on public.tax_payments (stylist_id, tax_year, quarter);
alter table public.tax_payments enable row level security;
revoke all on public.tax_payments from anon;
grant select, insert, delete on public.tax_payments to authenticated;
drop policy if exists "tax payments: own read" on public.tax_payments;
create policy "tax payments: own read" on public.tax_payments for select to authenticated using ((select auth.uid()) = stylist_id);
drop policy if exists "tax payments: own add" on public.tax_payments;
create policy "tax payments: own add" on public.tax_payments for insert to authenticated with check ((select auth.uid()) = stylist_id);
drop policy if exists "tax payments: own remove" on public.tax_payments;
create policy "tax payments: own remove" on public.tax_payments for delete to authenticated using ((select auth.uid()) = stylist_id);

-- ============ CLIENTELE'S OWN CHARGES (server only writes) ============
-- One row per paid Clientele invoice (the pro's subscription), written by
-- the Stripe webhook (invoice.paid). Keyed by Stripe's invoice id, so the
-- same invoice told twice is saved once.
create table if not exists public.clientele_charges (
  id uuid primary key default gen_random_uuid(),
  stylist_id uuid not null references public.stylists (id) on delete cascade,
  stripe_invoice_id text not null unique check (char_length(stripe_invoice_id) between 3 and 255),
  amount_cents integer not null check (amount_cents > 0 and amount_cents <= 10000000),
  description text not null default 'Clientele plan' check (char_length(description) between 1 and 200),
  paid_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists clientele_charges_stylist_idx on public.clientele_charges (stylist_id, paid_at desc);
alter table public.clientele_charges enable row level security;
revoke all on public.clientele_charges from anon, authenticated;
grant select on public.clientele_charges to authenticated;
grant all on public.clientele_charges to service_role;
drop policy if exists "clientele charges: own read" on public.clientele_charges;
create policy "clientele charges: own read" on public.clientele_charges for select to authenticated using ((select auth.uid()) = stylist_id);

-- ============ THE QUARTERLY REMINDER EMAIL (server only) ============
-- One row per business per due date: taken, tried, sent (or skipped
-- because that quarter already has an IRS payment logged).
create table if not exists public.tax_reminder_runs (
  stylist_id uuid not null references public.stylists (id) on delete cascade,
  due_date date not null,
  claimed_at timestamptz,
  tries integer not null default 0 check (tries between 0 and 10),
  sent_at timestamptz,
  skipped boolean not null default false,
  primary key (stylist_id, due_date)
);
alter table public.tax_reminder_runs enable row level security;
revoke all on public.tax_reminder_runs from anon, authenticated;
grant all on public.tax_reminder_runs to service_role;

-- Businesses with reminders on, where a due date is 1 to 7 days away in
-- their own time zone, it's 9 AM or later there, and this due date's email
-- hasn't gone: taken and marked in the same step, so two runs at once
-- can't both send it. One taken more than 15 minutes ago and never marked
-- (the job stopped part way) is taken again, up to 3 tries in all.
create or replace function public.tax_reminder_claim(p_limit integer default 20)
returns table (stylist_id uuid, due_date date, business_name text, first_name text, timezone text,
  set_aside_percent smallint, today_local date)
language plpgsql
volatile
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  return query
  with local as (
    select s.id, (now() at time zone s.timezone)::date as today, (now() at time zone s.timezone)::time as t
    from public.stylists s
    where s.tax_reminders_on
  ),
  due as (
    select l.id, d.due, l.today
    from local l
    cross join lateral (
      select x.due
      from (values
        (make_date(extract(year from l.today)::int, 1, 15)),
        (make_date(extract(year from l.today)::int, 4, 15)),
        (make_date(extract(year from l.today)::int, 6, 15)),
        (make_date(extract(year from l.today)::int, 9, 15)),
        (make_date(extract(year from l.today)::int + 1, 1, 15))
      ) as x(due)
      where l.today between x.due - 7 and x.due - 1
      order by x.due
      limit 1
    ) d
    where l.t >= time '09:00'
      and not exists (
        select 1 from public.tax_reminder_runs r
        where r.stylist_id = l.id and r.due_date = d.due
          and (r.sent_at is not null or r.tries >= 3 or r.claimed_at > now() - interval '15 minutes')
      )
    order by l.id
    limit greatest(least(coalesce(p_limit, 20), 100), 1)
  ),
  claimed as (
    insert into public.tax_reminder_runs as r (stylist_id, due_date, claimed_at, tries)
    select d.id, d.due, now(), 1 from due d
    on conflict (stylist_id, due_date) do update
      set claimed_at = now(), tries = r.tries + 1
      where r.sent_at is null and r.tries < 3
        and (r.claimed_at is null or r.claimed_at < now() - interval '15 minutes')
    returning r.stylist_id as sid, r.due_date as dd
  )
  select s.id, k.dd, s.business_name, s.first_name, s.timezone, s.tax_set_aside_percent,
    (now() at time zone s.timezone)::date
  from claimed k
  join public.stylists s on s.id = k.sid;
end;
$$;

-- It went (p_sent true), or it wasn't needed (false: that quarter is
-- already has an IRS payment logged, or there's no email address).
create or replace function public.tax_reminder_done(p_stylist_id uuid, p_due_date date, p_sent boolean)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.tax_reminder_runs
  set sent_at = coalesce(sent_at, now()), skipped = not coalesce(p_sent, false)
  where stylist_id = p_stylist_id and due_date = p_due_date;
$$;

-- It didn't go: tried again on a later run (3 tries in all).
create or replace function public.tax_reminder_release(p_stylist_id uuid, p_due_date date)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.tax_reminder_runs set claimed_at = null
  where stylist_id = p_stylist_id and due_date = p_due_date and sent_at is null;
$$;

revoke execute on function public.tax_reminder_claim(integer) from public, anon, authenticated;
revoke execute on function public.tax_reminder_done(uuid, date, boolean) from public, anon, authenticated;
revoke execute on function public.tax_reminder_release(uuid, date) from public, anon, authenticated;
grant execute on function public.tax_reminder_claim(integer) to service_role;
grant execute on function public.tax_reminder_done(uuid, date, boolean) to service_role;
grant execute on function public.tax_reminder_release(uuid, date) to service_role;

-- ============ A VISIT'S TIP (Wrap up) ============
-- Saves the one tip on a visit as a "Tip" payment linked to it, in one
-- step: the visit is locked, its old tip removed and the new one added, so
-- two saves at once can't leave two tips. 0 or null removes the tip.
-- Only the business that owns the visit can do it. Returns the tip saved.
create or replace function public.set_visit_tip(p_booking_id uuid, p_amount_cents integer, p_method text)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_amount integer := coalesce(p_amount_cents, 0);
  b record;
begin
  if v_uid is null then
    raise exception 'not_signed_in';
  end if;
  if v_amount < 0 or v_amount > 1000000 then
    raise exception 'bad_amount';
  end if;
  if v_amount > 0 and coalesce(p_method, '') not in ('cash', 'zelle', 'cashapp', 'venmo', 'card', 'check', 'other') then
    raise exception 'bad_method';
  end if;
  select bk.id, bk.booking_date, bk.client_id, bk.client_name, bk.status into b
  from public.bookings bk
  where bk.id = p_booking_id and bk.stylist_id = v_uid
  for update;
  if not found or b.status <> 'confirmed' then
    raise exception 'visit_not_found';
  end if;
  delete from public.payments where booking_id = b.id and kind = 'tip' and stylist_id = v_uid;
  if v_amount > 0 then
    insert into public.payments (stylist_id, booking_id, client_id, client_name, kind, method, amount_cents, paid_on, note)
    values (v_uid, b.id, b.client_id, left(b.client_name, 100), 'tip', p_method, v_amount, b.booking_date, 'Added in Wrap up');
  end if;
  return v_amount;
end;
$$;
revoke execute on function public.set_visit_tip(uuid, integer, text) from public, anon;
grant execute on function public.set_visit_tip(uuid, integer, text) to authenticated;

-- ============ HELP MODE LOG (step 73, 0078 SQL) ============
-- Changes Clientele support makes in help mode are written to the pro's
-- support log, as for payments. log_help_change() is the same as in
-- 0078_help_mode.sql, with names for the three new tables added (expense,
-- mileage trip, tax payment).
create or replace function public.log_help_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_header text;
  v_session uuid;
  v_row jsonb;
  v_stylist uuid;
  v_label text;
  v_what text;
begin
  begin
    v_header := nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-clientele-help';
  exception when others then
    v_header := null;
  end;
  if v_header is null or v_header !~ '^[0-9a-fA-F-]{36}$' then
    return null;
  end if;
  v_session := v_header::uuid;
  v_row := to_jsonb(coalesce(new, old));
  v_stylist := case when tg_table_name = 'stylists' then (v_row ->> 'id')::uuid else (v_row ->> 'stylist_id')::uuid end;
  if v_stylist is null or not exists (
    select 1 from public.help_sessions h
    where h.id = v_session and h.stylist_id = v_stylist and h.ended_at is null and h.expires_at > now()
  ) then
    return null;
  end if;

  v_label := case tg_table_name
    when 'services' then 'service' when 'openings' then 'opening' when 'working_hours' then 'working hours'
    when 'blocked_dates' then 'day off' when 'calendar_events' then 'calendar event' when 'bookings' then 'booking'
    when 'clients' then 'client' when 'stylists' then 'business settings' when 'intake_forms' then 'intake form'
    when 'gift_cards' then 'gift card' when 'client_packages' then 'package' when 'projects' then 'project'
    when 'payments' then 'payment' when 'standing_series' then 'standing appointment'
    when 'stylist_holiday_settings' then 'holiday settings' when 'portfolio_photos' then 'portfolio photo'
    when 'expenses' then 'expense' when 'mileage_trips' then 'mileage trip' when 'tax_payments' then 'tax payment'
    else tg_table_name end;
  v_what := coalesce(v_row ->> 'name', v_row ->> 'client_name', v_row ->> 'title', v_row ->> 'opening_date', v_row ->> 'booking_date', '');

  insert into public.support_log (stylist_id, actor, action, detail)
  values (
    v_stylist,
    'Clientele support (help mode)',
    left(initcap(case tg_op when 'INSERT' then 'added' when 'UPDATE' then 'changed' else 'removed' end) || ' ' || v_label
      || case when v_what <> '' then ': ' || v_what else '' end, 300),
    null
  );
  return null;
exception when others then
  return null; -- logging never blocks the change itself
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array['expenses', 'mileage_trips', 'tax_payments']
  loop
    execute format('drop trigger if exists help_log on public.%I', t);
    execute format('create trigger help_log after insert or update or delete on public.%I for each row execute function public.log_help_change()', t);
  end loop;
end;
$$;
