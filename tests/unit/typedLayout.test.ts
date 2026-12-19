import { describe, expect, it } from 'vitest';
import { BUILDING_TYPES, typeById } from '../../src/economy/buildingTypes';
import { FLOOR_PITCH, layoutFor, spotsFor, visibleFloors, type Rect } from '../../src/world/typedLayout';

const overlaps = (a: Rect, b: Rect) => a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1;
const inside = (r: Rect, o: Rect) => r.x0 >= o.x0 && r.x1 <= o.x1 && r.z0 >= o.z0 && r.z1 <= o.z1;

describe('typed building layout', () => {
  it('has a stair tower exactly when there is more than one floor, and a lift exactly above four', () => {
    for (const t of BUILDING_TYPES) {
      const l = layoutFor(t);
      expect(!!l.tower, t.id).toBe(t.floors > 1);
      expect(!!l.lift, t.id).toBe(t.floors > 4);
      expect(!!l.atrium, t.id).toBe(t.family === 'mall');
    }
  });

  it('keeps the tower, the lift and the atrium inside the footprint and apart', () => {
    for (const t of BUILDING_TYPES) {
      const l = layoutFor(t);
      const foot: Rect = { x0: l.x0, x1: l.x1, z0: l.zBack, z1: l.zFront };
      const parts = [l.tower?.rect, l.lift?.rect, l.atrium].filter((r): r is Rect => !!r);
      for (const r of parts) expect(inside(r, foot), t.id).toBe(true);
      for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) expect(overlaps(parts[i], parts[j]), `${t.id} ${i}/${j}`).toBe(false);
    }
  });

  it('puts the footprint inside the plot with the yard all round', () => {
    for (const t of BUILDING_TYPES) {
      const l = layoutFor(t);
      expect(l.zFront).toBe(-4);
      expect(l.x1 - l.x0).toBe(t.footprint.w);
      expect(l.zFront - l.zBack).toBe(t.footprint.d);
      expect(-l.zBack).toBeLessThanOrEqual(40 - 4);
    }
  });

  it('opens one stair hole per upper slab, over the flight that arrives there, and none at the roof', () => {
    const t = typeById('mall-5')!;
    const l = layoutFor(t);
    for (let level = 1; level < t.floors; level++) {
      const holes = l.holesAt(level);
      const stair = l.tower!.flights[level - 1].hole;
      expect(holes).toContainEqual(stair);
      expect(holes.length).toBe(1 + 1 + 1); // stair, lift, atrium
    }
    expect(l.holesAt(t.floors).length).toBe(0); // the roof
    expect(l.holesAt(0).length).toBe(0);
  });

  it('alternates the flights between the two columns, each starting where the last one ended', () => {
    const l = layoutFor(typeById('glass-5')!);
    const f = l.tower!.flights;
    expect(f.length).toBe(3);
    expect(f.map((x) => x.col)).toEqual(['A', 'B', 'A']);
    for (let k = 1; k < f.length; k++) expect(f[k].startZ).toBeCloseTo(f[k - 1].endZ, 5);
    expect(f[0].startZ).toBeGreaterThan(f[0].endZ); // A climbs towards the back
    expect(f[1].startZ).toBeLessThan(f[1].endZ); // B climbs towards the front
  });

  it('gives every floor a place to stand at the foot of the stair, inside the footprint', () => {
    for (const t of BUILDING_TYPES.filter((x) => x.floors > 1)) {
      const l = layoutFor(t);
      for (let f = 0; f < t.floors - 1; f++) {
        const p = l.stairFoot(f);
        expect(p.y).toBeCloseTo(f * FLOOR_PITCH, 5);
        expect(p.x).toBeGreaterThan(l.x0);
        expect(p.x).toBeLessThan(l.x1);
        expect(p.z).toBeGreaterThan(l.zBack);
        expect(p.z).toBeLessThan(l.zFront);
      }
    }
  });

  it('has a lift lobby on every floor of a tall building, clear of the stair, and none on a short one', () => {
    for (const t of BUILDING_TYPES) {
      const l = layoutFor(t);
      for (let f = 0; f < t.floors; f++) {
        const p = l.liftLobby(f);
        if (!l.lift) expect(p, t.id).toBeNull();
        else {
          expect(p!.y).toBeCloseTo(f * FLOOR_PITCH, 5);
          expect(overlaps({ x0: p!.x - 0.3, x1: p!.x + 0.3, z0: p!.z - 0.3, z1: p!.z + 0.3 }, l.tower!.rect), `${t.id} ${f}`).toBe(false);
          expect(inside({ x0: p!.x, x1: p!.x, z0: p!.z, z1: p!.z }, { x0: l.x0, x1: l.x1, z0: l.zBack, z1: l.zFront })).toBe(true);
        }
      }
    }
  });
});

