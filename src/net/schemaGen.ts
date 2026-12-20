/**
 * The part of supabase/schema.sql that comes from the city's own config: every plot (and which
 * ones the shops hold), the market catalogue and the rent prices. `npm run db:sql` rewrites it;
 * tests/unit/schemaSync.test.ts fails when it is out of date.
 */
import { PLOTS } from '../config/cityPlan';
import { BUILDING_TYPES, DEFAULT_TYPE_ID } from '../economy/buildingTypes';
import { CATALOG, PRICES } from '../economy/catalog';
import { MAX_ROOMS, ROOM_DIMS, ROOM_FEE, ROOM_KINDS, WASHROOM_FROM } from '../economy/rooms';
import { usableArea } from '../economy/roomPacker';
import { reservedPlotIds } from './localBackend';

export const GEN_BEGIN = '-- BEGIN GENERATED (npm run db:sql)';
export const GEN_END = '-- END GENERATED';

const q = (s: string) => `'${s.replace(/'/g, "''")}'`;

export function generatedSql(): string {
  const reserved = new Set(reservedPlotIds());
  const plots = PLOTS.map((p) => `  (${q(p.id)}, ${p.street}, ${reserved.has(p.id)})`).join(',\n');
  const types = BUILDING_TYPES.map((t) => `  (${q(t.id)}, ${q(t.family)}, ${t.floors}, ${t.fee}, ${t.rentMultiplier})`).join(',\n');
  const items = CATALOG.map((i) => `  (${q(i.id)}, ${q(i.kind)}, ${i.price})`).join(',\n');
  const kinds = ROOM_KINDS.map((k) => `  (${q(k.id)})`).join(',\n');
  const sizes = (Object.keys(ROOM_DIMS) as (keyof typeof ROOM_DIMS)[]).map((z) => `when ${q(z)} then ${ROOM_DIMS[z].depth * ROOM_DIMS[z].width}`).join(' ');
  // usableArea is the packer's floor area inside the walls; rounded to 4 places to drop float noise.
  const areas = BUILDING_TYPES.map((t) => `  (${q(t.id)}, ${Number(usableArea(t).toFixed(4))})`).join(',\n');
  return [
    GEN_BEGIN,
    `insert into public.plots (id, main_street, reserved) values\n${plots}\non conflict (id) do update set main_street = excluded.main_street, reserved = excluded.reserved;`,
    `delete from public.plots p where p.id not in (${PLOTS.map((p) => q(p.id)).join(', ')}) and not exists (select 1 from public.bookings b where b.plot_id = p.id);`,
    `insert into public.catalog (id, kind, price) values\n${items}\non conflict (id) do update set kind = excluded.kind, price = excluded.price;`,
    `insert into public.building_types (id, family, floors, fee, rent_mult) values\n${types}\non conflict (id) do update set family = excluded.family, floors = excluded.floors, fee = excluded.fee, rent_mult = excluded.rent_mult;`,
    `create or replace function public.plot_type_id(p_plot text) returns text language sql stable set search_path = public as $$\n  select coalesce((select type_id from plot_designs where plot_id = p_plot), ${q(DEFAULT_TYPE_ID)})\n$$;`,
    `create or replace function public.plot_floors(p_plot text) returns int language sql stable set search_path = public as $$\n  select case when coalesce((select main_street from plots where id = p_plot), false) then 2\n    else coalesce((select bt.floors from plot_designs d join building_types bt on bt.id = d.type_id where d.plot_id = p_plot), (select floors from building_types where id = ${q(DEFAULT_TYPE_ID)})) end\n$$;`,
    `create or replace function public.plot_mult(p_plot text) returns numeric language sql stable set search_path = public as $$\n  select case when coalesce((select main_street from plots where id = p_plot), false) then 1.0\n    else coalesce((select bt.rent_mult from plot_designs d join building_types bt on bt.id = d.type_id where d.plot_id = p_plot), (select rent_mult from building_types where id = ${q(DEFAULT_TYPE_ID)})) end\n$$;`,
    `drop function if exists public.price_rent(text, boolean);`,
    `create or replace function public.price_rent(p_space text, p_floors int, p_mult numeric, p_main boolean) returns int language sql immutable as $$\n  select round((case when p_space = 'whole' then ${PRICES.WHOLE_PER_FLOOR} * p_floors else ${PRICES.FLOOR} end) * p_mult * (case when p_main then ${PRICES.MAIN_STREET} else 1 end))::int\n$$;`,
    `create or replace function public.price_welcome() returns int language sql immutable as $$ select ${PRICES.WELCOME} $$;`,
    `create or replace function public.price_daily() returns int language sql immutable as $$ select ${PRICES.DAILY} $$;`,
    `create table if not exists public.room_kinds (id text primary key);`,
    `insert into public.room_kinds (id) values\n${kinds}\non conflict (id) do nothing;`,
    `delete from public.room_kinds where id not in (${ROOM_KINDS.map((k) => q(k.id)).join(', ')});`,
    `create table if not exists public.type_floor_area (type_id text primary key references public.building_types (id), area numeric not null);`,
    `insert into public.type_floor_area (type_id, area) values\n${areas}\non conflict (type_id) do update set area = excluded.area;`,
    `alter table public.room_kinds enable row level security;`,
    `alter table public.type_floor_area enable row level security;`,
    `create or replace function public.room_size_area(p_kind text, p_size text) returns int language sql stable set search_path = public as $$\n  select case when exists (select 1 from room_kinds where id = p_kind) then (case p_size ${sizes} end) end\n$$;`,
    `create or replace function public.floor_usable_area(p_plot text, p_floor int) returns numeric language sql stable set search_path = public as $$\n  select area from type_floor_area where type_id = plot_type_id(p_plot)\n$$;`,
    `create or replace function public.room_fee() returns int language sql immutable as $$ select ${ROOM_FEE} $$;`,
    `create or replace function public.room_limits() returns int[] language sql immutable as $$ select array[${MAX_ROOMS}, ${WASHROOM_FROM}] $$;`,
    GEN_END,
  ].join('\n');
}
