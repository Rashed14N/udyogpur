import { describe, expect, it } from 'vitest';
import { APARTMENT_TYPES, APT_BUILDINGS, APT_UNITS } from '../../src/housing/aptCatalog';
import { MAX_FOOTPRINT } from '../../src/economy/buildingTypes';
import { furnishCommon, furnishUnit, styleFor, type Prop } from '../../src/housing/apartmentFurnish';
import { planBuilding, type LRect, type Unit } from '../../src/housing/apartmentPlan';
import type { Rect } from '../../src/world/typedLayout';

const E = 1e-6;
const overlap = (a: Rect, b: Rect) => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > E && Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0) > E;
const area = (r: Rect) => (r.x1 - r.x0) * (r.z1 - r.z0);
const inside = (a: Rect, o: Rect, m = 0) => a.x0 >= o.x0 - m - E && a.x1 <= o.x1 + m + E && a.z0 >= o.z0 - m - E && a.z1 <= o.z1 + m + E;

function footprint(p: Prop): Rect {
  const swap = Math.abs(Math.sin(p.yaw)) > 0.5;
  const ex = swap ? p.d : p.w;
  const ez = swap ? p.w : p.d;
  return { x0: p.x - ex / 2, x1: p.x + ex / 2, z0: p.z - ez / 2, z1: p.z + ez / 2 };
}

const FLAT = new Set(['rug', 'mat']);

