/**
 * The default fit-out of a planned room: what stands in it before the startup buys anything, by kind,
 * plus decoration (wall art on a low ledge, corner plants, rugs) picked from a seed. Pure numbers, no
 * Three.js: rooms3d.ts turns the props into one InstancedMesh per kind and floor.
 *
 * Props are laid out in a room frame: u runs from the far wall (0) to the corridor wall with the door
 * (depth D), v along the room's width (W) from its z0 edge. Every prop keeps 0.3 m clear of the walls'
 * inner faces and 1 m from the door gap, and standing props never overlap; a candidate that breaks a
 * rule is left out, so one layout serves every size. Yaw is about +y, props face +z at yaw 0 (as itemModel).
 */
import type { PlacedRoom } from '../economy/roomPacker';
import { PARTITION } from './typedLayout';

export type PropKind =
  | 'desk' | 'chair' | 'sofa' | 'shelf' | 'table' | 'plant' | 'counter' | 'rack' | 'screen' | 'sink' | 'fridge'
  | 'kettle' | 'rug' | 'lamp' | 'reception-desk' | 'logo-wall' | 'prayer-mat' | 'shoe-rack' | 'basin' | 'mirror'
  | 'cubicle' | 'plinth' | 'art';

export interface Prop { kind: PropKind; x: number; z: number; yaw: number; scale?: number }

/** Width (along the prop's x), height and depth (front to back) of each prop, unscaled, in metres. */
export const PROP_SIZE: Record<PropKind, [number, number, number]> = {
  desk: [1.4, 0.76, 0.7],
  chair: [0.5, 0.97, 0.5],
  sofa: [2.0, 0.87, 0.85],
  shelf: [1.04, 1.85, 0.32],
  table: [2.4, 0.77, 1.1],
  plant: [0.5, 1.45, 0.5],
  counter: [2.5, 1.1, 0.7],
  rack: [0.6, 1.9, 0.84],
  screen: [1.6, 1.9, 0.4],
  sink: [0.5, 0.12, 0.4],
  fridge: [0.7, 1.8, 0.7],
  kettle: [0.18, 0.25, 0.18],
  rug: [2.4, 0.014, 1.6],
  lamp: [0.4, 1.6, 0.4],
  'reception-desk': [2.0, 1.1, 0.8],
  'logo-wall': [2.4, 2.2, 0.2],
  'prayer-mat': [0.7, 0.012, 1.2],
  'shoe-rack': [1.0, 0.5, 0.35],
  basin: [0.9, 1.9, 0.5],
  mirror: [0.6, 0.8, 0.03],
  cubicle: [1.0, 2.1, 1.5],
  plinth: [0.6, 1.2, 0.6],
  art: [1.2, 1.6, 0.4],
};

/** Props that lie under others (rugs) or ride on another prop (a sink and kettle on the counter, a mirror on the basin). */
const LAYERED = new Set<PropKind>(['rug', 'sink', 'kettle', 'mirror']);
/** Clear of the wall's inner face, and of the door gap. */
const WALL_CLEAR = 0.3;
const DOOR_CLEAR = 1;
const DOOR_HALF = 0.5;
const EPS = 1e-6;

/** Which way a prop faces in the room frame: towards the door (+u), the far wall (-u), or along the width. */
type Face = 'door' | 'back' | '+v' | '-v';
type Box = { u0: number; u1: number; v0: number; v1: number };

