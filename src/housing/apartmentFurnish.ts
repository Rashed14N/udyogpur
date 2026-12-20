/**
 * Decorates planned apartments: picks a style per building family and unit, then places furniture room by
 * room. Placement is greedy and collision-aware (a prop that does not fit is skipped, never squeezed), so
 * every prop is inside its room, clear of door swings and of every other prop. Pure numbers.
 */
import type { FamilyId } from '../economy/buildingTypes';
import { Frame, hashStr, rng, type AptRoom, type FloorPlan, type LRect, type Unit } from './apartmentPlan';
import type { Rect } from '../world/typedLayout';

export type PropKind =
  | 'bed' | 'bedSingle' | 'nightstand' | 'wardrobe' | 'sofa' | 'armchair' | 'coffeeTable' | 'tvUnit' | 'dining'
  | 'kitchenRun' | 'fridge' | 'toilet' | 'vanity' | 'shower' | 'tub' | 'washer' | 'deskSet' | 'bookshelf'
  | 'plant' | 'lamp' | 'shoeRack' | 'console' | 'rug' | 'art' | 'mirror' | 'bench' | 'reception' | 'mailboxes'
  | 'mat' | 'bigPlant';

export interface Prop {
  kind: PropKind;
  /** World position of the footprint centre. */
  x: number;
  z: number;
  /** Rotation about Y; the prop's front (+z in its own frame) faces (sin yaw, cos yaw). */
  yaw: number;
  /** Footprint along the prop's own x (width) and z (depth). */
  w: number;
  d: number;
  /** Hung on a wall (no floor footprint to collide with). */
  mounted: boolean;
  /** Colours: main, secondary, accent. */
  c: [number, number, number];
  unitId: string | null;
}

export interface Style {
  wall: number;
  trim: number;
  floorLiving: number;
  floorBed: number;
  floorWet: number;
  floorHall: number;
  cab: number;
  counter: number;
  sofa: number;
  accent: number;
  bedding: number;
  wood: number;
  rug: number;
  curtain: number;
  common: number;
  carpet: number;
}

interface FamilyStyle {
  wall: number; trim: number; living: number; bed: number; wet: number; hall: number; cab: number; counter: number;
  sofa: number[]; accent: number[]; bedding: number[]; wood: number; rug: number[]; common: number; carpet: number;
}

