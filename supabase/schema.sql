-- Udyogpur City Center: coins, startups, bookings, agreements, market and service slots.
--
-- Paste this whole file into Supabase → SQL Editor → Run. It is safe to run again (after an update).
-- v2 (the street map) resets the game data once: everyone registers again. After that, re-running keeps all data.
-- Also turn on: Authentication → Sign In / Providers → "Allow anonymous sign-ins".
--
-- Rules (the page cannot change them):
--   * Udyog Coin (UC) is a play coin. Balances never go below zero; every change is in the ledger.
--   * One startup per visitor, one active space per startup.
--   * A floor is held by at most one startup; a whole building blocks both floors.
--   * "Today" is a day in Dhaka. A booking ends on its end day and its deposit goes back once.
--   * The page only reads tables (row-level security) and calls the functions below; it never
--     writes a table itself.
-- src/net/localBackend.ts implements the very same rules for tests; keep the two in step.

-- ------------------------------------------------------------------ tables ---

create table if not exists public.plots (
  id text primary key,
  main_street boolean not null default false,
  reserved boolean not null default false
);

create table if not exists public.catalog (
  id text primary key,
  kind text not null check (kind in ('furniture', 'tech', 'service')),
  price int not null check (price > 0)
);

create table if not exists public.wallets (
  user_id uuid primary key references auth.users (id) on delete cascade,
  balance int not null default 0 check (balance >= 0),
  last_daily date
);

create table if not exists public.ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  amount int not null,
  balance_after int not null,
  kind text not null,
  ref text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists ledger_user on public.ledger (user_id, id desc);

create table if not exists public.startups (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null unique references auth.users (id) on delete cascade,
  name_en text not null check (char_length(name_en) between 1 and 40),
  name_bn text not null default '' check (char_length(name_bn) <= 40),
  sector text not null check (char_length(sector) between 1 and 30),
  founder text not null check (char_length(founder) between 1 and 40),
  colour text not null check (colour ~ '^#[0-9a-f]{6}$'),
  monogram text not null check (char_length(monogram) between 1 and 2),
  created_at timestamptz not null default now()
);

create sequence if not exists public.agreement_seq;

create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  startup_id uuid not null references public.startups (id) on delete cascade,
  owner uuid not null references auth.users (id) on delete cascade,
  plot_id text not null references public.plots (id),
  space text not null constraint bookings_space_check check (space ~ '^(whole|floor:([0-9]|1[0-4]))$'),
  starts_on date not null,
  ends_on date not null,
  rent int not null,
  deposit int not null,
  status text not null default 'active' check (status in ('active', 'ended')),
  agreement_no text not null,
  created_at timestamptz not null default now()
);
-- Backstops behind the checks in book_space (which also takes a lock per plot).
create unique index if not exists bookings_one_per_startup on public.bookings (startup_id) where status = 'active';
create unique index if not exists bookings_one_per_space on public.bookings (plot_id, space) where status = 'active';

create table if not exists public.agreements (
  no text primary key,
  owner uuid not null references auth.users (id) on delete cascade,
  booking_id uuid not null references public.bookings (id) on delete cascade,
  snapshot jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  startup_id uuid not null references public.startups (id) on delete cascade,
  owner uuid not null references auth.users (id) on delete cascade,
  item_id text not null references public.catalog (id),
  qty int not null check (qty between 1 and 10),
  price int not null,
  created_at timestamptz not null default now()
);

create table if not exists public.service_slots (
  service_id text not null references public.catalog (id),
  day date not null,
  slot int not null check (slot between 0 and 3),
  startup_id uuid not null references public.startups (id) on delete cascade,
  owner uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (service_id, day, slot)
);

-- ------------------------------------------------------- from the city config ---
-- ------------------------------------------------------- v2: one-time reset ---
-- Udyogpur v2 moved to a new street map, so every plot id changed. The game data is reset once,
-- when this file first runs on a database older than v2; running the file again later keeps it.
create table if not exists public.schema_version (id int primary key default 1 check (id = 1), version int not null);
alter table public.schema_version enable row level security;
revoke all on public.schema_version from anon, authenticated;
insert into public.schema_version (id, version) values (1, 1) on conflict (id) do nothing;
do $$ begin
  if (select version from public.schema_version) < 2 then
    delete from public.service_slots;
    delete from public.orders;
    delete from public.agreements;
    delete from public.bookings;
    delete from public.ledger;
    delete from public.wallets;
    delete from public.startups;
    update public.schema_version set version = 2;
  end if;
end $$;

-- ------------------------------------------------------- v3: floors, not 'ground' / 'first' ---
-- A booking's space is now 'whole' or 'floor:N' (N = 0 to 14). Rows made as 'ground' and 'first' are
-- converted in place (floor:0 and floor:1) and nothing is deleted. Safe to run again.
alter table public.bookings drop constraint if exists bookings_space_check;
update public.bookings set space = 'floor:0' where space = 'ground';
update public.bookings set space = 'floor:1' where space = 'first';
alter table public.bookings add constraint bookings_space_check check (space ~ '^(whole|floor:([0-9]|1[0-4]))$');
update public.agreements set snapshot = jsonb_set(snapshot, '{space}', '"floor:0"') where snapshot->>'space' = 'ground';
update public.agreements set snapshot = jsonb_set(snapshot, '{space}', '"floor:1"') where snapshot->>'space' = 'first';
do $$ begin
  if (select version from public.schema_version) < 3 then
    update public.schema_version set version = 3;
  end if;
end $$;

-- The building types (rows come from the city config, below) and the type chosen for each plot.
create table if not exists public.building_types (
  id text primary key,
  family text not null,
  floors int not null check (floors between 1 and 15),
  fee int not null check (fee >= 0),
  rent_mult numeric not null check (rent_mult > 0)
);
create table if not exists public.plot_designs (
  plot_id text primary key references public.plots (id),
  type_id text not null references public.building_types (id),
  chosen_by uuid not null references auth.users (id) on delete cascade,
  chosen_at timestamptz not null default now()
);

-- The rooms a startup designed for one floor of a plot (a list of {kind, size}). Written only by save_floor_plan.
create table if not exists public.floor_plans (
  plot_id text not null references public.plots (id) on delete cascade,
  floor int not null check (floor >= 0),
  startup_id uuid references public.startups (id) on delete set null,
  rooms jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (plot_id, floor)
);

