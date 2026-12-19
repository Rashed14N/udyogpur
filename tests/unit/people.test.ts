import { describe, expect, it } from 'vitest';
import { PEOPLE, PLAYER_LOOKS, placePeople, playerLook } from '../../src/config/people';
import { onPavement, roadAt } from '../../src/config/cityPlan';
import { BUILDING_LINE_Z, STREET } from '../../src/config/dimensions';
import { PARK, SEATS, inPark } from '../../src/config/park';

const BANGLA = /[\u0980-\u09FF]/;

describe('people of Udyogpur', () => {
  it('has 50 people with unique ids: 34 viral creators, 8 scientists, 8 billionaires', () => {
    expect(PEOPLE).toHaveLength(50);
    expect(new Set(PEOPLE.map((p) => p.id)).size).toBe(50);
    const count = (c: string) => PEOPLE.filter((p) => p.category === c).length;
    expect([count('viral'), count('scientist'), count('billionaire')]).toEqual([34, 8, 8]);
  });

  it('gives everyone a name, a role and a line in English and Bangla', () => {
    for (const p of PEOPLE) {
      for (const s of [p.en, p.roleEn, p.lineEn]) expect(s.trim().length, p.id).toBeGreaterThan(1);
      for (const s of [p.bn, p.roleBn, p.lineBn]) expect(s, p.id).toMatch(BANGLA);
    }
  });

  it('keeps bodies in human proportions', () => {
    for (const p of [...PEOPLE.map((x) => x.look), ...PLAYER_LOOKS.map((x) => x.look)]) {
      expect(p.h).toBeGreaterThanOrEqual(1.45);
      expect(p.h).toBeLessThanOrEqual(1.9);
      expect(p.build).toBeGreaterThanOrEqual(0.8);
      expect(p.build).toBeLessThanOrEqual(1.3);
    }
  });

  it('places everyone on a pavement, never on a road, inside their walking range', () => {
    const spots = placePeople();
    expect(spots).toHaveLength(PEOPLE.length);
    spots.forEach((s, i) => {
      const p = PEOPLE[i];
      expect(s.x0, p.id).toBeLessThanOrEqual(s.x + 1e-9);
      expect(s.x1, p.id).toBeGreaterThanOrEqual(s.x - 1e-9);
      for (const x of [s.x, s.x0, s.x1]) {
        if (p.spot === 'park') {
          expect(inPark(x, s.z), p.id).toBe(true);
          expect(Math.hypot(x - PARK.pond.x, s.z - PARK.pond.z), p.id).toBeGreaterThan(PARK.pond.r + 1);
        } else if (p.spot === 'main') {
          expect(Math.abs(x), p.id).toBeLessThanOrEqual(STREET.LENGTH / 2);
          expect(Math.abs(s.z), p.id).toBeGreaterThan(STREET.ROAD_HALF_WIDTH + 2);
          expect(Math.abs(s.z), p.id).toBeLessThan(BUILDING_LINE_Z);
        } else {
          expect(onPavement(x, s.z), `${p.id} at ${x},${s.z}`).toBe(true);
          expect(roadAt(x, s.z), p.id).toBeUndefined();
        }
      }
      if (p.mode !== 'walk') expect(s.x0).toBe(s.x1);
      // Sitting happens only on park benches.
      if (p.mode === 'sit') {
        expect(p.spot, p.id).toBe('park');
        expect(s.seat, p.id).toBeDefined();
        expect(SEATS[s.seat!].x).toBeCloseTo(s.x);
      }
    });
  });

  it('seats the park sitters on different seats', () => {
    const seats = placePeople().flatMap((s) => (s.seat === undefined ? [] : [s.seat]));
    expect(seats.length).toBeGreaterThanOrEqual(6);
    expect(new Set(seats).size).toBe(seats.length);
  });

  it('has six looks for the visitor and falls back to the first', () => {
    expect(new Set(PLAYER_LOOKS.map((l) => l.id)).size).toBe(6);
    expect(playerLook('nobody')).toBe(PLAYER_LOOKS[0].look);
    for (const l of PLAYER_LOOKS) expect(l.bn).toMatch(BANGLA);
  });
});
