-- =============================================================================
-- City Life — Stage 1 Foundation Schema (Supabase Postgres)
-- Play money only (UC). Every money / profile / cash-bag mutation runs in a
-- security definer function with advisory locks. Never trust the client.
-- =============================================================================

-- Optional one-time cleanup of legacy Udyogpur startup tables (uncomment after JSON backup!):
-- drop table if exists public.office_layouts, public.floor_plans, public.plot_designs,
--   public.service_slots, public.orders, public.agreements, public.bookings,
--   public.startups, public.type_floor_area, public.room_kinds, public.building_types cascade;

create table if not exists public.life_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (length(display_name) between 3 and 16),
  skin text not null default '#d29c70' check (skin ~ '^#[0-9a-fA-F]{6}$'),
  hair text not null default '#1c1917' check (hair ~ '^#[0-9a-fA-F]{6}$'),
  shirt text not null default '#0f766e' check (shirt ~ '^#[0-9a-fA-F]{6}$'),
  build text not null default 'regular' check (build in ('slim', 'regular', 'broad')),
  is_guest boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index if not exists life_profiles_name_lower_idx
  on public.life_profiles (lower(display_name));

create table if not exists public.life_wallets (
  user_id uuid primary key references auth.users (id) on delete cascade,
  cash int not null default 200 check (cash >= 0 and cash <= 5000),
  bank int not null default 300 check (bank >= 0),
  updated_at timestamptz not null default now()
);

create table if not exists public.life_ledger (
  id bigserial primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  bucket text not null check (bucket in ('cash', 'bank')),
  amount int not null,
  balance_after int not null check (balance_after >= 0),
  kind text not null check (kind in ('start', 'deposit', 'withdraw', 'transfer_in', 'transfer_out', 'drop_cash', 'pickup_cash')),
  ref text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists life_ledger_user_idx on public.life_ledger (user_id, id desc);

create table if not exists public.life_cash_bags (
  id uuid primary key default gen_random_uuid(),
  x numeric not null,
  y numeric not null default 0,
  z numeric not null,
  amount int not null check (amount > 0),
  dropped_by uuid not null references auth.users (id) on delete cascade,
  expires_at timestamptz not null default (now() + interval '10 minutes'),
  created_at timestamptz not null default now()
);

-- RLS
alter table public.life_profiles enable row level security;
alter table public.life_wallets enable row level security;
alter table public.life_ledger enable row level security;
alter table public.life_cash_bags enable row level security;

drop policy if exists "read life profiles" on public.life_profiles;
create policy "read life profiles" on public.life_profiles for select to anon, authenticated using (true);

drop policy if exists "read own life wallet" on public.life_wallets;
create policy "read own life wallet" on public.life_wallets for select to authenticated using (auth.uid() = user_id);

drop policy if exists "read own life ledger" on public.life_ledger;
create policy "read own life ledger" on public.life_ledger for select to authenticated using (auth.uid() = user_id);

drop policy if exists "read active cash bags" on public.life_cash_bags;
create policy "read active cash bags" on public.life_cash_bags for select to anon, authenticated using (expires_at > now());

grant usage on schema public to anon, authenticated;
grant select on public.life_profiles, public.life_cash_bags to anon, authenticated;
grant select on public.life_wallets, public.life_ledger to authenticated;

-- ------------------------------------------------------- security definer RPCs

create or replace function public.life_create_profile(
  p_display_name text,
  p_skin text default '#d29c70',
  p_hair text default '#1c1917',
  p_shirt text default '#0f766e',
  p_build text default 'regular',
  p_is_guest boolean default false
) returns void language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  clean text := regexp_replace(trim(coalesce(p_display_name, '')), '\s+', ' ', 'g');
begin
  if uid is null then raise exception 'offline'; end if;
  if length(clean) < 3 or length(clean) > 16 or clean !~ '^[A-Za-z0-9 _-]+$' then
    raise exception 'bad_input';
  end if;
  if p_build not in ('slim', 'regular', 'broad') then raise exception 'bad_input'; end if;
  perform pg_advisory_xact_lock(hashtext('life_profile:' || uid::text));
  if exists (select 1 from life_profiles where user_id = uid) then
    raise exception 'has_profile';
  end if;
  begin
    insert into life_profiles (user_id, display_name, skin, hair, shirt, build, is_guest)
    values (uid, clean, lower(p_skin), lower(p_hair), lower(p_shirt), p_build, coalesce(p_is_guest, false));
  exception when unique_violation then
    raise exception 'name_taken';
  end;
  insert into life_wallets (user_id, cash, bank) values (uid, 200, 100000)
  on conflict (user_id) do nothing;
  insert into life_ledger (user_id, bucket, amount, balance_after, kind, ref)
  values (uid, 'cash', 200, 200, 'start', 'welcome'),
         (uid, 'bank', 300, 300, 'start', 'welcome');
end $$;

create or replace function public.life_set_appearance(
  p_skin text,
  p_hair text,
  p_shirt text,
  p_build text
) returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'no_profile'; end if;
  if p_build not in ('slim', 'regular', 'broad') then raise exception 'bad_input'; end if;
  update life_profiles
    set skin = lower(p_skin), hair = lower(p_hair), shirt = lower(p_shirt), build = p_build
    where user_id = uid;
  if not found then raise exception 'no_profile'; end if;
end $$;

create or replace function public.life_deposit(p_amount int)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); w life_wallets;
begin
  if uid is null then raise exception 'no_profile'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'bad_input'; end if;
  perform pg_advisory_xact_lock(hashtext('life_wallet:' || uid::text));
  select * into w from life_wallets where user_id = uid for update;
  if w.user_id is null then raise exception 'no_profile'; end if;
  if w.cash < p_amount then raise exception 'funds'; end if;
  update life_wallets set cash = w.cash - p_amount, bank = w.bank + p_amount, updated_at = now() where user_id = uid;
  insert into life_ledger (user_id, bucket, amount, balance_after, kind, ref)
  values (uid, 'cash', -p_amount, w.cash - p_amount, 'deposit', 'atm'),
         (uid, 'bank', p_amount, w.bank + p_amount, 'deposit', 'atm');
