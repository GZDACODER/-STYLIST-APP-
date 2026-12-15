-- Pricing update (Dec 2026): counting each pro's texts, and the founders price.
-- Paste this whole file into Supabase -> SQL Editor -> New query, then press Run.
-- Run 0085_text_messages.sql and 0086_text_fixes.sql first (0087_rewards.sql
-- is separate: either order works). Running this
-- again later is safe (once or twice makes no difference).
--
-- What this adds:
--  1. text_usage: how many texts each business's clients were sent in each
--     calendar month (Central time). 1,000 a month are included with the
--     plan; after that it's $2 for each 100 (lib/plans.js). The app counts a
--     text here only after Twilio has accepted it. Nothing about the text
--     itself is kept: no phone number and no words, only the count.
--  2. stylist_plans.founder_until: for a pro on the founders price ($19 a
--     month for 12 months), the day it ends. Stripe sets it; it only shows
--     the right price in Settings.
--
-- Until this file is run, texts still send and plans still work exactly as
-- before; texts just aren't counted (so nothing extra is ever billed), and
-- Settings doesn't show the founders price or the month's text count.

-- ============ 1. TEXTS PER PRO, PER MONTH ============
create table if not exists public.text_usage (
  stylist_id uuid not null references public.stylists (id) on delete cascade,
  -- The first day of the month, Central time: 2026-12-01.
  month date not null,
  texts integer not null default 0 check (texts >= 0),
  -- Extra texts billing (lib/textBilling.js): when this month's extra packs
  -- were put on a Stripe invoice, how many packs of 100, and for how much.
  -- Empty = not billed (nothing was owed, or it hasn't been done yet).
  billed_at timestamptz,
  billed_packs integer,
  billed_cents integer,
  updated_at timestamptz not null default now(),
  primary key (stylist_id, month)
);

alter table public.text_usage enable row level security;

-- A pro can see their own counts (Settings -> Plan & billing). Only the
-- app's server can change them.
drop policy if exists "Stylists can view own text usage" on public.text_usage;
create policy "Stylists can view own text usage"
  on public.text_usage for select
  to authenticated
  using ((select auth.uid()) = stylist_id);

revoke all on public.text_usage from anon, authenticated;
grant select on public.text_usage to authenticated;
grant all on public.text_usage to service_role;

-- Adds one text to a business's count for this month and returns the new
-- count. Called by the app's server straight after a text is sent.
create or replace function public.text_usage_add(p_stylist_id uuid)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_month date := date_trunc('month', now() at time zone 'America/Chicago')::date;
  v_count integer;
begin
  if p_stylist_id is null then
    return null;
  end if;
  insert into public.text_usage (stylist_id, month, texts)
  values (p_stylist_id, v_month, 1)
  on conflict (stylist_id, month)
  do update set texts = public.text_usage.texts + 1, updated_at = now()
  returning texts into v_count;
  return v_count;
exception when foreign_key_violation then
  -- The business was deleted in the meantime: nothing to count.
  return null;
end;
$$;

revoke execute on function public.text_usage_add(uuid) from public, anon, authenticated;
grant execute on function public.text_usage_add(uuid) to service_role;

-- ============ 2. THE FOUNDERS PRICE ============
alter table public.stylist_plans add column if not exists founder_until timestamptz;