const FAMILY_STYLE: Record<FamilyId, FamilyStyle> = {
  glass: { wall: 0xf1f3f5, trim: 0xffffff, living: 0xc9a77c, bed: 0xb7bcc4, wet: 0xdbe5ea, hall: 0xd8d8d6, cab: 0xf3f3f1, counter: 0x2f3338, sofa: [0x4b5563, 0x1f6f8b, 0x9ca3af, 0x374151], accent: [0x0ea5a4, 0xf59e0b, 0x6366f1, 0xef4444], bedding: [0xe5e7eb, 0x93c5fd, 0xfde68a, 0xc7d2fe], wood: 0x8a6a4a, rug: [0x9ca3af, 0x60a5fa, 0xd1d5db], common: 0xcfd3d8, carpet: 0x475569 },
  brick: { wall: 0xefe2cc, trim: 0xfaf3e6, living: 0x7a4b2a, bed: 0x6d4428, wet: 0xc9b99b, hall: 0x8a5a38, cab: 0x5b3a29, counter: 0xd8d2c6, sofa: [0x8b3a2f, 0x4a5d3a, 0x6b4f3a, 0x2f4858], accent: [0xc2410c, 0xb45309, 0x1e3a5f, 0x7f1d1d], bedding: [0xf5ecdc, 0xd9b99b, 0xb7c4a0, 0xe8c9a0], wood: 0x4a2f1c, rug: [0xa94438, 0x8b6f47, 0x395b73], common: 0xb08968, carpet: 0x7f2d2d },
  workshop: { wall: 0xc4c7ca, trim: 0xe0e2e4, living: 0x9a9da1, bed: 0x6b4a32, wet: 0xa7adb2, hall: 0x85888c, cab: 0x2f3338, counter: 0xb7babe, sofa: [0x92400e, 0x1f2937, 0x57534e, 0x7c2d12], accent: [0xea580c, 0xfacc15, 0x38bdf8, 0x84cc16], bedding: [0xd1d5db, 0x6b7280, 0xfca5a5, 0x9ca3af], wood: 0x5d4632, rug: [0x44403c, 0x9a3412, 0x374151], common: 0x8d9094, carpet: 0x3f3f46 },
  bazaar: { wall: 0xf3e3b0, trim: 0xfff7dd, living: 0xa05a2c, bed: 0x93522b, wet: 0xd9b27a, hall: 0xb8733c, cab: 0x9a3412, counter: 0xefe7d6, sofa: [0xb91c1c, 0x0f766e, 0xa16207, 0x7c3aed], accent: [0xdc2626, 0x0d9488, 0xd97706, 0x9333ea], bedding: [0xfde68a, 0xfecaca, 0xa7f3d0, 0xddd6fe], wood: 0x6b3a1c, rug: [0xb91c1c, 0x0f766e, 0xd97706], common: 0xc18a55, carpet: 0x9f1239 },
  eco: { wall: 0xe4eedb, trim: 0xf6faf1, living: 0xd8b86a, bed: 0xcfb260, wet: 0xcfdcc8, hall: 0xc2c9a8, cab: 0x8aa57a, counter: 0xece6d6, sofa: [0x5f7d4f, 0x8d6e63, 0xa7b98a, 0x6b8e6b], accent: [0x16a34a, 0xca8a04, 0x0f766e, 0xb45309], bedding: [0xf1f5e9, 0xcfe3c0, 0xe9d8b4, 0xd7e8d0], wood: 0x9c7a4a, rug: [0x84a16e, 0xc9b27a, 0x6b8e6b], common: 0xb9c79e, carpet: 0x4d7c4a },
  mall: { wall: 0xfafafa, trim: 0xffffff, living: 0xe7e2da, bed: 0xd8d1c4, wet: 0xe5e7eb, hall: 0xdcd6cc, cab: 0x1f2937, counter: 0xf5f5f5, sofa: [0xc7a35a, 0x374151, 0xe5e7eb, 0x6d28d9], accent: [0xd4af37, 0x7c3aed, 0x0ea5e9, 0xe11d48], bedding: [0xffffff, 0xe9d5ff, 0xf5e6c4, 0xd1d5db], wood: 0x6b5a45, rug: [0xcbd5e1, 0xe9d8a6, 0x94a3b8], common: 0xe6e1d8, carpet: 0x7c3aed },
};

export function styleFor(family: FamilyId, unitId: string, buildingId: string): Style {
  const f = FAMILY_STYLE[family];
  const r = rng(`${buildingId}:${unitId}`);
  const pick = <T,>(a: T[]): T => a[Math.floor(r() * a.length)];
  return {
    wall: f.wall, trim: f.trim, floorLiving: f.living, floorBed: f.bed, floorWet: f.wet, floorHall: f.hall,
    cab: f.cab, counter: f.counter, sofa: pick(f.sofa), accent: pick(f.accent), bedding: pick(f.bedding),
    wood: f.wood, rug: pick(f.rug), curtain: pick(f.accent), common: f.common, carpet: f.carpet,
  };
}

/** Footprints (w, d) in metres. */
export const SIZE: Record<PropKind, [number, number]> = {
  bed: [1.6, 2.1], bedSingle: [0.95, 2.0], nightstand: [0.45, 0.4], wardrobe: [1.6, 0.6], sofa: [2.0, 0.9],
  armchair: [0.9, 0.9], coffeeTable: [1.0, 0.6], tvUnit: [1.6, 0.4], dining: [1.8, 1.5], kitchenRun: [2.4, 0.62],
  fridge: [0.7, 0.7], toilet: [0.4, 0.7], vanity: [0.7, 0.5], shower: [0.9, 0.9], tub: [1.7, 0.75], washer: [0.6, 0.6],
  deskSet: [1.3, 1.2], bookshelf: [0.9, 0.3], plant: [0.45, 0.45], lamp: [0.35, 0.35], shoeRack: [1.0, 0.35],
  console: [0.9, 0.3], rug: [2.4, 1.7], art: [0.9, 0.04], mirror: [0.6, 0.04], bench: [1.4, 0.45],
  reception: [2.4, 0.9], mailboxes: [2.4, 0.12], mat: [0.9, 0.6], bigPlant: [0.8, 0.8],
};