describe('apartment plans: 40 building types', () => {
  it('has 40 types: the 30 originals and 10 new ones that fit a plot', () => {
    expect(APARTMENT_TYPES).toHaveLength(40);
    expect(new Set(APARTMENT_TYPES.map((x) => x.id)).size).toBe(40);
    for (const t of APARTMENT_TYPES) {
      expect(t.footprint.w).toBeLessThanOrEqual(MAX_FOOTPRINT.w);
      expect(t.footprint.d).toBeLessThanOrEqual(MAX_FOOTPRINT.d);
    }
  });

  it('stands 20 buildings on 20 different free plots, with unique rentable units', () => {
    expect(APT_BUILDINGS).toHaveLength(20);
    expect(new Set(APT_BUILDINGS.map((b) => b.plotId)).size).toBe(20);
    expect(new Set(APT_UNITS.map((u) => u.id)).size).toBe(APT_UNITS.length);
    expect(APT_UNITS.length).toBeGreaterThan(100);
    for (const u of APT_UNITS) expect(u.dailyRent).toBeGreaterThanOrEqual(20);
  });

  for (const type of APARTMENT_TYPES) {
    describe(type.id, () => {
      const plans = planBuilding(type);

      it('plans every floor', () => expect(plans).toHaveLength(type.floors));

      it('has apartments on every floor except a cramped mall floor', () => {
        const total = plans.reduce((n, p) => n + p.units.length, 0);
        expect(total).toBeGreaterThan(0);
        if (type.family !== 'mall') for (const p of plans) expect(p.units.length, `floor ${p.floor}`).toBeGreaterThan(0);
      });

      it('keeps units inside the interior, clear of each other, the common area, the cores and the holes', () => {
        for (const p of plans) {
          for (const u of p.units) {
            expect(inside(u.rect, p.interior), `${u.id} inside`).toBe(true);
            for (const c of p.common) expect(overlap(u.rect, c.rect), `${u.id} vs ${c.kind}`).toBe(false);
            for (const c of p.cores) expect(overlap(u.rect, c.rect), `${u.id} vs core`).toBe(false);
            for (const h of p.holes) expect(overlap(u.rect, h), `${u.id} vs hole`).toBe(false);
          }
          for (let i = 0; i < p.units.length; i++) for (let j = i + 1; j < p.units.length; j++) expect(overlap(p.units[i].rect, p.units[j].rect), `${p.units[i].id}/${p.units[j].id}`).toBe(false);
          for (let i = 0; i < p.common.length; i++) for (let j = i + 1; j < p.common.length; j++) expect(overlap(p.common[i].rect, p.common[j].rect), `${p.common[i].kind}/${p.common[j].kind}`).toBe(false);
        }
      });

      it('splits each apartment into rooms that exactly tile it', () => {
        for (const p of plans) {
          for (const u of p.units) {
            const sum = u.rooms.reduce((s, r) => s + area(r.rect), 0);
            expect(sum, `${u.id} area`).toBeCloseTo(area(u.rect), 4);
            for (const r of u.rooms) expect(inside(r.rect, u.rect), `${u.id} ${r.kind}`).toBe(true);
            for (let i = 0; i < u.rooms.length; i++) for (let j = i + 1; j < u.rooms.length; j++) expect(overlap(u.rooms[i].rect, u.rooms[j].rect), `${u.id} ${u.rooms[i].kind}/${u.rooms[j].kind}`).toBe(false);
          }
        }
      });

      it('gives each apartment a kitchen, bath, hall, living room and the right number of bedrooms', () => {
        for (const p of plans) {
          for (const u of p.units) {
            const k = (x: string) => u.rooms.filter((r) => r.kind === x).length;
            expect(k('kitchen')).toBe(1);
            expect(k('bath')).toBe(1);
            expect(k('hall')).toBe(1);
            expect(k('living')).toBe(1);
            expect(k('master') + k('bedroom'), `${u.id} bedrooms`).toBe(u.beds);
            for (const r of u.rooms) {
              const w = r.rect.x1 - r.rect.x0;
              const d = r.rect.z1 - r.rect.z0;
              if (r.kind === 'bedroom' || r.kind === 'master') expect(Math.min(w, d), `${u.id} ${r.name} narrow`).toBeGreaterThanOrEqual(2.9);
              if (r.kind === 'living') expect(Math.min(w, d), `${u.id} living narrow`).toBeGreaterThanOrEqual(2.1);
              expect(Math.min(w, d), `${u.id} ${r.name} too thin`).toBeGreaterThanOrEqual(1.55);
            }
          }
        }
      });

      it('connects every room to the entrance through door gaps', () => {
        for (const p of plans) for (const u of p.units) expect(reachable(u), `${u.id}`).toBe(u.rooms.length);
      });

      it('puts the entry door on the common area and gives it a hall behind it', () => {
        for (const p of plans) {
          for (const u of p.units) {
            const entry = u.doors.filter((d) => d.entry);
            expect(entry, u.id).toHaveLength(1);
            const e = entry[0];
            const mid = (e.g0 + e.g1) / 2;
            const probe: [number, number] = e.axis === 'z' ? [e.at - e.into[0] * 0.3, mid] : [mid, e.at - e.into[1] * 0.3];
            const out = p.common.some((c) => probe[0] > c.rect.x0 && probe[0] < c.rect.x1 && probe[1] > c.rect.z0 && probe[1] < c.rect.z1);
            expect(out, `${u.id} entry opens onto the common area`).toBe(true);
          }
        }
      });

      it('furnishes inside the apartment, with nothing overlapping', () => {
        for (const p of plans) {
          for (const u of p.units) {
            const props = furnishUnit(u, styleFor(type.family, u.id, type.id));
            expect(props.length, `${u.id} has furniture`).toBeGreaterThan(5);
            const solid = props.filter((x) => !x.mounted && !FLAT.has(x.kind));
            for (const x of props.filter((y) => !y.mounted)) expect(inside(footprint(x), u.rect), `${u.id} ${x.kind} inside`).toBe(true);
            for (let i = 0; i < solid.length; i++) for (let j = i + 1; j < solid.length; j++) expect(overlap(footprint(solid[i]), footprint(solid[j])), `${u.id} ${solid[i].kind}/${solid[j].kind}`).toBe(false);
            const kinds = new Set(props.map((x) => x.kind));
            expect(kinds.has('kitchenRun'), `${u.id} kitchen`).toBe(true);
            expect(kinds.has('toilet'), `${u.id} toilet`).toBe(true);
            expect(kinds.has('bed') || kinds.has('bedSingle'), `${u.id} bed`).toBe(true);
            const lv = u.rooms.find((r) => r.kind === 'living')!.local;
            if (Math.min(lv.u1 - lv.u0, lv.v1 - lv.v0) >= 3) expect(kinds.has('sofa'), `${u.id} sofa`).toBe(true);
          }
          furnishCommon(p, styleFor(type.family, 'c', type.id));
        }
      });
    });
  }
});

/** Rooms reachable from the hall through door gaps (count). */
function reachable(u: Unit): number {
  const side = (r: LRect, fixed: 'u' | 'v', at: number, a: number, b: number): boolean => {
    const t = 0.02;
    if (fixed === 'u') return (Math.abs(r.u0 - at) < t || Math.abs(r.u1 - at) < t) && Math.min(r.v1, b) - Math.max(r.v0, a) > 0.3;
    return (Math.abs(r.v0 - at) < t || Math.abs(r.v1 - at) < t) && Math.min(r.u1, b) - Math.max(r.u0, a) > 0.3;
  };
  const adj = u.rooms.map(() => new Set<number>());
  for (const d of u.ldoors) {
    if (d.fixed === 'u' && d.at === 0) continue; // entry
    const touching = u.rooms.map((r, i) => (side(r.local, d.fixed, d.at, d.a, d.b) ? i : -1)).filter((i) => i >= 0);
    for (const i of touching) for (const j of touching) if (i !== j) adj[i].add(j);
  }
  const start = u.rooms.findIndex((r) => r.kind === 'hall');
  const seen = new Set([start]);
  const q = [start];
  while (q.length) {
    const i = q.pop()!;
    for (const j of adj[i]) if (!seen.has(j)) { seen.add(j); q.push(j); }
  }
  return seen.size;
}
