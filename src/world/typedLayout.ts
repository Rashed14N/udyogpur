/**
 * Where everything goes inside a typed building: the stair tower, the lift, the atrium, and the
 * free spots for furniture. Pure numbers (no Three.js, no physics), so every type's layout can be
 * tested in Node. TypedBuilding turns these rectangles into walls, slabs and colliders.
 *
 * Local frame, as for every shop: x across the frontage, z towards the street (the plot's building
 * line is z = 0), y = 0 at the ground-floor finish. The facade stands YARD metres behind the line.
 */
import { BUILDING, STAIR_RUN, UPPER_FLOOR_Y } from '../config/dimensions';
import { YARD, type BuildingType } from '../economy/buildingTypes';

export interface Rect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

/** Floors are this far apart in every building: 3.6 m clear + the 0.3 m slab, as the stair is solved for. */
export const FLOOR_PITCH = UPPER_FLOOR_Y;
export const WALL = BUILDING.WALL_THICKNESS;
/** Width of one stair flight, the partition between the two, and the landings at each end. */
export const FLIGHT_W = 1.6;
export const PARTITION = 0.2;
const LANDING = 1.7;
const LIFT_SIZE = 2.4;
/** Slab holes are a little narrower than the column they open, so no two faces share a plane. */
const INSET = 0.02;

export interface Flight {
  /** Flight k climbs from level k to level k + 1. */
  col: 'A' | 'B';
  /** The column it climbs in, and the opening it needs in the slab above. */
  rect: Rect;
  hole: Rect;
  /** z of the first riser (level k) and of the top (level k + 1). */
  startZ: number;
  endZ: number;
}

