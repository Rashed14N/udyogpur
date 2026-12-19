/**
 * Kodomtola Park (কদমতলা পার্ক): a walled park on the open land just south of
 * Main Street, entered through a gate in the south plaza's hedge. Paths, a
 * fountain pond, flower beds, trees, and benches: the only place in the city
 * where people (and the visitor) sit down.
 */

export const PARK = {
  en: 'Kodomtola Park',
  bn: 'কদমতলা পার্ক',
  x0: -56,
  x1: 56,
  z0: 30,
  z1: 112,
  /** Ground level of the lawns and paths. */
  y: 0,
  /** Opening in the plaza hedge (z = 27) and in the park fence (z = 30). */
  gate: { x: 33, w: 6 },
  pond: { x: 0, z: 72, r: 9 },
  colour: '#5fae5a',
} as const;

/** The plaza edge of Main Street's south side (curb 5 m + plaza 22 m). */
export const PLAZA_EDGE_Z = 27;

export interface Rect {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

const r = (x0: number, z0: number, x1: number, z1: number): Rect => ({ x0, z0, x1, z1 });

/** Paved paths: in from the gate, a loop, and four spokes to the pond. */
export const PARK_PATHS: readonly Rect[] = [
  r(PARK.gate.x - 1.8, PLAZA_EDGE_Z, PARK.gate.x + 1.8, 41.5), // from the gate
  r(-47.5, 38.5, 47.5, 41.5), // north walk
  r(-47.5, 102.5, 47.5, 105.5), // south walk
  r(-47.5, 38.5, -44.5, 105.5), // west walk
  r(44.5, 38.5, 47.5, 105.5), // east walk
  r(-1.5, 41.5, 1.5, 61.5), // spokes
  r(-1.5, 82.5, 1.5, 102.5),
  r(-44.5, 70.5, -10.5, 73.5),
  r(10.5, 70.5, 44.5, 73.5),
];

export interface Bench {
  x: number;
  z: number;
  /** Which way someone sitting on it faces (0 = north / −z). */
  yaw: number;
}

const facing = (x: number, z: number, tx: number, tz: number) => Math.atan2(-(tx - x), -(tz - z));

function benches(): Bench[] {
  const out: Bench[] = [];
  const { pond } = PARK;
  // Round the pond, between the spokes, looking at the fountain.
  for (let k = 0; k < 8; k++) {
    const a = ((k + 0.5) / 8) * Math.PI * 2;
    const x = pond.x + Math.sin(a) * 14;
    const z = pond.z + Math.cos(a) * 14;
    out.push({ x, z, yaw: facing(x, z, pond.x, pond.z) });
  }
  // Along the north walk, facing into the park.
  for (const x of [-36, -24, -12, 12, 22]) out.push({ x, z: 43, yaw: Math.PI });
  // Along the side walks, facing the middle.
  for (const z of [56, 88]) {
    out.push({ x: -42.5, z, yaw: -Math.PI / 2 });
    out.push({ x: 42.5, z, yaw: Math.PI / 2 });
  }
  return out;
}

export const BENCHES: readonly Bench[] = benches();
export const BENCH_LEN = 1.8;
export const SEAT_H = 0.45;

export interface Seat {
  x: number;
  z: number;
  yaw: number;
  bench: number;
}

/** Two seats per bench, 0.45 m either side of its middle. */
export const SEATS: readonly Seat[] = BENCHES.flatMap((b, bench) =>
  [-1, 1].map((s) => ({
    // Right of someone facing yaw is (cos yaw, −sin yaw).
    x: b.x + Math.cos(b.yaw) * s * 0.45,
    z: b.z - Math.sin(b.yaw) * s * 0.45,
    yaw: b.yaw,
    bench,
  })),
);

export const inPark = (x: number, z: number): boolean => x >= PARK.x0 && x <= PARK.x1 && z >= PARK.z0 && z <= PARK.z1;

export const onParkPath = (x: number, z: number): boolean => PARK_PATHS.some((p) => x >= p.x0 && x <= p.x1 && z >= p.z0 && z <= p.z1);