-- BEGIN GENERATED (npm run db:sql)
insert into public.plots (id, main_street, reserved) values
  ('C-01', true, true),
  ('C-02', true, true),
  ('C-03', true, false),
  ('C-04', true, false),
  ('C-05', true, false),
  ('C-06', true, false),
  ('C-07', true, false),
  ('C-08', true, false),
  ('C-09', true, false),
  ('C-10', true, false),
  ('C-11', false, false),
  ('C-12', false, false),
  ('C-13', false, false),
  ('C-14', false, false),
  ('C-15', false, false),
  ('C-16', false, false),
  ('C-17', false, false),
  ('C-18', false, false),
  ('NW-01', false, false),
  ('NW-02', false, false),
  ('NW-03', false, false),
  ('NW-04', false, false),
  ('NW-05', false, false),
  ('NW-06', false, false),
  ('NW-07', false, false),
  ('NW-08', false, false),
  ('NW-09', false, false),
  ('NW-10', false, false),
  ('NW-11', false, false),
  ('NW-12', false, false),
  ('NW-13', false, false),
  ('NW-14', false, false),
  ('NW-15', false, false),
  ('NW-16', false, false),
  ('NW-17', false, false),
  ('NW-18', false, false),
  ('NW-19', false, false),
  ('NW-20', false, false),
  ('NW-21', false, false),
  ('NW-22', false, false),
  ('NW-23', false, false),
  ('NW-24', false, false),
  ('NW-25', false, false),
  ('NW-26', false, false),
  ('NW-27', false, false),
  ('NW-28', false, false),
  ('NW-29', false, false),
  ('N-01', false, false),
  ('N-02', false, false),
  ('N-03', false, false),
  ('N-04', false, false),
  ('N-05', false, false),
  ('N-06', false, false),
  ('N-07', false, false),
  ('N-08', false, false),
  ('N-09', false, false),
  ('N-10', false, false),
  ('N-11', false, false),
  ('N-12', false, false),
  ('N-13', false, false),
  ('N-14', false, false),
  ('N-15', false, false),
  ('N-16', false, false),
  ('N-17', false, false),
  ('N-18', false, false),
  ('N-19', false, false),
  ('N-20', false, false),
  ('N-21', false, false),
  ('N-22', false, false),
  ('N-23', false, false),
  ('N-24', false, false),
  ('NE-01', false, false),
  ('NE-02', false, false),
  ('NE-03', false, false),
  ('NE-04', false, false),
  ('NE-05', false, false),
  ('NE-06', false, false),
  ('NE-07', false, false),
  ('NE-08', false, false),
  ('NE-09', false, false),
  ('NE-10', false, false),
  ('NE-11', false, false),
  ('NE-12', false, false),
  ('NE-13', false, false),
  ('NE-14', false, false),
  ('NE-15', false, false),
  ('NE-16', false, false),
  ('NE-17', false, false),
  ('NE-18', false, false),
  ('NE-19', false, false),
  ('NE-20', false, false),
  ('NE-21', false, false),
  ('NE-22', false, false),
  ('NE-23', false, false),
  ('NE-24', false, false),
  ('NE-25', false, false),
  ('NE-26', false, false),
  ('NE-27', false, false),
  ('W-01', false, false),
  ('W-02', false, false),
  ('W-03', false, false),
  ('W-04', false, false),
  ('W-05', false, false),
  ('W-06', false, false),
  ('W-07', false, false),
  ('W-08', false, false),
  ('W-09', false, false),
  ('W-10', false, false),
  ('W-11', false, false),
  ('W-12', false, false),
  ('W-13', false, false),
  ('W-14', false, false),
  ('W-15', false, false),
  ('W-16', false, false),
  ('W-17', false, false),
  ('W-18', false, false),
  ('W-19', false, false),
  ('W-20', false, false),
  ('W-21', false, false),
  ('W-22', false, false),
  ('W-23', false, false),
  ('W-24', false, false),
  ('C-19', false, false),
  ('C-20', false, false),
  ('C-21', false, false),
  ('C-22', false, false),
  ('C-23', false, false),
  ('C-24', false, false),
  ('C-25', false, false),
  ('C-26', false, false),
  ('C-27', false, false),
  ('C-28', false, false),
  ('C-29', false, false),
  ('C-30', false, false),
  ('C-31', false, false),
  ('C-32', false, false),
  ('C-33', false, false),
  ('C-34', false, false),
  ('C-35', false, false),
  ('C-36', false, false),
  ('C-37', false, false),
  ('C-38', false, false),
  ('C-39', false, false),
  ('C-40', false, false),
  ('C-41', false, false),
  ('C-42', false, false),
  ('C-43', false, false),
  ('C-44', false, false),
  ('C-45', false, false),
  ('C-46', false, false),
  ('E-01', false, false),
  ('E-02', false, false),
  ('E-03', false, false),
  ('E-04', false, false),
  ('E-05', false, false),
  ('E-06', false, false),
  ('E-07', false, false),
  ('E-08', false, false),
  ('E-09', false, false),
  ('E-10', false, false),
  ('E-11', false, false),
  ('E-12', false, false),
  ('E-13', false, false),
  ('E-14', false, false),
  ('E-15', false, false),
  ('E-16', false, false),
  ('E-17', false, false),
  ('E-18', false, false),
  ('E-19', false, false),
  ('E-20', false, false),
  ('E-21', false, false),
  ('E-22', false, false),
  ('E-23', false, false),
  ('E-24', false, false),
  ('E-25', false, false),
  ('E-26', false, false),
  ('E-27', false, false),
  ('SW-01', false, false),
  ('SW-02', false, false),
  ('SW-03', false, false),
  ('SW-04', false, false),
  ('SW-05', false, false),
  ('SW-06', false, false),
  ('SW-07', false, false),
  ('SW-08', false, false),
  ('SW-09', false, false),
  ('SW-10', false, false),
  ('SW-11', false, false),
  ('SW-12', false, false),
  ('SW-13', false, false),
  ('SW-14', false, false),
  ('SW-15', false, false),
  ('SW-16', false, false),
  ('SW-17', false, false),
  ('SW-18', false, false),
  ('SW-19', false, false),
  ('SW-20', false, false),
  ('SW-21', false, false),
  ('SW-22', false, false),
  ('SW-23', false, false),
  ('SW-24', false, false),
  ('SW-25', false, false),
  ('SW-26', false, false),
  ('S-01', false, false),
  ('S-02', false, false),
  ('S-03', false, false),
  ('S-04', false, false),
  ('S-05', false, false),
  ('S-06', false, false),
  ('S-07', false, false),
  ('S-08', false, false),
  ('S-09', false, false),
  ('S-10', false, false),
  ('S-11', false, false),
  ('S-12', false, false),
  ('S-13', false, false),
  ('S-14', false, false),
  ('S-15', false, false),
  ('S-16', false, false),
  ('S-17', false, false),
  ('S-18', false, false),
  ('S-19', false, false),
  ('S-20', false, false),
  ('S-21', false, false),
  ('S-22', false, false),
  ('S-23', false, false),
  ('S-24', false, false),
  ('S-25', false, false),
  ('SE-01', false, false),
  ('SE-02', false, false),
  ('SE-03', false, false),
  ('SE-04', false, false),
  ('SE-05', false, false),
  ('SE-06', false, false),
  ('SE-07', false, false),
  ('SE-08', false, false),
  ('SE-09', false, false),
  ('SE-10', false, false),
  ('SE-11', false, false),
  ('SE-12', false, false),
  ('SE-13', false, false),
  ('SE-14', false, false),
  ('SE-15', false, false),
  ('SE-16', false, false),
  ('SE-17', false, false),
  ('SE-18', false, false),
  ('SE-19', false, false),
  ('SE-20', false, false),
  ('SE-21', false, false),
  ('SE-22', false, false),
  ('SE-23', false, false),
  ('SE-24', false, false),
  ('SE-25', false, false),
  ('SE-26', false, false),
  ('SE-27', false, false),
  ('SE-28', false, false)
