-- =============================================================================
-- City Life — Stage 2: Live Jobs, Shifts, Energy & Daily Earning Band (RPCs)
-- Run this in Supabase SQL Editor after city_life_schema.sql.
-- Safe & idempotent: uses security definer + advisory locks.
-- =============================================================================

create or replace function public.life_complete_shift(
  p_base_pay int,
  p_energy_cost int default 15,
  p_xp_gain int default 25
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  pr life_progress;
  w life_wallets;
  band int := 1200;
  full_left int;
  paid int;
  safe_pay int;
  safe_cost int;
  safe_xp int;
begin
  if uid is null then raise exception 'no_profile'; end if;
  safe_pay := least(greatest(coalesce(p_base_pay, 0), 10), 400);
  safe_cost := least(greatest(coalesce(p_energy_cost, 15), 5), 50);
  safe_xp := least(greatest(coalesce(p_xp_gain, 25), 5), 100);

  perform pg_advisory_xact_lock(hashtext('life_wallet:' || uid::text));
  insert into life_progress (user_id) values (uid) on conflict (user_id) do nothing;
  select * into pr from life_progress where user_id = uid for update;
  if pr.job_id is null then raise exception 'no_job'; end if;
  if pr.energy < safe_cost then raise exception 'no_energy'; end if;

  select * into w from life_wallets where user_id = uid for update;
  if w.user_id is null then raise exception 'no_profile'; end if;

  -- Daily full-rate earning band (1,200 UC full rate, 50% after)
  if pr.earned_today >= band then
    paid := greatest(1, round(safe_pay * 0.5)::int);
  else
    full_left := band - pr.earned_today;
    if safe_pay <= full_left then
      paid := safe_pay;
    else
      paid := round(full_left + (safe_pay - full_left) * 0.5)::int;
    end if;
  end if;

  update life_progress
    set energy = pr.energy - safe_cost,
        xp = pr.xp + safe_xp,
        earned_today = pr.earned_today + paid,
        updated_at = now()
    where user_id = uid;

  update life_wallets
    set bank = w.bank + paid,
        updated_at = now()
    where user_id = uid;

  insert into life_ledger (user_id, bucket, amount, balance_after, kind, ref)
  values (uid, 'bank', paid, w.bank + paid, 'transfer_in', 'shift:' || pr.job_id);

  return jsonb_build_object('paid', paid, 'xpGain', safe_xp);
end $$;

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
  next_e := least(100, pr.energy + least(greatest(coalesce(p_gain, 30), 5), 50));
  update life_progress set energy = next_e, updated_at = now() where user_id = uid;
  return next_e;
end $$;

revoke all on function public.life_complete_shift(int, int, int) from public;
revoke all on function public.life_rest_energy(int) from public;
grant execute on function public.life_complete_shift(int, int, int) to authenticated;
grant execute on function public.life_rest_energy(int) to authenticated;