const WALLS = ['u0', 'u1', 'v0', 'v1'] as const;
type WallName = (typeof WALLS)[number];
const FACE: Record<WallName, [number, number]> = { u0: [1, 0], u1: [-1, 0], v0: [0, 1], v1: [0, -1] };
const INSET = 0.08;
const EPS = 1e-6;

const inter = (a: LRect, b: LRect) => a.u0 < b.u1 - EPS && b.u0 < a.u1 - EPS && a.v0 < b.v1 - EPS && b.v0 < a.v1 - EPS;

class Placer {
  occ: LRect[] = [];
  clear: LRect[];
  out: Prop[] = [];
  constructor(readonly frame: Frame, clear: LRect[], readonly unitId: string | null) { this.clear = clear; }

  ext(face: [number, number], w: number, d: number): [number, number] { return face[0] !== 0 ? [d, w] : [w, d]; }

  fp(u: number, v: number, face: [number, number], w: number, d: number): LRect {
    const [eu, ev] = this.ext(face, w, d);
    return { u0: u - eu / 2, u1: u + eu / 2, v0: v - ev / 2, v1: v + ev / 2 };
  }

  fits(room: LRect, f: LRect, solid: boolean): boolean {
    if (f.u0 < room.u0 + INSET - EPS || f.u1 > room.u1 - INSET + EPS || f.v0 < room.v0 + INSET - EPS || f.v1 > room.v1 - INSET + EPS) return false;
    if (!solid) return true;
    if (this.clear.some((c) => inter(c, f))) return false;
    return !this.occ.some((o) => inter(o, f));
  }

  put(room: LRect, kind: PropKind, u: number, v: number, face: [number, number], w: number, d: number, c: [number, number, number]): boolean {
    const solid = kind !== 'rug' && kind !== 'mat';
    const f = this.fp(u, v, face, w, d);
    if (!this.fits(room, f, solid)) return false;
    if (solid) this.occ.push(f);
    const [wx, wz] = this.frame.pt(u, v);
    const [dx, dz] = this.frame.dir(face[0], face[1]);
    this.out.push({ kind, x: wx, z: wz, yaw: Math.atan2(dx, dz), w, d, mounted: false, c, unitId: this.unitId });
    return true;
  }

  /** Hang something on a wall at t along it (no floor footprint, but it may not cover a doorway). */
  hang(room: LRect, wall: WallName, t: number, kind: PropKind, w: number, c: [number, number, number]): boolean {
    const horiz = wall === 'u0' || wall === 'u1';
    const lo = horiz ? room.v0 : room.u0;
    const hi = horiz ? room.v1 : room.u1;
    if (t - w / 2 < lo + 0.2 || t + w / 2 > hi - 0.2) return false;
    const at = wall === 'u0' ? room.u0 + INSET : wall === 'u1' ? room.u1 - INSET : wall === 'v0' ? room.v0 + INSET : room.v1 - INSET;
    const u = horiz ? at : t;
    const v = horiz ? t : at;
    const face = FACE[wall];
    const f = this.fp(u, v, face, w, 0.3);
    if (this.clear.some((z) => inter(z, f))) return false;
    // Not behind a tall piece of furniture standing there.
    if (this.occ.some((o) => inter(o, f))) return false;
    const [wx, wz] = this.frame.pt(u, v);
    const [dx, dz] = this.frame.dir(face[0], face[1]);
    this.out.push({ kind, x: wx, z: wz, yaw: Math.atan2(dx, dz), w, d: 0.04, mounted: true, c, unitId: this.unitId });
    return true;
  }

  mark(): [number, number] { return [this.occ.length, this.out.length]; }
  rollback(m: [number, number]): void { this.occ.length = m[0]; this.out.length = m[1]; }

  /** Centre of a prop of depth d standing against a wall, t along it. */
  at(room: LRect, wall: WallName, t: number, d: number): { u: number; v: number } {
    const horiz = wall === 'u0' || wall === 'u1';
    const w = wall === 'u0' ? room.u0 + INSET + d / 2 : wall === 'u1' ? room.u1 - INSET - d / 2 : wall === 'v0' ? room.v0 + INSET + d / 2 : room.v1 - INSET - d / 2;
    return horiz ? { u: w, v: t } : { u: t, v: w };
  }