on conflict (id) do update set main_street = excluded.main_street, reserved = excluded.reserved;
delete from public.plots p where p.id not in ('C-01', 'C-02', 'C-03', 'C-04', 'C-05', 'C-06', 'C-07', 'C-08', 'C-09', 'C-10', 'C-11', 'C-12', 'C-13', 'C-14', 'C-15', 'C-16', 'C-17', 'C-18', 'NW-01', 'NW-02', 'NW-03', 'NW-04', 'NW-05', 'NW-06', 'NW-07', 'NW-08', 'NW-09', 'NW-10', 'NW-11', 'NW-12', 'NW-13', 'NW-14', 'NW-15', 'NW-16', 'NW-17', 'NW-18', 'NW-19', 'NW-20', 'NW-21', 'NW-22', 'NW-23', 'NW-24', 'NW-25', 'NW-26', 'NW-27', 'NW-28', 'NW-29', 'N-01', 'N-02', 'N-03', 'N-04', 'N-05', 'N-06', 'N-07', 'N-08', 'N-09', 'N-10', 'N-11', 'N-12', 'N-13', 'N-14', 'N-15', 'N-16', 'N-17', 'N-18', 'N-19', 'N-20', 'N-21', 'N-22', 'N-23', 'N-24', 'NE-01', 'NE-02', 'NE-03', 'NE-04', 'NE-05', 'NE-06', 'NE-07', 'NE-08', 'NE-09', 'NE-10', 'NE-11', 'NE-12', 'NE-13', 'NE-14', 'NE-15', 'NE-16', 'NE-17', 'NE-18', 'NE-19', 'NE-20', 'NE-21', 'NE-22', 'NE-23', 'NE-24', 'NE-25', 'NE-26', 'NE-27', 'W-01', 'W-02', 'W-03', 'W-04', 'W-05', 'W-06', 'W-07', 'W-08', 'W-09', 'W-10', 'W-11', 'W-12', 'W-13', 'W-14', 'W-15', 'W-16', 'W-17', 'W-18', 'W-19', 'W-20', 'W-21', 'W-22', 'W-23', 'W-24', 'C-19', 'C-20', 'C-21', 'C-22', 'C-23', 'C-24', 'C-25', 'C-26', 'C-27', 'C-28', 'C-29', 'C-30', 'C-31', 'C-32', 'C-33', 'C-34', 'C-35', 'C-36', 'C-37', 'C-38', 'C-39', 'C-40', 'C-41', 'C-42', 'C-43', 'C-44', 'C-45', 'C-46', 'E-01', 'E-02', 'E-03', 'E-04', 'E-05', 'E-06', 'E-07', 'E-08', 'E-09', 'E-10', 'E-11', 'E-12', 'E-13', 'E-14', 'E-15', 'E-16', 'E-17', 'E-18', 'E-19', 'E-20', 'E-21', 'E-22', 'E-23', 'E-24', 'E-25', 'E-26', 'E-27', 'SW-01', 'SW-02', 'SW-03', 'SW-04', 'SW-05', 'SW-06', 'SW-07', 'SW-08', 'SW-09', 'SW-10', 'SW-11', 'SW-12', 'SW-13', 'SW-14', 'SW-15', 'SW-16', 'SW-17', 'SW-18', 'SW-19', 'SW-20', 'SW-21', 'SW-22', 'SW-23', 'SW-24', 'SW-25', 'SW-26', 'S-01', 'S-02', 'S-03', 'S-04', 'S-05', 'S-06', 'S-07', 'S-08', 'S-09', 'S-10', 'S-11', 'S-12', 'S-13', 'S-14', 'S-15', 'S-16', 'S-17', 'S-18', 'S-19', 'S-20', 'S-21', 'S-22', 'S-23', 'S-24', 'S-25', 'SE-01', 'SE-02', 'SE-03', 'SE-04', 'SE-05', 'SE-06', 'SE-07', 'SE-08', 'SE-09', 'SE-10', 'SE-11', 'SE-12', 'SE-13', 'SE-14', 'SE-15', 'SE-16', 'SE-17', 'SE-18', 'SE-19', 'SE-20', 'SE-21', 'SE-22', 'SE-23', 'SE-24', 'SE-25', 'SE-26', 'SE-27', 'SE-28') and not exists (select 1 from public.bookings b where b.plot_id = p.id);
insert into public.catalog (id, kind, price) values
  ('desk', 'furniture', 300),
  ('chair', 'furniture', 150),
  ('sofa', 'furniture', 700),
  ('shelf', 'furniture', 250),
  ('table', 'furniture', 900),
  ('plant', 'furniture', 80),
  ('board', 'furniture', 120),
  ('counter', 'furniture', 1100),
  ('laptop', 'tech', 1200),
  ('pc', 'tech', 1000),
  ('router', 'tech', 90),
  ('printer', 'tech', 350),
  ('projector', 'tech', 800),
  ('cctv', 'tech', 600),
  ('tv', 'tech', 950),
  ('rack', 'tech', 1500),
  ('internet', 'service', 300),
  ('cleaning', 'service', 150),
  ('accountant', 'service', 500),
  ('interior', 'service', 900),
  ('licence', 'service', 400),
  ('branding', 'service', 700),
  ('guard', 'service', 250),
  ('photo', 'service', 450)
