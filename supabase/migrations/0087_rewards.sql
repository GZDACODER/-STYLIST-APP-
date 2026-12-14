-- Rewards program (roadmap phase 1).
-- Paste this whole file into Supabase -> SQL Editor -> New query, then press Run.
-- Run 0051_client_home.sql first (it has the client home and birthdays).
-- Running it again later is safe (once or twice makes no difference).
--
-- What this adds:
--  * A "Rewards program" switch for each business (Settings -> Regulars),
--    off until the business turns it on, and their own invite wording.
--  * When a client becomes a Regular while the switch is on (after the set
--    number of visits, or made a Regular by hand), they are put on a list
--    for one invite. The every-minute job emails it from the app's normal
--    address. Each client is invited once, ever. Clients who were already
--    Regulars when the switch went on are not invited, and a list of many
--    clients imported at once doesn't set off invites either.
--  * The client's home shows a "Join rewards" banner until they join or
--    say "Not now". Joining asks for their full name and birthday (month
--    and day only: the same birthday the client home already keeps), and
--    gives them a rewards ID: R-1001, R-1002 and so on, numbered in order
--    for each business. A number is never given out twice, even after
--    someone leaves.
--  * Clients can leave from their home. That removes them from the program;
--    their number is retired.
--
-- Who can see what:
--  * A business sees only its own members and invites, and can't add,
--    change or remove a member or their number from the browser.
--  * A client reaches only their own membership, through the functions
--    below, which check they're signed in as that business's client (the
--    same check as the rest of the client home).
--  * Birthdays never appear on public pages.
--
-- Members get the existing birthday treat email (nothing new is sent on
-- birthdays): joining saves their birthday where the client home keeps it.

-- ============ THE SWITCH AND THE WORDING ============
alter table public.stylists add column if not exists rewards_on boolean not null default false;
alter table public.stylists add column if not exists rewards_invite_text text not null default '';
alter table public.stylists drop constraint if exists stylists_rewards_invite_text_length;
alter table public.stylists add constraint stylists_rewards_invite_text_length
  check (char_length(rewards_invite_text) <= 400);
grant update (rewards_on, rewards_invite_text) on public.stylists to authenticated;

-- So a membership can say "this client of this business" and the database
-- checks the two belong together.
create unique index if not exists clients_id_stylist_idx on public.clients (id, stylist_id);

-- ============ NUMBERS (server only) ============
-- The last rewards number given out by each business. Only ever goes up,
-- so a number is never reused.
create table if not exists public.rewards_counters (
  stylist_id uuid primary key references public.stylists (id) on delete cascade,
  last_number integer not null check (last_number >= 1001)
);
alter table public.rewards_counters enable row level security;
revoke all on public.rewards_counters from anon, authenticated;
grant all on public.rewards_counters to service_role;

-- ============ MEMBERS ============
create table if not exists public.rewards_members (
  client_id uuid primary key,
  stylist_id uuid not null references public.stylists (id) on delete cascade,
  number integer not null check (number >= 1001),
  rewards_id text generated always as ('R-' || number::text) stored,
  full_name text not null check (char_length(full_name) between 1 and 100),
  joined_at timestamptz not null default now(),
  unique (stylist_id, number)
);
alter table public.rewards_members drop constraint if exists rewards_members_client_fkey;
alter table public.rewards_members add constraint rewards_members_client_fkey
  foreign key (client_id, stylist_id) references public.clients (id, stylist_id) on delete cascade;
create index if not exists rewards_members_stylist_idx on public.rewards_members (stylist_id);

alter table public.rewards_members enable row level security;
revoke all on public.rewards_members from anon, authenticated;
grant select on public.rewards_members to authenticated;
grant all on public.rewards_members to service_role;
drop policy if exists "Pros see their rewards members" on public.rewards_members;
create policy "Pros see their rewards members" on public.rewards_members for select to authenticated
  using ((select auth.uid()) = stylist_id);

