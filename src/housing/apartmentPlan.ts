/**
 * Apartment floor plans for the 30 building types. Pure numbers (no Three.js): every floor of every
 * type is planned into a common area (corridor, lobby, ring round the mall atrium) and apartments
 * (studio, 1/2/3-bed, penthouse), each split into rooms with partition walls and door gaps.
 * apartmentFurnish.ts decorates the rooms; apartmentScene.ts draws them.
 *
 * World frame is typedLayout's: x across the frontage, z towards the street (zFront = -4), y up.
 * A unit is planned in its own frame: u runs from the wall facing the common area (u = 0) into the
 * unit, v runs along that wall. Frame maps (u, v) to world for each of the four possible sides.
 */
import { YARD, type BuildingType } from '../economy/buildingTypes';
import { FLOOR_PITCH, WALL, layoutFor, type Rect } from '../world/typedLayout';

export type Side = 'x0' | 'x1' | 'z0' | 'z1';
export type RoomKind = 'living' | 'bedroom' | 'master' | 'kitchen' | 'bath' | 'ensuite' | 'hall';
export type UnitClass = 'studio' | '1-bed' | '2-bed' | '3-bed' | 'penthouse';

/** A rect in a unit's own frame. */
export interface LRect { u0: number; u1: number; v0: number; v1: number }

export const DOOR_W = 0.95;
export const ENTRY_DOOR_W = 1.1;
export const DOOR_H = 2.1;
export const PART_T = 0.12;

/** Maps a unit's (u, v) to world (x, z). */
export class Frame {
  readonly U: number;
  readonly V: number;
  constructor(readonly rect: Rect, readonly side: Side) {
    const w = rect.x1 - rect.x0;
    const d = rect.z1 - rect.z0;
    this.U = side === 'x0' || side === 'x1' ? w : d;
    this.V = side === 'x0' || side === 'x1' ? d : w;
  }
  pt(u: number, v: number): [number, number] {
    const r = this.rect;
    switch (this.side) {
      case 'x0': return [r.x0 + u, r.z0 + v];
      case 'x1': return [r.x1 - u, r.z0 + v];
      case 'z0': return [r.x0 + v, r.z0 + u];
      default: return [r.x0 + v, r.z1 - u];
    }
  }
  /** World direction of a local direction. */
  dir(du: number, dv: number): [number, number] {
    switch (this.side) {
      case 'x0': return [du, dv];
      case 'x1': return [-du, dv];
      case 'z0': return [dv, du];
      default: return [dv, -du];
    }
  }
  rectOf(l: LRect): Rect {
    const a = this.pt(l.u0, l.v0);
    const b = this.pt(l.u1, l.v1);
    return { x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), z0: Math.min(a[1], b[1]), z1: Math.max(a[1], b[1]) };
  }
}

/** A straight wall in world space: runs along `axis` at the fixed other coordinate `at`, from a to b, with door gaps. */
export interface WallSeg {
  axis: 'x' | 'z';
  at: number;
  a: number;
  b: number;
  gaps: [number, number][];
  /** True for a wall on the unit's own outline (shared with a neighbour or the common area). */
  outline: boolean;
}

export interface DoorInfo {
  axis: 'x' | 'z';
  at: number;
  g0: number;
  g1: number;
  entry: boolean;
  /** World direction into the unit (entry doors only). */
  into: [number, number];
}

export interface AptRoom {
  kind: RoomKind;
  name: string;
  local: LRect;
  rect: Rect;
}

export interface LDoor { fixed: 'u' | 'v'; at: number; a: number; b: number }

export interface Unit {
  id: string;
  floor: number;
  cls: UnitClass;
  frame: Frame;
  rect: Rect;
  entry: Side;
  rooms: AptRoom[];
  walls: WallSeg[];
  doors: DoorInfo[];
  /** Doors in local coordinates, for furnishing. */
  ldoors: LDoor[];
  beds: number;
  baths: number;
  area: number;
}

export interface Common { rect: Rect; kind: 'corridor' | 'lobby' | 'ring' | 'court' | 'hall' }

export interface FloorPlan {
  floor: number;
  y: number;
  ceil: number;
  interior: Rect;
  common: Common[];
  units: Unit[];
  holes: Rect[];
  /** Solid cores: stair tower, lift. */
  cores: { rect: Rect; kind: 'tower' | 'lift' }[];
  /** Ground floor only: the front lobby band. */
  lobby: Rect | null;
  /** Front entrance gap (ground floor): x range on the front wall. */
  entrance: { x0: number; x1: number } | null;
}