on conflict (id) do update set kind = excluded.kind, price = excluded.price;
insert into public.building_types (id, family, floors, fee, rent_mult) values
  ('glass-1', 'glass', 1, 0, 0.8),
  ('glass-2', 'glass', 2, 500, 1),
  ('glass-3', 'glass', 2, 1200, 1.2),
  ('glass-4', 'glass', 3, 2000, 1.4),
  ('glass-5', 'glass', 4, 3000, 1.6),
  ('brick-1', 'brick', 1, 0, 0.8),
  ('brick-2', 'brick', 2, 500, 1),
  ('brick-3', 'brick', 2, 1200, 1.2),
  ('brick-4', 'brick', 3, 2000, 1.4),
  ('brick-5', 'brick', 3, 3000, 1.6),
  ('workshop-1', 'workshop', 1, 0, 0.8),
  ('workshop-2', 'workshop', 1, 500, 1),
  ('workshop-3', 'workshop', 1, 1200, 1.2),
  ('workshop-4', 'workshop', 2, 2000, 1.4),
  ('workshop-5', 'workshop', 2, 3000, 1.6),
  ('bazaar-1', 'bazaar', 2, 0, 0.8),
  ('bazaar-2', 'bazaar', 2, 500, 1),
  ('bazaar-3', 'bazaar', 3, 1200, 1.2),
  ('bazaar-4', 'bazaar', 3, 2000, 1.4),
  ('bazaar-5', 'bazaar', 4, 3000, 1.6),
  ('eco-1', 'eco', 1, 0, 0.8),
  ('eco-2', 'eco', 2, 500, 1),
  ('eco-3', 'eco', 2, 1200, 1.2),
  ('eco-4', 'eco', 3, 2000, 1.4),
  ('eco-5', 'eco', 4, 3000, 1.6),
  ('mall-1', 'mall', 6, 0, 0.8),
  ('mall-2', 'mall', 8, 500, 1),
  ('mall-3', 'mall', 10, 1200, 1.2),
  ('mall-4', 'mall', 12, 2000, 1.4),
  ('mall-5', 'mall', 15, 3000, 1.6)
on conflict (id) do update set family = excluded.family, floors = excluded.floors, fee = excluded.fee, rent_mult = excluded.rent_mult;
create or replace function public.plot_type_id(p_plot text) returns text language sql stable set search_path = public as $$
  select coalesce((select type_id from plot_designs where plot_id = p_plot), 'glass-2')
$$;
create or replace function public.plot_floors(p_plot text) returns int language sql stable set search_path = public as $$
  select case when coalesce((select main_street from plots where id = p_plot), false) then 2
    else coalesce((select bt.floors from plot_designs d join building_types bt on bt.id = d.type_id where d.plot_id = p_plot), (select floors from building_types where id = 'glass-2')) end
$$;
create or replace function public.plot_mult(p_plot text) returns numeric language sql stable set search_path = public as $$
  select case when coalesce((select main_street from plots where id = p_plot), false) then 1.0
    else coalesce((select bt.rent_mult from plot_designs d join building_types bt on bt.id = d.type_id where d.plot_id = p_plot), (select rent_mult from building_types where id = 'glass-2')) end
$$;
drop function if exists public.price_rent(text, boolean);
create or replace function public.price_rent(p_space text, p_floors int, p_mult numeric, p_main boolean) returns int language sql immutable as $$
  select round((case when p_space = 'whole' then 1000 * p_floors else 1200 end) * p_mult * (case when p_main then 2 else 1 end))::int
$$;
create or replace function public.price_welcome() returns int language sql immutable as $$ select 10000 $$;
create or replace function public.price_daily() returns int language sql immutable as $$ select 500 $$;
create table if not exists public.room_kinds (id text primary key);
insert into public.room_kinds (id) values
  ('open-office'),
  ('private-office'),
  ('meeting'),
  ('reception'),
  ('pantry'),
  ('lounge'),
  ('lab'),
  ('storeroom'),
  ('server'),
  ('washroom'),
  ('prayer'),
  ('showroom')
on conflict (id) do nothing;
delete from public.room_kinds where id not in ('open-office', 'private-office', 'meeting', 'reception', 'pantry', 'lounge', 'lab', 'storeroom', 'server', 'washroom', 'prayer', 'showroom');
create table if not exists public.type_floor_area (type_id text primary key references public.building_types (id), area numeric not null);
insert into public.type_floor_area (type_id, area) values
  ('glass-1', 182.25),
  ('glass-2', 235.4435),
  ('glass-3', 340.4435),
  ('glass-4', 461.4435),
  ('glass-5', 657.4435),
  ('brick-1', 209.25),
  ('brick-2', 235.4435),
  ('brick-3', 340.4435),
  ('brick-4', 461.4435),
  ('brick-5', 657.4435),
  ('workshop-1', 333.25),
  ('workshop-2', 446.25),
  ('workshop-3', 575.25),
  ('workshop-4', 684.4435),
  ('workshop-5', 845.4435),
  ('bazaar-1', 149.4435),
  ('bazaar-2', 211.4435),
  ('bazaar-3', 281.4435),
  ('bazaar-4', 359.4435),
  ('bazaar-5', 480.4435),
  ('eco-1', 182.25),
  ('eco-2', 235.4435),
  ('eco-3', 340.4435),
  ('eco-4', 461.4435),
  ('eco-5', 657.4435),
  ('mall-1', 432.7635),
  ('mall-2', 512.9635),
  ('mall-3', 571.7635),
  ('mall-4', 689.7635),
  ('mall-5', 949.7635)
