-- =============================================================================
-- City Life — Stages 5, 8 & 9: Housing, Police Cases & Freelance Escrow
-- All money / ownership / role checks run inside security definer RPCs
-- with advisory locks. Zero direct INSERT/UPDATE/DELETE policies.
-- Safe & idempotent: run in Supabase SQL Editor after Stage 4 SQL.
-- =============================================================================

-- ------------------------------------------------------- Stage 5: Housing ---
create table if not exists public.life_apartments (
  id text primary key,
  building text not null,
  floor int not null,
  size text not null check (size in ('Studio', '1BR', '2BR')),
  daily_rent int not null check (daily_rent > 0),
  has_garage boolean not null default false
);
alter table public.life_apartments enable row level security;
drop policy if exists "read life apartments" on public.life_apartments;
create policy "read life apartments" on public.life_apartments for select to anon, authenticated using (true);
grant select on public.life_apartments to anon, authenticated;

insert into public.life_apartments (id, building, floor, size, daily_rent, has_garage) values
  ('apt-r101', 'Riverside Flats', 1, 'Studio', 45, false),
  ('apt-r204', 'Riverside Flats', 2, '1BR', 75, true),
  ('apt-o102', 'Old Town Court', 1, 'Studio', 40, false),
  ('apt-s401', 'Skyline Residences', 4, '2BR', 140, true),
  ('apt-g105', 'Green Meadows Apt', 1, '1BR', 55, true)
on conflict (id) do update set
  building = excluded.building,
  floor = excluded.floor,
  size = excluded.size,
  daily_rent = excluded.daily_rent,
  has_garage = excluded.has_garage;

create table if not exists public.life_leases (
  user_id uuid primary key references auth.users (id) on delete cascade,
  unit_id text not null references public.life_apartments (id),
  deposit int not null check (deposit >= 0),
  daily_rent int not null check (daily_rent > 0),
  started_at timestamptz not null default now()
);
alter table public.life_leases enable row level security;
drop policy if exists "read own life lease" on public.life_leases;
create policy "read own life lease" on public.life_leases for select to authenticated using (auth.uid() = user_id);
grant select on public.life_leases to authenticated;

create or replace function public.life_rent_apartment(p_unit_id text)
returns void language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  u life_apartments;
  w life_wallets;
  dep int;
  total int;
begin
  if uid is null then raise exception 'no_profile'; end if;
  select * into u from life_apartments where id = p_unit_id;
  if u.id is null then raise exception 'bad_input'; end if;
  perform pg_advisory_xact_lock(hashtext('life_wallet:' || uid::text));
  if exists (select 1 from life_leases where user_id = uid) then raise exception 'bad_input'; end if;
  select * into w from life_wallets where user_id = uid for update;
  if w.user_id is null then raise exception 'no_profile'; end if;
  dep := u.daily_rent * 2;
  total := dep + u.daily_rent;
  if w.bank < total then raise exception 'funds'; end if;
  update life_wallets set bank = w.bank - total, updated_at = now() where user_id = uid;
  insert into life_leases (user_id, unit_id, deposit, daily_rent) values (uid, u.id, dep, u.daily_rent);
  insert into life_ledger (user_id, bucket, amount, balance_after, kind, ref)
  values (uid, 'bank', -total, w.bank - total, 'transfer_out', 'rent:' || u.id);
end $$;

create or replace function public.life_end_lease()
returns void language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  l life_leases;
  w life_wallets;
begin
  if uid is null then raise exception 'no_profile'; end if;
  perform pg_advisory_xact_lock(hashtext('life_wallet:' || uid::text));
  select * into l from life_leases where user_id = uid for update;
  if l.user_id is null then raise exception 'bad_input'; end if;
  select * into w from life_wallets where user_id = uid for update;
  delete from life_leases where user_id = uid;
  update life_wallets set bank = w.bank + l.deposit, updated_at = now() where user_id = uid;
  insert into life_ledger (user_id, bucket, amount, balance_after, kind, ref)
  values (uid, 'bank', l.deposit, w.bank + l.deposit, 'transfer_in', 'deposit_refund:' || l.unit_id);
end $$;

