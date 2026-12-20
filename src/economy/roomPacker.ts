/**
 * Places a floor's rooms: a 2 m corridor runs back from the entrance (x = 0) to the back wall, and
 * rooms sit on its left (x < 0) and right (x > 0), alternating, each side filling from the front.
 * Slots that hit the stair tower, the lift or the atrium are skipped past, never squeezed. Pure
 * numbers in the building-local frame of typedLayout (z towards the street, rects with z0 < z1).
 */
import { subtractRects } from '../world/geometry';
import { WALL, layoutFor, type Rect } from '../world/typedLayout';
import type { BuildingType } from './buildingTypes';
import { CORRIDOR_W, ROOM_DIMS, type RoomKind, type RoomSpec } from './rooms';

export interface PlacedRoom {
  index: number;
  spec: RoomSpec;
  rect: Rect;
  side: 'left' | 'right';
  /** The gap in the wall facing the corridor, at the middle of the room's width. */
  door: { x: number; z: number; facing: 'left' | 'right' };
}

export interface Packing {
  rooms: PlacedRoom[];
  corridor: Rect;
  /** What is left inside the walls once rooms, corridor, tower, lift and atrium are taken out. */
  open: Rect[];
  /** Furniture spots (x, z) inside rooms of that kind, or in the open area for 'open'. */
  spots(kind: RoomKind | 'open'): [number, number][];
}

export type PackResult = { ok: true; packing: Packing } | { ok: false; fail: number };

/** On the ground floor the rooms stay this far back from the front wall's inside face, clear of the entrance. */
const ENTRANCE_CLEARANCE = 2;
/** Furniture keeps this far from a room's walls, and sits on this grid. */
const SPOT_MARGIN = 0.5;
const SPOT_STEP = 2;
const EPS = 1e-9;

const hits = (a: Rect, b: Rect) => a.x0 < b.x1 - EPS && b.x0 < a.x1 - EPS && a.z0 < b.z1 - EPS && b.z0 < a.z1 - EPS;
const area = (r: Rect) => (r.x1 - r.x0) * (r.z1 - r.z0);

/**
 * Rooms keep this far from the atrium's edge: its guard rail (glass, handrail and a 0.1 m collider) stands
 * centred on that edge, and a room wall there would swallow half of it.
 */
export const ATRIUM_CLEARANCE = 0.4;

/** Tower, lift and atrium rects, on every floor alike; for rooms the atrium is grown by ATRIUM_CLEARANCE. */
function obstaclesOf(type: BuildingType, clearance = ATRIUM_CLEARANCE): Rect[] {
  const l = layoutFor(type);
  const a = l.atrium;
  const atrium = a ? { x0: a.x0 - clearance, x1: a.x1 + clearance, z0: a.z0 - clearance, z1: a.z1 + clearance } : null;
  return [l.tower?.rect, l.lift?.rect, atrium].filter((r): r is Rect => !!r);
}

function interiorOf(type: BuildingType): Rect {
  const l = layoutFor(type);
  return { x0: l.x0 + WALL, x1: l.x1 - WALL, z0: l.zBack + WALL, z1: l.zFront - WALL };
}

/** The floor's area inside the walls a room may take: minus the tower, lift, atrium (with its clearance) and corridor. */
export function usableArea(type: BuildingType): number {
  const inner = interiorOf(type);
  const corridor: Rect = { x0: -CORRIDOR_W / 2, x1: CORRIDOR_W / 2, z0: inner.z0, z1: inner.z1 };
  return subtractRects(inner, [corridor, ...obstaclesOf(type)]).reduce((s, r) => s + area(r), 0);
}

/** Points on a SPOT_STEP grid, centred in the rect shrunk by SPOT_MARGIN, front rows first. */
function gridSpots(r: Rect): [number, number][] {
  const w = r.x1 - r.x0 - 2 * SPOT_MARGIN;
  const d = r.z1 - r.z0 - 2 * SPOT_MARGIN;
  if (w < 0 || d < 0) return [];
  const nx = Math.floor(w / SPOT_STEP + EPS) + 1;
  const nz = Math.floor(d / SPOT_STEP + EPS) + 1;
  const cx = (r.x0 + r.x1) / 2;
  const cz = (r.z0 + r.z1) / 2;
  const out: [number, number][] = [];
  for (let j = nz - 1; j >= 0; j--) {
    for (let i = 0; i < nx; i++) out.push([cx + (i - (nx - 1) / 2) * SPOT_STEP, cz + (j - (nz - 1) / 2) * SPOT_STEP]);
  }
  return out;
}

export function packFloor(type: BuildingType, floor: number, rooms: RoomSpec[]): PackResult {
  const inner = interiorOf(type);
  const blocks = obstaclesOf(type);
  const half = CORRIDOR_W / 2;
  const corridor: Rect = { x0: -half, x1: half, z0: inner.z0, z1: inner.z1 };
  const start = floor === 0 ? inner.z1 - ENTRANCE_CLEARANCE : inner.z1;
  const cursor = { left: start, right: start };
  const placed: PlacedRoom[] = [];

  for (let index = 0; index < rooms.length; index++) {
    const spec = rooms[index];
    const dims = ROOM_DIMS[spec.size];
    const side = index % 2 === 0 ? 'left' : 'right';
    const x0 = side === 'left' ? -half - dims.depth : half;
    const x1 = side === 'left' ? -half : half + dims.depth;
    if (x0 < inner.x0 - EPS || x1 > inner.x1 + EPS) return { ok: false, fail: index };
    let z1 = cursor[side];
    let rect: Rect | null = null;
    for (;;) {
      const z0 = z1 - dims.width;
      if (z0 < inner.z0 - EPS) return { ok: false, fail: index };
      const slot: Rect = { x0, x1, z0, z1 };
      const hit = blocks.find((b) => hits(slot, b));
      if (!hit) {
        rect = slot;
        break;
      }
      z1 = hit.z0; // skip past the obstacle, towards the back
    }
    cursor[side] = rect.z0;
    placed.push({
      index,
      spec,
      rect,
      side,
      door: { x: side === 'left' ? rect.x1 : rect.x0, z: (rect.z0 + rect.z1) / 2, facing: side === 'left' ? 'right' : 'left' },
    });
  }

  // The strip round the atrium is no place for a room but still open floor.
  const open = subtractRects(inner, [corridor, ...placed.map((p) => p.rect), ...obstaclesOf(type, 0)]);
  return {
    ok: true,
    packing: {
      rooms: placed,
      corridor,
      open,
      spots(kind) {
        if (kind === 'open') return open.flatMap(gridSpots);
        return placed.filter((p) => p.spec.kind === kind).flatMap((p) => gridSpots(p.rect));
      },
    },
  };
}