// ----------------------------------------------------------------------------------------- helpers

export function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function rng(seed: string): () => number {
  let a = hashStr(seed) || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const grow = (r: Rect, m: number): Rect => ({ x0: r.x0 - m, x1: r.x1 + m, z0: r.z0 - m, z1: r.z1 + m });
const EPS = 1e-6;

// ---------------------------------------------------------------------------------------- sizing

const MIN_V = 5.6;
const MIN_U = 4.2;
const V_OF: Record<string, number> = { studio: 6.2, '1-bed': 8.6, '2-bed': 11.6, '3-bed': 15.2 };
const ORDER = ['studio', '1-bed', '2-bed', '3-bed'] as const;
type Base = (typeof ORDER)[number];

function bedsForV(V: number, U: number): number {
  const cap = U >= 8.6 ? 3 : U >= 6.4 ? 2 : U >= 5.8 ? 1 : 0; // narrow blocks only fit studios
  const n = V < 7.4 ? 0 : V < 10.4 ? 1 : V < 13.8 ? 2 : 3;
  const capped = Math.min(n, cap || 0);
  return U >= 9 ? Math.max(1, capped) : capped; // deep blocks never get a studio
}

function sliceLengths(L: number, U: number, prefs: Base[]): number[] {
  const out: number[] = [];
  let rem = L;
  let k = 0;
  const maxIdx = U >= 8.6 ? 3 : U >= 6.4 ? 2 : U >= 5.8 ? 1 : 0;
  while (rem >= MIN_V - EPS) {
    let idx = Math.min(ORDER.indexOf(prefs[k % prefs.length]), maxIdx);
    k++;
    while (idx > 0 && V_OF[ORDER[idx]] > rem + EPS) idx--;
    let len = Math.min(V_OF[ORDER[idx]], rem);
    if (rem - len < MIN_V - EPS) len = rem; // absorb a leftover too small for a unit
    out.push(len);
    rem -= len;
  }
  return out;
}

// -------------------------------------------------------------------------------- unit templating

interface LWall { fixed: 'u' | 'v'; at: number; a: number; b: number; gaps: [number, number][] }

interface Templ { rooms: { kind: RoomKind; name: string; local: LRect }[]; walls: LWall[]; ldoors: LDoor[]; beds: number; baths: number }

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function template(U: number, V: number, beds: number): Templ {
  const F = U < 6 ? 2.2 : 2.6;
  const rooms: Templ['rooms'] = [];
  const walls: LWall[] = [];
  const ldoors: LDoor[] = [];
  const wall = (fixed: 'u' | 'v', at: number, a: number, b: number): LWall => {
    const w: LWall = { fixed, at, a, b, gaps: [] };
    walls.push(w);
    return w;
  };
  const gap = (w: LWall, centre: number, width: number) => {
    w.gaps.push([centre - width / 2, centre + width / 2]);
    ldoors.push({ fixed: w.fixed, at: w.at, a: centre - width / 2, b: centre + width / 2 });
  };

  const deep = U - F > 7.6 || beds >= 3;
  const hallW = V < 7 ? 1.6 : 2.0;
  const bathMin = V < 7 ? 1.9 : 2.4;

  // Back band geometry, decided first because the hall sits under the living room.
  let living: LRect;
  let bedRooms: { kind: RoomKind; name: string; local: LRect }[] = [];
  const partsBack: LWall[] = [];
  let m = 0; // living band depth in deep units
  const B = U - F;
  if (deep) m = clamp(B - 4.6, 2.6, 6.5);
  const rearU0 = F + m;

  if (!deep) {
    if (beds === 0) living = { u0: F, u1: U, v0: 0, v1: V };
    else if (beds === 1) {
      let lc = Math.max(V * 0.5, 4.0);
      if (V - lc < 3.0) lc = V - 3.0;
      living = { u0: F, u1: U, v0: 0, v1: lc };
      bedRooms = [{ kind: 'master', name: 'Bedroom', local: { u0: F, u1: U, v0: lc, v1: V } }];
      const w = wall('v', lc, F, U);
      partsBack.push(w);
    } else {
      const a = Math.max(3.2, V * 0.3);
      const b = V - Math.max(3.2, V * 0.28);
      living = { u0: F, u1: U, v0: a, v1: b };
      bedRooms = [
        { kind: 'master', name: 'Master bedroom', local: { u0: F, u1: U, v0: 0, v1: a } },
        { kind: 'bedroom', name: 'Bedroom 2', local: { u0: F, u1: U, v0: b, v1: V } },
      ];
      partsBack.push(wall('v', a, F, U), wall('v', b, F, U));
    }
  } else {
    living = { u0: F, u1: rearU0, v0: 0, v1: V };
    const n = Math.max(1, Math.min(beds, Math.floor(V / 3.0)));
    if (beds >= 3 && n >= 3) {
      const wm = Math.max(3.4 + 2.4, V * 0.36);
      const wo = (V - wm) / (n - 1);
      let v = 0;
      for (let i = 0; i < n - 1; i++) {
        bedRooms.push({ kind: 'bedroom', name: `Bedroom ${i + 2}`, local: { u0: rearU0, u1: U, v0: v, v1: v + wo } });
        v += wo;
        partsBack.push(wall('v', v, rearU0, U));
      }
      bedRooms.push({ kind: 'master', name: 'Master bedroom', local: { u0: rearU0, u1: U, v0: v, v1: V - 2.4 } });
      bedRooms.push({ kind: 'ensuite', name: 'En-suite', local: { u0: rearU0, u1: U, v0: V - 2.4, v1: V } });
    } else {
      const wr = V / n;
      for (let i = 0; i < n; i++) {
        bedRooms.push({ kind: i === 0 ? 'master' : 'bedroom', name: i === 0 ? 'Master bedroom' : `Bedroom ${i + 1}`, local: { u0: rearU0, u1: U, v0: i * wr, v1: (i + 1) * wr } });
        if (i > 0) partsBack.push(wall('v', i * wr, rearU0, U));
      }
    }
  }

  // Hall position: under the living room (or its rightmost part).
  const bathW = bathMin;
  let vH0: number;
  if (!deep && beds >= 2) vH0 = clamp((living.v0 + living.v1) / 2 - hallW / 2, Math.max(living.v0, 2.2), living.v1 - hallW);
  else if (!deep && beds === 1) vH0 = clamp(living.v1 - hallW - 0.3, Math.max(2.2, living.v0), living.v1 - hallW);
  else if (!deep) vH0 = V - bathW - hallW;
  else vH0 = clamp(V * 0.45 - hallW / 2, 2.4, V - bathMin - hallW);
  const vH1 = vH0 + hallW;

  rooms.push({ kind: 'kitchen', name: 'Kitchen', local: { u0: 0, u1: F, v0: 0, v1: vH0 } });
  rooms.push({ kind: 'hall', name: 'Entrance hall', local: { u0: 0, u1: F, v0: vH0, v1: vH1 } });
  rooms.push({ kind: 'bath', name: 'Bathroom', local: { u0: 0, u1: F, v0: vH1, v1: V } });
  rooms.push({ kind: 'living', name: beds === 0 ? 'Living / sleeping' : 'Living room', local: living });
  rooms.push(...bedRooms);

  // Walls and doors.
  const wEntry = wall('u', 0, 0, V);
  gap(wEntry, (vH0 + vH1) / 2, Math.min(ENTRY_DOOR_W, hallW - 0.4));
  const wFront = wall('u', F, 0, V);
  // Hall -> living: the overlap of the hall and the living room along v.
  const ovLo = Math.max(vH0, living.v0);
  const ovHi = Math.min(vH1, living.v1);
  gap(wFront, (ovLo + ovHi) / 2, Math.min(1.1, Math.max(0.8, ovHi - ovLo - 0.2)));
  // Kitchen opening onto the hall, hall -> bath.
  gap(wall('v', vH0, 0, F), F / 2, Math.max(1.4, F - 0.7));
  gap(wall('v', vH1, 0, F), F / 2, DOOR_W);
  // Bedroom doors onto the living room.
  if (!deep) {
    if (beds === 1) gap(partsBack[0], F + B / 2, DOOR_W);
    else if (beds >= 2) for (const w of partsBack) gap(w, F + B / 2, DOOR_W);
  } else {
    const wr = wall('u', rearU0, 0, V);
    const bed = bedRooms.filter((r) => r.kind !== 'ensuite');
    for (const r of bed) gap(wr, (r.local.v0 + r.local.v1) / 2, DOOR_W);
    const ens = bedRooms.find((r) => r.kind === 'ensuite');
    if (ens) gap(wall('v', ens.local.v0, rearU0, U), (rearU0 + U) / 2, DOOR_W);
  }
  return { rooms, walls, ldoors, beds: Math.max(beds, deep ? Math.max(1, bedRooms.filter((r) => r.kind !== 'ensuite').length) : beds), baths: 1 + (bedRooms.some((r) => r.kind === 'ensuite') ? 1 : 0) };
}

// -------------------------------------------------------------------------------------- the floors

function worldWall(frame: Frame, w: LWall, outline: boolean): WallSeg {
  const p0 = frame.pt(w.fixed === 'u' ? w.at : w.a, w.fixed === 'u' ? w.a : w.at);
  const p1 = frame.pt(w.fixed === 'u' ? w.at : w.b, w.fixed === 'u' ? w.b : w.at);
  const alongZ = Math.abs(p0[0] - p1[0]) < EPS;
  const axis: 'x' | 'z' = alongZ ? 'z' : 'x';
  const idx = alongZ ? 1 : 0;
  const at = alongZ ? p0[0] : p0[1];
  const gaps: [number, number][] = w.gaps.map(([g0, g1]) => {
    const q0 = frame.pt(w.fixed === 'u' ? w.at : g0, w.fixed === 'u' ? g0 : w.at)[idx];
    const q1 = frame.pt(w.fixed === 'u' ? w.at : g1, w.fixed === 'u' ? g1 : w.at)[idx];
    return [Math.min(q0, q1), Math.max(q0, q1)];
  });
  gaps.sort((a, b) => a[0] - b[0]);
  return { axis, at, a: Math.min(p0[idx], p1[idx]), b: Math.max(p0[idx], p1[idx]), gaps, outline };
}

interface Block { rect: Rect; entry: Side }

function classOf(beds: number, area: number): UnitClass {
  if (beds === 0) return 'studio';
  if (beds === 1) return '1-bed';
  if (beds === 2) return '2-bed';
  return area >= 150 ? 'penthouse' : '3-bed';
}

export function floorLabel(floor: number): string {
  return floor === 0 ? 'G' : String(floor);
}

/** The apartments of one block, in a row along its common-area wall. */
function unitsOfBlock(block: Block, prefs: Base[], floor: number, firstIndex: number): Unit[] {
  const { rect, entry } = block;
  const w = rect.x1 - rect.x0;
  const d = rect.z1 - rect.z0;
  const U = entry === 'x0' || entry === 'x1' ? w : d;
  const L = entry === 'x0' || entry === 'x1' ? d : w;
  if (U < MIN_U - EPS || L < MIN_V - EPS) return [];
  const lengths = sliceLengths(L, U, prefs);
  const out: Unit[] = [];
  let v = 0;
  lengths.forEach((len, i) => {
    const r: Rect =
      entry === 'x0' || entry === 'x1'
        ? { x0: rect.x0, x1: rect.x1, z0: rect.z0 + v, z1: rect.z0 + v + len }
        : { x0: rect.x0 + v, x1: rect.x0 + v + len, z0: rect.z0, z1: rect.z1 };
    v += len;
    const frame = new Frame(r, entry);
    const beds = bedsForV(len, U);
    const t = template(frame.U, frame.V, beds);
    const rooms: AptRoom[] = t.rooms.map((rm) => ({ ...rm, rect: frame.rectOf(rm.local) }));
    const area = (r.x1 - r.x0) * (r.z1 - r.z0);
    const id = `${floorLabel(floor)}${String.fromCharCode(65 + firstIndex + i)}`;
    const walls: WallSeg[] = t.walls.map((lw) => worldWall(frame, lw, false));
    // The outline: entry wall comes from the template (it has the door); the other three sides are plain.
    const outlineLocal: LWall[] = [
      { fixed: 'u', at: frame.U, a: 0, b: frame.V, gaps: [] },
      { fixed: 'v', at: 0, a: 0, b: frame.U, gaps: [] },
      { fixed: 'v', at: frame.V, a: 0, b: frame.U, gaps: [] },
    ];
    for (const lw of outlineLocal) walls.push(worldWall(frame, lw, true));
    // The template's own u = 0 wall is the entry wall; mark it as outline too.
    for (let k = 0; k < t.walls.length; k++) if (t.walls[k].fixed === 'u' && t.walls[k].at === 0) walls[k].outline = true;
    const doors: DoorInfo[] = t.ldoors.map((ld) => {
      const lw: LWall = { fixed: ld.fixed, at: ld.at, a: ld.a, b: ld.b, gaps: [[ld.a, ld.b]] };
      const ws = worldWall(frame, lw, false);
      const g = ws.gaps[0];
      const isEntry = ld.fixed === 'u' && ld.at === 0;
      return { axis: ws.axis, at: ws.at, g0: g[0], g1: g[1], entry: isEntry, into: frame.dir(1, 0) };
    });
    out.push({ id, floor, cls: classOf(t.beds, area), frame, rect: r, entry, rooms, walls, doors, ldoors: t.ldoors, beds: t.beds, baths: t.baths, area });
  });
  return out;
}

const PREFS: Base[][] = [
  ['2-bed', '1-bed', 'studio', '1-bed', '2-bed', '3-bed'],
  ['1-bed', '2-bed', '1-bed', 'studio', '3-bed', '2-bed'],
  ['3-bed', '2-bed', '1-bed', '2-bed'],
];

export function planFloor(type: BuildingType, floor: number): FloorPlan {
  const l = layoutFor(type);
  const inner: Rect = { x0: l.x0 + WALL, x1: l.x1 - WALL, z0: l.zBack + WALL, z1: l.zFront - WALL };
  const ground = floor === 0;
  const top = floor === l.floors - 1 && l.floors >= 3;
  const lobbyD = l.floors > 1 ? 6 : 5.6;
  const zUF = ground ? inner.z1 - lobbyD : inner.z1;
  const tower = l.tower?.rect ?? null;
  const zRB = tower ? Math.min(tower.z1 + 3, zUF) : inner.z0;
  const common: Common[] = [];
  const blocks: Block[] = [];

  const lobby: Rect | null = ground ? { x0: inner.x0, x1: inner.x1, z0: zUF, z1: inner.z1 } : null;
  if (lobby) common.push({ rect: lobby, kind: 'lobby' });

  if (!l.atrium) {
    common.push({ rect: { x0: -1, x1: 1, z0: inner.z0, z1: zUF }, kind: 'corridor' });
    blocks.push({ rect: { x0: inner.x0, x1: -1, z0: inner.z0, z1: zUF }, entry: 'x1' });
    blocks.push({ rect: { x0: 1, x1: inner.x1, z0: zRB, z1: zUF }, entry: 'x0' });
    if (tower) common.push({ rect: { x0: 1, x1: inner.x1, z0: inner.z0, z1: zRB }, kind: 'hall' });
  } else {
    const a = grow(l.atrium, 0.4);
    const zB = a.z0 - 2;
    const promL: Rect = { x0: a.x0 - 2, x1: a.x0, z0: zB, z1: zUF };
    const promR: Rect = { x0: a.x1, x1: a.x1 + 2, z0: zB, z1: zUF };
    const promB: Rect = { x0: promL.x1, x1: promR.x0, z0: zB, z1: a.z0 };
    const promF: Rect = { x0: promL.x1, x1: promR.x0, z0: a.z1, z1: Math.min(a.z1 + 2, zUF) };
    common.push({ rect: promL, kind: 'ring' }, { rect: promR, kind: 'ring' }, { rect: promB, kind: 'ring' });
    if (promF.z1 > promF.z0) common.push({ rect: promF, kind: 'ring' });
    common.push({ rect: { ...a, z1: Math.min(a.z1, zUF) }, kind: 'court' });
    common.push({ rect: { x0: promR.x1, x1: inner.x1, z0: inner.z0, z1: zRB }, kind: 'hall' });
    blocks.push({ rect: { x0: inner.x0, x1: promL.x0, z0: zB, z1: zUF }, entry: 'x1' });
    blocks.push({ rect: { x0: promR.x1, x1: inner.x1, z0: zRB, z1: zUF }, entry: 'x0' });
    blocks.push({ rect: { x0: promL.x0, x1: promR.x1, z0: inner.z0, z1: promB.z0 }, entry: 'z1' });
    if (promF.z1 < zUF) blocks.push({ rect: { x0: promL.x0, x1: promR.x1, z0: promF.z1, z1: zUF }, entry: 'z0' });
  }

  const units: Unit[] = [];
  blocks.forEach((b, bi) => {
    const prefs = top ? PREFS[2] : PREFS[(hashStr(type.id) + bi) % 2];
    units.push(...unitsOfBlock(b, prefs, floor, units.length));
  });

  const cores: FloorPlan['cores'] = [];
  if (l.tower) cores.push({ rect: l.tower.rect, kind: 'tower' });
  if (l.lift) cores.push({ rect: l.lift.rect, kind: 'lift' });
  const half = 1.3;
  return {
    floor,
    y: floor * FLOOR_PITCH,
    ceil: 3.6, // every floor is 3.6 m clear, as TypedBuilding builds them
    interior: inner,
    common,
    units,
    holes: floor >= 1 ? l.holesAt(floor) : [],
    cores,
    lobby,
    entrance: ground ? { x0: -half, x1: half } : null,
  };
}

export function planBuilding(type: BuildingType): FloorPlan[] {
  return Array.from({ length: type.floors }, (_, f) => planFloor(type, f));
}

export { YARD };
