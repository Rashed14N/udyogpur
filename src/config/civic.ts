/**
 * The civic row north of Main Street, west to east: the Admin Building (where a startup will choose
 * its building type and plan its rooms), the City Center (registration, market, booking) and the
 * Bank (balance, statement, daily coins). Each is entered through its own gap in the north plaza
 * hedge, in a lane between two Main Street places. Pure data, shared by 3D, interaction and tests.
 */
import { CENTRE, FLOOR_NAMES, FORECOURT, LIFT, LIFT_FRONT } from './centre';
import { BUILDING_TYPES, FAMILIES } from '../economy/buildingTypes';
import { PLAZA_EDGE_Z } from './park';

export type CivicId = 'admin' | 'centre' | 'bank';

export type StationId =
  | 'register' | 'furniture' | 'tech' | 'services' | 'booking' | 'agreements'
  | 'choose-type' | 'design-rooms' | 'type-card'
  | 'balance' | 'statement' | 'daily'
  | 'lift';

export interface Rect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

export interface CivicBuilding {
  id: CivicId;
  en: string;
  bn: string;
  x0: number;
  x1: number;
  /** North (back) and south (front) walls. */
  z0: number;
  z1: number;
  /** Ground floor finish (one curb-high step at the door). */
  y0: number;
  floorH: number;
  floors: number;
  /** The gap in the north hedge. */
  gate: { x: number; w: number };
  /** The front door in the south face. */
  door: { x: number; w: number; h: number };
  colour: string;
  wall: number;
  floorNames: readonly { en: string; bn: string }[];
  /** A lift shaft (null: one floor, no lift). */
  lift: { x: number; z: number; w: number; d: number } | null;
  /** Between the hedge and the front door. */
  forecourt: Rect;
  /** The Admin Building's Design Gallery: one plinth per building type, on the ground floor. */
  gallery?: { typeId: string; x: number; z: number }[];
}

/** A counter or panel you press E at. yaw: the way you face when using it (0 = north, −z). */
export interface Station {
  id: StationId;
  building: CivicId;
  floor: number;
  x: number;
  z: number;
  yaw: number;
  /** The model a gallery station shows. */
  typeId?: string;
}

const FRONT_Z = CENTRE.z1;
const court = (x0: number, x1: number): Rect => ({ x0, x1, z0: FRONT_Z, z1: -PLAZA_EDGE_Z });

/** Six rows (a family each, the Super Mall at the back), five models in a row, 3.4 m apart, west of the counters. */
export const GALLERY_COLS = [-50.8, -47.4, -44.0, -40.6, -37.2] as const;
export const GALLERY_ROWS = [-52.2, -55.6, -59.0, -62.4, -65.8, -69.2] as const;
const GALLERY = FAMILIES.flatMap((f, row) =>
  BUILDING_TYPES.filter((t) => t.family === f.id).map((t, col) => ({ typeId: t.id, x: GALLERY_COLS[col], z: GALLERY_ROWS[row] })),
);

export const ADMIN: CivicBuilding = {
  id: 'admin',
  en: 'Udyogpur Admin Building',
  bn: 'উদ্যোগপুর প্রশাসনিক ভবন',
  x0: -60,
  x1: -28,
  z0: CENTRE.z0,
  z1: FRONT_Z,
  y0: 0.15,
  floorH: 4.6,
  floors: 2,
  gate: { x: -36, w: 3.4 },
  door: { x: -44, w: 4.4, h: 3.2 },
  colour: '#8c6cf0',
  wall: 0.3,
  floorNames: [
    { en: 'Design Gallery', bn: 'ডিজাইন গ্যালারি' },
    { en: 'Room Planning', bn: 'রুম পরিকল্পনা' },
  ],
  lift: { x: -55.5, z: -68.5, w: 4, d: 4 },
  forecourt: court(-58, -30),
  gallery: GALLERY,
};

export const BANK: CivicBuilding = {
  id: 'bank',
  en: 'Udyogpur Bank',
  bn: 'উদ্যোগপুর ব্যাংক',
  x0: 28,
  x1: 60,
  z0: CENTRE.z0,
  z1: FRONT_Z,
  y0: 0.15,
  floorH: 5.6,
  floors: 1,
  gate: { x: 36, w: 3.4 },
  door: { x: 44, w: 4.4, h: 3.6 },
  colour: '#e3b341',
  wall: 0.3,
  floorNames: [{ en: 'Banking Hall', bn: 'ব্যাংকিং হল' }],
  lift: null,
  forecourt: court(30, 58),
};