-- -------------------------------------------------- Stage 8: Police Cases ---
create table if not exists public.life_cases (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users (id) on delete cascade,
  reporter_name text not null,
  kind text not null check (kind in ('pickpocket', 'stolen_car')),
  location text not null check (length(location) between 2 and 80),
  details text not null check (length(details) between 2 and 240),
  status text not null default 'open' check (status in ('open', 'investigating', 'closed')),
  claimed_by uuid null references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.life_cases enable row level security;
drop policy if exists "read life cases" on public.life_cases;
create policy "read life cases" on public.life_cases for select to authenticated using (true);
grant select on public.life_cases to authenticated;

create or replace function public.life_file_complaint(p_kind text, p_location text, p_details text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  p life_profiles;
  cid uuid;
begin
  if uid is null then raise exception 'no_profile'; end if;
  select * into p from life_profiles where user_id = uid;
  if p.user_id is null then raise exception 'no_profile'; end if;
  if p_kind not in ('pickpocket', 'stolen_car') then raise exception 'bad_input'; end if;
  insert into life_cases (reporter_id, reporter_name, kind, location, details)
  values (uid, p.display_name, p_kind, trim(p_location), trim(p_details))
  returning id into cid;
  return cid;
end $$;

create or replace function public.life_claim_case(p_case_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'no_profile'; end if;
  -- Only on-duty police officers may claim or investigate cases
  if not exists (select 1 from life_progress where user_id = uid and job_id = 'police') then
    raise exception 'bad_input';
  end if;
  update life_cases set status = 'investigating', claimed_by = uid where id = p_case_id and status = 'open';
end $$;

create or replace function public.life_close_case(p_case_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'no_profile'; end if;
  update life_cases set status = 'closed' where id = p_case_id and claimed_by = uid and status = 'investigating';
end $$;

-- ---------------------------------------------- Stage 9: Freelance Escrow ---
create table if not exists public.life_gigs (
  id uuid primary key default gen_random_uuid(),
  poster_id uuid not null references auth.users (id) on delete cascade,
  poster_name text not null,
  title text not null check (length(title) between 3 and 80),
  category text not null check (category in ('Design', 'Delivery', 'Writing', 'Repair', 'Translation')),
  price int not null check (price between 20 and 5000),
  taken_by uuid null references auth.users (id) on delete set null,
  status text not null default 'open' check (status in ('open', 'in_progress', 'completed')),
  created_at timestamptz not null default now()
);
alter table public.life_gigs enable row level security;
drop policy if exists "read life gigs" on public.life_gigs;
create policy "read life gigs" on public.life_gigs for select to anon, authenticated using (true);
grant select on public.life_gigs to anon, authenticated;

create or replace function public.life_post_gig(p_title text, p_category text, p_price int)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  p life_profiles;
  w life_wallets;
  gid uuid;
begin
  if uid is null then raise exception 'no_profile'; end if;
  select * into p from life_profiles where user_id = uid;
  if p.user_id is null then raise exception 'no_profile'; end if;
  if p_price is null or p_price < 20 or p_price > 5000 then raise exception 'bad_input'; end if;
  if p_category not in ('Design', 'Delivery', 'Writing', 'Repair', 'Translation') then raise exception 'bad_input'; end if;
  perform pg_advisory_xact_lock(hashtext('life_wallet:' || uid::text));
  select * into w from life_wallets where user_id = uid for update;
  if w.bank < p_price then raise exception 'funds'; end if;
  update life_wallets set bank = w.bank - p_price, updated_at = now() where user_id = uid;
  insert into life_gigs (poster_id, poster_name, title, category, price)
  values (uid, p.display_name, trim(p_title), p_category, p_price)
  returning id into gid;
  insert into life_ledger (user_id, bucket, amount, balance_after, kind, ref)
  values (uid, 'bank', -p_price, w.bank - p_price, 'transfer_out', 'escrow:' || gid::text);
  return gid;
end $$;

create or replace function public.life_take_gig(p_gig_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'no_profile'; end if;
  update life_gigs set status = 'in_progress', taken_by = uid where id = p_gig_id and status = 'open' and poster_id <> uid;
end $$;

create or replace function public.life_release_gig_escrow(p_gig_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  g life_gigs;
  w_worker life_wallets;
begin
  if uid is null then raise exception 'no_profile'; end if;
  select * into g from life_gigs where id = p_gig_id for update;
  if g.id is null or g.poster_id <> uid or g.status <> 'in_progress' or g.taken_by is null then
    raise exception 'bad_input';
  end if;
  perform pg_advisory_xact_lock(hashtext('life_wallet:' || g.taken_by::text));
  select * into w_worker from life_wallets where user_id = g.taken_by for update;
  update life_gigs set status = 'completed' where id = g.id;
  update life_wallets set bank = w_worker.bank + g.price, updated_at = now() where user_id = g.taken_by;
  insert into life_ledger (user_id, bucket, amount, balance_after, kind, ref)
  values (g.taken_by, 'bank', g.price, w_worker.bank + g.price, 'transfer_in', 'gig:' || g.id::text);
end $$;

revoke all on function public.life_rent_apartment(text) from public;
revoke all on function public.life_end_lease() from public;
revoke all on function public.life_file_complaint(text, text, text) from public;
revoke all on function public.life_claim_case(uuid) from public;
revoke all on function public.life_close_case(uuid) from public;
revoke all on function public.life_post_gig(text, text, int) from public;
revoke all on function public.life_take_gig(uuid) from public;
revoke all on function public.life_release_gig_escrow(uuid) from public;

grant execute on function public.life_rent_apartment(text) to authenticated;
grant execute on function public.life_end_lease() to authenticated;
grant execute on function public.life_file_complaint(text, text, text) to authenticated;
grant execute on function public.life_claim_case(uuid) to authenticated;
grant execute on function public.life_close_case(uuid) to authenticated;
grant execute on function public.life_post_gig(text, text, int) to authenticated;
grant execute on function public.life_take_gig(uuid) to authenticated;
grant execute on function public.life_release_gig_escrow(uuid) to authenticated;
