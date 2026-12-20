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
import { fitoutFor, type Prop, type PropKind } from './roomFitout';
import { box, itemModel, mat } from './tenantBuilding';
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
  own(x: THREE.Texture | THREE.BufferGeometry | THREE.Material | THREE.InstancedMesh): void;
}

// ------------------------------------------------------------------ fit-out ---

/** Every server rack's lights share this one material; blinkServerLights animates it from the frame loop. */
export const RACK_LIGHTS = new THREE.MeshStandardMaterial({ color: '#0b1a10', emissive: new THREE.Color('#3dff7a'), emissiveIntensity: 1.6, roughness: 0.4 });
const GREEN = new THREE.Color('#3dff7a');
const AMBER = new THREE.Color('#ffb03d');

/** Called once a frame: the rack lights flicker in steps of a fifth of a second, now and then amber. */
export function blinkServerLights(elapsed: number): void {
  const k = Math.floor(elapsed * 5);
  const r = Math.abs(Math.sin(k * 12.9898) * 43758.5453) % 1;
  RACK_LIGHTS.emissiveIntensity = r > 0.35 ? 2.2 : 0.5;
  RACK_LIGHTS.emissive.copy(r > 0.93 ? AMBER : GREEN);
}

/** The material of every other prop: its colours are in the geometry, one colour per part. */
let propMaterial: THREE.MeshStandardMaterial | null = null;
const propMat = () => (propMaterial ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }));

const WOOD = '#9a6a43';
const DARK = '#2a2e35';
const STEEL = '#9aa1a8';
const WHITE = '#f2efe9';

/** A prop that itemModel does not have, as a few boxes, its front facing +z, y = 0 at the floor. */
function propModel(kind: PropKind, accent: string): THREE.Group {
  switch (kind) {
    case 'desk': case 'chair': case 'sofa': case 'shelf': case 'table': case 'plant': case 'counter':
      return itemModel(kind, accent);
  }
  const g = new THREE.Group();
  const b = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material) => void box(g, w, h, d, x, y, z, m);
  switch (kind) {
    case 'rack':
      b(0.6, 1.9, 0.8, 0, 0, 0, mat('#1d2026', 0.4, 0.5));
      for (let i = 0; i < 6; i++) b(0.5, 0.02, 0.01, 0, 0.3 + i * 0.25, 0.41, RACK_LIGHTS);
      break;
    case 'screen':
      for (const sx of [-0.6, 0.6]) {
        b(0.1, 0.03, 0.4, sx, 0, 0, mat(STEEL, 0.3, 0.7));
        b(0.06, 1.0, 0.06, sx, 0.03, 0, mat(STEEL, 0.3, 0.7));
      }
      b(1.6, 0.9, 0.05, 0, 1.0, 0, mat('#1b2a3a', 0.15));
      break;
    case 'sink': // set into the counter's top (1.1 m)
      b(0.5, 0.02, 0.4, 0, 1.101, 0, mat('#c4c9ce', 0.2, 0.8));
      b(0.03, 0.25, 0.03, 0, 1.121, -0.17, mat('#c4c9ce', 0.2, 0.8));
      b(0.03, 0.03, 0.15, 0, 1.341, -0.1, mat('#c4c9ce', 0.2, 0.8));
      break;
    case 'kettle': // on the counter
      b(0.16, 0.2, 0.16, 0, 1.101, 0, mat('#f4f4f2', 0.3));
      b(0.1, 0.03, 0.1, 0, 1.301, 0, mat(DARK));
      break;
    case 'fridge':
      b(0.7, 1.8, 0.7, 0, 0, 0, mat('#e8e8e6', 0.3));
      b(0.03, 0.4, 0.03, 0.28, 1.3, 0.365, mat(STEEL, 0.3, 0.7));
      b(0.03, 0.6, 0.03, 0.28, 0.4, 0.365, mat(STEEL, 0.3, 0.7));
      break;
    case 'rug':
      b(2.4, 0.012, 1.6, 0, 0.002, 0, mat('#7d5a50', 0.95));
      b(2.0, 0.003, 1.2, 0, 0.014, 0, mat('#b98b6e', 0.95));
      break;
    case 'lamp':
      b(0.3, 0.03, 0.3, 0, 0, 0, mat(DARK, 0.4, 0.6));
      b(0.03, 1.3, 0.03, 0, 0.03, 0, mat(DARK, 0.4, 0.6));
      b(0.4, 0.3, 0.4, 0, 1.3, 0, mat('#f3ead8', 0.9));
      break;
    case 'reception-desk':
      b(2.0, 1.05, 0.8, 0, 0, 0, mat(WHITE, 0.4));
      b(2.0, 0.04, 0.8, 0, 1.05, 0, mat(WOOD, 0.5));
      b(1.9, 0.5, 0.02, 0, 0.3, 0.39 + 0.02, mat(accent, 0.5));
      break;
    case 'logo-wall':
      for (const sx of [-0.9, 0.9]) b(0.3, 0.2, 0.2, sx, 0, 0, mat(DARK));
      b(2.4, 2.0, 0.12, 0, 0.2, 0, mat(accent, 0.5));
      b(0.9, 0.9, 0.02, 0, 0.75, 0.07, mat('#ffffff', 0.4));
      break;
    case 'prayer-mat':
      b(0.7, 0.012, 1.2, 0, 0.002, 0, mat('#2f6b4f', 0.95));
      b(0.7, 0.004, 0.2, 0, 0.014, -0.5, mat('#c9a646', 0.95));
      break;
    case 'shoe-rack':
      for (const y of [0, 0.22, 0.47]) b(0.94, 0.03, 0.35, 0, y, 0, mat(WOOD));
      for (const sx of [-0.485, 0.485]) b(0.03, 0.5, 0.35, sx, 0, 0, mat(WOOD));
      break;
    case 'basin':
      b(0.9, 0.8, 0.45, 0, 0, 0.025, mat(WHITE, 0.4));
      b(0.5, 0.05, 0.3, 0, 0.8, 0.05, mat('#ffffff', 0.2));
      b(0.9, 1.1, 0.05, 0, 0.8, -0.225, mat('#dfe3e6', 0.5));
      b(0.03, 0.15, 0.03, 0, 0.85, -0.16, mat('#c4c9ce', 0.2, 0.8));
      break;
    case 'mirror': // on the basin's back panel
      b(0.6, 0.8, 0.02, 0, 1.05, -0.189, mat('#cfe3ea', 0.05, 0.9));
      break;
    case 'cubicle':
      for (const sx of [-0.48, 0.48]) {
        b(0.04, 1.95, 1.5, sx, 0.15, 0, mat('#c8ccd2', 0.5));
        for (const sz of [-0.7, 0.7]) b(0.04, 0.15, 0.06, sx, 0, sz, mat(STEEL, 0.3, 0.7));
      }
      b(0.92, 1.95, 0.04, 0, 0.15, -0.73, mat('#c8ccd2', 0.5));
      b(0.9, 1.85, 0.04, 0, 0.2, 0.73, mat('#5b6f8a', 0.5));
      b(0.03, 0.12, 0.03, 0.35, 1.0, 0.765, mat(STEEL, 0.3, 0.7));
      break;
    case 'plinth':
      b(0.6, 1.0, 0.6, 0, 0, 0, mat('#f4f2ee', 0.4));
      b(0.3, 0.2, 0.2, 0, 1.0, 0, mat(accent, 0.4));
      break;
    case 'art': // a low ledge against the wall, a framed picture standing on it
      b(1.2, 0.8, 0.4, 0, 0, 0, mat(WOOD));
      b(0.9, 0.7, 0.04, 0, 0.8, -0.12, mat(DARK));
      b(0.8, 0.3, 0.01, 0, 0.85, -0.0945, mat(accent, 0.8));
      b(0.8, 0.3, 0.01, 0, 1.15, -0.0945, mat('#e8d9b5', 0.8));
      break;
  }
  return g;
}

