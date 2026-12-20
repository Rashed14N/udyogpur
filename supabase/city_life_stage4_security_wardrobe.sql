-- =============================================================================
-- City Life — Stage 4: Security Hardening + Server-Authoritative Wardrobe
-- Fixes:
--   1. Moves job pay/energy/slots into public.life_jobs (client can never spoof pay).
--   2. Adds cooldown to life_rest_energy (prevents infinite rest spam).
--   3. Adds authoritative public.life_wardrobe_catalog + life_wardrobe_owned
--      with server-side price lookup & atomic wallet debit.
-- Safe & idempotent: run in Supabase SQL Editor after city_life_schema.sql.
-- =============================================================================

-- 1. Authoritative Job Catalog (server source of truth)
create table if not exists public.life_jobs (
  id text primary key,
  title text not null,
  pay int not null check (pay > 0),
  energy_cost int not null default 15 check (energy_cost > 0),
  slots int not null check (slots > 0),
  min_level int not null default 1 check (min_level >= 1)
);
alter table public.life_jobs enable row level security;
drop policy if exists "read life jobs" on public.life_jobs;
create policy "read life jobs" on public.life_jobs for select to anon, authenticated using (true);
grant select on public.life_jobs to anon, authenticated;

insert into public.life_jobs (id, title, pay, energy_cost, slots, min_level) values
  ('cashier', 'Cashier', 120, 15, 12, 1),
  ('shop_assistant', 'Shop Assistant', 130, 15, 10, 1),
  ('market_vendor', 'Market Vendor', 115, 15, 8, 1),
  ('barista', 'Barista', 135, 15, 10, 1),
  ('cook', 'Cook', 160, 15, 8, 1),
  ('waiter', 'Waiter', 125, 15, 10, 1),
  ('delivery_rider', 'Delivery Rider', 150, 15, 12, 1),
  ('courier', 'Parcel Courier', 155, 15, 10, 1),
  ('taxi_driver', 'Taxi Driver', 190, 15, 8, 2),
  ('bus_driver', 'Bus Driver', 210, 15, 6, 2),
  ('security_guard', 'Security Guard', 140, 15, 10, 1),
  ('cleaner', 'Cleaner', 110, 15, 10, 1),
  ('barber', 'Barber', 145, 15, 5, 1),
  ('tailor', 'Tailor', 155, 15, 5, 1),
  ('construction', 'Construction Worker', 175, 15, 12, 1),
  ('mechanic', 'Mechanic', 195, 15, 8, 1),
  ('electrician', 'Electrician', 200, 15, 7, 2),
  ('plumber', 'Plumber', 185, 15, 7, 1),
  ('nurse', 'Nurse', 220, 15, 9, 2),
  ('pharmacist', 'Pharmacist', 215, 15, 6, 2),
  ('doctor', 'Doctor', 300, 15, 6, 4),
  ('bank_teller', 'Bank Teller', 195, 15, 8, 2),
  ('office_clerk', 'Office Clerk', 165, 15, 12, 1),
  ('journalist', 'Journalist', 205, 15, 6, 2),
  ('architect', 'Architect', 260, 15, 6, 3),
  ('developer', 'Software Developer', 280, 15, 12, 2),
  ('teacher', 'Teacher', 210, 15, 10, 2),
  ('police', 'Police Officer', 260, 15, 14, 2)
on conflict (id) do update set
  title = excluded.title,
  pay = excluded.pay,
  energy_cost = excluded.energy_cost,
  slots = excluded.slots,
  min_level = excluded.min_level;

-- Hardened shift payout: ignores client pay/energy params and reads ONLY from life_jobs!
create or replace function public.life_complete_shift_v2()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  pr life_progress;
  j life_jobs;
  w life_wallets;
  band int := 1200;
  full_left int;
  paid int;
  xp_gain int := 25;
begin
  if uid is null then raise exception 'no_profile'; end if;
  perform pg_advisory_xact_lock(hashtext('life_wallet:' || uid::text));
  select * into pr from life_progress where user_id = uid for update;
  if pr.user_id is null or pr.job_id is null then raise exception 'no_job'; end if;
  select * into j from life_jobs where id = pr.job_id;
  if j.id is null then raise exception 'no_job'; end if;
  if pr.energy < j.energy_cost then raise exception 'no_energy'; end if;
  select * into w from life_wallets where user_id = uid for update;
  if w.user_id is null then raise exception 'no_profile'; end if;

  if pr.earned_today >= band then
    paid := greatest(1, round(j.pay * 0.5)::int);
  else
    full_left := band - pr.earned_today;
    if j.pay <= full_left then paid := j.pay;
    else paid := round(full_left + (j.pay - full_left) * 0.5)::int; end if;
  end if;

  update life_progress
    set energy = pr.energy - j.energy_cost, xp = pr.xp + xp_gain, earned_today = pr.earned_today + paid, updated_at = now()
    where user_id = uid;
  update life_wallets set bank = w.bank + paid, updated_at = now() where user_id = uid;
  insert into life_ledger (user_id, bucket, amount, balance_after, kind, ref)
  values (uid, 'bank', paid, w.bank + paid, 'transfer_in', 'shift:' || j.id);

  return jsonb_build_object('paid', paid, 'xpGain', xp_gain);
