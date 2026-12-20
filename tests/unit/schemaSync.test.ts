import { readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BUILDING_TYPES } from '../../src/economy/buildingTypes';
import { ROOM_FEE, ROOM_KINDS } from '../../src/economy/rooms';
import { usableArea } from '../../src/economy/roomPacker';
import { GEN_BEGIN, GEN_END, generatedSql } from '../../src/net/schemaGen';

const FILE = new URL('../../supabase/schema.sql', import.meta.url);

describe('supabase/schema.sql', () => {
  it('has the plots, shop plots, catalogue and prices of the current config (npm run db:sql)', () => {
    const sql = readFileSync(FILE, 'utf8');
    const a = sql.indexOf(GEN_BEGIN);
    const b = sql.indexOf(GEN_END);
    expect(a).toBeGreaterThan(0);
    expect(b).toBeGreaterThan(a);
    const current = sql.slice(a, b + GEN_END.length).replace(/\r\n/g, '\n');
    const wanted = generatedSql();
    if (process.env.UPDATE_SQL === '1' && current !== wanted) {
      writeFileSync(FILE, sql.slice(0, a) + wanted + sql.slice(b + GEN_END.length));
      return;
    }
    expect(current, 'supabase/schema.sql is out of date: run npm run db:sql').toBe(wanted);
  });

  it('resets the game data once (v2 street map), behind a version guard, before the plot list', () => {
    const sql = readFileSync(FILE, 'utf8');
    const reset = sql.indexOf('if (select version from public.schema_version) < 2 then');
    expect(reset).toBeGreaterThan(0);
    expect(reset).toBeLessThan(sql.indexOf(GEN_BEGIN));
    expect(sql).toMatch(/revoke all on public\.schema_version from anon, authenticated/);
    for (const t of ['service_slots', 'orders', 'agreements', 'bookings', 'ledger', 'wallets', 'startups']) expect(sql.slice(reset, sql.indexOf('end $$;', reset))).toContain(`delete from public.${t};`);
  });
  it('removes plots that are no longer on the map (unless still booked)', () => {
    expect(generatedSql()).toMatch(/delete from public\.plots p where p\.id not in \('C-01'.*\) and not exists \(select 1 from public\.bookings b where b\.plot_id = p\.id\);/s);
  });

  it('never lets the page call the internal coin function', () => {
    const sql = readFileSync(FILE, 'utf8');
    expect(sql).toMatch(/revoke all on function public\.pay\(uuid, int, text, text\) from public, anon, authenticated/);
    expect(sql).not.toMatch(/grant execute on function public\.pay/);
    expect(sql).not.toMatch(/service_role/i);
  });

  it('lists all 30 building types and the new price and type helpers in the generated block', () => {
    const gen = generatedSql();
    expect(gen).toMatch(/insert into public\.building_types/);
    for (const id of ['glass-1', 'glass-2', 'brick-3', 'workshop-5', 'bazaar-4', 'eco-2', 'mall-1', 'mall-5']) expect(gen).toContain(`'${id}'`);
    expect((gen.match(/\('[a-z]+-[1-5]', '[a-z]+', \d+, \d+, [\d.]+\)/g) ?? []).length).toBe(30);
    expect(gen).toMatch(/\('mall-5', 'mall', 15, 3000, 1\.6\)/);
    expect(gen).toMatch(/function public\.price_rent\(p_space text, p_floors int, p_mult numeric, p_main boolean\)/);
    expect(gen).toMatch(/function public\.plot_floors\(p_plot text\)/);
    expect(gen).toMatch(/function public\.plot_mult\(p_plot text\)/);
    expect(gen).toContain("'glass-2'");
  });

  it('defines the plot designs and choose_building_type, readable by everyone, writable only through the function', () => {
    const sql = readFileSync(FILE, 'utf8');
    expect(sql).toMatch(/create table if not exists public\.building_types/);
    expect(sql).toMatch(/create table if not exists public\.plot_designs/);
    expect(sql).toMatch(/create policy "read plot designs" on public\.plot_designs for select to anon, authenticated using \(true\)/);
    expect(sql).toMatch(/create or replace function public\.choose_building_type\(p_plot text, p_type text\) returns void/);
    expect(sql).toMatch(/grant execute on function public\.choose_building_type\(text, text\) to authenticated/);
    expect(sql).toMatch(/revoke all on function public\.choose_building_type\(text, text\) from public/);
    expect(sql).not.toMatch(/create policy "[^"]*" on public\.plot_designs for (insert|update|delete|all)/);
    expect(sql).toMatch(/'plot_designs', 'floor_plans', 'office_layouts'\]/);
    for (const code of ["'locked'", "'floors'", "'no_space'", "'funds'", "'bad_input'"]) expect(sql.slice(sql.indexOf('function public.choose_building_type'))).toContain(`raise exception ${code}`);
  });

  it('clears a plot\'s design when nobody holds it any more', () => {
    const sql = readFileSync(FILE, 'utf8');
    expect(sql).toMatch(/create or replace function public\.clear_empty_designs\(\)/);
    const settle = sql.slice(sql.indexOf('function public.settle_expired'), sql.indexOf('function public.me_startup'));
    expect(settle).toContain('clear_empty_designs()');
    const end = sql.slice(sql.indexOf('function public.end_booking'), sql.indexOf('function public.buy_item'));
    expect(end).toContain('clear_empty_designs()');
  });

  it('book_space uses the plot\'s own floors and multiplier, and the old ground / first strings are converted', () => {
    const sql = readFileSync(FILE, 'utf8');
    const book = sql.slice(sql.indexOf('function public.book_space'), sql.indexOf('function public.renew_booking'));
    expect(book).toContain('plot_floors(p_plot)');
    expect(book).toContain('plot_mult(p_plot)');
    expect(book).not.toContain("space >= 2");
    expect(sql).toMatch(/update public\.bookings set space = 'floor:0' where space = 'ground'/);
    expect(sql).toMatch(/update public\.bookings set space = 'floor:1' where space = 'first'/);
  });

  it('book_space reads the plot floors only after it holds the plot lock', () => {
    const sql = readFileSync(FILE, 'utf8');
    const start = sql.indexOf('function public.book_space');
    expect(start).toBeGreaterThan(-1);
    const body = sql.slice(start, sql.indexOf('create or replace function', start + 10));
    const lock = body.indexOf("hashtext('plot:'");
    expect(lock).toBeGreaterThan(-1);
    expect(body.indexOf('plot_floors(p_plot)')).toBeGreaterThan(lock);
  });
  it('puts the room rules in the generated block: kinds, sizes, fee, limits and the usable area of every type', () => {
    const gen = generatedSql();
    for (const k of ROOM_KINDS) expect(gen).toContain(`('${k.id}')`);
    expect((gen.match(/insert into public\.room_kinds[\s\S]*?on conflict/)?.[0].match(/\('[a-z-]+'\)/g) ?? []).length).toBe(12);
    expect(gen).toContain(`select ${ROOM_FEE} \$\$`);
    expect(gen).toContain('select array[12, 6]');
    expect(gen).toContain("when 'S' then 16 when 'M' then 24 when 'L' then 48");
    const area = gen.slice(gen.indexOf('insert into public.type_floor_area'));
    for (const t of BUILDING_TYPES) expect(area).toContain(`('${t.id}', ${Number(usableArea(t).toFixed(4))})`);
  });

  it('defines floor_plans, save_floor_plan and the clearing', () => {
    const sql = readFileSync(FILE, 'utf8');
    expect(sql).toMatch(/create table if not exists public\.floor_plans/);
    expect(sql).toMatch(/create policy "read floor plans" on public\.floor_plans for select to anon, authenticated using \(true\)/);
    expect(sql).not.toMatch(/create policy "[^"]*" on public\.floor_plans for (insert|update|delete|all)/);
    expect(sql).toMatch(/grant execute on function public\.save_floor_plan\(text, int, jsonb\) to authenticated/);
    expect(sql).toMatch(/revoke all on function public\.save_floor_plan\(text, int, jsonb\) from public/);
    expect(sql).toMatch(/'plot_designs', 'floor_plans', 'office_layouts'\]/);
    const fn = sql.slice(sql.indexOf('function public.save_floor_plan'), sql.indexOf('function public.buy_item'));
    for (const code of ['no_space', 'bad_input', 'too_many', 'too_big', 'no_washroom', 'funds']) expect(fn).toContain(`raise exception '${code}'`);
    expect(fn).toContain("'build', 'fitout:' || p_plot || ':' || p_floor");
    const choose = sql.slice(sql.indexOf('function public.choose_building_type'), sql.indexOf('function public.save_floor_plan'));
    expect(choose).toContain('delete from floor_plans where plot_id = p_plot');
    const clear = sql.slice(sql.indexOf('function public.clear_empty_designs'), sql.indexOf('function public.settle_expired'));
    expect(clear).toContain('delete from floor_plans');
  });
});