on conflict (type_id) do update set area = excluded.area;
alter table public.room_kinds enable row level security;
alter table public.type_floor_area enable row level security;
create or replace function public.room_size_area(p_kind text, p_size text) returns int language sql stable set search_path = public as $$
  select case when exists (select 1 from room_kinds where id = p_kind) then (case p_size when 'S' then 16 when 'M' then 24 when 'L' then 48 end) end
$$;
create or replace function public.floor_usable_area(p_plot text, p_floor int) returns numeric language sql stable set search_path = public as $$
  select area from type_floor_area where type_id = plot_type_id(p_plot)
$$;
create or replace function public.room_fee() returns int language sql immutable as $$ select 150 $$;
create or replace function public.room_limits() returns int[] language sql immutable as $$ select array[12, 6] $$;
-- END GENERATED

-- --------------------------------------------------------------- security ---

alter table public.plots enable row level security;
alter table public.catalog enable row level security;
alter table public.wallets enable row level security;
alter table public.ledger enable row level security;
alter table public.startups enable row level security;
alter table public.bookings enable row level security;
alter table public.agreements enable row level security;
alter table public.orders enable row level security;
alter table public.service_slots enable row level security;
alter table public.building_types enable row level security;
alter table public.plot_designs enable row level security;
alter table public.floor_plans enable row level security;

-- Everyone (even before signing in) may read the city: plots, prices, startups, bookings, orders, slots.
drop policy if exists "read plots" on public.plots;
create policy "read plots" on public.plots for select to anon, authenticated using (true);
drop policy if exists "read catalog" on public.catalog;
create policy "read catalog" on public.catalog for select to anon, authenticated using (true);
drop policy if exists "read startups" on public.startups;
create policy "read startups" on public.startups for select to anon, authenticated using (true);
drop policy if exists "read bookings" on public.bookings;
create policy "read bookings" on public.bookings for select to anon, authenticated using (true);
drop policy if exists "read orders" on public.orders;
create policy "read orders" on public.orders for select to anon, authenticated using (true);
drop policy if exists "read building types" on public.building_types;
create policy "read building types" on public.building_types for select to anon, authenticated using (true);
drop policy if exists "read plot designs" on public.plot_designs;
create policy "read plot designs" on public.plot_designs for select to anon, authenticated using (true);
drop policy if exists "read floor plans" on public.floor_plans;
create policy "read floor plans" on public.floor_plans for select to anon, authenticated using (true);
drop policy if exists "read slots" on public.service_slots;
create policy "read slots" on public.service_slots for select to anon, authenticated using (true);
-- Only your own wallet, ledger and agreements.
drop policy if exists "own wallet" on public.wallets;
create policy "own wallet" on public.wallets for select to authenticated using (user_id = auth.uid());
drop policy if exists "own ledger" on public.ledger;
create policy "own ledger" on public.ledger for select to authenticated using (user_id = auth.uid());
drop policy if exists "own agreements" on public.agreements;
create policy "own agreements" on public.agreements for select to authenticated using (owner = auth.uid());
-- No insert / update / delete policies: tables change only through the functions below.
grant usage on schema public to anon, authenticated;
grant select on public.plots, public.catalog, public.startups, public.bookings, public.orders, public.service_slots to anon, authenticated;
grant select on public.floor_plans, public.plot_designs, public.building_types, public.room_kinds, public.type_floor_area to anon, authenticated;

-- Saved Office Studio presets per startup (one active preset per startup; anyone can read).
create table if not exists public.office_layouts (
  startup_id uuid primary key references public.startups (id) on delete cascade,
  owner uuid not null references auth.users (id) on delete cascade,
  preset_id text not null check (length(preset_id) between 1 and 80),
  floor_kind text not null default 'wood' check (floor_kind in ('wood', 'tile')),
  wall_color text not null default '#1f4e5f' check (length(wall_color) between 4 and 16),
  divider_enabled boolean not null default true,
  updated_at timestamptz not null default now()
);
alter table public.office_layouts enable row level security;
drop policy if exists "read office layouts" on public.office_layouts;
create policy "read office layouts" on public.office_layouts for select to anon, authenticated using (true);
grant select on public.office_layouts to anon, authenticated;
grant select on public.wallets, public.ledger, public.agreements to authenticated;

-- -------------------------------------------------------------- helpers ---

create or replace function public.dhaka_today() returns date language sql stable as $$
  select (now() at time zone 'Asia/Dhaka')::date
$$;

create or replace function public.same_name(a text, b text) returns boolean language sql immutable as $$
  select lower(regexp_replace(btrim(coalesce(a, '')), '\s+', ' ', 'g')) <> ''
     and lower(regexp_replace(btrim(coalesce(a, '')), '\s+', ' ', 'g')) = lower(regexp_replace(btrim(coalesce(b, '')), '\s+', ' ', 'g'))
$$;

-- Adds (or with a negative amount takes) coins and writes the ledger. Internal: not callable from the page.
create or replace function public.pay(p_user uuid, p_amount int, p_kind text, p_ref text) returns int
language plpgsql security definer set search_path = public as $$
declare bal int;
begin
  update wallets set balance = balance + p_amount where user_id = p_user returning balance into bal;
  if bal is null then raise exception 'no_startup'; end if;
  if bal < 0 then raise exception 'funds'; end if;
  insert into ledger (user_id, amount, balance_after, kind, ref) values (p_user, p_amount, bal, p_kind, p_ref);
  return bal;
end $$;

-- A plot with nobody on it goes back to the default type. A floor nobody rents any more loses its room plan
-- ('whole' covers every floor, 'floor:N' covers floor N).
create or replace function public.clear_empty_designs() returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from plot_designs d where not exists (select 1 from bookings b where b.plot_id = d.plot_id and b.status = 'active');
  delete from floor_plans f where not exists (
    select 1 from bookings b where b.plot_id = f.plot_id and b.status = 'active' and (b.space = 'whole' or b.space = 'floor:' || f.floor)
  );
end $$;

-- Ends bookings whose end day has come and returns each deposit exactly once.
create or replace function public.settle_expired() returns void
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in
    update bookings set status = 'ended' where status = 'active' and ends_on <= dhaka_today()
    returning owner, deposit, agreement_no
  loop
    perform pay(r.owner, r.deposit, 'refund', r.agreement_no);
  end loop;
  perform clear_empty_designs();