/** A prop's boxes merged into one geometry coloured per vertex; rack lights become a second group. */
function propGeometry(kind: PropKind, accent: string): THREE.BufferGeometry {
  const g = propModel(kind, accent);
  g.updateMatrixWorld(true);
  const body: THREE.BufferGeometry[] = [];
  const lights: THREE.BufferGeometry[] = [];
  g.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const geo = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
    const m = mesh.material as THREE.MeshStandardMaterial;
    const c = m === RACK_LIGHTS ? new THREE.Color('#ffffff') : m.color;
    const n = geo.attributes.position.count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    (m === RACK_LIGHTS ? lights : body).push(geo);
  });
  const parts = [body, lights].filter((l) => l.length).map((l) => mergeGeometries(l, false));
  [...body, ...lights].forEach((x) => x.dispose());
  if (parts.length === 1) return parts[0];
  const out = mergeGeometries(parts, true);
  parts.forEach((x) => x.dispose());
  return out;
}

/**
 * The default fit-out of one floor's rooms: one InstancedMesh per prop kind, in the floor's group (so a
 * hidden floor hides its props). The seed is `plotId:floor`; each room adds its index.
 */
export function buildFitout(group: THREE.Group, packing: Packing, y: number, seed: string, accent: string, own: RoomSink['own']): void {
  const byKind = new Map<PropKind, Prop[]>();
  for (const room of packing.rooms) {
    for (const p of fitoutFor(room, `${seed}:${room.index}`)) {
      const list = byKind.get(p.kind) ?? [];
      list.push(p);
      byKind.set(p.kind, list);
    }
  }
  const o = new THREE.Object3D();
  for (const [kind, props] of byKind) {
    const geo = propGeometry(kind, accent);
    own(geo);
    const mesh = new THREE.InstancedMesh(geo, geo.groups.length ? [propMat(), RACK_LIGHTS] : propMat(), props.length);
    mesh.name = `prop-${kind}`;
    props.forEach((p, i) => {
      o.position.set(p.x, y, p.z);
      o.rotation.set(0, p.yaw, 0);
      o.scale.setScalar(p.scale ?? 1);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
    });
    mesh.computeBoundingSphere();
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    own(mesh);
    group.add(mesh);
  }
}

/**
 * Builds one floor's rooms into `group`. Solid walls, frames and lights go through sink.box (merged with
 * the rest of the floor per material); glass walls are merged here into one mesh that casts no shadow;
 * all signs share one texture sheet and one mesh. Colliders for every wall and frame, none in the gaps.
 * With `fitout` (seed `plotId:floor`, the tenant's accent colour) each room also gets its default props.
 */
export function buildRooms(group: THREE.Group, packing: Packing, mats: Materials, sink: RoomSink, fitout?: { seed: string; accent: string }): void {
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
  if (fitout) buildFitout(group, packing, y, fitout.seed, fitout.accent, sink.own);
}