-- ============ INVITES ============
-- One row per client, ever: when they were put on the list, when the
-- every-minute job took it to send, when it went (and how), and when the
-- client said "Not now" on their home.
create table if not exists public.rewards_invites (
  client_id uuid primary key,
  stylist_id uuid not null references public.stylists (id) on delete cascade,
  queued_at timestamptz not null default now(),
  claimed_at timestamptz,
  tries integer not null default 0,
  sent_at timestamptz,
  sent_by text check (sent_by in ('email', 'text')),
  dismissed_at timestamptz
);
alter table public.rewards_invites drop constraint if exists rewards_invites_client_fkey;
alter table public.rewards_invites add constraint rewards_invites_client_fkey
  foreign key (client_id, stylist_id) references public.clients (id, stylist_id) on delete cascade;
create index if not exists rewards_invites_stylist_idx on public.rewards_invites (stylist_id);
create index if not exists rewards_invites_waiting_idx on public.rewards_invites (queued_at)
  where sent_at is null and claimed_at is null;

alter table public.rewards_invites enable row level security;
revoke all on public.rewards_invites from anon, authenticated;
grant select on public.rewards_invites to authenticated;
grant all on public.rewards_invites to service_role;
drop policy if exists "Pros see their rewards invites" on public.rewards_invites;
create policy "Pros see their rewards invites" on public.rewards_invites for select to authenticated
  using ((select auth.uid()) = stylist_id);

-- ============ WHEN A CLIENT BECOMES A REGULAR ============
-- A client's status changes to Regular (automatically after enough visits,
-- or by hand on their card): if the business has rewards on, they go on the
-- invite list. Already invited once: nothing happens.
create or replace function public.rewards_queue_invite()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'regular' and old.status is distinct from 'regular' then
    insert into public.rewards_invites (client_id, stylist_id)
    select new.id, new.stylist_id
    from public.stylists s
    where s.id = new.stylist_id and s.rewards_on
    on conflict (client_id) do nothing;
  end if;
  return null;
end;
$$;

drop trigger if exists clients_rewards_invite on public.clients;
create trigger clients_rewards_invite
  after update of status on public.clients
  for each row execute function public.rewards_queue_invite();

-- A client added as a Regular straight away (Clients -> Add client). Only
-- when one client is added at a time: importing a whole list of Regulars
-- from another app is not a reason to email them all.
create or replace function public.rewards_queue_invite_added()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from added_rows) = 1 then
    insert into public.rewards_invites (client_id, stylist_id)
    select a.id, a.stylist_id
    from added_rows a
    join public.stylists s on s.id = a.stylist_id
    where a.status = 'regular' and s.rewards_on
    on conflict (client_id) do nothing;
  end if;
  return null;
end;
$$;

drop trigger if exists clients_rewards_invite_added on public.clients;
create trigger clients_rewards_invite_added
  after insert on public.clients
  referencing new table as added_rows
  for each statement execute function public.rewards_queue_invite_added();

-- ============ SENDING THE INVITE (every-minute job, server only) ============
-- Takes up to p_limit invites that are ready to send and marks them as
-- taken in the same step, so two runs at once can't both send one. Ready:
-- not sent or taken yet, put on the list in the last 30 days, the business
-- still has rewards on, the client is still a Regular, has an email, hasn't
-- joined, hasn't said "Not now", and fewer than 3 tries have failed.
create or replace function public.rewards_invites_claim(p_limit integer default 25)
returns table (client_id uuid, stylist_id uuid, client_email text, client_name text, client_phone text,
  business_name text, slug text, pro_code text, invite_text text, regular_perks text, birthday_perk text)
