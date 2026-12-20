import { describe, expect, it } from 'vitest';
import { BUILDING_TYPES } from '../../src/economy/buildingTypes';
import { ROOM_KINDS, type RoomKind, type RoomSpec } from '../../src/economy/rooms';
import { packFloor, type Packing, type PlacedRoom } from '../../src/economy/roomPacker';
import { DOOR_H, DOOR_W, GLASS_KINDS, doorFrames, roomLights, roomWalls, type WallBox } from '../../src/world/rooms3d';
import { WALL, layoutFor, type Rect } from '../../src/world/typedLayout';
import { BUILDING } from '../../src/config/dimensions';
import { findCoplanarOverlaps, type TestBox } from './helpers/coplanar';

const CEIL = BUILDING.GROUND_CEILING;
const EPS = 1e-6;
const KINDS = ROOM_KINDS.map((k) => k.id);
const SIZES = ['S', 'M', 'L'] as const;

/** A plan that mixes glass and solid kinds and all sizes, so neighbours differ. */
const mixed = (n: number, shift = 0): RoomSpec[] => Array.from({ length: n }, (_, i) => ({ kind: KINDS[(i * 5 + shift) % KINDS.length], size: SIZES[(i + shift) % 3] }));

/** The largest prefix of a mixed plan that packs, for every type, floors 0 and 1, and a few plan shapes. */
function packings(): { name: string; type: (typeof BUILDING_TYPES)[number]; packing: Packing }[] {
  const out: { name: string; type: (typeof BUILDING_TYPES)[number]; packing: Packing }[] = [];
  for (const type of BUILDING_TYPES) {
    for (const floor of type.floors > 1 ? [0, 1] : [0]) {
      for (const shift of [0, 1, 2, 7]) {
        for (let n = 12; n >= 1; n--) {
          const r = packFloor(type, floor, mixed(n, shift));
          if (r.ok) {
            out.push({ name: `${type.id}/f${floor}/s${shift}/n${n}`, type, packing: r.packing });
            break;
          }
        }
      }
    }
  }
  return out;
}
const ALL = packings();

const lo = (b: { size: number[]; pos: number[] }, a: number) => b.pos[a] - b.size[a] / 2;
const hi = (b: { size: number[]; pos: number[] }, a: number) => b.pos[a] + b.size[a] / 2;
const contains = (b: { size: number[]; pos: number[] }, p: [number, number, number]) => [0, 1, 2].every((a) => p[a] > lo(b, a) + EPS && p[a] < hi(b, a) - EPS);
const inRect = (b: WallBox, r: Rect) => lo(b, 0) >= r.x0 - EPS && hi(b, 0) <= r.x1 + EPS && lo(b, 2) >= r.z0 - EPS && hi(b, 2) <= r.z1 + EPS;
const wallsOf = (walls: WallBox[], room: PlacedRoom) => walls.filter((w) => inRect(w, room.rect));
/** Where along the corridor-side wall a solid or glass wall (or frame) blocks, sampled every cm at height y. */
function blockedAlong(boxes: { size: number[]; pos: number[] }[], room: PlacedRoom, y: number): [number, number][] {
  const x = room.side === 'left' ? room.rect.x1 - 0.1 : room.rect.x0 + 0.1; // the middle of the wall band
  const open: [number, number][] = [];
  let start: number | null = null;
  // From just inside the corners: a glass room's walls stand a few cm in from its rect.
  for (let z = room.rect.z0 + 0.155; z < room.rect.z1 - 0.15; z += 0.01) {
    const hit = boxes.some((b) => contains(b, [x, y, z]));
    if (!hit && start === null) start = z;
    if (hit && start !== null) {
      open.push([start, z]);
      start = null;
    }
  }
  if (start !== null) open.push([start, room.rect.z1 - 0.15]);
  return open;
}