end $$;

create or replace function public.me_startup() returns startups
language plpgsql security definer set search_path = public as $$
declare s startups;
begin
  if auth.uid() is null then raise exception 'offline'; end if;
  select * into s from startups where owner = auth.uid();
  if not found then raise exception 'no_startup'; end if;
  return s;
end $$;

create or replace function public.new_agreement_no() returns text language sql volatile set search_path = public as $$
  select 'UCC-' || to_char(dhaka_today(), 'YYYY') || '-' || lpad(nextval('agreement_seq')::text, 6, '0')
$$;

create or replace function public.utc_stamp() returns text language sql stable as $$
  select to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
$$;

-- ---------------------------------------------------------- page functions ---

-- Call on load: settles expired bookings so everyone reads a current city.
create or replace function public.refresh() returns date
language plpgsql security definer set search_path = public as $$
begin
  perform settle_expired();
  return dhaka_today();
end $$;

create or replace function public.register_startup(p_name_en text, p_name_bn text, p_sector text, p_founder text, p_colour text, p_monogram text) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); sid uuid;
begin
  if uid is null then raise exception 'offline'; end if;
  if exists (select 1 from startups where owner = uid) then raise exception 'has_startup'; end if;
  if char_length(btrim(coalesce(p_name_en, ''))) not between 1 and 40
     or char_length(btrim(coalesce(p_name_bn, ''))) > 40
     or char_length(btrim(coalesce(p_founder, ''))) not between 1 and 40
     or char_length(coalesce(p_sector, '')) not between 1 and 30
     or char_length(btrim(coalesce(p_monogram, ''))) not between 1 and 2
     or coalesce(p_colour, '') !~ '^#[0-9a-fA-F]{6}$' then
    raise exception 'bad_input';
  end if;
  insert into startups (owner, name_en, name_bn, sector, founder, colour, monogram)
  values (uid, btrim(p_name_en), btrim(coalesce(p_name_bn, '')), p_sector, btrim(p_founder), lower(p_colour), upper(btrim(p_monogram)))
  returning id into sid;
  insert into wallets (user_id, balance) values (uid, 0) on conflict (user_id) do nothing;
  perform pay(uid, price_welcome(), 'welcome', sid::text);
end $$;

create or replace function public.claim_daily() returns int
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); w wallets;
begin
  perform me_startup();
  select * into w from wallets where user_id = uid for update;
  if w.last_daily = dhaka_today() then raise exception 'already_claimed'; end if;
  update wallets set last_daily = dhaka_today() where user_id = uid;
  return pay(uid, price_daily(), 'daily', dhaka_today()::text);
end $$;

create or replace function public.book_space(p_plot text, p_space text, p_months int, p_signed text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  s startups;
  pl plots;
  v_rent int; v_dep int; v_total int; bal int; v_floors int;
  v_no text; b_id uuid;
  v_starts date := dhaka_today();
  v_ends date;
  snap jsonb;
begin
  s := me_startup();
  perform settle_expired();
  select * into pl from plots where id = p_plot;
  if not found or p_space !~ '^(whole|floor:([0-9]|1[0-4]))$' or p_months not in (1, 6, 12) then raise exception 'bad_input'; end if;
  if pl.reserved then raise exception 'reserved'; end if;
  if not same_name(p_signed, s.founder) then raise exception 'signature'; end if;
  -- One at a time per visitor, then per plot (always in this order: no deadlocks).
  perform pg_advisory_xact_lock(hashtext('owner:' || uid::text));
  perform pg_advisory_xact_lock(hashtext('plot:' || p_plot));
  -- The floor count is read under the plot lock: a type change cannot slip in between the check and the price.
  v_floors := plot_floors(p_plot);
  if p_space <> 'whole' and substr(p_space, 7)::int >= v_floors then raise exception 'bad_input'; end if;
  if exists (select 1 from bookings where startup_id = s.id and status = 'active') then raise exception 'has_space'; end if;
  if exists (select 1 from bookings where plot_id = p_plot and status = 'active' and (space = p_space or space = 'whole' or p_space = 'whole')) then
    raise exception 'taken';
  end if;
  v_rent := price_rent(p_space, v_floors, plot_mult(p_plot), pl.main_street);
  v_dep := v_rent;
  v_total := v_rent * p_months + v_dep;
  select balance into bal from wallets where user_id = uid for update;
  if bal < v_total then raise exception 'funds'; end if;
  v_ends := (v_starts + make_interval(months => p_months))::date;
  v_no := new_agreement_no();
  insert into bookings (startup_id, owner, plot_id, space, starts_on, ends_on, rent, deposit, agreement_no)
  values (s.id, uid, p_plot, p_space, v_starts, v_ends, v_rent, v_dep, v_no) returning id into b_id;
  snap := jsonb_build_object('no', v_no, 'kind', 'new', 'startup', s.name_en, 'founder', s.founder, 'plot', p_plot, 'space', p_space, 'floors', v_floors,
    'months', p_months, 'starts', v_starts, 'ends', v_ends, 'rent', v_rent, 'deposit', v_dep, 'total', v_total,
    'signedName', btrim(p_signed), 'signedAt', utc_stamp(), 'version', 1);
  insert into agreements (no, owner, booking_id, snapshot) values (v_no, uid, b_id, snap);
  perform pay(uid, -(v_rent * p_months), 'rent', v_no);
  perform pay(uid, -v_dep, 'deposit', v_no);
  return snap;
end $$;

create or replace function public.renew_booking(p_months int, p_signed text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); s startups; b bookings; v_total int; bal int; v_no text; snap jsonb; v_from date;
begin
  s := me_startup();
  perform settle_expired();
  perform pg_advisory_xact_lock(hashtext('owner:' || uid::text));
  select * into b from bookings where startup_id = s.id and status = 'active' for update;
  if not found then raise exception 'no_space'; end if;
  if p_months not in (1, 6, 12) then raise exception 'bad_input'; end if;
  if not same_name(p_signed, s.founder) then raise exception 'signature'; end if;
  v_total := b.rent * p_months;
  select balance into bal from wallets where user_id = uid for update;
  if bal < v_total then raise exception 'funds'; end if;
  v_from := b.ends_on;
  update bookings set ends_on = (ends_on + make_interval(months => p_months))::date where id = b.id returning * into b;
  v_no := new_agreement_no();
  snap := jsonb_build_object('no', v_no, 'kind', 'renewal', 'startup', s.name_en, 'founder', s.founder, 'plot', b.plot_id, 'space', b.space, 'floors', plot_floors(b.plot_id),
    'months', p_months, 'starts', v_from, 'ends', b.ends_on, 'rent', b.rent, 'deposit', b.deposit, 'total', v_total,
    'signedName', btrim(p_signed), 'signedAt', utc_stamp(), 'version', 1);
  insert into agreements (no, owner, booking_id, snapshot) values (v_no, uid, b.id, snap);
  perform pay(uid, -v_total, 'rent', v_no);
  return snap;
end $$;

create or replace function public.end_booking() returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); s startups; b bookings;
begin
  s := me_startup();
  perform settle_expired();
  update bookings set status = 'ended', ends_on = dhaka_today() where startup_id = s.id and status = 'active' returning * into b;
  if b.id is null then raise exception 'no_space'; end if;
  perform pay(uid, b.deposit, 'refund', b.agreement_no);
  perform clear_empty_designs();