describe('where things can stand on a floor', () => {
  it('keeps spots inside the footprint, clear of the tower, the lift, the atrium and each other, for every type and floor', () => {
    for (const t of BUILDING_TYPES) {
      const l = layoutFor(t);
      for (let f = 0; f < t.floors; f++) {
        const spots = spotsFor(t, f);
        expect(spots.length, `${t.id} ${f}`).toBeLessThanOrEqual(14);
        expect(spots.length, `${t.id} ${f}`).toBeGreaterThan(4);
        for (const [x, z] of spots) {
          const cell: Rect = { x0: x - 0.6, x1: x + 0.6, z0: z - 0.6, z1: z + 0.6 };
          expect(inside(cell, { x0: l.x0 + 0.3, x1: l.x1 - 0.3, z0: l.zBack + 0.3, z1: l.zFront - 0.3 }), `${t.id} ${f} in`).toBe(true);
          for (const r of [l.tower?.rect, l.lift?.rect, l.atrium]) if (r) expect(overlaps(cell, r), `${t.id} ${f}`).toBe(false);
          if (f === 0) expect(Math.abs(x) < 1.6 && z > l.zFront - 3.5, `${t.id} door`).toBe(false);
        }
        for (let i = 0; i < spots.length; i++) for (let j = i + 1; j < spots.length; j++) expect(Math.hypot(spots[i][0] - spots[j][0], spots[i][1] - spots[j][1]), t.id).toBeGreaterThanOrEqual(1.2);
      }
    }
  });
});

describe('which floors are drawn', () => {
  it('shows the floors within 2 of the visitor', () => {
    expect([...visibleFloors(15, 7)].sort((a, b) => a - b)).toEqual([5, 6, 7, 8, 9]);
    expect([...visibleFloors(15, 0)].sort((a, b) => a - b)).toEqual([0, 1, 2]);
    expect([...visibleFloors(15, 14)].sort((a, b) => a - b)).toEqual([12, 13, 14]);
  });
  it('shows the lobby and the two floors above it to a visitor outside, through the glass', () => {
    expect([...visibleFloors(15, null)].sort((a, b) => a - b)).toEqual([0, 1, 2]);
    expect([...visibleFloors(1, null)]).toEqual([0]);
  });

  it('lets you walk out of the stair tower on every floor you arrive at the back landing, in every type', () => {
    for (const t of BUILDING_TYPES) {
      const l = layoutFor(t);
      if (!l.tower) continue;
      for (let f = 1; f <= t.floors - 2; f++) {
        // Level f is reached at the back landing; flight f climbs on from there, so the way to the front is shut.
        if (f % 2 === 0) { expect(l.tower.sideDoorAt(f), `${t.id} ${f}`).toBe(false); continue; }
        expect(l.tower.sideDoorAt(f), `${t.id} ${f}`).toBe(true);
      }
      const d = l.tower.sideDoor;
      expect(d.z0, t.id).toBeGreaterThanOrEqual(l.tower.inner.z0);
      expect(d.z1, t.id).toBeLessThanOrEqual(l.tower.colA.z0); // inside the back landing
      if (l.lift) expect(overlaps({ x0: l.tower.rect.x0 - 0.1, x1: l.tower.rect.x0, z0: d.z0, z1: d.z1 }, l.lift.rect), t.id).toBe(false);
    }
  });
});
