import { describe, expect, it } from 'vitest';
import {
  APARTMENTS,
  CRIME_LIMITS,
  SEEDED_CASES,
  SEEDED_GIGS,
  apartmentDeposit,
  calcStealAmount,
  canPickpocket,
  canPostGig,
  canRentApartment,
} from '../../src/life/systems';

describe('housing & rent rules (Stage 5)', () => {
  it('requires deposit (2 days) + first day rent and blocks second lease', () => {
    const unit = APARTMENTS[0];
    expect(apartmentDeposit(unit.dailyRent)).toBe(unit.dailyRent * 2);
    expect(canRentApartment(unit, 50, null)).toEqual({ ok: false, code: 'funds' });
    expect(canRentApartment(unit, 500, 'apt-r204')).toEqual({ ok: false, code: 'has_home' });
    expect(canRentApartment(unit, 500, null)).toEqual({ ok: true, deposit: 90, totalDue: 135 });
  });
});

describe('police & theft limits (Stage 8)', () => {
  it('caps steal amount, protects safe zones, and enforces 1-hour victim cooldown', () => {
    expect(calcStealAmount(1000, 0.2)).toBe(200);
    expect(calcStealAmount(5000, 0.5)).toBe(CRIME_LIMITS.MAX_STEAL_UC);
    expect(canPickpocket(null, 10000, true)).toBe(false);
    expect(canPickpocket(1000, 1000 + 5000, false)).toBe(false);
    expect(canPickpocket(1000, 1000 + CRIME_LIMITS.VICTIM_COOLDOWN_MS, false)).toBe(true);
    expect(SEEDED_CASES.length).toBeGreaterThanOrEqual(2);
  });
});

describe('freelance escrow rules (Stage 9)', () => {
  it('validates gig price range and bank escrow funds', () => {
    expect(canPostGig(10, 500)).toEqual({ ok: false, code: 'bad_input' });
    expect(canPostGig(600, 500)).toEqual({ ok: false, code: 'funds' });
    expect(canPostGig(150, 500)).toEqual({ ok: true });
    expect(SEEDED_GIGS.every((g) => g.escrowHeld)).toBe(true);
  });
});
