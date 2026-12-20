import { describe, expect, it } from 'vitest';
import { BUILDING_TYPES } from '../../src/economy/buildingTypes';
import { CORRIDOR_W, ROOM_DIMS, roomArea, type RoomSpec } from '../../src/economy/rooms';
import { packFloor, usableArea } from '../../src/economy/roomPacker';
import { WALL, layoutFor, type Rect } from '../../src/world/typedLayout';

const hits = (a: Rect, b: Rect) => a.x0 < b.x1 - 1e-9 && b.x0 < a.x1 - 1e-9 && a.z0 < b.z1 - 1e-9 && b.z0 < a.z1 - 1e-9;
const area = (r: Rect) => (r.x1 - r.x0) * (r.z1 - r.z0);
const office = (size: 'S' | 'M' | 'L' = 'M'): RoomSpec => ({ kind: 'private-office', size });
const smallest = [...BUILDING_TYPES].sort((a, b) => a.footprint.w * a.footprint.d - b.footprint.w * b.footprint.d)[0];
const obstacles = (t: (typeof BUILDING_TYPES)[number]): Rect[] => {
  const l = layoutFor(t);
  return [l.tower?.rect, l.lift?.rect, l.atrium].filter((r): r is Rect => !!r);
};

/** The largest prefix of up to 4 M offices that fits. */
function pack4(t: (typeof BUILDING_TYPES)[number], floor: number) {
  for (let n = 4; n >= 0; n--) {
    const r = packFloor(t, floor, Array.from({ length: n }, () => office()));
    if (r.ok) return r.packing;
  }
  throw new Error('unreachable');
}