end $$;

create or replace function public.life_withdraw(p_amount int)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); w life_wallets;
begin
  if uid is null then raise exception 'no_profile'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'bad_input'; end if;
  perform pg_advisory_xact_lock(hashtext('life_wallet:' || uid::text));
  select * into w from life_wallets where user_id = uid for update;
  if w.user_id is null then raise exception 'no_profile'; end if;
  if w.bank < p_amount then raise exception 'funds'; end if;
  if w.cash + p_amount > 5000 then raise exception 'cap'; end if;
  update life_wallets set cash = w.cash + p_amount, bank = w.bank - p_amount, updated_at = now() where user_id = uid;
  insert into life_ledger (user_id, bucket, amount, balance_after, kind, ref)
  values (uid, 'bank', -p_amount, w.bank - p_amount, 'withdraw', 'atm'),
         (uid, 'cash', p_amount, w.cash + p_amount, 'withdraw', 'atm');
end $$;

create or replace function public.life_transfer(p_to_name text, p_amount int)
returns void language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  target_id uuid;
  sender_name text;
  w_from life_wallets;
  w_to life_wallets;
  lock1 text;
  lock2 text;
begin
  if uid is null then raise exception 'no_profile'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'bad_input'; end if;
  if p_amount > 10000 then raise exception 'max_transfer'; end if;
  select display_name into sender_name from life_profiles where user_id = uid;
  if sender_name is null then raise exception 'no_profile'; end if;
  select user_id into target_id from life_profiles where lower(display_name) = lower(trim(coalesce(p_to_name, '')));
  if target_id is null or target_id = uid then raise exception 'not_found'; end if;

  -- Deadlock-safe ordered advisory locks
  if uid::text < target_id::text then lock1 := uid::text; lock2 := target_id::text;
  else lock1 := target_id::text; lock2 := uid::text; end if;
  perform pg_advisory_xact_lock(hashtext('life_wallet:' || lock1));
  perform pg_advisory_xact_lock(hashtext('life_wallet:' || lock2));

  select * into w_from from life_wallets where user_id = uid for update;
  select * into w_to from life_wallets where user_id = target_id for update;
  if w_from.bank < p_amount then raise exception 'funds'; end if;

  update life_wallets set bank = w_from.bank - p_amount, updated_at = now() where user_id = uid;
  update life_wallets set bank = w_to.bank + p_amount, updated_at = now() where user_id = target_id;

  insert into life_ledger (user_id, bucket, amount, balance_after, kind, ref)
  values (uid, 'bank', -p_amount, w_from.bank - p_amount, 'transfer_out', trim(p_to_name)),
         (target_id, 'bank', p_amount, w_to.bank + p_amount, 'transfer_in', sender_name);
