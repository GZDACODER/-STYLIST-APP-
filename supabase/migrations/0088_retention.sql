-- Retention tools (roadmap phase 2).
-- Paste this whole file into Supabase -> SQL Editor -> New query, then press Run.
-- Run 0087_rewards.sql first. Running this again later is safe (once or
-- twice makes no difference).
--
-- What this adds:
--  * Message templates: a business's own wording for the nine ready-made
--    client emails (thank you, you're due, we miss you and so on). Only
--    the ones they change are saved; the rest use the app's wording.
--  * A log of each message sent from a client card, so the card can say
--    "Sent 'You're due' on Dec 3", and a check before each send: the same
--    message to the same client within 24 hours needs a second tap, two
--    sends to one client within a minute are refused (a double tap), and
--    there's a daily cap (10 per client, 300 per business).
--  * A "usual gap" a business can set by hand on a client card (otherwise
--    the app works it out from their visits).
--  * The optional Monday client list email (off until the business turns
--    it on): sent once a week, Monday morning in their own time zone.
--  * Review requests (off until the business turns them on): one email per
--    client, ever, the day after their 2nd or 3rd visit (the business
--    picks), linking to the existing "rate your visit" page. Only visits
--    after the switch goes on count. Clients who already wrote a review,
--    or rated a visit 3 stars or less in the last 6 months, aren't asked.
--  * merge_clients (step 23) is redefined, unchanged except that the kept
--    card also keeps the other card's message log and review request.
--
-- Who can see what:
--  * A business sees and changes only its own templates, and sees only its
--    own message log and review requests. Nothing here is on public pages.
--  * Sends are logged through the functions below, which check the client
--    is theirs. The every-minute job (server only) sends the Monday list
--    and review requests, each claimed and marked in one step so it can
--    never go twice.

-- ============ SWITCHES AND THE HAND-SET GAP ============
alter table public.stylists add column if not exists retention_weekly_on boolean not null default false;
alter table public.stylists add column if not exists retention_note_seen_at timestamptz;
alter table public.stylists add column if not exists review_ask_on boolean not null default false;
alter table public.stylists add column if not exists review_ask_after smallint not null default 3;
alter table public.stylists add column if not exists review_ask_since timestamptz;
alter table public.stylists drop constraint if exists stylists_review_ask_after_check;
alter table public.stylists add constraint stylists_review_ask_after_check check (review_ask_after in (2, 3));
grant update (retention_weekly_on, retention_note_seen_at, review_ask_on, review_ask_after) on public.stylists to authenticated;

-- When review requests are switched on, remember when: only visits from
-- then on lead to a request. Set here, never from the browser.
create or replace function public.review_ask_stamp()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.review_ask_on and not coalesce(old.review_ask_on, false) then
    new.review_ask_since := now();
  elsif not new.review_ask_on then
    new.review_ask_since := null;
  else
    new.review_ask_since := old.review_ask_since;
  end if;
  return new;
end;
$$;
drop trigger if exists stylists_review_ask_stamp on public.stylists;
create trigger stylists_review_ask_stamp
  before update of review_ask_on, review_ask_since on public.stylists
  for each row execute function public.review_ask_stamp();

-- A usual gap set by hand (days, 1 to 104 weeks). Empty: worked out.
alter table public.clients add column if not exists usual_gap_days integer;
alter table public.clients drop constraint if exists clients_usual_gap_days_check;
alter table public.clients add constraint clients_usual_gap_days_check
  check (usual_gap_days is null or usual_gap_days between 1 and 728);
grant update (usual_gap_days) on public.clients to authenticated;

-- (0087 made this; again here so this file also works on its own.)
create unique index if not exists clients_id_stylist_idx on public.clients (id, stylist_id);

-- ============ TEMPLATES ============
create table if not exists public.message_templates (
  stylist_id uuid not null references public.stylists (id) on delete cascade,
  template_key text not null check (template_key in
    ('thank_you', 'rebook', 'due', 'reminder', 'aftercare', 'miss_you', 'birthday', 'review', 'cancelled')),
  subject text not null default '' check (char_length(subject) <= 120),
  body text not null default '' check (char_length(body) <= 2000),
  updated_at timestamptz not null default now(),
  primary key (stylist_id, template_key)
);
alter table public.message_templates enable row level security;
revoke all on public.message_templates from anon, authenticated;
grant select, insert, update, delete on public.message_templates to authenticated;
grant all on public.message_templates to service_role;
drop policy if exists "Pros see their templates" on public.message_templates;
create policy "Pros see their templates" on public.message_templates for select to authenticated
  using ((select auth.uid()) = stylist_id);
drop policy if exists "Pros add their templates" on public.message_templates;
create policy "Pros add their templates" on public.message_templates for insert to authenticated
  with check ((select auth.uid()) = stylist_id);
drop policy if exists "Pros change their templates" on public.message_templates;
create policy "Pros change their templates" on public.message_templates for update to authenticated
  using ((select auth.uid()) = stylist_id) with check ((select auth.uid()) = stylist_id);
drop policy if exists "Pros reset their templates" on public.message_templates;
create policy "Pros reset their templates" on public.message_templates for delete to authenticated
  using ((select auth.uid()) = stylist_id);

-- ============ THE MESSAGE LOG ============
-- One row per message: from the card (sent_by 'pro') or the every-minute
-- job (sent_by 'auto', review requests). 'sending' while the email is on
-- its way; a send that fails is removed.
create table if not exists public.message_log (
  id uuid primary key default gen_random_uuid(),
  stylist_id uuid not null references public.stylists (id) on delete cascade,
  client_id uuid not null,
  template_key text not null check (template_key in
    ('thank_you', 'rebook', 'due', 'reminder', 'aftercare', 'miss_you', 'birthday', 'review', 'cancelled')),
  channel text not null default 'email' check (channel in ('email', 'text')),
  sent_by text not null default 'pro' check (sent_by in ('pro', 'auto')),
  status text not null default 'sending' check (status in ('sending', 'sent')),
  subject text not null default '' check (char_length(subject) <= 200),
  sent_at timestamptz not null default now()
);
alter table public.message_log drop constraint if exists message_log_client_fkey;
alter table public.message_log add constraint message_log_client_fkey
  foreign key (client_id, stylist_id) references public.clients (id, stylist_id) on delete cascade;
create index if not exists message_log_client_idx on public.message_log (client_id, sent_at desc);
create index if not exists message_log_stylist_idx on public.message_log (stylist_id, sent_at desc);

alter table public.message_log enable row level security;
revoke all on public.message_log from anon, authenticated;
grant select on public.message_log to authenticated;
grant all on public.message_log to service_role;
drop policy if exists "Pros see their message log" on public.message_log;
create policy "Pros see their message log" on public.message_log for select to authenticated
  using ((select auth.uid()) = stylist_id);

-- Before a send from a client card. Checks the client is the business's
-- own, then the limits, then logs the message as 'sending'. Returns
--   { ok: true, id }  or  { ok: false, reason, sent_at }
-- reasons: 'sent_recently' (this message went to them in the last 24 hours;
-- send again with p_confirmed), 'too_soon' (a message to them in the last
-- minute), 'too_many' (10 to them, or 300 in all, in 24 hours).
create or replace function public.message_send_start(p_client_id uuid, p_template text, p_confirmed boolean default false,
  p_channel text default 'email', p_subject text default '')
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_last timestamptz;
  v_id uuid;
begin
  if v_uid is null then raise exception 'not_logged_in'; end if;
  if p_template not in ('thank_you', 'rebook', 'due', 'reminder', 'aftercare', 'miss_you', 'birthday', 'review', 'cancelled') then
    raise exception 'invalid_template';
  end if;
  if coalesce(p_channel, 'email') not in ('email', 'text') then raise exception 'invalid_channel'; end if;
  -- One send at a time for this client (two quick taps wait in line here).
  perform 1 from public.clients where id = p_client_id and stylist_id = v_uid for update;
  if not found then raise exception 'client_not_found'; end if;

  select max(sent_at) into v_last from public.message_log
  where client_id = p_client_id and stylist_id = v_uid and sent_at > now() - interval '1 minute';
  if v_last is not null then
    return jsonb_build_object('ok', false, 'reason', 'too_soon', 'sent_at', v_last);
  end if;

  if (select count(*) from public.message_log
      where client_id = p_client_id and stylist_id = v_uid and sent_at > now() - interval '24 hours') >= 10
     or (select count(*) from public.message_log
      where stylist_id = v_uid and sent_by = 'pro' and sent_at > now() - interval '24 hours') >= 300 then
    return jsonb_build_object('ok', false, 'reason', 'too_many');
  end if;

  select max(sent_at) into v_last from public.message_log
  where client_id = p_client_id and stylist_id = v_uid and template_key = p_template
    and sent_at > now() - interval '24 hours';
  if v_last is not null and not coalesce(p_confirmed, false) then
    return jsonb_build_object('ok', false, 'reason', 'sent_recently', 'sent_at', v_last);
  end if;

  insert into public.message_log (stylist_id, client_id, template_key, channel, sent_by, status, subject)
  values (v_uid, p_client_id, p_template, coalesce(p_channel, 'email'), 'pro', 'sending', left(coalesce(p_subject, ''), 200))
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

-- After the send: marks it sent, or removes it if it didn't go. Server
-- only (the app calls it after the email): if a pro could call it from the
-- browser, they could take a send off the log to get round the limits.
-- An earlier draft let pros call a two-argument version; it's removed.
drop function if exists public.message_send_done(uuid, boolean);
create or replace function public.message_send_done(p_id uuid, p_stylist_id uuid, p_ok boolean)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if coalesce(p_ok, false) then
    update public.message_log set status = 'sent', sent_at = now()
    where id = p_id and stylist_id = p_stylist_id and status = 'sending';
  else
    delete from public.message_log
    where id = p_id and stylist_id = p_stylist_id and status = 'sending'
      and sent_at > now() - interval '10 minutes';
  end if;
end;
$$;

-- ============ THE MONDAY CLIENT LIST (server only) ============
-- One row per business per Monday: taken, tried, sent (or skipped because
-- there was nothing to say).
create table if not exists public.retention_weekly_runs (
  stylist_id uuid not null references public.stylists (id) on delete cascade,
  week date not null,
  claimed_at timestamptz,
  tries integer not null default 0,
  sent_at timestamptz,
  skipped boolean not null default false,
  primary key (stylist_id, week)
);
alter table public.retention_weekly_runs enable row level security;
revoke all on public.retention_weekly_runs from anon, authenticated;
grant all on public.retention_weekly_runs to service_role;

-- Businesses with the Monday list on, where it's Monday 8 AM or later in
-- their own time zone and this Monday's hasn't gone: taken and marked in
-- the same step, so two runs at once can't both send it. One taken more
-- than 15 minutes ago and never marked (the job stopped part way) is taken
-- again, up to 3 more times.
create or replace function public.retention_weekly_claim(p_limit integer default 20)
returns table (stylist_id uuid, week date, business_name text, first_name text, timezone text, slug text,
  rewards_on boolean, business_type text, modules jsonb, now_local text)
language plpgsql
volatile
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  return query
  with due as (
    select s.id, (now() at time zone s.timezone)::date as today
    from public.stylists s
    where s.retention_weekly_on
      and extract(isodow from (now() at time zone s.timezone)) = 1
      and (now() at time zone s.timezone)::time >= time '08:00'
      and not exists (
        select 1 from public.retention_weekly_runs r
        where r.stylist_id = s.id and r.week = (now() at time zone s.timezone)::date
          and (r.sent_at is not null or r.tries >= 3 or r.claimed_at > now() - interval '15 minutes')
      )
    order by s.id
    limit greatest(least(coalesce(p_limit, 20), 100), 1)
  ),
  claimed as (
    insert into public.retention_weekly_runs as r (stylist_id, week, claimed_at)
    select d.id, d.today, now() from due d
    on conflict (stylist_id, week) do update
      set claimed_at = now(), tries = r.tries + 1
      where r.sent_at is null and r.tries < 3
        and (r.claimed_at is null or r.claimed_at < now() - interval '15 minutes')
    returning r.stylist_id as sid, r.week as wk
  )
  select s.id, k.wk, s.business_name, s.first_name, s.timezone, s.slug, s.rewards_on, s.business_type,
    to_jsonb(s.modules), to_char(now() at time zone s.timezone, 'YYYY-MM-DD"T"HH24:MI')
  from claimed k
  join public.stylists s on s.id = k.sid;
end;
$$;

-- It went (p_sent true), or there was nothing to say this week (false).
create or replace function public.retention_weekly_done(p_stylist_id uuid, p_week date, p_sent boolean)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.retention_weekly_runs
  set sent_at = coalesce(sent_at, now()), skipped = not coalesce(p_sent, false)
  where stylist_id = p_stylist_id and week = p_week;
$$;

-- It didn't go: tried again on the next run (3 more times at most).
create or replace function public.retention_weekly_release(p_stylist_id uuid, p_week date)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.retention_weekly_runs set claimed_at = null
  where stylist_id = p_stylist_id and week = p_week and sent_at is null;
$$;

-- ============ REVIEW REQUESTS ============
-- One row per client, ever.
create table if not exists public.review_requests (
  client_id uuid primary key,
  stylist_id uuid not null references public.stylists (id) on delete cascade,
  booking_id uuid references public.bookings (id) on delete set null,
  claimed_at timestamptz not null default now(),
  tries integer not null default 0,
  sent_at timestamptz
);
alter table public.review_requests drop constraint if exists review_requests_client_fkey;
alter table public.review_requests add constraint review_requests_client_fkey
  foreign key (client_id, stylist_id) references public.clients (id, stylist_id) on delete cascade;
create index if not exists review_requests_stylist_idx on public.review_requests (stylist_id);

alter table public.review_requests enable row level security;
revoke all on public.review_requests from anon, authenticated;
grant select on public.review_requests to authenticated;
grant all on public.review_requests to service_role;
drop policy if exists "Pros see their review requests" on public.review_requests;
create policy "Pros see their review requests" on public.review_requests for select to authenticated
  using ((select auth.uid()) = stylist_id);

-- Requests ready to go, taken in the same step (the client's one row is
-- made here, so nobody is ever asked twice). Ready: the business has
-- review requests on; the visit went ahead, ended 20 hours to 14 days ago
-- and after the switch went on; the client now has at least the chosen
-- number of visits (2 or 3), an email, isn't blocked, hasn't written a
-- review and hasn't rated a visit 3 stars or less in the last 6 months.
-- One taken more than 15 minutes ago and never sent is taken again (3
-- tries at most). Returns the business's own review wording if they wrote
-- one (empty: the app's).
create or replace function public.review_requests_claim(p_limit integer default 25)
returns table (client_id uuid, stylist_id uuid, booking_id uuid, client_email text, client_name text,
  business_name text, slug text, pro_code text, cancel_token text, service_name text, booking_date date,
  business_type text, modules jsonb, subject text, body text)
language plpgsql
volatile
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_limit integer := greatest(least(coalesce(p_limit, 25), 100), 1);
begin
  return query
  with fresh as (
    select distinct on (c.id) c.id as cid, s.id as sid, b.id as bid
    from public.stylists s
    join public.clients c on c.stylist_id = s.id
    join public.bookings b on b.client_id = c.id and b.stylist_id = s.id
    where s.review_ask_on
      and s.review_ask_since is not null
      and c.status <> 'blocked'
      and coalesce(c.email, '') like '%@%'
      and b.status = 'confirmed'
      and coalesce(b.outcome, '') not in ('no_show', 'replaced')
      and b.cancel_token is not null
      and b.booking_date + b.end_time <= (now() at time zone s.timezone) - interval '20 hours'
      and b.booking_date + b.end_time > (now() at time zone s.timezone) - interval '14 days'
      and (b.booking_date + b.end_time) at time zone s.timezone >= s.review_ask_since
      and public.completed_visits(c) >= s.review_ask_after
      and not exists (select 1 from public.review_requests r where r.client_id = c.id)
      -- Once per client, ever: not if the pro already sent their review
      -- request by hand from the client card.
      and not exists (
        select 1 from public.message_log m
        where m.client_id = c.id and m.template_key = 'review' and m.status = 'sent'
      )
      and not exists (
        select 1 from public.visit_feedback f
        where f.client_id = c.id
          and (f.comment is not null or (f.rating <= 3 and f.created_at > now() - interval '180 days'))
      )
    order by c.id, b.booking_date desc, b.end_time desc
    limit v_limit
  ),
  added as (
    insert into public.review_requests as r (client_id, stylist_id, booking_id, claimed_at)
    select f.cid, f.sid, f.bid, now() from fresh f
    on conflict (client_id) do nothing
    returning r.client_id as cid, r.stylist_id as sid, r.booking_id as bid
  ),
  again as (
    update public.review_requests r
    set claimed_at = now(), tries = r.tries + 1
    where r.client_id in (
      select x.client_id from public.review_requests x
      join public.stylists s on s.id = x.stylist_id
      where x.sent_at is null and x.tries < 3 and x.claimed_at < now() - interval '15 minutes' and s.review_ask_on
      order by x.claimed_at
      limit v_limit
      for update of x skip locked
    )
    returning r.client_id as cid, r.stylist_id as sid, r.booking_id as bid
  ),
  -- (Rows just added can't be read back from the table in this same step,
  -- so what each part returned is used.)
  picked as (select cid, sid, bid from added union select cid, sid, bid from again)
  select p.cid, s.id, b.id, lower(c.email), c.name, s.business_name, s.slug, s.pro_code, b.cancel_token,
    b.service_name, b.booking_date, s.business_type, to_jsonb(s.modules),
    coalesce(t.subject, ''), coalesce(t.body, '')
  from picked p
  join public.clients c on c.id = p.cid
  join public.stylists s on s.id = p.sid
  join public.bookings b on b.id = p.bid
  left join public.message_templates t on t.stylist_id = s.id and t.template_key = 'review'
  where coalesce(c.email, '') like '%@%' and b.cancel_token is not null;
end;
$$;

-- The request went: marked, and logged on the client's card.
create or replace function public.review_request_sent(p_client_id uuid, p_subject text default '')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.review_requests;
begin
  update public.review_requests set sent_at = coalesce(sent_at, now())
  where client_id = p_client_id and sent_at is null
  returning * into r;
  if r.client_id is not null then
    insert into public.message_log (stylist_id, client_id, template_key, channel, sent_by, status, subject)
    values (r.stylist_id, r.client_id, 'review', 'email', 'auto', 'sent', left(coalesce(p_subject, ''), 200));
  end if;
end;
$$;

-- It didn't go: tried again on the next run.
create or replace function public.review_request_release(p_client_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.review_requests set claimed_at = now() - interval '1 hour'
  where client_id = p_client_id and sent_at is null;
$$;

-- ============ MERGING TWO CARDS ============
-- merge_clients again (from 0087), the same except that the kept card also
-- gets the other card's message log and review request (so "once per
-- client, ever" still holds after a merge).
create or replace function public.merge_clients(
  p_keep uuid,
  p_remove uuid,
  p_name text,
  p_phone text,
  p_email text
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_keep public.clients;
  v_remove public.clients;
  v_name text := btrim(coalesce(p_name, ''));
  v_phone text := nullif(btrim(coalesce(p_phone, '')), '');
  v_email text := nullif(lower(btrim(coalesce(p_email, ''))), '');
  v_keep_notes text;
  v_remove_notes text;
  v_notes text;
  v_status text;
  v_keep_member public.rewards_members;
  v_remove_member public.rewards_members;
begin
  if v_uid is null then
    raise exception 'not_logged_in';
  end if;
  if p_keep is null or p_remove is null or p_keep = p_remove then
    raise exception 'same_client';
  end if;

  -- Lock both cards (always in the same order), so two taps can't race.
  perform 1 from public.clients
  where id in (p_keep, p_remove) and stylist_id = v_uid
  order by id
  for update;

  select * into v_keep from public.clients where id = p_keep and stylist_id = v_uid;
  if not found then
    raise exception 'client_not_found';
  end if;
  select * into v_remove from public.clients where id = p_remove and stylist_id = v_uid;
  if not found then
    raise exception 'client_not_found';
  end if;

  if char_length(v_name) not between 1 and 100 then
    raise exception 'invalid_name';
  end if;
  if v_phone is not null and char_length(v_phone) > 30 then
    raise exception 'invalid_phone';
  end if;
  if v_email is not null and (char_length(v_email) > 254 or v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$') then
    raise exception 'invalid_email';
  end if;

  -- Two standing appointments on the same day and time can't both live on
  -- one card. The business ends one first.
  if exists (
    select 1
    from public.standing_series a
    join public.standing_series b
      on b.weekday = a.weekday and b.start_time = a.start_time
    where a.client_id = p_keep and a.status = 'active'
      and b.client_id = p_remove and b.status = 'active'
  ) then
    raise exception 'standing_clash';
  end if;

  -- Both cards' notes, without repeating them if they're the same.
  v_keep_notes := nullif(btrim(coalesce(v_keep.notes, '')), '');
  v_remove_notes := nullif(btrim(coalesce(v_remove.notes, '')), '');
  if v_remove_notes is not null and v_remove_notes is not distinct from v_keep_notes then
    v_remove_notes := null;
  end if;
  v_notes := nullif(concat_ws(E'\n\n', v_keep_notes, v_remove_notes), '');
  if char_length(v_notes) > 1000 then
    raise exception 'notes_too_long';
  end if;

  v_status := case
    when 'blocked' in (v_keep.status, v_remove.status) then 'blocked'
    when 'regular' in (v_keep.status, v_remove.status) then 'regular'
    else 'new'
  end;

  -- A merge never sends a rewards invite.
  perform set_config('clientele.rewards_quiet', 'on', true);

  -- Rewards: the membership (the older one if both cards have one) and the
  -- invite move to the card being kept, before the other card is deleted.
  select * into v_keep_member from public.rewards_members where client_id = p_keep;
  select * into v_remove_member from public.rewards_members where client_id = p_remove;
  if v_remove_member.client_id is not null then
    if v_keep_member.client_id is null or v_remove_member.joined_at < v_keep_member.joined_at then
      delete from public.rewards_members where client_id = p_keep;
      update public.rewards_members set client_id = p_keep where client_id = p_remove;
    end if;
  end if;
  if not exists (select 1 from public.rewards_invites where client_id = p_keep) then
    update public.rewards_invites set client_id = p_keep where client_id = p_remove;
  end if;

  -- Messages sent to either card stay on the kept one, and a review
  -- request made for either counts for the kept one.
  update public.message_log set client_id = p_keep where client_id = p_remove and stylist_id = v_uid;
  if not exists (select 1 from public.review_requests where client_id = p_keep) then
    update public.review_requests set client_id = p_keep where client_id = p_remove;
  end if;

  -- Move everything onto the card being kept.
  update public.bookings set client_id = p_keep
  where client_id = p_remove and stylist_id = v_uid;

  update public.standing_series set client_id = p_keep
  where client_id = p_remove and stylist_id = v_uid;

  delete from public.clients where id = p_remove and stylist_id = v_uid;

  update public.clients
  set name = v_name,
      phone = v_phone,
      email = v_email,
      notes = v_notes,
      status = v_status,
      -- Taken off Regular by hand on either card: don't make them a Regular
      -- again automatically.
      auto_regular = v_keep.auto_regular and v_remove.auto_regular,
      invited_at = least(v_keep.invited_at, v_remove.invited_at),
      invite_id = coalesce(v_keep.invite_id, v_remove.invite_id),
      created_at = least(v_keep.created_at, v_remove.created_at),
      -- A gap set by hand on either card (the kept card's first).
      usual_gap_days = coalesce(v_keep.usual_gap_days, v_remove.usual_gap_days)
  where id = p_keep and stylist_id = v_uid;
end;
$$;

-- ============ WHO CAN CALL WHAT ============
revoke execute on function public.review_ask_stamp() from public, anon, authenticated;

revoke execute on function public.message_send_start(uuid, text, boolean, text, text) from public, anon;
revoke execute on function public.message_send_done(uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.message_send_start(uuid, text, boolean, text, text) to authenticated;
grant execute on function public.message_send_done(uuid, uuid, boolean) to service_role;

revoke execute on function public.merge_clients(uuid, uuid, text, text, text) from public, anon;
grant execute on function public.merge_clients(uuid, uuid, text, text, text) to authenticated;

revoke execute on function public.retention_weekly_claim(integer) from public, anon, authenticated;
revoke execute on function public.retention_weekly_done(uuid, date, boolean) from public, anon, authenticated;
revoke execute on function public.retention_weekly_release(uuid, date) from public, anon, authenticated;
grant execute on function public.retention_weekly_claim(integer) to service_role;
grant execute on function public.retention_weekly_done(uuid, date, boolean) to service_role;
grant execute on function public.retention_weekly_release(uuid, date) to service_role;

revoke execute on function public.review_requests_claim(integer) from public, anon, authenticated;
revoke execute on function public.review_request_sent(uuid, text) from public, anon, authenticated;
revoke execute on function public.review_request_release(uuid) from public, anon, authenticated;
grant execute on function public.review_requests_claim(integer) to service_role;
grant execute on function public.review_request_sent(uuid, text) to service_role;
grant execute on function public.review_request_release(uuid) to service_role;