language plpgsql
volatile
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  return query
  with picked as (
    select i.client_id as id
    from public.rewards_invites i
    join public.clients c on c.id = i.client_id
    join public.stylists s on s.id = i.stylist_id
    where i.sent_at is null
      and i.claimed_at is null
      and i.dismissed_at is null
      and i.tries < 3
      and i.queued_at > now() - interval '30 days'
      and s.rewards_on
      and c.status = 'regular'
      and coalesce(c.email, '') like '%@%'
      and not exists (select 1 from public.rewards_members m where m.client_id = i.client_id)
    order by i.queued_at
    limit greatest(least(coalesce(p_limit, 25), 100), 1)
    for update of i skip locked
  ),
  claimed as (
    update public.rewards_invites i
    set claimed_at = now()
    from picked
    where i.client_id = picked.id
    returning i.client_id as cid
  )
  select c.id, s.id, lower(c.email), c.name, c.phone, s.business_name, s.slug, s.pro_code,
    s.rewards_invite_text, s.regular_perks, s.birthday_perk
  from claimed k
  join public.clients c on c.id = k.cid
  join public.stylists s on s.id = c.stylist_id;
end;
$$;

-- The invite went (p_channel 'email', or 'text' once texts are on).
create or replace function public.rewards_invite_sent(p_client_id uuid, p_channel text default 'email')
returns void
language sql
security definer
set search_path = ''
as $$
  update public.rewards_invites
  set sent_at = coalesce(sent_at, now()),
      sent_by = coalesce(sent_by, case when p_channel = 'text' then 'text' else 'email' end)
  where client_id = p_client_id;
$$;