end $$;

create or replace function public.life_drop_cash_bag(p_x numeric, p_y numeric, p_z numeric)
returns uuid language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); w life_wallets; bag_id uuid;
begin
  if uid is null then raise exception 'no_profile'; end if;
  perform pg_advisory_xact_lock(hashtext('life_wallet:' || uid::text));
  select * into w from life_wallets where user_id = uid for update;
  if w.user_id is null or w.cash <= 0 then return null; end if;
  update life_wallets set cash = 0, updated_at = now() where user_id = uid;
  insert into life_cash_bags (x, y, z, amount, dropped_by, expires_at)
  values (p_x, p_y, p_z, w.cash, uid, now() + interval '10 minutes')
  returning id into bag_id;
  insert into life_ledger (user_id, bucket, amount, balance_after, kind, ref)
  values (uid, 'cash', -w.cash, 0, 'drop_cash', bag_id::text);
  return bag_id;
end $$;

revoke all on function public.life_create_profile(text, text, text, text, text, boolean) from public;
revoke all on function public.life_set_appearance(text, text, text, text) from public;
revoke all on function public.life_deposit(int) from public;
revoke all on function public.life_withdraw(int) from public;
revoke all on function public.life_transfer(text, int) from public;
revoke all on function public.life_drop_cash_bag(numeric, numeric, numeric) from public;

grant execute on function public.life_create_profile(text, text, text, text, text, boolean) to authenticated;
grant execute on function public.life_set_appearance(text, text, text, text) to authenticated;
grant execute on function public.life_deposit(int) to authenticated;
grant execute on function public.life_withdraw(int) to authenticated;
grant execute on function public.life_transfer(text, int) to authenticated;
grant execute on function public.life_drop_cash_bag(numeric, numeric, numeric) to authenticated;

-- =============================================================================
-- Stage 2: Jobs, Energy, XP & Shift Payouts
-- =============================================================================

create table if not exists public.life_progress (
  user_id uuid primary key references auth.users (id) on delete cascade,
  energy int not null default 100 check (energy >= 0 and energy <= 100),
  xp int not null default 0 check (xp >= 0),
  earned_today int not null default 0 check (earned_today >= 0),
  job_id text null,
  updated_at timestamptz not null default now()
);
alter table public.life_progress enable row level security;
drop policy if exists "read life progress" on public.life_progress;
create policy "read life progress" on public.life_progress for select to anon, authenticated using (true);
grant select on public.life_progress to anon, authenticated;

create or replace function public.life_apply_job(p_job_id text, p_min_level int default 1, p_slots int default 10, p_npc_filled int default 0)
returns void language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  pr life_progress;
  lvl int;
  taken int;
begin
  if uid is null then raise exception 'no_profile'; end if;
  if p_job_id is null or length(trim(p_job_id)) = 0 then raise exception 'bad_input'; end if;
  perform pg_advisory_xact_lock(hashtext('life_job:' || p_job_id));
  insert into life_progress (user_id) values (uid) on conflict (user_id) do nothing;
  select * into pr from life_progress where user_id = uid for update;
  lvl := greatest(1, floor(pr.xp / 100) + 1);
  if lvl < p_min_level then raise exception 'level_low'; end if;
  select count(*) into taken from life_progress where job_id = p_job_id and user_id <> uid;
  if p_npc_filled + taken >= p_slots then raise exception 'no_vacancy'; end if;
  update life_progress set job_id = p_job_id, updated_at = now() where user_id = uid;
end $$;

create or replace function public.life_quit_job()
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'no_profile'; end if;
  update life_progress set job_id = null, updated_at = now() where user_id = uid;
end $$;

revoke all on function public.life_apply_job(text, int, int, int) from public;
revoke all on function public.life_quit_job() from public;
grant execute on function public.life_apply_job(text, int, int, int) to authenticated;
grant execute on function public.life_quit_job() to authenticated;