export interface TypedLayout {
  type: BuildingType;
  x0: number;
  x1: number;
  zFront: number;
  zBack: number;
  floors: number;
  /** The enclosed stair, in the back-right corner. Null for a one-floor building. */
  tower: { rect: Rect; inner: Rect; colA: Rect; colB: Rect; flights: Flight[]; doorway: { x0: number; x1: number; z: number };
    /** A door in the tower's left wall at the back landing, where you arrive on odd floors. */
    sideDoor: { z0: number; z1: number };
    /** True on floors where it is cut: odd floors with another flight starting from the back landing. */
    sideDoorAt(level: number): boolean;
  } | null;
  /** The lift shaft beside the tower, for buildings of more than four floors. */
  lift: { rect: Rect; doorX: number; doorZ: number } | null;
  /** The mall's atrium: open through every floor above the ground. */
  atrium: Rect | null;
  /** The openings in the slab at a level (1 … floors − 1): over the arriving flight, the lift shaft and the atrium. */
  holesAt(level: number): Rect[];
  /** Where to stand at the foot of the flight that climbs from `floor`, facing it. */
  stairFoot(floor: number): { x: number; y: number; z: number; yaw: number };
  /** Where to stand in front of the lift door on a floor, facing it. Null without a lift. */
  liftLobby(floor: number): { x: number; y: number; z: number; yaw: number } | null;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function layoutFor(type: BuildingType): TypedLayout {
  const { w, d } = type.footprint;
  const floors = type.floors;
  const x0 = -w / 2;
  const x1 = w / 2;
  const zFront = -YARD;
  const zBack = zFront - d;

  let tower: TypedLayout['tower'] = null;
  if (floors > 1) {
    const xr = x1 - WALL;
    const tx0 = xr - (2 * FLIGHT_W + PARTITION);
    const zb = zBack + WALL + LANDING; // the back end of the flights
    const zf = zb + STAIR_RUN; // the front end of the flights
    const zTop = zf + LANDING; // the tower's front wall stands here
    const colA: Rect = { x0: tx0, x1: tx0 + FLIGHT_W, z0: zb, z1: zf };
    const colB: Rect = { x0: tx0 + FLIGHT_W + PARTITION, x1: xr, z0: zb, z1: zf };
    const flights: Flight[] = [];
    for (let k = 0; k < floors - 1; k++) {
      const a = k % 2 === 0;
      const rect = a ? colA : colB;
      flights.push({
        col: a ? 'A' : 'B',
        rect,
        hole: { x0: rect.x0 + INSET, x1: rect.x1 - INSET, z0: zb, z1: zf },
        startZ: a ? zf : zb,
        endZ: a ? zb : zf,
      });
    }
    const inner: Rect = { x0: tx0, x1: xr, z0: zBack + WALL, z1: zTop };
    tower = { rect: { x0: tx0 - WALL, x1, z0: zBack, z1: zTop + WALL }, inner, colA, colB, flights, doorway: { x0: tx0 + 0.7, x1: xr - 0.7, z: zTop + WALL / 2 },
      sideDoor: { z0: zBack + WALL + 0.25, z1: zb - 0.25 },
      sideDoorAt: (level) => level % 2 === 1 && level <= floors - 2,
    };
  }

  let lift: TypedLayout['lift'] = null;
  if (floors > 4 && tower) {
    const rect: Rect = { x0: tower.rect.x0 - LIFT_SIZE, x1: tower.rect.x0, z0: zBack + LANDING + WALL + 0.7, z1: zBack + LANDING + WALL + 0.7 + LIFT_SIZE + 0.2 };
    lift = { rect, doorX: (rect.x0 + rect.x1) / 2, doorZ: rect.z1 };
  }

  let atrium: Rect | null = null;
  if (type.family === 'mall' && tower) {
    const left = x0 + 3;
    const right = (lift?.rect.x0 ?? tower.rect.x0) - 2;
    const aw = Math.min(clamp(w - 20, 6, 14), right - left);
    const cx = (left + right) / 2;
    const z1 = zFront - 5;
    const ad = clamp(d - 12, 6, 14);
    atrium = { x0: cx - aw / 2, x1: cx + aw / 2, z0: z1 - ad, z1 };
  }

  return {
    type,
    x0,
    x1,
    zFront,
    zBack,
    floors,
    tower,
    lift,
    atrium,
    holesAt(level) {
      if (level < 1 || level >= floors || !tower) return [];
      const out = [tower.flights[level - 1].hole];
      if (lift) out.push(lift.rect);
      if (atrium) out.push(atrium);
      return out;
    },
    stairFoot(floor) {
      const f = tower!.flights[floor];
      const x = (f.rect.x0 + f.rect.x1) / 2;
      // Flight A climbs towards the back (facing −z, yaw 0); flight B towards the front (yaw π).
      return f.col === 'A' ? { x, y: floor * FLOOR_PITCH, z: f.startZ + 0.6, yaw: 0 } : { x, y: floor * FLOOR_PITCH, z: f.startZ - 0.6, yaw: Math.PI };
    },
    liftLobby(floor) {
      if (!lift) return null;
      return { x: lift.doorX, y: floor * FLOOR_PITCH, z: lift.doorZ + 1.4, yaw: Math.PI };
    },
  };
}

const grow = (r: Rect, m: number): Rect => ({ x0: r.x0 - m, x1: r.x1 + m, z0: r.z0 - m, z1: r.z1 + m });
const hits = (a: Rect, b: Rect) => a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1;

/** Up to 14 free spots (x, z) on a floor for furniture: front rows first, clear of the stair, lift, atrium and entrance. */
export function spotsFor(type: BuildingType, floor: number): [number, number][] {
  const l = layoutFor(type);
  const blocked: Rect[] = [];
  if (l.tower) blocked.push(grow(l.tower.rect, 1.2), { ...l.tower.rect, z1: l.tower.rect.z1 + 2.2, x0: l.tower.rect.x0 - 1.2, x1: l.tower.rect.x1 + 1.2 });
  if (l.lift) blocked.push(grow(l.lift.rect, 0.8), { x0: l.lift.rect.x0 - 0.8, x1: l.lift.rect.x1 + 0.8, z0: l.lift.rect.z1, z1: l.lift.rect.z1 + 3 });
  if (l.atrium) blocked.push(grow(l.atrium, 1.2));
  if (floor === 0) blocked.push({ x0: -2.6, x1: 2.6, z0: l.zFront - 5, z1: l.zFront });
  const out: [number, number][] = [];
  for (let z = l.zFront - 3; z > l.zBack + 2.4; z -= 3.4) {
    for (let x = Math.ceil((l.x0 + 2.4) / 3.6) * 3.6; x < l.x1 - 2.4; x += 3.6) {
      const cell: Rect = { x0: x - 0.6, x1: x + 0.6, z0: z - 0.6, z1: z + 0.6 };
      if (blocked.some((b) => hits(cell, b))) continue;
      out.push([x, z]);
    }
  }
  return out.slice(0, 14);
}

/** The floors whose interiors are drawn: those within 2 of the visitor; a visitor outside sees the lobby and the two floors above it through the glass. */
export function visibleFloors(floors: number, visitor: number | null): Set<number> {
  const at = visitor ?? 0;
  const out = new Set<number>();
  for (let f = Math.max(0, at - 2); f <= Math.min(floors - 1, at + 2); f++) if (visitor !== null || f <= 2) out.add(f);
  return out;
}