-- The invite didn't go: put it back for the next run (3 tries at most).
create or replace function public.rewards_invite_release(p_client_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.rewards_invites
  set claimed_at = null, tries = tries + 1
  where client_id = p_client_id and sent_at is null;
$$;

-- ============ THE CLIENT'S SIDE (signed in on the client home) ============
-- The signed-in client's rewards with the business whose ID code this is.
-- Null if they aren't signed in as that business's client.
create or replace function public.client_rewards(p_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  s public.stylists;
  c public.clients;
  m public.rewards_members;
  i public.rewards_invites;
  v_client uuid;
begin
  select * into s from public.stylists where pro_code = public.clean_pro_code(p_code);
  if s.id is null then return null; end if;
  v_client := public.my_client_for(s.id);
  if v_client is null then return null; end if;
  select * into c from public.clients where id = v_client;
  select * into m from public.rewards_members where client_id = v_client and stylist_id = s.id;
  select * into i from public.rewards_invites where client_id = v_client and stylist_id = s.id;
  return jsonb_build_object(
    'rewards_on', s.rewards_on,
    'member', case when m.client_id is null then null
      else jsonb_build_object('rewards_id', m.rewards_id, 'full_name', m.full_name, 'joined_at', m.joined_at) end,
    'can_join', s.rewards_on and m.client_id is null and i.client_id is not null
      and i.dismissed_at is null and c.status = 'regular',
    'invite_text', s.rewards_invite_text,
    'name', coalesce(m.full_name, c.name),
    'birthday', c.birthday
  );
end;
$$;

-- Joins the signed-in client: their full name and birthday ("MM-DD", no
-- year), saved as their birthday on the client home too. Only for a client
-- who was invited, is a Regular, and whose business has rewards on.
-- Joining twice gives back the same ID (joined = false the second time).
create or replace function public.client_rewards_join(p_code text, p_full_name text, p_birthday text)
returns table (rewards_id text, joined boolean, stylist_id uuid, client_email text, client_name text,
  business_name text, slug text, pro_code text, birthday text, birthday_perk text)
language plpgsql
volatile
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  s public.stylists;
  c public.clients;
  m public.rewards_members;
  v_client uuid;
  v_name text := left(regexp_replace(trim(coalesce(p_full_name, '')), '\s+', ' ', 'g'), 100);
  v_birthday text := trim(coalesce(p_birthday, ''));
  v_number integer;
begin
  select * into s from public.stylists where pro_code = public.clean_pro_code(p_code);
  if s.id is null then raise exception 'not_signed_in'; end if;
  v_client := public.my_client_for(s.id);
  if v_client is null then raise exception 'not_signed_in'; end if;
  -- One join at a time for this client.
  select * into c from public.clients where id = v_client for update;

  select * into m from public.rewards_members where client_id = v_client;
  if m.client_id is null then
    if not s.rewards_on then raise exception 'rewards_off'; end if;
    if c.status <> 'regular'
       or not exists (select 1 from public.rewards_invites x where x.client_id = v_client and x.stylist_id = s.id) then
      raise exception 'not_invited';
    end if;
    if char_length(v_name) < 1 then raise exception 'invalid_name'; end if;
    if v_birthday !~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$' then raise exception 'invalid_birthday'; end if;
    begin
      -- A real day of the year (Feb 29 allowed).
      perform make_date(2000, substr(v_birthday, 1, 2)::integer, substr(v_birthday, 4, 2)::integer);
    exception when others then
      raise exception 'invalid_birthday';
    end;

    update public.clients set birthday = v_birthday where id = v_client;

    insert into public.rewards_counters as k (stylist_id, last_number) values (s.id, 1001)
    on conflict (stylist_id) do update set last_number = k.last_number + 1
    returning k.last_number into v_number;

    insert into public.rewards_members (client_id, stylist_id, number, full_name)
    values (v_client, s.id, v_number, v_name)
    returning * into m;

    return query select m.rewards_id, true, s.id, lower(c.email), m.full_name, s.business_name, s.slug,
      s.pro_code, v_birthday, s.birthday_perk;
    return;
  end if;

  return query select m.rewards_id, false, s.id, lower(c.email), m.full_name, s.business_name, s.slug,
    s.pro_code, c.birthday, s.birthday_perk;
end;
$$;

-- "Not now" on the banner: it stays hidden.
create or replace function public.client_rewards_dismiss(p_code text)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_stylist uuid;
  v_client uuid;
begin
  select id into v_stylist from public.stylists where pro_code = public.clean_pro_code(p_code);
  v_client := public.my_client_for(v_stylist);
  if v_client is null then raise exception 'not_signed_in'; end if;
  update public.rewards_invites set dismissed_at = coalesce(dismissed_at, now())
  where client_id = v_client and stylist_id = v_stylist;
  return true;
end;
$$;

-- Leaving: removes their membership (the number is retired, never given
-- out again) and hides the banner. Their birthday stays on the client home,
-- where they can remove it.
create or replace function public.client_rewards_leave(p_code text)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_stylist uuid;
  v_client uuid;
begin
  select id into v_stylist from public.stylists where pro_code = public.clean_pro_code(p_code);
  v_client := public.my_client_for(v_stylist);
  if v_client is null then raise exception 'not_signed_in'; end if;
  delete from public.rewards_members where client_id = v_client and stylist_id = v_stylist;
  update public.rewards_invites set dismissed_at = coalesce(dismissed_at, now())
  where client_id = v_client and stylist_id = v_stylist;
  return true;
end;
$$;

-- ============ WHO CAN CALL WHAT ============
revoke execute on function public.rewards_queue_invite() from public, anon, authenticated;
revoke execute on function public.rewards_queue_invite_added() from public, anon, authenticated;

revoke execute on function public.rewards_invites_claim(integer) from public, anon, authenticated;
revoke execute on function public.rewards_invite_sent(uuid, text) from public, anon, authenticated;
revoke execute on function public.rewards_invite_release(uuid) from public, anon, authenticated;
grant execute on function public.rewards_invites_claim(integer) to service_role;
grant execute on function public.rewards_invite_sent(uuid, text) to service_role;
grant execute on function public.rewards_invite_release(uuid) to service_role;

revoke execute on function public.client_rewards(text) from public, anon;
revoke execute on function public.client_rewards_join(text, text, text) from public, anon;
revoke execute on function public.client_rewards_dismiss(text) from public, anon;
revoke execute on function public.client_rewards_leave(text) from public, anon;
grant execute on function public.client_rewards(text) to authenticated;
grant execute on function public.client_rewards_join(text, text, text) to authenticated;
grant execute on function public.client_rewards_dismiss(text) to authenticated;
grant execute on function public.client_rewards_leave(text) to authenticated;
