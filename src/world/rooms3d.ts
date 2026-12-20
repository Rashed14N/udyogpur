/**
 * One floor's rooms in 3D, from the packer's output: partition walls (glass or solid by kind), a door
 * gap on the corridor side with a frame round it, a name sign beside each door (English and Bangla),
 * and ceiling light panels inside each room.
 *
 * The box lists (roomWalls, doorFrames, roomLights) are pure numbers in the floor-local frame (y = 0 at
 * the floor finish), so the no-z-fighting rules can be tested in Node. Every room keeps its walls inside
 * its own rect: neighbours meet back to back, never in one plane. Solid walls fill a PARTITION-thick band
 * on the rect's edge; glass walls are thinner and stand in the middle of that band, so a glass face never
 * lies on a rect edge where a solid neighbour's face is. Walls are as tall as the clear height, so their
 * tops meet the slab above back to back, as the stair tower's ground-floor walls do.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BUILDING } from '../config/dimensions';
import { ROOM_KINDS, type RoomKind } from '../economy/rooms';
import type { Packing, PlacedRoom } from '../economy/roomPacker';
import { roomSignSheet } from '../textures/brandTextures';
import { metricBox } from './geometry';
import type { Materials } from './materials';
import { PARTITION } from './typedLayout';

export interface WallBox {
  m: 'glass' | 'solid';
  size: [number, number, number];
  pos: [number, number, number];
}
export interface FrameBox {
  size: [number, number, number];
  pos: [number, number, number];
}

/** Kinds walled in glass; every other kind is walled solid. */
export const GLASS_KINDS: ReadonlySet<RoomKind> = new Set<RoomKind>(['meeting', 'private-office', 'open-office', 'reception', 'showroom']);
/** The clear opening of a room's door. */
export const DOOR_W = 1.0;
export const DOOR_H = 2.2;
const CEIL = BUILDING.GROUND_CEILING;
/** Solid partitions are PARTITION thick; glass ones this thick, centred in the same band. */
const GLASS_T = 0.04;
/** The door frame: this wide on the face, and this far proud of the wall on each side. */
const FRAME = 0.06;
const PROUD = 0.02;
/** A ceiling light panel (as the open floor's). */
export const PANEL: [number, number, number] = [1.6, 0.02, 0.5];

type Box = { size: [number, number, number]; pos: [number, number, number] };

/** The wall band of a room: thickness, inset from the rect, and its material. */
function band(room: PlacedRoom): { t: number; e: number; m: WallBox['m'] } {
  return GLASS_KINDS.has(room.spec.kind) ? { t: GLASS_T, e: (PARTITION - GLASS_T) / 2, m: 'glass' } : { t: PARTITION, e: 0, m: 'solid' };
}

/** A box from its extents. */
const span = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): Box => ({
  size: [x1 - x0, y1 - y0, z1 - z0],
  pos: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2],
});

/** The door gap's z range, frame included, and the x range of the corridor-side wall. */
function doorway(room: PlacedRoom) {
  const { t, e } = band(room);
  const r = room.rect;
  const wx0 = room.side === 'left' ? r.x1 - e - t : r.x0 + e;
  return { wx0, wx1: wx0 + t, g0: room.door.z - DOOR_W / 2, g1: room.door.z + DOOR_W / 2 };
}

/** Each room's four walls, the corridor-side one in two pieces with a lintel over the door. */
export function roomWalls(packing: Packing): WallBox[] {
  const out: WallBox[] = [];
  for (const room of packing.rooms) {
    const { t, e, m } = band(room);
    const r = room.rect;
    const x0 = r.x0 + e;
    const x1 = r.x1 - e;
    const z0 = r.z0 + e;
    const z1 = r.z1 - e;
    const push = (b: Box) => out.push({ m, ...b });
    // Front and back walls run between the side walls.
    push(span(x0 + t, x1 - t, 0, CEIL, z0, z0 + t));
    push(span(x0 + t, x1 - t, 0, CEIL, z1 - t, z1));
    // The far side wall is whole; the corridor side has the door.
    const farX0 = room.side === 'left' ? x0 : x1 - t;
    push(span(farX0, farX0 + t, 0, CEIL, z0, z1));
    const d = doorway(room);
    push(span(d.wx0, d.wx1, 0, CEIL, z0, d.g0 - FRAME));
    push(span(d.wx0, d.wx1, 0, CEIL, d.g1 + FRAME, z1));
    push(span(d.wx0, d.wx1, DOOR_H + FRAME, CEIL, d.g0 - FRAME, d.g1 + FRAME));
  }
  return out;
}

