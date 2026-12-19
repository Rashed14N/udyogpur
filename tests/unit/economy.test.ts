import { describe, expect, it } from 'vitest';
import { BUILDING_TYPES, DEFAULT_TYPE_ID, MAIN_STREET_SHELL, typeById } from '../../src/economy/buildingTypes';
import { CATALOG, bookingCost, floorSpace, isSpace, rentFor, spaceFloor, spacesOf } from '../../src/economy/catalog';
import { addMonths, dhakaToday, monthsLeft } from '../../src/economy/time';
import { renderAgreement, spaceText, type AgreementSnapshot } from '../../src/economy/agreement';

const snap: AgreementSnapshot = {
  no: 'UCC-2026-000007', kind: 'new', startup: 'Cha Bari', founder: 'Rafi Ahmed', plot: 'N-01', space: 'whole', months: 6,
  starts: '2026-12-18', ends: '2027-06-18', rent: 2000, deposit: 2000, total: 14000, signedName: 'Rafi Ahmed', signedAt: '2026-12-18T09:00:00.000Z', version: 1,
};

describe('Udyog Coin prices', () => {
  const def = typeById(DEFAULT_TYPE_ID)!;
  it('keeps today\'s prices for the default type, and doubles them on Main Street', () => {
    expect(rentFor({ street: false }, def, 'floor:0')).toBe(1200);
    expect(rentFor({ street: false }, def, 'whole')).toBe(2000);
    expect(rentFor({ street: true }, MAIN_STREET_SHELL, 'whole')).toBe(4000);
    expect(rentFor({ street: true }, MAIN_STREET_SHELL, 'floor:1')).toBe(2400);
  });
  it('prices a whole building at 1,000 x floors x multiplier', () => {
    for (const t of BUILDING_TYPES) expect(rentFor({ street: false }, t, 'whole'), t.id).toBe(1000 * t.floors * t.rentMultiplier);
  });
  it('is a whole number of coins for every type and space', () => {
    for (const t of BUILDING_TYPES) for (const sp of spacesOf(t)) expect(Number.isInteger(rentFor({ street: false }, t, sp)), `${t.id} ${sp}`).toBe(true);
  });
  it('lists a floor for each storey, then the whole building', () => {
    expect(spacesOf(typeById('glass-2')!)).toEqual(['floor:0', 'floor:1', 'whole']);
    expect(spacesOf(typeById('mall-5')!).length).toBe(16);
  });
  it('reads and writes floor spaces', () => {
    expect(floorSpace(3)).toBe('floor:3');
    expect(spaceFloor('floor:14')).toBe(14);
    expect(spaceFloor('whole')).toBeNull();
    expect(isSpace('floor:14')).toBe(true);
    expect(isSpace('floor:15')).toBe(false);
    expect(isSpace('ground')).toBe(false);
  });
  it('takes the whole term upfront plus one month as deposit', () => {
    expect(bookingCost({ street: false }, def, 'whole', 6)).toEqual({ rent: 2000, deposit: 2000, total: 14000 });
  });
  it('has furniture, tech and services in the market, each with a Bangla name and a price', () => {
    for (const kind of ['furniture', 'tech', 'service'] as const) expect(CATALOG.filter((i) => i.kind === kind).length).toBeGreaterThanOrEqual(8);
    for (const i of CATALOG) {
      expect(i.bn).toMatch(/[ঀ-৿]/);
      expect(i.price).toBeGreaterThanOrEqual(80);
      expect(i.price).toBeLessThanOrEqual(1500);
    }
    expect(new Set(CATALOG.map((i) => i.id)).size).toBe(CATALOG.length);
  });
});

describe('space names', () => {
  it('names floors and the whole building in both languages', () => {
    expect(spaceText('floor:0', 2, 'en')).toBe('the ground floor');
    expect(spaceText('floor:3', 4, 'en')).toBe('the third floor');
    expect(spaceText('floor:1', 2, 'bn')).toBe('দোতলা');
    expect(spaceText('whole', 15, 'en')).toBe('the whole building (15 floors)');
    expect(spaceText('whole', 15, 'bn')).toBe('পুরো ভবন (১৫ তলা)');
  });
  it('still reads agreements signed as ground and first, before floors had numbers', () => {
    expect(spaceText('ground' as never, 2, 'en')).toBe('the ground floor');
    expect(spaceText('first' as never, 2, 'bn')).toBe('দোতলা');
  });
});

describe('Dhaka dates', () => {
  it('uses Dhaka time for today', () => {
    expect(dhakaToday(Date.parse('2026-12-18T19:30:00Z'))).toBe('2026-12-19'); // 01:30 in Dhaka
  });
  it('counts the months left, a part month as a whole one', () => {
    expect(monthsLeft('2026-12-19', '2026-12-22')).toBe(1);
    expect(monthsLeft('2026-12-19', '2027-06-19')).toBe(6);
    expect(monthsLeft('2026-12-19', '2027-06-20')).toBe(7);
    expect(monthsLeft('2026-01-31', '2026-02-28')).toBe(1);
    expect(monthsLeft('2026-12-19', '2026-12-19')).toBe(0);
    expect(monthsLeft('2026-12-19', '2026-11-01')).toBe(0);
  });
  it('adds calendar months like the database does', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2026-12-18', 12)).toBe('2027-12-18');
  });
});

describe('the agreement', () => {
  for (const l of ['en', 'bn'] as const) {
    it(`reads complete in ${l}`, () => {
      const r = renderAgreement(snap, l);
      const all = [r.title, r.intro, ...r.rows.flat(), ...r.clauses, r.signature].join('\n');
      expect(all).toContain('UCC-2026-000007');
      expect(all).toContain('Cha Bari');
      expect(all).toContain('Rafi Ahmed');
      expect(all).toContain('N-01');
      expect(r.clauses.length).toBeGreaterThanOrEqual(8);
      if (l === 'bn') expect(all).toMatch(/১৪,০০০/);
      else expect(all).toContain('14,000');
    });
  }
});