const CENTRE_HALL: CivicBuilding = {
  id: 'centre',
  en: CENTRE.en,
  bn: CENTRE.bn,
  x0: CENTRE.x0,
  x1: CENTRE.x1,
  z0: CENTRE.z0,
  z1: CENTRE.z1,
  y0: CENTRE.y0,
  floorH: CENTRE.floorH,
  floors: CENTRE.floors,
  gate: CENTRE.gate,
  door: CENTRE.door,
  colour: CENTRE.colour,
  wall: CENTRE.wall,
  floorNames: FLOOR_NAMES,
  lift: LIFT,
  forecourt: { ...FORECOURT },
};

/** West to east. */
export const CIVIC: readonly CivicBuilding[] = [ADMIN, CENTRE_HALL, BANK];

export const civicById = (id: CivicId): CivicBuilding => CIVIC.find((b) => b.id === id)!;

/** Floor finish height of a building's floor f. */
export const civicFloorY = (b: CivicBuilding, f: number): number => b.y0 + f * b.floorH;

/** Where you stand in front of a building's lift doors. */
export const liftFront = (b: CivicBuilding): { x: number; z: number } => {
  if (b.id === 'centre') return LIFT_FRONT;
  const l = b.lift!;
  return { x: l.x, z: l.z + l.d / 2 + 1.4 };
};

const lifts = (b: CivicBuilding): Station[] => {
  const f = liftFront(b);
  return Array.from({ length: b.floors }, (_, floor): Station => ({ id: 'lift', building: b.id, floor, x: f.x, z: f.z - 0.6, yaw: 0 }));
};

export const STATIONS: readonly Station[] = [
  { id: 'register', building: 'centre', floor: 0, x: 0, z: -60, yaw: 0 },
  { id: 'furniture', building: 'centre', floor: 1, x: -10, z: -62, yaw: 0 },
  { id: 'tech', building: 'centre', floor: 1, x: 2, z: -62, yaw: 0 },
  { id: 'services', building: 'centre', floor: 1, x: 14, z: -62, yaw: 0 },
  { id: 'booking', building: 'centre', floor: 2, x: -4, z: -62, yaw: 0 },
  { id: 'agreements', building: 'centre', floor: 2, x: 10, z: -62, yaw: 0 },
  ...lifts(CENTRE_HALL),
  { id: 'choose-type', building: 'admin', floor: 0, x: -31.5, z: -62, yaw: 0 },
  ...GALLERY.map((p): Station => ({ id: 'type-card', building: 'admin', floor: 0, x: p.x, z: p.z, yaw: 0, typeId: p.typeId })),
  { id: 'design-rooms', building: 'admin', floor: 1, x: -44, z: -62, yaw: 0 },
  ...lifts(ADMIN),
  { id: 'balance', building: 'bank', floor: 0, x: 34, z: -62, yaw: 0 },
  { id: 'statement', building: 'bank', floor: 0, x: 44, z: -62, yaw: 0 },
  { id: 'daily', building: 'bank', floor: 0, x: 54, z: -62, yaw: 0 },
];

const within = (b: CivicBuilding, x: number, z: number) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1;

/** True inside any civic building's walls. */
export const inCivic = (x: number, z: number): boolean => CIVIC.some((b) => within(b, x, z));

/** The building and floor feet at height y are on (null outside the civic buildings). */
export function civicAt(x: number, y: number, z: number): { building: CivicBuilding; floor: number } | null {
  const b = CIVIC.find((c) => within(c, x, z));
  if (!b) return null;
  return { building: b, floor: Math.max(0, Math.min(b.floors - 1, Math.round((y - b.y0) / b.floorH))) };
}

/** The north plaza hedge's gaps: every building's gate, west to east. */
export const NORTH_HEDGE_GAPS: readonly { x0: number; x1: number }[] = CIVIC.map((b) => ({ x0: b.gate.x - b.gate.w / 2, x1: b.gate.x + b.gate.w / 2 })).sort((a, b) => a.x0 - b.x0);

/** The solid stretches of a hedge from −len/2 to len/2 with the given gaps cut out. */
export function hedgeRuns(gaps: readonly { x0: number; x1: number }[], len: number): [number, number][] {
  const out: [number, number][] = [];
  let a = -len / 2;
  for (const g of [...gaps].sort((p, q) => p.x0 - q.x0)) {
    if (g.x0 > a) out.push([a, g.x0]);
    a = Math.max(a, g.x1);
  }
  if (a < len / 2) out.push([a, len / 2]);
  return out;
}