  /** Centre candidates along a wall, middle first. */
  slots(room: LRect, wall: WallName, w: number): number[] {
    const horiz = wall === 'u0' || wall === 'u1';
    const lo = (horiz ? room.v0 : room.u0) + INSET + w / 2 + 0.02;
    const hi = (horiz ? room.v1 : room.u1) - INSET - w / 2 - 0.02;
    if (hi < lo - EPS) return [];
    const mid = (lo + hi) / 2;
    const out = [mid];
    const n = 6;
    for (let i = 0; i <= n; i++) out.push(lo + ((hi - lo) * i) / n);
    return out;
  }

  /** Stand a prop against a wall (its back to it) at the first slot that fits. Returns the position used. */
  against(room: LRect, wall: WallName, kind: PropKind, w: number, d: number, c: [number, number, number], pref?: number): { u: number; v: number } | null {
    const horiz = wall === 'u0' || wall === 'u1';
    const at = wall === 'u0' ? room.u0 + INSET + d / 2 : wall === 'u1' ? room.u1 - INSET - d / 2 : wall === 'v0' ? room.v0 + INSET + d / 2 : room.v1 - INSET - d / 2;
    const ts = this.slots(room, wall, w);
    if (pref !== undefined) ts.unshift(pref);
    for (const t of ts) {
      const u = horiz ? at : t;
      const v = horiz ? t : at;
      if (this.put(room, kind, u, v, FACE[wall], w, d, c)) return { u, v };
    }
    return null;
  }

  /** Length of a wall not blocked by a door zone. */
  freeLen(room: LRect, wall: WallName): number {
    const horiz = wall === 'u0' || wall === 'u1';
    const lo = horiz ? room.v0 : room.u0;
    const hi = horiz ? room.v1 : room.u1;
    const probe = wall === 'u0' ? { u0: room.u0, u1: room.u0 + 0.5, v0: room.v0, v1: room.v1 }
      : wall === 'u1' ? { u0: room.u1 - 0.5, u1: room.u1, v0: room.v0, v1: room.v1 }
      : wall === 'v0' ? { u0: room.u0, u1: room.u1, v0: room.v0, v1: room.v0 + 0.5 }
      : { u0: room.u0, u1: room.u1, v0: room.v1 - 0.5, v1: room.v1 };
    let len = hi - lo;
    for (const z of this.clear) {
      if (!inter(z, probe)) continue;
      len -= horiz ? Math.min(z.v1, hi) - Math.max(z.v0, lo) : Math.min(z.u1, hi) - Math.max(z.u0, lo);
    }
    return len;
  }

  wallsByFree(room: LRect, prefer: WallName[] = []): WallName[] {
    return [...WALLS].sort((a, b) => this.freeLen(room, b) + (prefer.includes(b) ? 0.6 : 0) - this.freeLen(room, a) - (prefer.includes(a) ? 0.6 : 0));
  }

  /** Scan the room for the best-scoring spot where the prop fits. */
  spot(room: LRect, kind: PropKind, face: [number, number], w: number, d: number, c: [number, number, number], score: (u: number, v: number) => number): boolean {
    let best: { u: number; v: number; s: number } | null = null;
    const step = 0.25;
    for (let u = room.u0; u <= room.u1; u += step) {
      for (let v = room.v0; v <= room.v1; v += step) {
        const f = this.fp(u, v, face, w, d);
        if (!this.fits(room, f, true)) continue;
        const s = score(u, v);
        if (!best || s > best.s) best = { u, v, s };
      }
    }
    return best ? this.put(room, kind, best.u, best.v, face, w, d, c) : false;
  }

  cornerPlant(room: LRect, c: [number, number, number], big = false): boolean {
    const [w, d] = SIZE[big ? 'bigPlant' : 'plant'];
    const corners: [number, number][] = [[room.u0, room.v0], [room.u0, room.v1], [room.u1, room.v0], [room.u1, room.v1]];
    return this.spot(room, big ? 'bigPlant' : 'plant', [1, 0], w, d, c, (u, v) => -Math.min(...corners.map(([cu, cv]) => Math.hypot(u - cu, v - cv))));
  }
}