end $$;

-- 2. Rest energy cooldown (60 seconds between rests)
alter table public.life_progress add column if not exists last_rest_at timestamptz null;

create or replace function public.life_rest_energy(p_gain int default 30)
returns int language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  pr life_progress;
  next_e int;
begin
  if uid is null then raise exception 'no_profile'; end if;
  insert into life_progress (user_id) values (uid) on conflict (user_id) do nothing;
  select * into pr from life_progress where user_id = uid for update;
  if pr.last_rest_at is not null and now() - pr.last_rest_at < interval '60 seconds' then
    raise exception 'bad_input';
  end if;
  next_e := least(100, pr.energy + 30);
  update life_progress set energy = next_e, last_rest_at = now(), updated_at = now() where user_id = uid;
  return next_e;
end $$;

-- 3. Authoritative Wardrobe Catalog & Ownership (Stage 4)
create table if not exists public.life_wardrobe_catalog (
  id text primary key,
  name text not null,
  slot text not null check (slot in ('head', 'top', 'bottom', 'shoes', 'accessory')),
  price int not null check (price >= 0)
);
alter table public.life_wardrobe_catalog enable row level security;
drop policy if exists "read wardrobe catalog" on public.life_wardrobe_catalog;
create policy "read wardrobe catalog" on public.life_wardrobe_catalog for select to anon, authenticated using (true);
grant select on public.life_wardrobe_catalog to anon, authenticated;

insert into public.life_wardrobe_catalog (id, name, slot, price) values
  ('top_tee_teal', 'Classic Teal Tee', 'top', 0),
  ('top_shirt_white', 'Crisp Oxford Shirt', 'top', 85),
  ('top_hoodie_slate', 'City Hoodie', 'top', 120),
  ('top_jacket_leather', 'Night Jacket', 'top', 260),
  ('top_uniform_cashier', 'Cashier Apron', 'top', 45),
  ('top_uniform_police', 'Police Uniform', 'top', 150),
  ('bot_jeans_dark', 'Everyday Jeans', 'bottom', 0),
  ('bot_chinos_tan', 'Tan Chinos', 'bottom', 95),
  ('bot_trousers_navy', 'Formal Trousers', 'bottom', 130),
  ('shoe_runner_white', 'Street Sneakers', 'shoes', 0),
  ('shoe_boots_brown', 'Leather Boots', 'shoes', 160),
  ('head_cap_black', 'City Cap', 'head', 55),
  ('head_police_cap', 'Police Cap', 'head', 65),
  ('acc_sunglasses', 'Aviator Shades', 'accessory', 90),
  ('acc_watch_gold', 'Gold Wristwatch', 'accessory', 240)
on conflict (id) do update set name = excluded.name, slot = excluded.slot, price = excluded.price;

create table if not exists public.life_wardrobe_owned (
  user_id uuid not null references auth.users (id) on delete cascade,
  item_id text not null references public.life_wardrobe_catalog (id),
  bought_at timestamptz not null default now(),
  primary key (user_id, item_id)
);
alter table public.life_wardrobe_owned enable row level security;
drop policy if exists "read own wardrobe" on public.life_wardrobe_owned;
create policy "read own wardrobe" on public.life_wardrobe_owned for select to authenticated using (auth.uid() = user_id);
grant select on public.life_wardrobe_owned to authenticated;

create or replace function public.life_buy_wardrobe_item(p_item_id text)
returns void language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  it life_wardrobe_catalog;
  w life_wallets;
begin
  if uid is null then raise exception 'no_profile'; end if;
  select * into it from life_wardrobe_catalog where id = p_item_id;
  if it.id is null then raise exception 'bad_input'; end if;
  perform pg_advisory_xact_lock(hashtext('life_wallet:' || uid::text));
  if exists (select 1 from life_wardrobe_owned where user_id = uid and item_id = it.id) then
    raise exception 'bad_input';
  end if;
  select * into w from life_wallets where user_id = uid for update;
  if w.user_id is null then raise exception 'no_profile'; end if;
  if w.bank < it.price then raise exception 'funds'; end if;
  if it.price > 0 then
    update life_wallets set bank = w.bank - it.price, updated_at = now() where user_id = uid;
    insert into life_ledger (user_id, bucket, amount, balance_after, kind, ref)
    values (uid, 'bank', -it.price, w.bank - it.price, 'transfer_out', 'wardrobe:' || it.id);
  end if;
  insert into life_wardrobe_owned (user_id, item_id) values (uid, it.id);
end $$;

revoke all on function public.life_complete_shift_v2() from public;
revoke all on function public.life_buy_wardrobe_item(text) from public;
grant execute on function public.life_complete_shift_v2() to authenticated;
grant execute on function public.life_buy_wardrobe_item(text) to authenticated;