describe('roomWalls', () => {
  it('packs something for every type', () => {
    expect(ALL.length).toBeGreaterThan(BUILDING_TYPES.length);
    expect(ALL.every((p) => p.packing.rooms.length > 0)).toBe(true);
  });

  it('every room has four walls with a door gap on the corridor side', () => {
    for (const { name, packing } of ALL) {
      const walls = roomWalls(packing);
      const frames = doorFrames(packing);
      for (const room of packing.rooms) {
        const mine = wallsOf(walls, room);
        const r = room.rect;
        // Each of the four sides is closed, a little way in from each corner (away from the door).
        const probes: [number, number, number][] = [
          [r.x0 + 0.1, 1, r.z0 + 0.5], [r.x1 - 0.1, 1, r.z0 + 0.5], [r.x0 + 0.5, 1, r.z0 + 0.1], [r.x0 + 0.5, 1, r.z1 - 0.1],
          [r.x0 + 0.1, 3, r.z1 - 0.5], [r.x1 - 0.1, 3, r.z1 - 0.5], [r.x1 - 0.5, 3, r.z0 + 0.1], [r.x1 - 0.5, 3, r.z1 - 0.1],
        ];
        for (const p of probes) expect(mine.some((w) => contains(w, p)), `${name} room ${room.index} at ${p}`).toBe(true);
        // The only opening is the door: 1.0 m wide at the door's z, open up to 2.2 m, closed above.
        const both = [...mine, ...frames];
        const gaps = blockedAlong(both, room, 1.0);
        expect(gaps.length, `${name} room ${room.index}`).toBe(1);
        expect(gaps[0][1] - gaps[0][0]).toBeCloseTo(DOOR_W, 1);
        expect((gaps[0][0] + gaps[0][1]) / 2).toBeCloseTo(room.door.z, 1);
        expect(blockedAlong(both, room, DOOR_H - 0.05).length).toBe(1);
        expect(blockedAlong(both, room, DOOR_H + 0.1)).toEqual([]);
        // The far wall (away from the corridor) has no gap.
        const far: PlacedRoom = { ...room, side: room.side === 'left' ? 'right' : 'left' };
        expect(blockedAlong(mine, far, 1.0)).toEqual([]);
      }
    }
  });

  it('walls of different materials are never coplanar and overlapping', () => {
    for (const { name, packing } of ALL) {
      const boxes: TestBox[] = [...roomWalls(packing), ...doorFrames(packing).map((f) => ({ ...f, m: 'frame' }))];
      expect(findCoplanarOverlaps(boxes), name).toEqual([]);
    }
  });

  it('walls touch end to end, never overlap', () => {
    for (const { name, packing } of ALL) {
      const boxes = [...roomWalls(packing), ...doorFrames(packing).map((f) => ({ ...f, m: 'frame' }))];
      // No two boxes share any volume.
      for (let i = 0; i < boxes.length; i++) {
        for (let j = i + 1; j < boxes.length; j++) {
          const v = [0, 1, 2].reduce((s, a) => s * Math.max(0, Math.min(hi(boxes[i], a), hi(boxes[j], a)) - Math.max(lo(boxes[i], a), lo(boxes[j], a))), 1);
          expect(v, `${name}: ${JSON.stringify(boxes[i])} / ${JSON.stringify(boxes[j])}`).toBeLessThan(1e-9);
        }
      }
      // Nor a face, pointing the same way in one plane (same material included).
      const unique: TestBox[] = boxes.map((b, i) => ({ ...b, m: `${b.m}#${i}` }));
      expect(findCoplanarOverlaps(unique), name).toEqual([]);
    }
  });

  it('glass rooms and solid rooms follow the kind table', () => {
    const glass: RoomKind[] = ['meeting', 'private-office', 'open-office', 'reception', 'showroom'];
    const solid: RoomKind[] = ['washroom', 'storeroom', 'server', 'pantry', 'lab', 'prayer', 'lounge'];
    expect([...GLASS_KINDS].sort()).toEqual([...glass].sort());
    expect([...glass, ...solid].sort()).toEqual([...KINDS].sort());
    for (const { name, packing } of ALL) {
      const walls = roomWalls(packing);
      for (const room of packing.rooms) {
        const want = glass.includes(room.spec.kind) ? 'glass' : 'solid';
        const mine = wallsOf(walls, room);
        expect(mine.length).toBeGreaterThanOrEqual(4);
        expect(mine.every((w) => w.m === want), `${name} ${room.spec.kind}`).toBe(true);
      }
    }
  });

  it('walls stay inside the footprint and clear of the stair', () => {
    for (const { name, type, packing } of ALL) {
      const l = layoutFor(type);
      const inner: Rect = { x0: l.x0 + WALL, x1: l.x1 - WALL, z0: l.zBack + WALL, z1: l.zFront - WALL };
      const blocks = [l.tower?.rect, l.lift?.rect, l.atrium].filter((r): r is Rect => !!r);
      for (const w of [...roomWalls(packing), ...doorFrames(packing).map((f) => ({ ...f, m: 'solid' as const }))]) {
        // Frames stand a little proud of their wall, into the room and the corridor, never through the outer walls.
        expect(inRect(w, inner), `${name} ${JSON.stringify(w)}`).toBe(true);
        expect(lo(w, 1)).toBeGreaterThanOrEqual(-EPS);
        expect(hi(w, 1)).toBeLessThanOrEqual(CEIL + EPS);
        for (const b of blocks) {
          const hit = lo(w, 0) < b.x1 - EPS && b.x0 < hi(w, 0) - EPS && lo(w, 2) < b.z1 - EPS && b.z0 < hi(w, 2) - EPS;
          expect(hit, `${name} ${JSON.stringify(w)}`).toBe(false);
        }
      }
    }
  });

  it('puts at least one ceiling light inside each room, clear of its walls', () => {
    for (const { name, packing } of ALL) {
      const lights = roomLights(packing);
      for (const room of packing.rooms) {
        const r = room.rect;
        const mine = lights.filter(([x, z]) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1);
        expect(mine.length, name).toBeGreaterThanOrEqual(1);
        for (const [x, z] of mine) {
          expect(x - 0.8).toBeGreaterThan(r.x0 + 0.2);
          expect(x + 0.8).toBeLessThan(r.x1 - 0.2);
          expect(z - 0.25).toBeGreaterThan(r.z0 + 0.2);
          expect(z + 0.25).toBeLessThan(r.z1 - 0.2);
        }
      }
      expect(lights.every(([x, z]) => packing.rooms.some((p) => x > p.rect.x0 && x < p.rect.x1 && z > p.rect.z0 && z < p.rect.z1))).toBe(true);
    }
  });
});