describe('packFloor', () => {
  it('is deterministic', () => {
    const rooms: RoomSpec[] = [office(), { kind: 'meeting', size: 'S' }, office('S'), { kind: 'lab', size: 'M' }];
    const t = BUILDING_TYPES[8];
    const a = packFloor(t, 0, rooms);
    const b = packFloor(t, 0, rooms);
    expect(a.ok && b.ok).toBe(true);
    if (a.ok && b.ok) {
      expect(a.packing.rooms).toEqual(b.packing.rooms);
      expect(a.packing.open).toEqual(b.packing.open);
      expect(a.packing.spots('open')).toEqual(b.packing.spots('open'));
    }
  });

  it('alternates sides, each side filling from the front wall towards the back', () => {
    const t = BUILDING_TYPES.find((x) => x.id === 'glass-5')!;
    const r = packFloor(t, 1, Array.from({ length: 6 }, () => office('S')));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    r.packing.rooms.forEach((p, i) => {
      expect(p.index).toBe(i);
      expect(p.side).toBe(i % 2 === 0 ? 'left' : 'right');
      expect(p.door.facing).toBe(p.side === 'left' ? 'right' : 'left');
      expect(p.rect.x1 <= -CORRIDOR_W / 2 || p.rect.x0 >= CORRIDOR_W / 2).toBe(true);
    });
    for (const side of ['left', 'right']) {
      const zs = r.packing.rooms.filter((p) => p.side === side).map((p) => p.rect.z1);
      expect(zs).toEqual([...zs].sort((a, b) => b - a));
    }
    expect(r.packing.rooms[0].rect.z1).toBeLessThanOrEqual(layoutFor(t).zFront - WALL);
  });

  it('keeps rooms clear of the stair, lift and atrium', () => {
    for (const t of BUILDING_TYPES) {
      for (const floor of new Set([0, 1, t.floors - 1])) {
        const p = pack4(t, floor);
        for (const room of p.rooms) for (const o of obstacles(t)) expect(hits(room.rect, o), `${t.id} f${floor}`).toBe(false);
      }
    }
  });

  it('keeps rooms at least 0.3 m clear of the atrium, so its railing and collider never meet a room wall', () => {
    const malls = BUILDING_TYPES.filter((t) => layoutFor(t).atrium);
    expect(malls.length).toBeGreaterThan(0);
    for (const t of malls) {
      const a = layoutFor(t).atrium!;
      const grown: Rect = { x0: a.x0 - 0.3, x1: a.x1 + 0.3, z0: a.z0 - 0.3, z1: a.z1 + 0.3 };
      for (const floor of new Set([0, 1, t.floors - 1])) {
        const p = pack4(t, floor);
        expect(p.rooms.length, `${t.id} f${floor}`).toBeGreaterThan(0);
        for (const room of p.rooms) expect(hits(room.rect, grown), `${t.id} f${floor} ${JSON.stringify(room.rect)}`).toBe(false);
      }
    }
  });

  it('packs at least some rooms in every type', () => {
    for (const t of BUILDING_TYPES) expect(pack4(t, 0).rooms.length, t.id).toBeGreaterThanOrEqual(2);
  });

  it('keeps the corridor and the entrance clear', () => {
    for (const t of BUILDING_TYPES) {
      const l = layoutFor(t);
      const p = pack4(t, 0);
      expect(p.corridor.x0).toBe(-CORRIDOR_W / 2);
      expect(p.corridor.x1).toBe(CORRIDOR_W / 2);
      expect(p.corridor.z1).toBeGreaterThanOrEqual(l.zFront - WALL - 1e-9);
      expect(p.corridor.z0).toBeLessThanOrEqual(l.zBack + WALL + 1e-9);
      for (const r of p.rooms) {
        expect(hits(r.rect, p.corridor), t.id).toBe(false);
        expect(hits(r.rect, { x0: -2.6, x1: 2.6, z0: l.zFront - 2, z1: l.zFront }), t.id).toBe(false);
      }
    }
  });

  it('never overlaps rooms and keeps them inside the walls', () => {
    for (const t of BUILDING_TYPES) {
      const l = layoutFor(t);
      const rooms = Array.from({ length: 12 }, (_, i): RoomSpec => ({ kind: 'lab', size: (['S', 'M', 'S', 'M', 'L'] as const)[i % 5] }));
      for (let n = 12; n >= 0; n--) {
        const r = packFloor(t, 1, rooms.slice(0, n));
        if (!r.ok) continue;
        const rs = r.packing.rooms;
        rs.forEach((a, i) => {
          expect(a.rect.x0).toBeGreaterThanOrEqual(l.x0 + WALL - 1e-9);
          expect(a.rect.x1).toBeLessThanOrEqual(l.x1 - WALL + 1e-9);
          expect(a.rect.z0).toBeGreaterThanOrEqual(l.zBack + WALL - 1e-9);
          expect(a.rect.z1).toBeLessThanOrEqual(l.zFront - WALL + 1e-9);
          const d = ROOM_DIMS[a.spec.size];
          expect(area(a.rect)).toBeCloseTo(d.depth * d.width, 6);
          rs.slice(i + 1).forEach((b) => expect(hits(a.rect, b.rect)).toBe(false));
        });
        break;
      }
    }
  });

  it('refuses what does not fit', () => {
    const r = packFloor(smallest, 0, Array.from({ length: 12 }, () => ({ kind: 'lab', size: 'L' }) as RoomSpec));
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.fail).toBeGreaterThanOrEqual(0);
    expect(r.fail).toBeLessThan(12);
    // the first room past capacity: everything before it fits, and it does not
    const before = packFloor(smallest, 0, Array.from({ length: r.fail }, () => ({ kind: 'lab', size: 'L' }) as RoomSpec));
    expect(before.ok).toBe(true);
    const upto = packFloor(smallest, 0, Array.from({ length: r.fail + 1 }, () => ({ kind: 'lab', size: 'L' }) as RoomSpec));
    expect(upto.ok).toBe(false);
  });

  it('turns the leftover into open area', () => {
    for (const t of BUILDING_TYPES) {
      const l = layoutFor(t);
      const p = pack4(t, 0);
      const blockers = [...p.rooms.map((r) => r.rect), p.corridor, ...obstacles(t)];
      p.open.forEach((o, i) => {
        expect(area(o)).toBeGreaterThan(0);
        blockers.forEach((b) => expect(hits(o, b), t.id).toBe(false));
        p.open.slice(i + 1).forEach((q) => expect(hits(o, q), t.id).toBe(false));
      });
      // every sampled point inside the walls is either open or blocked
      for (let x = l.x0 + WALL + 0.125; x < l.x1 - WALL; x += 0.5) {
        for (let z = l.zBack + WALL + 0.125; z < l.zFront - WALL; z += 0.5) {
          const inR = (r: Rect) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1;
          expect(p.open.some(inR) !== blockers.some(inR), `${t.id} ${x},${z}`).toBe(true);
        }
      }
    }
  });

  it('gives spots only inside rooms of the asked kind, 0.5 m from the walls', () => {
    const t = BUILDING_TYPES.find((x) => x.id === 'glass-5')!;
    const r = packFloor(t, 1, [office('L'), { kind: 'lounge', size: 'M' }, office('M'), { kind: 'lounge', size: 'S' }]);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const p = r.packing;
    const lounges = p.rooms.filter((q) => q.spec.kind === 'lounge');
    const spots = p.spots('lounge');
    expect(spots.length).toBeGreaterThan(0);
    for (const [x, z] of spots) {
      expect(lounges.some((q) => x >= q.rect.x0 + 0.5 - 1e-9 && x <= q.rect.x1 - 0.5 + 1e-9 && z >= q.rect.z0 + 0.5 - 1e-9 && z <= q.rect.z1 - 0.5 + 1e-9)).toBe(true);
    }
    expect(p.spots('lab')).toEqual([]);
    for (const [x, z] of p.spots('open')) {
      expect(p.open.some((o) => x >= o.x0 + 0.5 - 1e-9 && x <= o.x1 - 0.5 + 1e-9 && z >= o.z0 + 0.5 - 1e-9 && z <= o.z1 - 0.5 + 1e-9)).toBe(true);
    }
    expect(p.spots('open').length).toBeGreaterThan(0);
  });
});

describe('usableArea', () => {
  it('is positive and below the footprint for all 30 types', () => {
    expect(BUILDING_TYPES).toHaveLength(30);
    for (const t of BUILDING_TYPES) {
      const u = usableArea(t);
      expect(u, t.id).toBeGreaterThan(0);
      expect(u, t.id).toBeLessThan(t.footprint.w * t.footprint.d);
    }
  });
  it('covers what a packed floor uses', () => {
    for (const t of BUILDING_TYPES) {
      const p = pack4(t, 0);
      expect(p.rooms.reduce((s, r) => s + roomArea(r.spec), 0)).toBeLessThanOrEqual(usableArea(t) + 1e-9);
    }
  });
});