/** FNV-1a over the seed, then mulberry32: the same seed always gives the same sequence. */
function rng(seed: string): () => number {
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 0x01000193);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled<T>(xs: T[], rnd: () => number): T[] {
  const out = xs.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

class Layout {
  readonly D: number;
  readonly W: number;
  readonly props: Prop[] = [];
  private readonly solid: Box[] = [];
  private readonly m = PARTITION + WALL_CLEAR;

  constructor(private readonly room: PlacedRoom) {
    this.D = room.rect.x1 - room.rect.x0;
    this.W = room.rect.z1 - room.rect.z0;
  }

  /** The prop's footprint in the room frame. */
  box(kind: PropKind, u: number, v: number, face: Face, scale = 1): Box {
    const [w, , d] = PROP_SIZE[kind];
    const along = face === 'door' || face === 'back';
    const eu = ((along ? d : w) * scale) / 2;
    const ev = ((along ? w : d) * scale) / 2;
    return { u0: u - eu, u1: u + eu, v0: v - ev, v1: v + ev };
  }

  /** Inside the walls' clearance and far enough from the door gap (on the u = D edge, at v = W / 2). */
  inside(b: Box): boolean {
    const { D, W, m } = this;
    if (b.u0 < m - EPS || b.u1 > D - m + EPS || b.v0 < m - EPS || b.v1 > W - m + EPS) return false;
    const du = D - b.u1;
    const dv = Math.max(0, b.v0 - (W / 2 + DOOR_HALF), W / 2 - DOOR_HALF - b.v1);
    return Math.hypot(du, dv) >= DOOR_CLEAR - EPS;
  }

  free(b: Box): boolean {
    return !this.solid.some((o) => b.u0 < o.u1 - EPS && o.u0 < b.u1 - EPS && b.v0 < o.v1 - EPS && o.v0 < b.v1 - EPS);
  }

  /** Places the prop if it fits; true when placed. */
  add(kind: PropKind, u: number, v: number, face: Face, scale?: number): boolean {
    const b = this.box(kind, u, v, face, scale);
    if (!this.inside(b)) return false;
    if (!LAYERED.has(kind)) {
      if (!this.free(b)) return false;
      this.solid.push(b);
    }
    const r = this.room.rect;
    const left = this.room.side === 'left'; // its door is on its x1 edge
    const x = left ? r.x0 + u : r.x1 - u;
    const z = r.z0 + v;
    const toDoor = left ? Math.PI / 2 : -Math.PI / 2;
    const yaw = face === 'door' ? toDoor : face === 'back' ? -toDoor : face === '+v' ? 0 : Math.PI;
    const p: Prop = { kind, x, z, yaw };
    if (scale !== undefined && scale !== 1) p.scale = scale;
    this.props.push(p);
    return true;
  }

  /** The first candidate that fits. */
  first(cands: [PropKind, number, number, Face, number?][]): boolean {
    return cands.some(([k, u, v, f, s]) => this.add(k, u, v, f, s));
  }

  /** Centres of n props of `size` spread along [a, b] at `pitch`, as many as fit, centred. */
  row(a: number, b: number, size: number, pitch: number, max = 99): number[] {
    const n = Math.max(0, Math.min(max, Math.floor((b - a - size) / pitch + EPS) + 1));
    const c = (a + b) / 2;
    return Array.from({ length: n }, (_, i) => c + (i - (n - 1) / 2) * pitch);
  }

  get lo(): number {
    return this.m;
  }
  /** The far end of the room in u that is clear of the door, wherever v is. */
  get uMax(): number {
    return this.D - DOOR_CLEAR;
  }
  get vHi(): number {
    return this.W - this.m;
  }
}

/** Desk with its chair behind it, both facing the door; `u0` is where the chair's back edge goes. */
function deskPair(L: Layout, u0: number, v: number): boolean {
  const cu = u0 + 0.25;
  const du = cu + 0.25 + 0.05 + 0.35;
  if (!L.inside(L.box('desk', du, v, 'door')) || !L.free(L.box('desk', du, v, 'door')) || !L.free(L.box('chair', cu, v, 'door'))) return false;
  return L.add('desk', du, v, 'door') && L.add('chair', cu, v, 'door');
}

const FITOUT: Record<PlacedRoom['spec']['kind'], (L: Layout, rnd: () => number) => void> = {
  'open-office'(L) {
    // Rows of desks from the far wall, chairs behind them; 1.8 m a row, 1.6 m a desk.
    for (let u0 = L.lo; u0 + 1.25 <= L.D; u0 += 1.8) for (const v of L.row(L.lo, L.vHi, 1.4, 1.6)) deskPair(L, u0, v);
  },
  'private-office'(L) {
    const v = L.W / 2;
    deskPair(L, L.lo + 0.4, v);
    L.add('chair', L.lo + 0.4 + 1.25 + 0.35, v, 'back'); // a visitor's chair across the desk
    L.first([['shelf', L.lo + 0.6, L.lo + 0.16, '+v'], ['shelf', L.lo + 0.6, L.vHi - 0.16, '-v']]);
  },
  meeting(L) {
    const s = L.D >= 6 ? 1 : 0.75;
    const td = 1.1 * s;
    const tw = 2.4 * s;
    const v = L.W / 2;
    L.add('screen', L.lo + 0.2, v, 'door');
    // Chairs, table, chairs, from just in front of the screen, the group centred in what is left.
    const start = L.lo + 0.45;
    const depth = 0.5 + 0.05 + td + 0.05 + 0.5;
    const shift = Math.max(0, (L.uMax - start - depth) / 2);
    const ua = start + shift + 0.25;
    const ut = ua + 0.3 + td / 2;
    const ub = ut + td / 2 + 0.3;
    L.add('table', ut, v, 'door', s);
    for (const cv of L.row(v - tw / 2, v + tw / 2, 0.5, 0.7)) {
      L.add('chair', ua, cv, 'door');
      L.add('chair', ub, cv, 'back');
    }
  },
  reception(L) {
    const v = L.W / 2;
    L.add('logo-wall', L.lo + 0.1, v, 'door');
    L.add('chair', L.lo + 0.2 + 0.35 + 0.25, v, 'door');
    L.add('reception-desk', L.lo + 0.2 + 0.85 + 0.4, v, 'door');
  },
  pantry(L) {
    const u = L.lo + 0.35;
    const v = L.W / 2;
    if (L.add('counter', u, v, 'door')) {
      L.add('sink', u, v - 0.6, 'door');
      L.add('kettle', u, v + 0.8, 'door');
    }
    L.first([['fridge', L.lo + 0.8 + 0.35, L.lo + 0.35, '+v'], ['fridge', L.lo + 0.8 + 0.35, L.vHi - 0.35, '-v']]);
  },
  lounge(L, rnd) {
    const v = L.W / 2;
    const su = L.lo + 0.425;
    L.add('sofa', su, v, 'door');
    L.add('rug', su + 0.425 + 0.8, v, 'door', L.D >= 6 ? 1 : 0.95);
    const side = rnd() < 0.5 ? 1 : -1;
    L.first([['lamp', L.lo + 0.2, v + side * 1.25, 'door'], ['lamp', L.lo + 0.2, v - side * 1.25, 'door'], ['lamp', su + 0.6, L.lo + 0.2, '+v']]);
  },
  lab(L) {
    for (const v of L.row(L.lo, L.vHi, 1.04, 1.1)) L.add('shelf', L.lo + 0.16, v, 'door');
    // Workbenches down the middle.
    for (const v of L.row(L.lo, L.vHi, 1.4, 1.6, 2)) L.add('desk', L.lo + 0.32 + 1.0, v, 'door');
  },
  storeroom(L) {
    for (const v of L.row(L.lo, L.vHi, 1.04, 1.1)) L.add('shelf', L.lo + 0.16, v, 'door');
    for (const u of L.row(L.lo + 0.42, L.uMax, 1.04, 1.1)) {
      L.add('shelf', u, L.lo + 0.16, '+v');
      L.add('shelf', u, L.vHi - 0.16, '-v');
    }
  },
  server(L) {
    for (const v of L.row(L.lo, L.vHi, 0.6, 0.7)) L.add('rack', L.lo + 0.42, v, 'door');
    // A second row, behind a 1.2 m aisle, in a deep room.
    if (L.D >= 6) for (const v of L.row(L.lo, L.vHi, 0.6, 0.7)) L.add('rack', L.lo + 0.84 + 1.2 + 0.42, v, 'door');
  },
  washroom(L) {
    // Cubicles along the far wall from the +v side; basins with mirrors on the -v wall.
    const n = Math.max(1, Math.floor((L.vHi - L.lo - 0.6) / 1.0 + EPS));
    for (let i = 0; i < n; i++) L.add('cubicle', L.lo + 0.75, L.vHi - 0.5 - i, 'door');
    for (const u of L.row(L.lo, L.uMax, 0.9, 1.0, 3)) if (L.add('basin', u, L.lo + 0.25, '+v')) L.add('mirror', u, L.lo + 0.25, '+v');
  },
  prayer(L) {
    for (const v of L.row(L.lo, L.vHi, 0.7, 0.8)) L.add('prayer-mat', L.lo + 0.7, v, 'back');
    L.first([['shoe-rack', L.uMax - 0.5, L.lo + 0.175, '+v'], ['shoe-rack', L.uMax - 0.5, L.vHi - 0.175, '-v']]);
  },
  showroom(L) {
    for (const u of L.row(L.lo, L.uMax, 0.6, 1.5)) for (const v of L.row(L.lo + 0.6, L.vHi - 0.6, 0.6, 1.5)) L.add('plinth', u, v, 'door');
  },
};

/** Kinds that get no decoration: it would be in the way, or out of place. */
const PLAIN = new Set<PlacedRoom['spec']['kind']>(['server', 'washroom', 'storeroom']);
const RUGGED = new Set<PlacedRoom['spec']['kind']>(['private-office', 'meeting', 'reception']);

function decorate(L: Layout, kind: PlacedRoom['spec']['kind'], rnd: () => number): void {
  if (PLAIN.has(kind)) return;
  // A plant in a corner: lounge and reception always, other rooms often.
  if (kind === 'lounge' || kind === 'reception' || rnd() < 0.7) {
    const corners = shuffled([0, 1, 2, 3], rnd);
    // Its size varies; a tight corner takes the smallest.
    for (const s of [Math.round((0.85 + rnd() * 0.3) * 100) / 100, 0.85]) {
      const h = (0.5 * s) / 2;
      const at: [number, number][] = [[L.lo + h, L.lo + h], [L.lo + h, L.vHi - h], [L.D - L.lo - h, L.lo + h], [L.D - L.lo - h, L.vHi - h]];
      if (L.first(corners.map((c) => ['plant', at[c][0], at[c][1], 'door', s]))) break;
    }
  }
  // Wall art on a low ledge against a side wall, about mid-depth.
  if (kind !== 'prayer' && rnd() < 0.6) {
    const u = L.lo + 0.6 + rnd() * Math.max(0, L.uMax - L.lo - 1.2);
    const sides: [number, Face][] = shuffled([[L.lo + 0.2, '+v'], [L.vHi - 0.2, '-v']], rnd);
    L.first(sides.map(([v, f]) => ['art', u, v, f]));
  }
  // A rug under a meeting table, before an office desk or a reception desk.
  if (RUGGED.has(kind) && rnd() < 0.5) {
    const s = L.D >= 6 ? 1 : 0.8;
    L.add('rug', L.D / 2 - 0.2, L.W / 2, 'door', s);
  }
}

/** The props of one room, deterministic for the seed (use `plotId:floor:roomIndex`). */
export function fitoutFor(room: PlacedRoom, seed: string): Prop[] {
  const rnd = rng(seed);
  const L = new Layout(room);
  FITOUT[room.spec.kind](L, rnd);
  decorate(L, room.spec.kind, rnd);
  return L.props;
}