/** Two jambs and a head round each door, a little proud of the wall on both faces. */
export function doorFrames(packing: Packing): FrameBox[] {
  const out: FrameBox[] = [];
  for (const room of packing.rooms) {
    const d = doorway(room);
    const fx0 = d.wx0 - PROUD;
    const fx1 = d.wx1 + PROUD;
    out.push(span(fx0, fx1, 0, DOOR_H, d.g0 - FRAME, d.g0));
    out.push(span(fx0, fx1, 0, DOOR_H, d.g1, d.g1 + FRAME));
    out.push(span(fx0, fx1, DOOR_H, DOOR_H + FRAME, d.g0 - FRAME, d.g1 + FRAME));
  }
  return out;
}

/** Ceiling light panel centres (x, z): about one per 4 m each way, evenly spread inside each room. */
export function roomLights(packing: Packing): [number, number][] {
  const out: [number, number][] = [];
  for (const room of packing.rooms) {
    const r = room.rect;
    const nx = Math.max(1, Math.round((r.x1 - r.x0) / 4));
    const nz = Math.max(1, Math.round((r.z1 - r.z0) / 4));
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) out.push([r.x0 + ((i + 0.5) * (r.x1 - r.x0)) / nx, r.z0 + ((j + 0.5) * (r.z1 - r.z0)) / nz]);
  }
  return out;
}

/** Name sign: its size, height of its centre, and distance from the door's frame along the wall. */
const SIGN_W = 0.64;
const SIGN_H = 0.24;
const SIGN_Y = 1.6;
const SIGN_GAP = 0.15;

/** How buildRooms hands its boxes to the building: merged per material in the floor group, and colliders. */
export interface RoomSink {
  /** Floor finish height in the building frame. */
  y: number;
  box(size: [number, number, number], pos: [number, number, number], m: THREE.Material, solid: boolean): void;
  collider(size: [number, number, number], pos: [number, number, number]): void;
  own(x: THREE.Texture | THREE.BufferGeometry | THREE.Material): void;
}

/**
 * Builds one floor's rooms into `group`. Solid walls, frames and lights go through sink.box (merged with
 * the rest of the floor per material); glass walls are merged here into one mesh that casts no shadow;
 * all signs share one texture sheet and one mesh. Colliders for every wall and frame, none in the gaps.
 */
export function buildRooms(group: THREE.Group, packing: Packing, mats: Materials, sink: RoomSink): void {
  if (!packing.rooms.length) return;
  const { y } = sink;
  const at = (p: [number, number, number]): [number, number, number] => [p[0], p[1] + y, p[2]];
  const solid = mats.plaster('#eeece8');
  const frame = mats.darkMetal();
  const panel = mats.emissive('#fff4dd', 2.2);

  const glass: THREE.BufferGeometry[] = [];
  for (const w of roomWalls(packing)) {
    if (w.m === 'solid') sink.box(w.size, at(w.pos), solid, true);
    else {
      const g = metricBox(w.size[0], w.size[1], w.size[2], 2);
      const p = at(w.pos);
      g.translate(p[0], p[1], p[2]);
      glass.push(g);
      sink.collider(w.size, p);
    }
  }
  if (glass.length) {
    const merged = mergeGeometries(glass, false);
    glass.forEach((g) => g.dispose());
    if (merged) {
      sink.own(merged);
      const mesh = new THREE.Mesh(merged, mats.glassPane('#e4f1f0'));
      mesh.name = 'room-glass';
      mesh.renderOrder = 1;
      group.add(mesh);
    }
  }
  for (const f of doorFrames(packing)) sink.box(f.size, at(f.pos), frame, true);
  for (const [x, z] of roomLights(packing)) sink.box(PANEL, [x, y + CEIL - 0.012, z], panel, false);

  // Signs: one row of the sheet per room, on the corridor face of the wall, on the front side of the door.
  const names = packing.rooms.map((r) => ROOM_KINDS.find((k) => k.id === r.spec.kind) ?? { en: r.spec.kind, bn: r.spec.kind });
  const sheet = roomSignSheet(names.map((k) => ({ en: k.en, bn: k.bn })));
  sink.own(sheet);
  const n = packing.rooms.length;
  const planes = packing.rooms.map((room, i) => {
    const d = doorway(room);
    const face = room.side === 'left' ? d.wx1 + 0.01 : d.wx0 - 0.01;
    const g = new THREE.PlaneGeometry(SIGN_W, SIGN_H);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let k = 0; k < uv.count; k++) uv.setY(k, (n - 1 - i + uv.getY(k)) / n);
    g.rotateY(room.side === 'left' ? Math.PI / 2 : -Math.PI / 2); // face the corridor
    g.translate(face, y + SIGN_Y, d.g1 + FRAME + SIGN_GAP + SIGN_W / 2);
    return g;
  });
  const signs = mergeGeometries(planes, false);
  planes.forEach((g) => g.dispose());
  if (signs) {
    sink.own(signs);
    const m = new THREE.MeshBasicMaterial({ map: sheet, toneMapped: false });
    sink.own(m);
    const mesh = new THREE.Mesh(signs, m);
    mesh.name = 'room-signs';
    group.add(mesh);
  }
}
