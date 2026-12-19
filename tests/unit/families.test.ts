import { describe, expect, it } from 'vitest';
import { BUILDING_TYPES, FAMILIES, YARD } from '../../src/economy/buildingTypes';
import { familyExterior } from '../../src/world/families/exterior';
import { layoutFor, visibleFloors } from '../../src/world/typedLayout';
import { findCoplanarOverlaps } from './helpers/coplanar';

const all = BUILDING_TYPES.map((t) => ({ t, ext: familyExterior(t, '#2d7fd6') }));

describe('building exteriors', () => {
  it('finds a coplanar pair (the helper itself works)', () => {
    const a = { m: 'a', size: [2, 2, 2] as [number, number, number], pos: [0, 0, 0] as [number, number, number] };
    const b = { m: 'b', size: [1, 1, 1] as [number, number, number], pos: [0.5, 0, 0] as [number, number, number] };
    expect(findCoplanarOverlaps([a, b]).length).toBe(1); // both +x faces at x = 1
    const c = { m: 'b', size: [1, 1, 1] as [number, number, number], pos: [1.5, 0, 0] as [number, number, number] };
    expect(findCoplanarOverlaps([a, { ...c, m: 'c' }])).toEqual([]); // touching back to back is fine
  });

  it("every type's exterior fits its footprint and the yard", () => {
    for (const { t, ext } of all) {
      const { w, d } = t.footprint;
      for (const b of ext.boxes) {
        const [x, y, z] = b.pos;
        const [sw, sh, sd] = b.size;
        expect(x - sw / 2, `${t.id} ${b.m} left`).toBeGreaterThanOrEqual(-w / 2 - 1.2);
        expect(x + sw / 2, `${t.id} ${b.m} right`).toBeLessThanOrEqual(w / 2 + 1.2);
        expect(z + sd / 2, `${t.id} ${b.m} front`).toBeLessThanOrEqual(YARD);
        expect(z - sd / 2, `${t.id} ${b.m} back`).toBeGreaterThanOrEqual(-d - 1.2);
        expect(y - sh / 2, `${t.id} ${b.m} below ground`).toBeGreaterThanOrEqual(-0.01);
      }
    }
  });

  it('keeps a 2.0 m entrance gap at the front of the ground floor', () => {
    for (const { t, ext } of all) {
      for (const b of ext.boxes) {
        if (!b.solid) continue;
        const hitsGap = Math.abs(b.pos[0]) - b.size[0] / 2 < 1 && b.pos[1] - b.size[1] / 2 < 2.3 && b.pos[2] + b.size[2] / 2 > -0.3 && b.layer === 'deco';
        expect(hitsGap, `${t.id}: ${b.m} blocks the door`).toBe(false);
      }
    }
  });

  it('has no two parts of different materials coplanar and overlapping', () => {
    for (const { t, ext } of all) {
      const bad = findCoplanarOverlaps(ext.boxes.map((b) => ({ m: b.m, size: b.size, pos: b.pos, rot: b.rot })));
      expect(bad.map((p) => `${p[0].m}/${p[1].m} ${p[2]}`), t.id).toEqual([]);
    }
  });

  it('stays within 12 materials and a sane number of boxes', () => {
    for (const { t, ext } of all) {
      expect(new Set(ext.boxes.map((b) => b.m)).size, t.id).toBeLessThanOrEqual(12);
      expect(ext.boxes.length, t.id).toBeLessThanOrEqual(900);
    }
  });

  it('never shows more than 5 floors at a time, even on a 15-floor mall', () => {
    for (const at of [null, 0, 1, 7, 14]) expect(visibleFloors(15, at).size).toBeLessThanOrEqual(5);
  });

  it("puts the mall's atrium inside the footprint and clear of the stair and the lift", () => {
    for (const t of BUILDING_TYPES.filter((x) => x.family === 'mall')) {
      const l = layoutFor(t);
      const a = l.atrium!;
      expect(a.x0, t.id).toBeGreaterThanOrEqual(l.x0 + 2);
      expect(a.x1, t.id).toBeLessThanOrEqual(l.x1 - 2);
      expect(a.z0, t.id).toBeGreaterThanOrEqual(l.zBack + 2);
      expect(a.z1, t.id).toBeLessThanOrEqual(l.zFront - 2);
      for (const r of [l.tower!.rect, l.lift?.rect].filter(Boolean)) {
        const o = r as { x0: number; x1: number; z0: number; z1: number };
        expect(a.x0 < o.x1 && o.x0 < a.x1 && a.z0 < o.z1 && o.z0 < a.z1, t.id).toBe(false);
      }
    }
  });

  it('gives every family a look of its own', () => {
    const sets = FAMILIES.map((f) => {
      const t = BUILDING_TYPES.find((x) => x.family === f.id && x.model === 5)!;
      return [...new Set(familyExterior(t, '#2d7fd6').boxes.map((b) => b.m))].sort().join(',');
    });
    expect(new Set(sets).size).toBe(FAMILIES.length);
  });

  it('puts a Super Mall tower on a podium from 10 floors', () => {
    const small = familyExterior(BUILDING_TYPES.find((t) => t.id === 'mall-1')!, '#2d7fd6');
    const big = familyExterior(BUILDING_TYPES.find((t) => t.id === 'mall-5')!, '#2d7fd6');
    const wide = (e: typeof small, w: number) => e.boxes.some((b) => b.layer === 'body' && b.size[0] >= w - 0.01 && b.pos[1] - b.size[1] / 2 < 1);
    const mall5 = BUILDING_TYPES.find((t) => t.id === 'mall-5')!.footprint.w;
    expect(wide(big, mall5)).toBe(true); // the podium takes the full width
    // above the podium the body is inset by 2 m each side
    const top = big.boxes.filter((b) => b.layer === 'body' && b.pos[1] - b.size[1] / 2 >= 2 * 3.9 - 0.01);
    expect(top.length).toBeGreaterThan(0);
    expect(Math.max(...top.map((b) => b.size[0]))).toBeLessThanOrEqual(mall5 - 4 + 0.2);
    expect(small.boxes.every((b) => b.layer !== 'body' || b.size[0] <= mall5)).toBe(true);
  });
});