end $$;

-- The only tenant of a plot picks its building type. Same rules, same order, as LocalBackend.chooseBuildingType:
-- all or nothing in one transaction; the fee, the deposit difference and the rent difference for the months left.
create or replace function public.choose_building_type(p_plot text, p_type text) returns void
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  s startups; pl plots; b bookings; nt building_types;
  v_new int; v_dep_diff int; v_rent_diff int; v_left int; v_total int; bal int;
begin
  s := me_startup();
  perform settle_expired();
  perform pg_advisory_xact_lock(hashtext('owner:' || uid::text));
  perform pg_advisory_xact_lock(hashtext('plot:' || p_plot));
  select * into pl from plots where id = p_plot;
  select * into b from bookings where startup_id = s.id and status = 'active' for update;
  if pl.id is null or b.id is null or b.plot_id <> p_plot then raise exception 'no_space'; end if;
  if exists (select 1 from bookings where plot_id = p_plot and status = 'active' and startup_id <> s.id) then raise exception 'locked'; end if;
  select * into nt from building_types where id = p_type;
  if not found or pl.main_street then raise exception 'bad_input'; end if;
  if nt.id = plot_type_id(p_plot) then raise exception 'bad_input'; end if;
  if b.space <> 'whole' and substr(b.space, 7)::int >= nt.floors then raise exception 'floors'; end if;
  v_new := price_rent(b.space, nt.floors, nt.rent_mult, false);
  v_dep_diff := v_new - b.deposit;
  v_left := 0;
  while (dhaka_today() + make_interval(months => v_left))::date < b.ends_on loop v_left := v_left + 1; end loop;
  v_rent_diff := (v_new - b.rent) * v_left;
  v_total := nt.fee + v_dep_diff + v_rent_diff;
  select balance into bal from wallets where user_id = uid for update;
  if v_total > 0 and bal < v_total then raise exception 'funds'; end if;
  -- Coins coming back first, so the balance never dips below where it will end.
  if v_dep_diff < 0 then perform pay(uid, -v_dep_diff, 'refund', b.agreement_no); end if;
  if v_rent_diff < 0 then perform pay(uid, -v_rent_diff, 'refund', b.agreement_no); end if;
  if nt.fee > 0 then perform pay(uid, -nt.fee, 'build', b.agreement_no); end if;
  if v_dep_diff > 0 then perform pay(uid, -v_dep_diff, 'deposit', b.agreement_no); end if;
  if v_rent_diff > 0 then perform pay(uid, -v_rent_diff, 'rent', b.agreement_no); end if;
  update bookings set rent = v_new, deposit = v_new where id = b.id;
  insert into plot_designs (plot_id, type_id, chosen_by) values (p_plot, p_type, uid)
    on conflict (plot_id) do update set type_id = excluded.type_id, chosen_by = excluded.chosen_by, chosen_at = now();
  -- A new type has a new floor shape: the old room plans no longer apply.
  delete from floor_plans where plot_id = p_plot;
end $$;

-- A tenant designs the rooms of a floor they rent. Same rules, same order, as LocalBackend.saveFloorPlan
-- (except that the shape check, no_fit, needs the packer: here the summed area stands in for it).
-- Only rooms new or changed in kind or size (compared as multisets) are charged; no refunds.
create or replace function public.save_floor_plan(p_plot text, p_floor int, p_rooms jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  s startups; pl plots; b bookings;
  v_count int; v_area numeric; v_fee int; v_list jsonb; bal int;
begin
  s := me_startup();
  perform settle_expired();
  if p_plot is null or p_floor is null then raise exception 'no_space'; end if;
  perform pg_advisory_xact_lock(hashtext('owner:' || uid::text));
  perform pg_advisory_xact_lock(hashtext('plot:' || p_plot));
  select * into pl from plots where id = p_plot;
  select * into b from bookings where startup_id = s.id and status = 'active' and plot_id = p_plot for update;
  if pl.id is null or pl.main_street or b.id is null or p_floor < 0 or p_floor >= plot_floors(p_plot) then raise exception 'no_space'; end if;
  if b.space <> 'whole' and b.space <> 'floor:' || p_floor then raise exception 'no_space'; end if;
  if p_rooms is null or jsonb_typeof(p_rooms) <> 'array' then raise exception 'bad_input'; end if;
  v_count := jsonb_array_length(p_rooms);
  if v_count > (room_limits())[1] then raise exception 'too_many'; end if;
  if exists (select 1 from jsonb_array_elements(p_rooms) e where room_size_area(e ->> 'kind', e ->> 'size') is null) then raise exception 'bad_input'; end if;
  select coalesce(sum(room_size_area(e ->> 'kind', e ->> 'size')), 0) into v_area from jsonb_array_elements(p_rooms) e;
  if v_area > floor_usable_area(p_plot, p_floor) then raise exception 'too_big'; end if;
  if v_count > (room_limits())[2] and not exists (select 1 from jsonb_array_elements(p_rooms) e where e ->> 'kind' = 'washroom') then raise exception 'no_washroom'; end if;
  -- The fee: rooms of the new list with no match (kind and size) in the old list.
  with n as (
    select e ->> 'kind' as k, e ->> 'size' as z, row_number() over (partition by e ->> 'kind', e ->> 'size') as rn
    from jsonb_array_elements(p_rooms) e
  ), o as (
    select e ->> 'kind' as k, e ->> 'size' as z, row_number() over (partition by e ->> 'kind', e ->> 'size') as rn
    from jsonb_array_elements(coalesce((select fp.rooms from floor_plans fp where fp.plot_id = p_plot and fp.floor = p_floor), '[]'::jsonb)) e
  )
  select count(*)::int * room_fee() into v_fee
  from n where not exists (select 1 from o where o.k = n.k and o.z = n.z and o.rn = n.rn);
  select balance into bal from wallets where user_id = uid for update;
  if bal < v_fee then raise exception 'funds'; end if;
  if v_fee > 0 then perform pay(uid, -v_fee, 'build', 'fitout:' || p_plot || ':' || p_floor); end if;
  if v_count = 0 then
    delete from floor_plans where plot_id = p_plot and floor = p_floor;
  else
    select jsonb_agg(jsonb_build_object('kind', t.e ->> 'kind', 'size', t.e ->> 'size') order by t.i) into v_list
    from jsonb_array_elements(p_rooms) with ordinality as t(e, i);
    insert into floor_plans (plot_id, floor, startup_id, rooms) values (p_plot, p_floor, s.id, v_list)
      on conflict (plot_id, floor) do update set startup_id = excluded.startup_id, rooms = excluded.rooms, updated_at = now();
  end if;
end $$;

create or replace function public.buy_item(p_item text, p_qty int) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); s startups; c catalog; bal int;
begin
  s := me_startup();
  perform settle_expired();
  select * into c from catalog where id = p_item;
  if not found or c.kind = 'service' or p_qty is null or p_qty not between 1 and 10 then raise exception 'bad_input'; end if;
  if not exists (select 1 from bookings where startup_id = s.id and status = 'active') then raise exception 'no_space'; end if;
  select balance into bal from wallets where user_id = uid for update;
  if bal < c.price * p_qty then raise exception 'funds'; end if;
  insert into orders (startup_id, owner, item_id, qty, price) values (s.id, uid, p_item, p_qty, c.price);
  perform pay(uid, -(c.price * p_qty), 'buy', p_item || '×' || p_qty);
