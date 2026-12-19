import { describe, expect, it } from 'vitest';
import { BUILDING_TYPES } from '../../src/economy/buildingTypes';
import { ADMIN, BANK, CIVIC, NORTH_HEDGE_GAPS, STATIONS, civicAt, civicFloorY, hedgeRuns } from '../../src/config/civic';
import { CENTRE } from '../../src/config/centre';
import { PARK, PLAZA_EDGE_Z } from '../../src/config/park';
import { BUILDING, STREET } from '../../src/config/dimensions';
import { KEEP_OUT, MAIN_STREET_SLOTS, PLOTS, ROADS, mainStreetSlot, plotRect, roadRect } from '../../src/config/cityPlan';

type R = { x0: number; x1: number; z0: number; z1: number };
const overlap = (a: R, b: R) => a.x0 < b.x1 && a.x1 > b.x0 && a.z0 < b.z1 && a.z1 > b.z0;
const inside = (a: R, b: R) => a.x0 >= b.x0 && a.x1 <= b.x1 && a.z0 >= b.z0 && a.z1 <= b.z1;

describe('the civic row', () => {
  it('stands side by side, west to east, on the City Center\'s line', () => {
    expect(CIVIC.map((b) => b.id)).toEqual(['admin', 'centre', 'bank']);
    for (const b of CIVIC) {
      expect(b.z0).toBe(-72);
      expect(b.z1).toBe(-44);
    }
    for (let i = 1; i < CIVIC.length; i++) expect(CIVIC[i].x0 - CIVIC[i - 1].x1).toBeGreaterThanOrEqual(6);
    const c = CIVIC[1];
    expect([c.x0, c.x1, c.z0, c.z1, c.floors, c.floorH, c.gate.x, c.door.x]).toEqual([CENTRE.x0, CENTRE.x1, CENTRE.z0, CENTRE.z1, CENTRE.floors, CENTRE.floorH, CENTRE.gate.x, CENTRE.door.x]);
  });

  it('stays in the civic keep-out zone, clear of every road, plot and the park', () => {
    const zone = KEEP_OUT.find((k) => k.id === 'civic')!;
    for (const b of CIVIC) {
      const box = { x0: b.x0, x1: b.x1, z0: b.z0, z1: b.forecourt.z1 };
      expect(inside(box, zone), b.id).toBe(true);
      expect(b.forecourt.z1).toBe(-PLAZA_EDGE_Z);
      expect(b.forecourt.z0).toBe(b.z1);
      for (const r of ROADS) expect(overlap(box, roadRect(r)), `${b.id} / ${r.name.en}`).toBe(false);
      for (const p of PLOTS) expect(overlap(box, plotRect(p)), `${b.id} / ${p.id}`).toBe(false);
      expect(overlap(box, PARK)).toBe(false);
    }
  });

  it('has every gate in a lane between two north Main Street places, inside its own forecourt', () => {
    for (const b of CIVIC) {
      const g0 = b.gate.x - b.gate.w / 2;
      const g1 = b.gate.x + b.gate.w / 2;
      expect(Math.abs(b.gate.x) + b.gate.w / 2).toBeLessThan(STREET.LENGTH / 2);
      for (let i = 0; i < MAIN_STREET_SLOTS; i++) {
        const s = mainStreetSlot(i);
        if (!s.north) continue;
        expect(g1 <= s.x - BUILDING.WIDTH / 2 || g0 >= s.x + BUILDING.WIDTH / 2, `${b.id} slot ${i}`).toBe(true);
      }
      expect(g0).toBeGreaterThanOrEqual(b.forecourt.x0);
      expect(g1).toBeLessThanOrEqual(b.forecourt.x1);
    }
    expect(NORTH_HEDGE_GAPS).toHaveLength(3);
    for (let i = 1; i < NORTH_HEDGE_GAPS.length; i++) expect(NORTH_HEDGE_GAPS[i].x0).toBeGreaterThan(NORTH_HEDGE_GAPS[i - 1].x1);
  });

  it('puts every counter inside its own building, on a real floor, clear of its lift', () => {
    for (const s of STATIONS) {
      const b = CIVIC.find((c) => c.id === s.building)!;
      expect(s.x > b.x0 + 2 && s.x < b.x1 - 2 && s.z > b.z0 && s.z < b.z1, `${s.id}`).toBe(true);
      expect(s.floor).toBeGreaterThanOrEqual(0);
      expect(s.floor).toBeLessThan(b.floors);
      if (s.id !== 'lift' && b.lift) expect(Math.abs(s.x - b.lift.x) > b.lift.w / 2 + 2 || Math.abs(s.z - b.lift.z) > b.lift.d / 2 + 2, s.id).toBe(true);
    }
    const at = (id: string, building: string) => STATIONS.filter((s) => s.id === id && s.building === building).map((s) => s.floor);
    expect(at('choose-type', 'admin')).toEqual([0]);
    expect(at('design-rooms', 'admin')).toEqual([1]);
    expect(at('lift', 'admin')).toEqual([0, 1]);
    for (const id of ['balance', 'statement', 'daily']) expect(at(id, 'bank')).toEqual([0]);
    expect(at('lift', 'bank')).toEqual([]);
    expect(BANK.lift).toBeNull();
    expect(STATIONS.some((s) => (s.id as string) === 'wallet')).toBe(false);
    for (const a of STATIONS) for (const b of STATIONS) {
      if (a === b || a.building !== b.building || a.floor !== b.floor || a.id === 'lift' || b.id === 'lift' || a.id === 'type-card' || b.id === 'type-card') continue;
      expect(Math.hypot(a.x - b.x, a.z - b.z), `${a.id} / ${b.id}`).toBeGreaterThanOrEqual(4);
    }
  });

  it('knows which building and floor you are on', () => {
    const at = (x: number, y: number, z: number) => {
      const r = civicAt(x, y, z);
      return r && [r.building.id, r.floor];
    };
    expect(at(-44, ADMIN.y0, -60)).toEqual(['admin', 0]);
    expect(at(-44, civicFloorY(ADMIN, 1) + 0.1, -60)).toEqual(['admin', 1]);
    expect(at(44, BANK.y0, -60)).toEqual(['bank', 0]);
    expect(at(0, 0.15, -60)).toEqual(['centre', 0]);
    expect(at(0, 0, -30)).toBeNull();
  });

  it('cuts the north hedge at every gate and nowhere else', () => {
    const runs = hedgeRuns(NORTH_HEDGE_GAPS, STREET.LENGTH);
    let covered = 0;
    for (const [a, b] of runs) {
      expect(b).toBeGreaterThan(a);
      covered += b - a;
      for (const g of NORTH_HEDGE_GAPS) expect(b <= g.x0 || a >= g.x1).toBe(true);
    }
    const gaps = NORTH_HEDGE_GAPS.reduce((s, g) => s + g.x1 - g.x0, 0);
    expect(covered + gaps).toBeCloseTo(STREET.LENGTH, 9);
    expect(runs[0][0]).toBe(-STREET.LENGTH / 2);
    expect(runs[runs.length - 1][1]).toBe(STREET.LENGTH / 2);
  });
});