const dim = (r: LRect) => ({ du: r.u1 - r.u0, dv: r.v1 - r.v0 });

function doorZones(u: Unit): LRect[] {
  const zones: LRect[] = [];
  for (const d of u.ldoors) {
    const k = 0.75;
    zones.push(d.fixed === 'u' ? { u0: d.at - k, u1: d.at + k, v0: d.a - 0.05, v1: d.b + 0.05 } : { u0: d.a - 0.05, u1: d.b + 0.05, v0: d.at - k, v1: d.at + k });
  }
  return zones;
}

function bedroomSet(p: Placer, room: LRect, s: Style, big: boolean, r: () => number): void {
  const { du, dv } = dim(room);
  const bedKind: PropKind = Math.min(du, dv) < 3.2 && !big ? 'bedSingle' : 'bed';
  const [bw, bd] = SIZE[bedKind];
  const bc: [number, number, number] = [s.wood, s.bedding, s.accent];
  let placed: { u: number; v: number } | null = null;
  let headWall: WallName = 'u1';
  for (const w of p.wallsByFree(room, ['u1', 'v0', 'v1'])) {
    placed = p.against(room, w, bedKind, bw, bd, bc);
    if (placed) { headWall = w; break; }
  }
  if (placed) {
    const horiz = headWall === 'u0' || headWall === 'u1';
    const face = FACE[headWall];
    const t = horiz ? placed.v : placed.u;
    for (const side of [-1, 1]) {
      const off = side * (bw / 2 + SIZE.nightstand[0] / 2 + 0.05);
      const wallAt = headWall === 'u0' ? room.u0 + INSET + SIZE.nightstand[1] / 2 : headWall === 'u1' ? room.u1 - INSET - SIZE.nightstand[1] / 2 : headWall === 'v0' ? room.v0 + INSET + SIZE.nightstand[1] / 2 : room.v1 - INSET - SIZE.nightstand[1] / 2;
      p.put(room, 'nightstand', horiz ? wallAt : t + off, horiz ? t + off : wallAt, face, SIZE.nightstand[0], SIZE.nightstand[1], [s.wood, s.accent, s.bedding]);
    }
    p.hang(room, headWall, t, 'art', 0.9, [s.accent, s.bedding, s.wood]);
    // Rug under the foot of the bed.
    const fu = placed.u + face[0] * (bd / 2 - 0.2);
    const fv = placed.v + face[1] * (bd / 2 - 0.2);
    p.put(room, 'rug', fu, fv, face, 2.2, 1.6, [s.rug, s.accent, s.rug]);
  }
  for (const w of p.wallsByFree(room, ['v0', 'v1', 'u0'])) if (p.against(room, w, 'wardrobe', big ? 2.0 : 1.6, 0.6, [s.wood, s.trim, s.accent])) break;
  if (du * dv > 14) {
    for (const w of p.wallsByFree(room)) if (p.against(room, w, 'deskSet', 1.3, 1.2, [s.wood, s.accent, s.trim])) break;
  }
  if (big) {
    p.spot(room, 'armchair', [0, 1], 0.9, 0.9, [s.sofa, s.accent, s.wood], (u, v) => -Math.hypot(u - room.u0, v - room.v1));
    p.spot(room, 'lamp', [0, 1], 0.35, 0.35, [s.accent, s.trim, s.wood], (u, v) => Math.hypot(u - room.u0, v - room.v1) * -1 + r() * 0.01);
  }
  p.cornerPlant(room, [s.accent, 0x3f7d3a, s.wood]);
}