end $$;

create or replace function public.book_service(p_service text, p_day date, p_slot int) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); s startups; c catalog; bal int;
begin
  s := me_startup();
  select * into c from catalog where id = p_service;
  if not found or c.kind <> 'service' or p_slot is null or p_slot not between 0 and 3
     or p_day is null or p_day < dhaka_today() or p_day > dhaka_today() + 13 then
    raise exception 'bad_input';
  end if;
  select balance into bal from wallets where user_id = uid for update;
  if bal < c.price then raise exception 'funds'; end if;
  begin
    insert into service_slots (service_id, day, slot, startup_id, owner) values (p_service, p_day, p_slot, s.id, uid);
  exception when unique_violation then
    raise exception 'taken';
  end;
  perform pay(uid, -c.price, 'service', p_service || '@' || p_day || '#' || p_slot);
end $$;

-- Save the visitor's own Office Studio preset automatically (one row per startup).
create or replace function public.save_office_layout(
  p_preset_id text,
  p_floor_kind text default 'wood',
  p_wall_color text default '#1f4e5f',
  p_divider boolean default true
) returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); s startups;
begin
  if uid is null then raise exception 'no_startup'; end if;
  s := me_startup();
  if s.id is null then raise exception 'no_startup'; end if;
  if p_preset_id is null or length(trim(p_preset_id)) = 0 or length(p_preset_id) > 80 then
    raise exception 'bad_input';
  end if;
  if p_floor_kind not in ('wood', 'tile') then raise exception 'bad_input'; end if;
  insert into office_layouts (startup_id, owner, preset_id, floor_kind, wall_color, divider_enabled, updated_at)
  values (s.id, uid, trim(p_preset_id), p_floor_kind, coalesce(nullif(trim(p_wall_color), ''), '#1f4e5f'), coalesce(p_divider, true), now())
  on conflict (startup_id) do update set
    preset_id = excluded.preset_id,
    floor_kind = excluded.floor_kind,
    wall_color = excluded.wall_color,
    divider_enabled = excluded.divider_enabled,
    updated_at = now();
end $$;

-- Who may call what: the page (signed in, anonymous or not) calls only the page functions.
revoke all on function public.pay(uuid, int, text, text) from public, anon, authenticated;
revoke all on function public.settle_expired() from public, anon, authenticated;
revoke all on function public.me_startup() from public, anon, authenticated;
revoke all on function public.new_agreement_no() from public, anon, authenticated;
revoke all on function public.clear_empty_designs() from public, anon, authenticated;
revoke all on function public.refresh() from public;
revoke all on function public.register_startup(text, text, text, text, text, text) from public;
revoke all on function public.claim_daily() from public;
revoke all on function public.book_space(text, text, int, text) from public;
revoke all on function public.renew_booking(int, text) from public;
revoke all on function public.end_booking() from public;
revoke all on function public.choose_building_type(text, text) from public;
revoke all on function public.save_floor_plan(text, int, jsonb) from public;
revoke all on function public.save_office_layout(text, text, text, boolean) from public;
revoke all on function public.buy_item(text, int) from public;
revoke all on function public.book_service(text, date, int) from public;
grant execute on function public.refresh() to anon, authenticated;
grant execute on function public.register_startup(text, text, text, text, text, text) to authenticated;
grant execute on function public.claim_daily() to authenticated;
grant execute on function public.book_space(text, text, int, text) to authenticated;
grant execute on function public.renew_booking(int, text) to authenticated;
grant execute on function public.end_booking() to authenticated;
grant execute on function public.choose_building_type(text, text) to authenticated;
grant execute on function public.save_floor_plan(text, int, jsonb) to authenticated;
grant execute on function public.save_office_layout(text, text, text, boolean) to authenticated;
grant execute on function public.buy_item(text, int) to authenticated;
grant execute on function public.book_service(text, date, int) to authenticated;

-- ---------------------------------------------------------------- realtime ---
-- Every open city hears about new startups, bookings, orders and service slots straight away.
do $$
declare t text;
begin
  foreach t in array array['startups', 'bookings', 'orders', 'service_slots', 'plot_designs', 'floor_plans', 'office_layouts'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