describe('the Design Gallery', () => {
  const g = ADMIN.gallery!;
  const counters = STATIONS.filter((s) => s.building === 'admin' && s.floor === 0 && s.id !== 'lift' && s.id !== 'type-card');
  it('has 30 plinths, one per type, inside the Admin ground floor', () => {
    expect(g).toHaveLength(30);
    expect(new Set(g.map((p) => p.typeId))).toEqual(new Set(BUILDING_TYPES.map((x) => x.id)));
    for (const p of g) expect(p.x > ADMIN.x0 + 1.5 && p.x < ADMIN.x1 - 1.5 && p.z > ADMIN.z0 + 1.5 && p.z < ADMIN.z1 - 1.5, p.typeId).toBe(true);
  });
  it('forms six rows of five, models 1 to 5 left to right, the mall at the back', () => {
    const rows = [...new Set(g.map((p) => p.z))].sort((a, b) => b - a);
    expect(rows).toHaveLength(6);
    rows.forEach((z) => {
      const row = g.filter((p) => p.z === z).sort((a, b) => a.x - b.x);
      expect(row).toHaveLength(5);
      expect(row.map((p) => p.typeId.split('-')[1])).toEqual(['1', '2', '3', '4', '5']);
      expect(new Set(row.map((p) => p.typeId.split('-')[0])).size).toBe(1);
    });
    expect(g.find((p) => p.z === rows[5])!.typeId.startsWith('mall')).toBe(true);
  });
  it('keeps 1.2 m clear of every counter and the lift, and plinths 1.2 m apart', () => {
    const half = 0.8;
    for (const p of g) {
      for (const c of counters) expect(Math.abs(p.x - c.x) > 1.7 + half + 1.2 || Math.abs(p.z - c.z) > 0.35 + half + 1.2, `${p.typeId} / ${c.id}`).toBe(true);
      const l = ADMIN.lift!;
      expect(Math.abs(p.x - l.x) > l.w / 2 + half + 1.2 || Math.abs(p.z - l.z) > l.d / 2 + half + 1.2, `${p.typeId} / lift`).toBe(true);
      for (const q of g) if (q !== p) expect(Math.abs(p.x - q.x) >= 2 * half + 1.2 || Math.abs(p.z - q.z) >= 2 * half + 1.2, `${p.typeId} / ${q.typeId}`).toBe(true);
    }
  });
  it('gives every plinth a station and keeps a path from the door to each row', () => {
    const cards = STATIONS.filter((s) => s.id === 'type-card');
    expect(cards.map((s) => s.typeId).sort()).toEqual(g.map((p) => p.typeId).sort());
    // There is a lane (at least 1.2 m wide) between two columns, clear of every plinth, from the door's side to the back row.
    const xs = [...new Set(g.map((p) => p.x))].sort((a, b) => a - b);
    const lane = xs.some((x, i) => i < xs.length - 1 && xs[i + 1] - x - 1.6 >= 1.2);
    expect(lane).toBe(true);
    const front = Math.max(...g.map((p) => p.z));
    expect(ADMIN.z1 - front).toBeGreaterThan(3);
  });
});