function livingSet(p: Placer, room: LRect, s: Style, area: number, plants: number): void {
  const sofaC: [number, number, number] = [s.sofa, s.accent, s.wood];
  // TV wall and sofa are chosen together: the first wall position where both fit.
  let tv: { wall: WallName; u: number; v: number } | null = null;
  let sofaAt: { u: number; v: number } | null = null;
  search: for (const w of p.wallsByFree(room)) {
    const face = FACE[w];
    const toward: [number, number] = [-face[0], -face[1]];
    const roomDepth = w === 'u0' || w === 'u1' ? room.u1 - room.u0 : room.v1 - room.v0;
    for (const t of p.slots(room, w, 1.6)) {
      const pos = p.at(room, w, t, 0.4);
      const mark = p.mark();
      if (!p.put(room, 'tvUnit', pos.u, pos.v, face, 1.6, 0.4, [s.wood, 0x111418, s.accent])) continue;
      for (const s2 of [2.3, 2.0, 1.7, 1.45]) {
        if (0.4 + s2 + 0.9 > roomDepth - 0.1) continue;
        const dist = 0.4 + s2 + 0.45 + 0.05;
        const u = pos.u + face[0] * dist;
        const v = pos.v + face[1] * dist;
        if (p.put(room, 'sofa', u, v, toward, 2.0, 0.9, sofaC)) {
          tv = { wall: w, ...pos };
          sofaAt = { u, v };
          break search;
        }
      }
      p.rollback(mark);
    }
  }
  if (tv && sofaAt) {
    const face = FACE[tv.wall];
    const toward: [number, number] = [-face[0], -face[1]];
    const mid = { u: (tv.u + sofaAt.u) / 2 + face[0] * 0.05, v: (tv.v + sofaAt.v) / 2 + face[1] * 0.05 };
    p.put(room, 'coffeeTable', mid.u, mid.v, face, 1.0, 0.6, [s.wood, s.counter, s.accent]);
    p.put(room, 'rug', mid.u, mid.v, face, 2.6, 1.9, [s.rug, s.accent, s.rug]);
    const sideDir: [number, number] = [face[1] !== 0 ? 1 : 0, face[0] !== 0 ? 1 : 0];
    for (const sg of [1, -1]) {
      const u = mid.u + sideDir[0] * sg * 1.55;
      const v = mid.v + sideDir[1] * sg * 1.55;
      if (p.put(room, 'armchair', u, v, [-sideDir[0] * sg, -sideDir[1] * sg], 0.9, 0.9, [s.sofa, s.accent, s.wood])) break;
    }
    p.spot(room, 'lamp', toward, 0.35, 0.35, [s.accent, s.trim, s.wood], (u, v) => -Math.hypot(u - sofaAt!.u, v - sofaAt!.v));
    p.hang(room, tv.wall, tv.wall === 'u0' || tv.wall === 'u1' ? tv.v : tv.u, 'art', 0.9, [s.accent, s.bedding, s.wood]);
  } else {
    // No wall had room for a TV in front of a sofa: a sofa against any wall.
    for (const w of p.wallsByFree(room)) if (p.against(room, w, 'sofa', 2.0, 0.9, sofaC)) break;
  }
  for (const w of p.wallsByFree(room)) if (p.against(room, w, 'bookshelf', 0.9, 0.3, [s.wood, s.accent, s.sofa])) break;
  if (area >= 21) {
    const pos = (u: number, v: number) => -Math.hypot(u - room.u0, v - room.v0);
    p.spot(room, 'dining', [0, 1], 1.8, 1.5, [s.wood, s.sofa, s.accent], pos);
  }
  for (let i = 0; i < plants; i++) p.cornerPlant(room, [s.accent, 0x3f7d3a, s.wood], i === 0 && area > 28);
}

function kitchenSet(p: Placer, room: LRect, s: Style): void {
  const c: [number, number, number] = [s.cab, s.counter, s.accent];
  const order = p.wallsByFree(room, ['u1', 'v0', 'v1']);
  let first: WallName | null = null;
  for (const w of order) {
    for (const len of [3.6, 3.0, 2.4, 1.8]) {
      if (p.against(room, w, 'kitchenRun', len, 0.62, c)) { first = w; break; }
    }
    if (first) break;
  }
  for (const w of order) {
    if (w === first) continue;
    let ok = false;
    for (const len of [2.4, 1.8, 1.2]) if (p.against(room, w, 'kitchenRun', len, 0.62, c)) { ok = true; break; }
    if (ok) break;
  }
  for (const w of p.wallsByFree(room)) if (p.against(room, w, 'fridge', 0.7, 0.7, [s.trim, 0x9aa0a6, s.accent])) break;
  if (room.u1 - room.u0 >= 2.4 && room.v1 - room.v0 >= 3) p.cornerPlant(room, [s.accent, 0x3f7d3a, s.wood]);
}

function bathSet(p: Placer, room: LRect, s: Style, suite: boolean): void {
  const tile: [number, number, number] = [0xffffff, s.accent, 0xbfd7e0];
  const { du, dv } = dim(room);
  const walls = p.wallsByFree(room, ['u1', 'v0', 'v1']);
  // Tub for roomy bathrooms, else a shower in a far corner.
  let wet = false;
  if (suite || Math.max(du, dv) >= 3.4) for (const w of walls) if (p.against(room, w, 'tub', 1.7, 0.75, tile)) { wet = true; break; }
  if (!wet) {
    const corners: [number, number][] = [[room.u0, room.v0], [room.u0, room.v1], [room.u1, room.v0], [room.u1, room.v1]];
    const far = (u: number, v: number) => Math.min(...corners.map(([cu, cv]) => Math.hypot(u - cu, v - cv))) * -1;
    p.spot(room, 'shower', [1, 0], 0.9, 0.9, tile, (u, v) => far(u, v) + (u > (room.u0 + room.u1) / 2 ? 0.2 : 0));
  }
  for (const w of p.wallsByFree(room, ['u1'])) if (p.against(room, w, 'toilet', 0.4, 0.7, tile)) break;
  for (const w of p.wallsByFree(room, ['u1', 'v0', 'v1'])) {
    const at = p.against(room, w, 'vanity', 0.7, 0.5, [s.cab, 0xffffff, s.counter]);
    if (at) {
      const t = w === 'u0' || w === 'u1' ? at.v : at.u;
      p.hang(room, w, t, 'mirror', 0.6, [0xdfeef5, s.trim, s.accent]);
      break;
    }
  }
  if (du * dv > 7 && !suite) for (const w of p.wallsByFree(room)) if (p.against(room, w, 'washer', 0.6, 0.6, [0xf3f4f6, 0x9aa0a6, s.accent])) break;
}

function hallSet(p: Placer, room: LRect, s: Style): void {
  for (const w of p.wallsByFree(room, ['v0', 'v1'])) if (p.against(room, w, 'shoeRack', 0.8, 0.35, [s.wood, s.accent, s.trim])) break;
  for (const w of p.wallsByFree(room, ['v0', 'v1'])) {
    const at = p.against(room, w, 'console', 0.6, 0.3, [s.wood, s.accent, s.trim]);
    if (at) {
      p.hang(room, w, w === 'u0' || w === 'u1' ? at.v : at.u, 'mirror', 0.5, [0xdfeef5, s.trim, s.accent]);
      break;
    }
  }
}

/** Furniture for every room of an apartment. Deterministic for a style and a unit. */
export function furnishUnit(u: Unit, s: Style): Prop[] {
  const p = new Placer(u.frame, doorZones(u), u.id);
  const r = rng(`furnish:${u.id}:${hashStr(String(u.rect.x0))}`);
  const by = (k: AptRoom['kind']) => u.rooms.filter((x) => x.kind === k);
  for (const rm of by('hall')) hallSet(p, rm.local, s);
  for (const rm of by('kitchen')) kitchenSet(p, rm.local, s);
  for (const rm of by('bath')) bathSet(p, rm.local, s, false);
  for (const rm of by('ensuite')) bathSet(p, rm.local, s, true);
  const beds = [...by('master'), ...by('bedroom')];
  beds.forEach((rm, i) => bedroomSet(p, rm.local, s, i === 0 && u.area > 70, r));
  for (const rm of by('living')) {
    const { du, dv } = dim(rm.local);
    if (u.beds === 0) bedroomSet(p, rm.local, s, false, r);
    livingSet(p, rm.local, s, du * dv, u.area > 60 ? 2 : 1);
  }
  return p.out;
}

/** Lobby, corridors and lifts-hall decoration of one floor. World coordinates throughout (identity frame). */
export function furnishCommon(plan: FloorPlan, s: Style): Prop[] {
  const id = new Frame({ x0: 0, x1: 100, z0: 0, z1: 100 }, 'x0');
  const clear: LRect[] = [];
  for (const un of plan.units) {
    for (const d of un.doors) {
      if (!d.entry) continue;
      const k = 0.9;
      clear.push(d.axis === 'z' ? { u0: d.at - k, u1: d.at + k, v0: d.g0, v1: d.g1 } : { u0: d.g0, u1: d.g1, v0: d.at - k, v1: d.at + k });
    }
  }
  for (const c of plan.cores) clear.push({ u0: c.rect.x0 - 0.9, u1: c.rect.x1 + 0.9, v0: c.rect.z0 - 0.9, v1: c.rect.z1 + 1.8 });
  const p = new Placer(id, clear, null);
  const L = (r: Rect): LRect => ({ u0: r.x0, u1: r.x1, v0: r.z0, v1: r.z1 });
  // Door mats outside each unit's entrance.
  for (const un of plan.units) {
    for (const d of un.doors) {
      if (!d.entry) continue;
      const mid = (d.g0 + d.g1) / 2;
      const out: [number, number] = [-d.into[0], -d.into[1]];
      const x = d.axis === 'z' ? d.at + out[0] * 0.45 : mid;
      const z = d.axis === 'z' ? mid : d.at + out[1] * 0.45;
      p.out.push({ kind: 'mat', x, z, yaw: Math.atan2(out[0], out[1]), w: 0.9, d: 0.6, mounted: false, c: [s.accent, s.carpet, s.wood], unitId: null });
    }
  }
  if (plan.lobby) {
    const lb = L(plan.lobby);
    const entr = plan.entrance;
    if (entr) clear.push({ u0: entr.x0 - 0.4, u1: entr.x1 + 0.4, v0: lb.v0 - 1.2, v1: lb.v1 });
    clear.push({ u0: -1.6, u1: 1.6, v0: lb.v0 - 0.8, v1: lb.v0 + 1.6 }); // the corridor mouth
    const front: [number, number] = [0, 1];
    const back: [number, number] = [0, -1];
    p.put(lb, 'reception', lb.u0 + 3.6, lb.v0 + 1.7, front, 2.4, 0.9, [s.wood, s.counter, s.accent]);
    p.put(lb, 'sofa', lb.u1 - 3.4, lb.v1 - 1.1, back, 2.0, 0.9, [s.sofa, s.accent, s.wood]);
    p.put(lb, 'coffeeTable', lb.u1 - 3.4, lb.v1 - 2.3, front, 1.0, 0.6, [s.wood, s.counter, s.accent]);
    p.put(lb, 'armchair', lb.u1 - 5.6, lb.v1 - 1.5, back, 0.9, 0.9, [s.sofa, s.accent, s.wood]);
    p.put(lb, 'rug', lb.u1 - 3.5, lb.v1 - 1.9, front, 3.4, 2.4, [s.rug, s.accent, s.rug]);
    p.hang(lb, 'v0', lb.u1 - 4.2, 'mailboxes', 2.4, [0x9aa0a6, s.accent, s.trim]);
    p.put(lb, 'bench', lb.u0 + 1.4, lb.v1 - 0.6, back, 1.4, 0.45, [s.wood, s.accent, s.trim]);
    for (const x of [entr ? entr.x0 - 0.9 : -2.2, entr ? entr.x1 + 0.9 : 2.2]) p.put(lb, 'bigPlant', x, lb.v1 - 0.6, back, 0.8, 0.8, [s.accent, 0x3f7d3a, s.wood]);
    p.put(lb, 'lamp', lb.u1 - 1.0, lb.v0 + 1.0, front, 0.35, 0.35, [s.accent, s.trim, s.wood]);
  }
  for (const c of plan.common) {
    if (c.kind === 'hall' || c.kind === 'ring') {
      const room = L(c.rect);
      if (c.kind === 'hall') p.put(room, 'bench', (room.u0 + room.u1) / 2, room.v1 - 0.5, [0, -1], 1.4, 0.45, [s.wood, s.accent, s.trim]);
      p.cornerPlant(room, [s.accent, 0x3f7d3a, s.wood], true);
    }
    if (c.kind === 'corridor') {
      const room = L(c.rect);
      p.put(room, 'bigPlant', (room.u0 + room.u1) / 2, room.v0 + 0.5, [0, 1], 0.8, 0.8, [s.accent, 0x3f7d3a, s.wood]);
    }
  }
  return p.out;
}
