/**
 * The master plan of Udyogpur (উদ্যোগপুর, "the city of enterprise"): a 5 km × 5 km square, nine named districts, a road grid and
 * the plots (building lots) reserved for startups. Pure data and maths — no rendering — so the
 * 3D world, the 2D map and the tests all read the same plan.
 *
 * Coordinates: 1 unit = 1 m, the origin is the middle of Main Street, north is −z, east is +x.
 *
 * ── Adding a startup later ────────────────────────────────────────────────────────────────────
 *   1. Add its StoreConfig to STORES (src/config/storesConfig.ts).
 *   2. Give it a plot:  plot: 'N-07'      (ids are on the map and on the sign in front of each plot).
 *   Without `plot` a store takes the next free place on Main Street (C-01 … C-10).
 * The plot then turns from "available" to "occupied" on the map, in the sky view and in the world,
 * and the shop is built when a visitor walks near it.
 */
import { BUILDING, BUILDING_LINE_Z, STREET } from './dimensions';
import { STORES, type StoreConfig } from './storesConfig';
import { PARK } from './park';

/** The city's name. */
export const CITY = { en: 'Udyogpur', bn: 'উদ্যোগপুর', tagEn: 'The city of enterprise', tagBn: 'উদ্যোগের শহর' } as const;

export const WORLD = {
  SIZE: 2400,
  HALF: 1200,
} as const;

export const ROAD_HALF = STREET.ROAD_HALF_WIDTH;
/** Plots and sidewalks are as high as the curb, so a shop floor is level with the pavement. */
export const PAD_TOP = STREET.CURB_HEIGHT;
/** A standard startup plot: wide enough for the 20 m × 16 m shop shell with a yard around it. */
export const PLOT_W = 48;
export const PLOT_D = 40;
export const COLUMN_SPACING = BUILDING.WIDTH + 4;

// ------------------------------------------------------------------ districts ---

export type DistrictId = 'center' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw';

export interface District {
  id: DistrictId;
  /** Short code used in plot ids (C-01, NE-12 …). */
  code: string;
  en: string;
  bn: string;
  tagEn: string;
  tagBn: string;
  color: string;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  cx: number;
  cz: number;
}

/** Where the districts meet: the ring boulevards run on x, z = ±400. Every district is 800 m square. */
export const DISTRICT_EDGE = 400;
const EDGE = DISTRICT_EDGE;
const d = (
  id: DistrictId,
  code: string,
  en: string,
  bn: string,
  tagEn: string,
  tagBn: string,
  color: string,
  col: 0 | 1 | 2,
  row: 0 | 1 | 2,
): District => {
  const xs = [-WORLD.HALF, -EDGE, EDGE, WORLD.HALF];
  const x0 = xs[col];
  const x1 = xs[col + 1];
  const z0 = xs[row];
  const z1 = xs[row + 1];
  return { id, code, en, bn, tagEn, tagBn, color, x0, x1, z0, z1, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2 };
};

/** Row-major from the north-west: north is at the top of the map. */
export const DISTRICTS: readonly District[] = [
  d('nw', 'NW', 'Skyline Heights', 'আকাশ চূড়া', 'Fintech and finance', 'ফিনটেক আর আর্থিক সেবা', '#f58fc0', 0, 0),
  d('n', 'N', 'Innovation Park', 'ইনোভেশন পার্ক', 'Labs, hardware and deep tech', 'ল্যাব, হার্ডওয়্যার আর ডিপ টেক', '#7c8cff', 1, 0),
  d('ne', 'NE', 'Riverside', 'নদীতীর', 'Food, travel and lifestyle', 'খাবার, ভ্রমণ আর লাইফস্টাইল', '#34d1a8', 2, 0),
  d('w', 'W', "Scholars' Row", 'জ্ঞান পাড়া', 'Education and health', 'শিক্ষা আর স্বাস্থ্য', '#f2d04b', 0, 1),
  d('center', 'C', 'Startup Square', 'স্টার্টআপ স্কয়ার', 'Flagship stores and Main Street', 'ফ্ল্যাগশিপ দোকান আর মেইন স্ট্রিট', '#38c6f4', 1, 1),
  d('e', 'E', 'Bazaar Quarter', 'বাজার পাড়া', 'Marketplaces and retail', 'মার্কেটপ্লেস আর খুচরা বিক্রি', '#f6ad55', 2, 1),
  d('sw', 'SW', 'Old Town', 'পুরান শহর', 'Heritage, crafts and fashion', 'ঐতিহ্য, কারুশিল্প আর ফ্যাশন', '#c084fc', 0, 2),
  d('s', 'S', 'Green Meadows', 'সবুজ প্রান্তর', 'Agri-tech and sustainability', 'কৃষি-প্রযুক্তি আর টেকসই উদ্যোগ', '#9be15d', 1, 2),
  d('se', 'SE', 'Harbour Docks', 'বন্দর ঘাট', 'Logistics, trade and delivery', 'লজিস্টিকস, বাণিজ্য আর ডেলিভারি', '#f56a79', 2, 2),
];

const DISTRICT_GRID: readonly District[][] = [
  [DISTRICTS[0], DISTRICTS[1], DISTRICTS[2]],
  [DISTRICTS[3], DISTRICTS[4], DISTRICTS[5]],
  [DISTRICTS[6], DISTRICTS[7], DISTRICTS[8]],
];

const clampWorld = (v: number) => Math.min(WORLD.HALF - 1e-6, Math.max(-WORLD.HALF, v));

export function districtAt(x: number, z: number): District {
  const cx = clampWorld(x);
  const cz = clampWorld(z);
  const col = cx < -EDGE ? 0 : cx < EDGE ? 1 : 2;
  const row = cz < -EDGE ? 0 : cz < EDGE ? 1 : 2;
  return DISTRICT_GRID[row][col];
}

/** Where a district's name is written on the map and in the sky view (the middle one steps aside for Main Street). */
export const labelSpot = (d: District): { x: number; z: number } => (d.id === 'center' ? { x: 0, z: 200 } : { x: d.cx, z: d.cz });

export const districtById = (id: DistrictId): District => DISTRICTS.find((x) => x.id === id)!;

// ---------------------------------------------------------------------- roads ---

/**
 * Every district paves its roads in its own way. The two ring roads round Startup Square (the lines
 * on the district borders) are tree-lined boulevards.
 */
export type RoadStyleId = 'main' | 'ring' | 'grand' | 'tech' | 'promenade' | 'brick' | 'bazaar' | 'cobble' | 'lane' | 'dock';

export interface RoadStyle {
  id: RoadStyleId;
  en: string;
  bn: string;
  /** Half the width of the carriageway. */
  half: number;
  /** What it is paved with. */
  surface: 'asphalt' | 'darkAsphalt' | 'concrete' | 'pavers';
  /** Tint for the surface texture. */
  tint: string;
  /** Painted lines. */
  centre: 'dash' | 'double-yellow' | 'none';
  edges: 'white' | 'glow' | 'none';
  /** Width of a planted strip down the middle (0 = none). */
  median: number;
  /** Trees along both sides, every so many metres (0 = none). */
  trees: number;
  /** Lamp posts every so many metres, alternating sides (0 = none). */
  lamps: number;
  lampStyle: 'modern' | 'lantern' | 'tall' | 'glow';
  /** Colour of the road on the map. */
  map: string;
}

const style = (s: RoadStyle): RoadStyle => s;
export const ROAD_STYLES: Readonly<Record<RoadStyleId, RoadStyle>> = {
  main: style({ id: 'main', en: 'City avenue', bn: 'শহুরে এভিনিউ', half: STREET.ROAD_HALF_WIDTH, surface: 'asphalt', tint: '#ffffff', centre: 'dash', edges: 'none', median: 0, trees: 0, lamps: 40, lampStyle: 'modern', map: '#5b616b' }),
  ring: style({ id: 'ring', en: 'Tree-lined boulevard', bn: 'গাছে ঘেরা বুলেভার্ড', half: 9, surface: 'asphalt', tint: '#ffffff', centre: 'none', edges: 'white', median: 4, trees: 22, lamps: 44, lampStyle: 'tall', map: '#4a5059' }),
  grand: style({ id: 'grand', en: 'Grand avenue', bn: 'রাজকীয় এভিনিউ', half: 7, surface: 'darkAsphalt', tint: '#ffffff', centre: 'double-yellow', edges: 'white', median: 0, trees: 0, lamps: 30, lampStyle: 'tall', map: '#3c3f48' }),
  tech: style({ id: 'tech', en: 'Smart road with glowing edges', bn: 'আলো-জ্বলা স্মার্ট রোড', half: 6, surface: 'darkAsphalt', tint: '#dfe6ff', centre: 'dash', edges: 'glow', median: 0, trees: 0, lamps: 36, lampStyle: 'glow', map: '#4b4f78' }),
  promenade: style({ id: 'promenade', en: 'Riverside promenade', bn: 'নদীতীরের প্রমেনাড', half: 5, surface: 'concrete', tint: '#cfd6d4', centre: 'none', edges: 'white', median: 0, trees: 18, lamps: 36, lampStyle: 'lantern', map: '#8fa7a3' }),
  brick: style({ id: 'brick', en: 'Red-brick road', bn: 'লাল ইটের রাস্তা', half: 5, surface: 'pavers', tint: '#c9775d', centre: 'none', edges: 'none', median: 0, trees: 20, lamps: 40, lampStyle: 'lantern', map: '#b0664f' }),
  bazaar: style({ id: 'bazaar', en: 'Bazaar lane', bn: 'বাজারের গলি', half: 4, surface: 'pavers', tint: '#e8a868', centre: 'none', edges: 'none', median: 0, trees: 0, lamps: 24, lampStyle: 'lantern', map: '#c98a4c' }),
  cobble: style({ id: 'cobble', en: 'Cobblestone street', bn: 'পাথর বাঁধানো পুরনো রাস্তা', half: 4, surface: 'pavers', tint: '#c8a57c', centre: 'none', edges: 'none', median: 0, trees: 0, lamps: 26, lampStyle: 'lantern', map: '#8a8277' }),
  lane: style({ id: 'lane', en: 'Country lane', bn: 'গ্রামের মেঠো পথ', half: 3.5, surface: 'concrete', tint: '#d8c49a', centre: 'none', edges: 'none', median: 0, trees: 16, lamps: 0, lampStyle: 'modern', map: '#b8a479' }),
  dock: style({ id: 'dock', en: 'Wide dock road', bn: 'চওড়া বন্দর সড়ক', half: 7, surface: 'concrete', tint: '#b2b2ab', centre: 'double-yellow', edges: 'white', median: 0, trees: 0, lamps: 34, lampStyle: 'tall', map: '#7c7d79' }),
};

/** The road style of each district's own streets. */
export const DISTRICT_ROAD: Readonly<Record<DistrictId, RoadStyleId>> = {
  center: 'main',
  nw: 'grand',
  n: 'tech',
  ne: 'promenade',
  w: 'brick',
  e: 'bazaar',
  sw: 'cobble',
  s: 'lane',
  se: 'dock',
};

/** Every street has its own name (rivers, flowers, birds and old quarters of Bangladesh). */
export interface RoadName {
  /** Stable key: the street's key. */
  key: string;
  en: string;
  bn: string;
}

export type Side = 'n' | 's' | 'e' | 'w';
export type Axis = 'ew' | 'ns';

/** One straight street, in world metres: along x ('ew', at z = at) or along z ('ns', at x = at). */
export interface StreetSpec {
  axis: Axis;
  at: number;
  from: number;
  to: number;
  en: string;
  bn: string;
  /** A district's main road (gateways stand on these). */
  avenue?: boolean;
  /** Sides that carry plots (default: none on an avenue or ring, the north / west side of a side street). */
  plots?: Side[];
  /** Pavement on both sides (default true; ring boulevards have verges instead). */
  pavement?: boolean;
}

export interface Street extends StreetSpec {
  key: string;
  plotSides: Side[];
}
const FIRST_SIDE: Record<Axis, Side> = { ew: 'n', ns: 'w' };

export interface RoadSegment {
  /** Centre line, axis-aligned. */
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  /** Half the carriageway width. */
  half: number;
  style: RoadStyleId;
  name: RoadName;
  district: DistrictId;
  /** The street it belongs to. */
  street: string;
}

/** Where streets meet: X (4 arms), T (3) or L (2). Paved like the wider road. */
export interface Junction {
  x: number;
  z: number;
  /** Half-size along x and along z. */
  hx: number;
  hz: number;
  kind: 'X' | 'T' | 'L';
  /** The directions roads leave it in (north is −z). */
  arms: Side[];
  style: RoadStyleId;
  ew: RoadName;
  ns: RoadName;
}

const H = WORLD.HALF;
const R = DISTRICT_EDGE;
const SUFFIX = { road: ['Road', 'সড়ক'], lane: ['Lane', 'লেন'], avenue: ['Avenue', 'অ্যাভিনিউ'], boulevard: ['Boulevard', 'বুলেভার্ড'] } as const;
type Kind = keyof typeof SUFFIX;
const named = (en: string, bn: string, kind: Kind) => ({ en: `${en} ${SUFFIX[kind][0]}`, bn: `${bn} ${SUFFIX[kind][1]}` });

/** The roads every district shares: two ring boulevards, Main Avenue and each district's two avenues. */
const ARTERIALS: StreetSpec[] = [
  { axis: 'ew', at: -800, from: -H, to: H, ...named('Padma', 'পদ্মা', 'avenue'), avenue: true },
  { axis: 'ew', at: -R, from: -H, to: H, ...named('North Ring', 'উত্তর রিং', 'boulevard'), pavement: false },
  { axis: 'ew', at: 0, from: -H, to: H, en: 'Main Avenue', bn: 'মেইন অ্যাভিনিউ', avenue: true, plots: ['n', 's'] },
  { axis: 'ew', at: R, from: -H, to: H, ...named('South Ring', 'দক্ষিণ রিং', 'boulevard'), pavement: false },
  { axis: 'ew', at: 800, from: -H, to: H, ...named('Meghna', 'মেঘনা', 'avenue'), avenue: true },
  { axis: 'ns', at: -800, from: -H, to: H, ...named('Jamuna', 'যমুনা', 'avenue'), avenue: true },
  { axis: 'ns', at: -R, from: -H, to: H, ...named('West Ring', 'পশ্চিম রিং', 'boulevard'), pavement: false },
  { axis: 'ns', at: R, from: -H, to: H, ...named('East Ring', 'পূর্ব রিং', 'boulevard'), pavement: false },
  { axis: 'ns', at: 800, from: -H, to: H, ...named('Teesta', 'তিস্তা', 'avenue'), avenue: true },
  { axis: 'ns', at: 0, from: -H, to: -R, ...named('Karnaphuli', 'কর্ণফুলী', 'avenue'), avenue: true },
  { axis: 'ns', at: 0, from: R, to: H, ...named('Surma', 'সুরমা', 'avenue'), avenue: true },
];

/** A street inside a district, in metres from the district's centre: [axis, at, from, to, en, bn, kind, plot sides]. */
type Local = [Axis, number, number, number, string, string, Kind, Side[]?];

/**
 * Each district's own side streets, laid out round its two avenues (which cross at its centre).
 * Streets stop at another street (a T) or run on through (a crossroads); a few go to the edge of the world.
 */
const LOCAL_STREETS: Readonly<Record<DistrictId, Local[]>> = {
  // Innovation Park: a tidy research-campus grid.
  n: [
    ['ew', -200, -400, 400, 'Shapla', 'শাপলা', 'road'],
    ['ns', -200, -200, 400, 'Doel', 'দোয়েল', 'lane'],
    ['ns', 200, 0, 400, 'Shimul', 'শিমুল', 'road'],
    ['ew', 200, 0, 200, 'Jarul', 'জারুল', 'lane'],
  ],
  // Riverside: promenades that run down to the river (the world's edge).
  ne: [
    ['ew', -200, 0, 400, 'Rupsha', 'রূপসা', 'road'],
    ['ew', 200, -400, 400, 'Halda', 'হালদা', 'road'],
    ['ns', -200, -400, 200, 'Hijol', 'হিজল', 'lane'],
    ['ns', 200, -200, 0, 'Machranga', 'মাছরাঙা', 'lane'],
  ],
  // Skyline Heights: few, long, wide roads.
  nw: [
    ['ew', -200, -400, 400, 'Krishnachura', 'কৃষ্ণচূড়া', 'road'],
    ['ns', 200, -400, 400, 'Buriganga', 'বুড়িগঙ্গা', 'road'],
    ['ew', 200, -400, 0, 'Rajanigandha', 'রজনীগন্ধা', 'lane'],
  ],
  // Scholars' Row: brick roads round college greens.
  w: [
    ['ns', -200, -400, 400, 'Bokul', 'বকুল', 'road'],
    ['ew', -200, -200, 400, 'Kadam', 'কদম', 'lane'],
    ['ew', 200, 0, 400, 'Shiuli', 'শিউলি', 'road'],
    ['ns', 200, 200, 400, 'Kokil', 'কোকিল', 'lane'],
  ],
  // Bazaar Quarter: narrow lanes that meet the avenues at T-junctions.
  e: [
    ['ew', -200, -400, 400, 'Moyna', 'ময়না', 'lane'],
    ['ew', 200, -400, 0, 'Champa', 'চাঁপা', 'lane'],
    ['ns', 200, -400, 0, 'Shalik', 'শালিক', 'lane'],
    ['ns', -200, 0, 400, 'Togor', 'টগর', 'lane', ['w', 'e']],
  ],
  // Old Town: lanes that never quite line up, so every corner is a T.
  sw: [
    ['ew', -180, -400, 0, 'Lalbagh', 'লালবাগ', 'lane'],
    ['ew', -230, 0, 400, 'Sonargaon', 'সোনারগাঁও', 'road'],
    ['ew', 220, -400, 0, 'Panam', 'পানাম', 'lane'],
    ['ew', 170, 0, 400, 'Bottola', 'বটতলা', 'road'],
    ['ns', -210, -400, -180, 'Kumartuli', 'কুমারটুলী', 'lane'],
    ['ns', 190, 0, 400, 'Shankhari', 'শাঁখারী', 'lane'],
  ],
  // Green Meadows: country lanes between the fields.
  s: [
    ['ew', -200, -400, 400, 'Amtola', 'আমতলা', 'road'],
    ['ns', -200, 0, 400, 'Taltola', 'তালতলা', 'lane'],
    ['ew', 200, 0, 400, 'Palash', 'পলাশ', 'road'],
  ],
  // Harbour Docks: long straight dock roads.
  se: [
    ['ew', -200, -400, 400, 'Shitalakshya', 'শীতলক্ষ্যা', 'road'],
    ['ns', 200, -400, 400, 'Kirtankhola', 'কীর্তনখোলা', 'road'],
    ['ew', 200, -400, 0, 'Dhaleshwari', 'ধলেশ্বরী', 'road'],
  ],
  // Startup Square: two cross streets either side of Main Avenue (the civic row and the park stay clear).
  center: [
    ['ew', -200, -400, 400, 'Hasnahena', 'হাসনাহেনা', 'road'],
    ['ew', 200, -400, 400, 'Beli', 'বেলি', 'road'],
    ['ns', -200, -200, 200, 'Kamini', 'কামিনী', 'lane'],
    ['ns', 200, -200, 200, 'Bulbul', 'বুলবুল', 'lane'],
  ],
};

const clampH = (v: number) => Math.max(-H, Math.min(H, v));

function localStreets(): StreetSpec[] {
  const out: StreetSpec[] = [];
  for (const dist of DISTRICTS) {
    for (const [axis, at, from, to, en, bn, kind, plots] of LOCAL_STREETS[dist.id]) {
      const [c, a] = axis === 'ew' ? [dist.cz, dist.cx] : [dist.cx, dist.cz];
      out.push({ axis, at: c + at, from: clampH(a + from), to: clampH(a + to), ...named(en, bn, kind), ...(plots ? { plots } : {}) });
    }
  }
  return out;
}

export const STREETS: readonly Street[] = [...ARTERIALS, ...localStreets()].map((s) => ({
  ...s,
  key: `${s.axis}:${s.at}:${s.from}`,
  plotSides: s.plots ?? (s.avenue || s.pavement === false ? [] : [FIRST_SIDE[s.axis]]),
}));

const nameOf = (s: Street): RoadName => ({ key: s.key, en: s.en, bn: s.bn });
const isRing = (line: number) => Math.abs(line) === R;
/** The style of a street at a point along it. */
function styleAt(s: Street, pos: number): RoadStyleId {
  if (isRing(s.at)) return 'ring';
  const d = s.axis === 'ew' ? districtAt(pos, s.at) : districtAt(s.at, pos);
  return DISTRICT_ROAD[d.id];
}
const halfAt = (s: Street, pos: number) => ROAD_STYLES[styleAt(s, pos)].half;
const EPS = 0.01;

function buildNetwork(streets: readonly Street[]): { roads: RoadSegment[]; junctions: Junction[] } {
  // Two streets from neighbouring districts can meet a ring road at the same point from either
  // side: that is one crossroads, so meetings are merged by position.
  const byPoint = new Map<string, { j: Junction; ew: Street[]; ns: Street[] }>();
  for (const e of streets) {
    if (e.axis !== 'ew') continue;
    for (const n of streets) {
      if (n.axis !== 'ns') continue;
      const x = n.at;
      const z = e.at;
      if (x < e.from - EPS || x > e.to + EPS || z < n.from - EPS || z > n.to + EPS) continue;
      const arms = new Set<Side>();
      if (n.from < z - EPS) arms.add('n');
      if (n.to > z + EPS) arms.add('s');
      if (e.to > x + EPS) arms.add('e');
      if (e.from < x - EPS) arms.add('w');
      const hz = Math.max(arms.has('w') ? halfAt(e, x - 1) : 0, arms.has('e') ? halfAt(e, x + 1) : 0);
      const hx = Math.max(arms.has('n') ? halfAt(n, z - 1) : 0, arms.has('s') ? halfAt(n, z + 1) : 0);
      const ewStyle = styleAt(e, arms.has('e') ? x + 1 : x - 1);
      const nsStyle = styleAt(n, arms.has('s') ? z + 1 : z - 1);
      const key = `${x},${z}`;
      const had = byPoint.get(key);
      if (!had) {
        byPoint.set(key, { j: { x, z, hx, hz, kind: 'L', arms: [...arms], style: ewStyle, ew: nameOf(e), ns: nameOf(n) }, ew: [e], ns: [n] });
        byPoint.get(key)!.j.style = ROAD_STYLES[ewStyle].half >= ROAD_STYLES[nsStyle].half ? ewStyle : nsStyle;
      } else {
        const j = had.j;
        j.arms = [...new Set([...j.arms, ...arms])];
        j.hx = Math.max(j.hx, hx);
        j.hz = Math.max(j.hz, hz);
        for (const st of [ewStyle, nsStyle]) if (ROAD_STYLES[st].half > ROAD_STYLES[j.style].half) j.style = st;
        if (!had.ew.includes(e)) had.ew.push(e);
        if (!had.ns.includes(n)) had.ns.push(n);
      }
    }
  }
  const junctions: Junction[] = [];
  const along = new Map<Street, { pos: number; cut: number }[]>(streets.map((s) => [s, []]));
  for (const { j, ew, ns } of byPoint.values()) {
    const order: Side[] = ['n', 's', 'e', 'w'];
    j.arms.sort((a, b) => order.indexOf(a) - order.indexOf(b));
    j.kind = j.arms.length === 4 ? 'X' : j.arms.length === 3 ? 'T' : 'L';
    junctions.push(j);
    for (const e of ew) along.get(e)!.push({ pos: j.x, cut: j.hx });
    for (const n of ns) along.get(n)!.push({ pos: j.z, cut: j.hz });
  }
  const roads: RoadSegment[] = [];
  const street = STREET.LENGTH / 2;
  for (const s of streets) {
    const gaps = along.get(s)!.map((c) => [c.pos - c.cut, c.pos + c.cut]);
    if (s.axis === 'ew' && s.at === 0) gaps.push([-street, street]); // Main Street has its own paving
    gaps.sort((a, b) => a[0] - b[0]);
    let a = s.from;
    const piece = (p0: number, p1: number) => {
      if (p1 - p0 < 0.5) return;
      const mid = (p0 + p1) / 2;
      const style = styleAt(s, mid);
      const district = (s.axis === 'ew' ? districtAt(mid, s.at) : districtAt(s.at, mid)).id;
      const seg = s.axis === 'ew' ? { x0: p0, z0: s.at, x1: p1, z1: s.at } : { x0: s.at, z0: p0, x1: s.at, z1: p1 };
      roads.push({ ...seg, half: ROAD_STYLES[style].half, style, name: nameOf(s), district, street: s.key });
    };
    for (const [g0, g1] of gaps) {
      piece(a, Math.min(g0, s.to));
      a = Math.max(a, g1);
    }
    piece(a, s.to);
  }
  return { roads, junctions };
}

const network = buildNetwork(STREETS);
export const ROADS: readonly RoadSegment[] = network.roads;
export const JUNCTIONS: readonly Junction[] = network.junctions;

/** The rectangle a road covers on the ground. */
export function roadRect(r: RoadSegment): { x0: number; x1: number; z0: number; z1: number } {
  const ns = r.x0 === r.x1;
  return {
    x0: Math.min(r.x0, r.x1) - (ns ? r.half : 0),
    x1: Math.max(r.x0, r.x1) + (ns ? r.half : 0),
    z0: Math.min(r.z0, r.z1) - (ns ? 0 : r.half),
    z1: Math.max(r.z0, r.z1) + (ns ? 0 : r.half),
  };
}

const MAIN_AVENUE = nameOf(STREETS.find((s) => s.axis === 'ew' && s.at === 0)!);

/** The road under this point, if any (Main Street counts as Main Avenue). */
export function roadAt(x: number, z: number): { name: RoadName; style: RoadStyle } | undefined {
  if (Math.abs(x) <= STREET.LENGTH / 2 && Math.abs(z) <= ROAD_HALF) return { name: MAIN_AVENUE, style: ROAD_STYLES.main };
  for (const c of JUNCTIONS) {
    if (Math.abs(x - c.x) <= c.hx && Math.abs(z - c.z) <= c.hz) return { name: c.hz >= c.hx ? c.ew : c.ns, style: ROAD_STYLES[c.style] };
  }
  for (const r of ROADS) {
    const b = roadRect(r);
    if (x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1) return { name: r.name, style: ROAD_STYLES[r.style] };
  }
  return undefined;
}

export const onAvenue = (x: number, z: number): boolean => roadAt(x, z) !== undefined;

/** Land no road and no plot may use (Main Avenue alone runs through the Main Street block). */
export const KEEP_OUT: readonly { id: string; x0: number; x1: number; z0: number; z1: number }[] = [
  { id: 'main-street', x0: -82, x1: 82, z0: -50, z1: 50 },
  { id: 'park', x0: PARK.x0 - 4, x1: PARK.x1 + 4, z0: PARK.z0 - 4, z1: PARK.z1 + 4 },
  { id: 'civic', x0: -64, x1: 64, z0: -84, z1: -27 },
];


// ---------------------------------------------------------------------- plots ---

export type PlotStatus = 'available' | 'occupied';

export interface Plot {
  /** Shown on the map and on the sign in front of the plot, e.g. "N-07". */
  id: string;
  district: DistrictId;
  /** Centre of the plot. */
  x: number;
  z: number;
  /** Width along the avenue and depth away from it. */
  w: number;
  d: number;
  /** The way the shop faces, which is also the way a visitor looks at it: 0 faces +z (north side), π faces −z. */
  yaw: number;
  /** Middle of the street-side edge of the plot (the building line). A shop's origin goes here. */
  frontX: number;
  frontZ: number;
  /** True for the ten places on Main Street itself (the street already has its own paving). */
  street: boolean;
  status: PlotStatus;
  storeId?: string;
  /** Startups renting it through the City Center (set live by economy/occupancy.ts). */
  tenants?: PlotTenants;
  /** The building type chosen at the Admin Building, when there is one (set live by economy/occupancy.ts). */
  typeId?: string;
}

export interface PlotTenant {
  startupId: string;
  name: string;
  colour: string;
  monogram: string;
}

/** Either the whole building, or one startup per floor (or one floor still free). */
export interface PlotTenants {
  whole?: PlotTenant;
  /** One entry per floor of the plot's type (0 = ground); undefined where the floor is free. */
  floors: (PlotTenant | undefined)[];
}

/** The places on Main Street, in the order shops are given them: x = 0, +24, −24, +48, −48, north before south. */
export const MAIN_STREET_SLOTS = (Math.floor((STREET.LENGTH / 2 - BUILDING.WIDTH / 2) / COLUMN_SPACING) * 2 + 1) * 2;

export function mainStreetSlot(i: number): { x: number; north: boolean } {
  const north = i % 2 === 0;
  const col = Math.floor(i / 2);
  return { x: col === 0 ? 0 : (col % 2 === 1 ? 1 : -1) * Math.ceil(col / 2) * COLUMN_SPACING, north };
}

const pad2 = (n: number) => String(n).padStart(2, '0');

/** From a street's centre line to the building line: at least Main Street's 10 m, and 4 m of pavement. */
export const setback = (half: number): number => Math.max(BUILDING_LINE_Z, half + 4);

/** One side of a street between two junctions: the pavement and the plots behind it. */
export interface Frontage {
  district: DistrictId;
  axis: Axis;
  /** z of an east–west street, x of a north–south one. */
  line: number;
  /** −1: north (ew) or west (ns) side; +1: south or east. */
  side: -1 | 1;
  /** The stretch along the street (x for ew, z for ns). */
  a: number;
  b: number;
  /** Half-width of the road there. */
  half: number;
  setback: number;
  street: string;
  /** Plots stand behind this pavement. */
  plots: boolean;
}

/** The yaw of a plot on this side of a street (local front = +z, the building extends to local −z). */
const yawFor = (axis: Axis, side: -1 | 1): number => (axis === 'ew' ? (side < 0 ? 0 : Math.PI) : side < 0 ? Math.PI / 2 : -Math.PI / 2);

function makePlot(id: string, district: DistrictId, frontX: number, frontZ: number, yaw: number, w: number, depth: number, street: boolean): Plot {
  const tidy = (v: number) => Math.round(v * 1e6) / 1e6; // sin(π) is not quite 0
  return { id, district, x: tidy(frontX - Math.sin(yaw) * (depth / 2)), z: tidy(frontZ - Math.cos(yaw) * (depth / 2)), w, d: depth, yaw, frontX, frontZ, street, status: 'available' };
}

/** The ground a plot covers (w runs along its street, d away from it). */
export function plotRect(p: Pick<Plot, 'x' | 'z' | 'w' | 'd' | 'yaw'>): { x0: number; x1: number; z0: number; z1: number } {
  const across = Math.abs(Math.sin(p.yaw)) > 0.5;
  const hx = (across ? p.d : p.w) / 2;
  const hz = (across ? p.w : p.d) / 2;
  return { x0: p.x - hx, x1: p.x + hx, z0: p.z - hz, z1: p.z + hz };
}

type Box = { x0: number; x1: number; z0: number; z1: number };
const boxesMeet = (a: Box, b: Box) => a.x0 < b.x1 && a.x1 > b.x0 && a.z0 < b.z1 && a.z1 > b.z0;
const junctionBox = (j: Junction): Box => ({ x0: j.x - j.hx, x1: j.x + j.hx, z0: j.z - j.hz, z1: j.z + j.hz });

function buildFrontages(): Frontage[] {
  const out: Frontage[] = [];
  for (const s of STREETS) {
    if (s.pavement === false) continue;
    for (const side of (s.axis === 'ew' ? ['n', 's'] : ['w', 'e']) as Side[]) {
      const sign: -1 | 1 = side === 'n' || side === 'w' ? -1 : 1;
      const plots = s.plotSides.includes(side);
        // Main Avenue carries plots only in Startup Square (past each end of Main Street).
      for (const r of ROADS) {
        if (r.street !== s.key) continue;
        const [a, b] = s.axis === 'ew' ? [Math.min(r.x0, r.x1), Math.max(r.x0, r.x1)] : [Math.min(r.z0, r.z1), Math.max(r.z0, r.z1)];
        out.push({ district: r.district, axis: s.axis, line: s.at, side: sign, a, b, half: r.half, setback: setback(r.half), street: s.key, plots: plots && (s.at !== 0 || s.axis !== 'ew' || r.district === 'center') });
      }
    }
  }
  return out;
}

/** The junction a frontage stops at, at one of its ends (pos = f.a or f.b). */
function junctionAtEnd(f: Frontage, pos: number): Junction | undefined {
  return JUNCTIONS.find((x) => (f.axis === 'ew' ? x.z === f.line && Math.abs(x.x - pos) <= x.hx + 1e-6 : x.x === f.line && Math.abs(x.z - pos) <= x.hz + 1e-6));
}

const streetPaved = (key: string) => STREETS.find((s) => s.key === key)?.pavement !== false;

function buildPlots(frontages: readonly Frontage[]): Plot[] {
  const plots: Plot[] = [];
  // Main Street's own ten places come first.
  for (let i = 0; i < MAIN_STREET_SLOTS; i++) {
    const s = mainStreetSlot(i);
    const yaw = s.north ? 0 : Math.PI;
    plots.push(makePlot(`C-${pad2(i + 1)}`, 'center', s.x, s.north ? -BUILDING_LINE_Z : BUILDING_LINE_Z, yaw, COLUMN_SPACING, BUILDING.DEPTH + 1, true));
  }
  const taken: Box[] = [...ROADS.map(roadRect), ...JUNCTIONS.map(junctionBox), ...KEEP_OUT, ...plots.map(plotRect)];
  const count = new Map<DistrictId, number>([['center', MAIN_STREET_SLOTS]]);
  for (const f of frontages) {
    if (!f.plots) continue;
    // Keep corners clear: the crossing street's own plots reach setback + depth from its centre line.
    const clear = (pos: number) => {
      const j = junctionAtEnd(f, pos);
      if (!j) return pos;
      const centre = f.axis === 'ew' ? j.x : j.z;
      const cross = f.axis === 'ew' ? j.hx : j.hz;
      return centre + Math.sign(pos - centre) * (setback(cross) + PLOT_D);
    };
    const a = clear(f.a);
    const b = clear(f.b);
    const n = Math.floor((b - a) / PLOT_W);
    if (n < 1) continue;
    const start = (a + b) / 2 - (n * PLOT_W) / 2;
    const yaw = yawFor(f.axis, f.side);
    for (let i = 0; i < n; i++) {
      const t = start + PLOT_W * (i + 0.5);
      const edge = f.line + f.side * f.setback;
      const [fx, fz] = f.axis === 'ew' ? [t, edge] : [edge, t];
      const trial = makePlot('', 'center', fx, fz, yaw, PLOT_W, PLOT_D, false);
      const box = plotRect(trial);
      const dist = districtAt(trial.x, trial.z);
      const insideDistrict = box.x0 >= dist.x0 && box.x1 <= dist.x1 && box.z0 >= dist.z0 && box.z1 <= dist.z1;
      if (!insideDistrict || taken.some((t2) => boxesMeet(box, t2))) continue;
      const k = (count.get(dist.id) ?? 0) + 1;
      count.set(dist.id, k);
      trial.id = `${dist.code}-${pad2(k)}`;
      trial.district = dist.id;
      plots.push(trial);
      taken.push(box);
    }
  }
  return plots;
}

export const FRONTAGES: readonly Frontage[] = buildFrontages();
export const PLOTS: readonly Plot[] = buildPlots(FRONTAGES);

export const plotById = (id: string): Plot | undefined => PLOTS.find((p) => p.id === id);

/** The plot whose lot contains this point (not the pavement in front of it). */
export function plotAt(x: number, z: number): Plot | undefined {
  return PLOTS.find((p) => {
    const r = plotRect(p);
    return x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;
  });
}

/**
 * The pavement strip of a frontage: from the road's edge to the building line. Where it meets a
 * junction whose streets both have pavements it stops at the corner square (junctionPavements).
 */
export function pavementRect(f: Frontage): Box {
  const p = f.line + f.side * f.half;
  const q = f.line + f.side * f.setback;
  const lo = Math.min(p, q);
  const hi = Math.max(p, q);
  const trim = (pos: number) => {
    const j = junctionAtEnd(f, pos);
    if (!j || !streetPaved(j.ew.key) || !streetPaved(j.ns.key)) return pos;
    const centre = f.axis === 'ew' ? j.x : j.z;
    return centre + Math.sign(pos - centre) * setback(f.axis === 'ew' ? j.hx : j.hz);
  };
  const a = trim(f.a);
  const b = trim(f.b);
  return f.axis === 'ew' ? { x0: a, x1: b, z0: lo, z1: hi } : { x0: lo, x1: hi, z0: a, z1: b };
}

/**
 * The pavement round a junction: its four corners (where both streets have pavements) and, at a T,
 * the through street's pavement carried on across the missing arm.
 */
function junctionPavements(): Box[] {
  const out: Box[] = [];
  for (const j of JUNCTIONS) {
    const ewPaved = streetPaved(j.ew.key);
    const nsPaved = streetPaved(j.ns.key);
    const sx = setback(j.hx);
    const sz = setback(j.hz);
    const span = (c: number, lo: number, hi: number, s: number): [number, number] => (s < 0 ? [c - hi, c - lo] : [c + lo, c + hi]);
    if (ewPaved && nsPaved) {
      for (const a of [-1, 1]) {
        for (const b of [-1, 1]) {
          const [x0, x1] = span(j.x, j.hx, sx, a);
          const [z0, z1] = span(j.z, j.hz, sz, b);
          out.push({ x0, x1, z0, z1 });
        }
      }
    }
    // A missing north or south arm: the east–west street's pavement runs on across it (and the other way round).
    if (ewPaved) {
      if (!j.arms.includes('n')) out.push({ x0: j.x - j.hx, x1: j.x + j.hx, z0: j.z - sz, z1: j.z - j.hz });
      if (!j.arms.includes('s')) out.push({ x0: j.x - j.hx, x1: j.x + j.hx, z0: j.z + j.hz, z1: j.z + sz });
    }
    if (nsPaved) {
      if (!j.arms.includes('w')) out.push({ x0: j.x - sx, x1: j.x - j.hx, z0: j.z - j.hz, z1: j.z + j.hz });
      if (!j.arms.includes('e')) out.push({ x0: j.x + j.hx, x1: j.x + sx, z0: j.z - j.hz, z1: j.z + j.hz });
    }
  }
  return out;
}

/** Every raised pavement rectangle: in front of the plots and round the junctions. */
export const PAVEMENTS: readonly Box[] = [...FRONTAGES.map(pavementRect), ...junctionPavements()];

/**
 * The pavement pieces as built: PAVEMENTS, plus a 0.5 m reach in front of plots up to the inset pads
 * so no grass seam shows. All coplanar, so no two may overlap.
 */
export const PAVER_SURFACES: readonly Box[] = (() => {
  const out: Box[] = [...PAVEMENTS];
  const hits = (a: Box, b: Box) => a.x0 < b.x1 && a.x1 > b.x0 && a.z0 < b.z1 && a.z1 > b.z0;
  FRONTAGES.forEach((f, i) => {
    if (!f.plots) return;
    const s = PAVEMENTS[i];
    const ew = f.axis === 'ew';
    // A separate 0.5 m strip along the pavement's plot-side edge…
    const r: Box = ew
      ? { x0: s.x0, x1: s.x1, z0: f.side < 0 ? s.z0 - 0.5 : s.z1, z1: f.side < 0 ? s.z0 : s.z1 + 0.5 }
      : { x0: f.side < 0 ? s.x0 - 0.5 : s.x1, x1: f.side < 0 ? s.x0 : s.x1 + 0.5, z0: s.z0, z1: s.z1 };
    // …cut back at either end wherever it would run into another piece (at outer corners).
    for (const o of out) {
      if (!hits(r, o)) continue;
      if (ew) (o.x0 + o.x1) / 2 < (r.x0 + r.x1) / 2 ? (r.x0 = Math.max(r.x0, o.x1)) : (r.x1 = Math.min(r.x1, o.x0));
      else (o.z0 + o.z1) / 2 < (r.z0 + r.z1) / 2 ? (r.z0 = Math.max(r.z0, o.z1)) : (r.z1 = Math.min(r.z1, o.z0));
    }
    if (r.x1 > r.x0 && r.z1 > r.z0) out.push(r);
  });
  return out;
})();

/** True on a raised pavement. */
export function onPavement(x: number, z: number): boolean {
  return PAVEMENTS.some((r) => x >= r.x0 - 1e-9 && x <= r.x1 + 1e-9 && z >= r.z0 - 1e-9 && z <= r.z1 + 1e-9);
}

// -------------------------------------------------------------- store → plot ---

const storePlots = new Map<StoreConfig, Plot>();

function assignStores(): void {
  const taken = new Set<string>();
  for (const s of STORES) {
    if (!s.plot) continue;
    const p = plotById(s.plot);
    if (!p) throw new Error(`${s.brandName}: there is no plot "${s.plot}". Plot ids look like "N-07" (see the map).`);
    if (taken.has(p.id)) throw new Error(`${s.brandName}: plot ${p.id} is already given to another store.`);
    taken.add(p.id);
    storePlots.set(s, p);
  }
  let next = 0;
  for (const s of STORES) {
    if (s.plot) continue;
    let id = `C-${pad2(next + 1)}`;
    while (taken.has(id)) id = `C-${pad2(++next + 1)}`;
    if (next >= MAIN_STREET_SLOTS) throw new Error(`Main Street is full: ${s.brandName} needs "plot: '…'" (pick a free plot from the map).`);
    taken.add(id);
    storePlots.set(s, plotById(id)!);
    next++;
  }
  for (const [s, p] of storePlots) {
    p.status = 'occupied';
    p.storeId = s.id;
  }
}
assignStores();

/** Who is on a plot, for labels and colours: a shop from STORES, or the startups renting it. */
/** Buildings that are not a STORES entry or a startup (the apartment buildings): plot id -> label. Filled by main.ts. */
export const PLOT_LABELS = new Map<string, { name: string; colour: string }>();

export function occupantOf(p: Plot): { name: string; colour: string; freeFloor: boolean } | null {
  const lab = PLOT_LABELS.get(p.id);
  if (lab) return { ...lab, freeFloor: false };
  if (p.storeId) {
    const s = STORES.find((x) => x.id === p.storeId);
    if (s) return { name: s.brandName, colour: s.accentColor, freeFloor: false };
  }
  const t = p.tenants;
  if (!t) return null;
  if (t.whole) return { name: t.whole.name, colour: t.whole.colour, freeFloor: false };
  const list = t.floors.filter((x): x is PlotTenant => !!x);
  if (!list.length) return null;
  return { name: list.map((x) => x.name).join(' · '), colour: list[0].colour, freeFloor: list.length < t.floors.length };
}

/** The plot a store stands on. */
export const storePlot = (s: StoreConfig): Plot => storePlots.get(s)!;

export function plotCounts(district?: DistrictId): { total: number; available: number } {
  const list = district ? PLOTS.filter((p) => p.district === district) : PLOTS;
  return { total: list.length, available: list.filter((p) => p.status === 'available').length };
}

// ------------------------------------------------------------------- arrival ---

/** Where a visitor is put to look at a plot: on the pavement in front of it, facing it. */
export function plotArrival(p: Plot): { x: number; y: number; z: number; yaw: number } {
  const out = 3; // metres from the building line towards the road
  return { x: p.frontX + Math.sin(p.yaw) * out, y: PAD_TOP, z: p.frontZ + Math.cos(p.yaw) * out, yaw: p.yaw };
}

// ------------------------------------------------------------------ gateways ---

export interface Gateway {
  district: DistrictId;
  x: number;
  z: number;
  /** Half-width of the road it spans. */
  half: number;
  /** The road it spans runs along x ('ew') or z ('ns'). */
  axis: Axis;
}

/**
 * A banner arch over the road at each district's main entrance: Main Street's two ends, and in every
 * other district its avenue, 12 m in from where it leaves the junction nearest the city centre.
 */
export const GATEWAYS: readonly Gateway[] = DISTRICTS.flatMap((dist): Gateway[] => {
  if (dist.id === 'center') return [-1, 1].map((s) => ({ district: 'center' as const, x: s * (STREET.LENGTH / 2 + 4), z: 0, half: ROAD_STYLES.main.half, axis: 'ew' as const }));
  const avenues = new Set(STREETS.filter((s) => s.avenue).map((s) => s.key));
  let best: { x: number; z: number; d: number; r: RoadSegment } | null = null;
  for (const r of ROADS) {
    if (r.district !== dist.id || !avenues.has(r.street)) continue;
    for (const [x, z, ox, oz] of [[r.x0, r.z0, r.x1, r.z1], [r.x1, r.z1, r.x0, r.z0]]) {
      const d = Math.hypot(x, z);
      const len = Math.hypot(ox - x, oz - z);
      if (len < 40 || (best && best.d <= d)) continue;
      best = { x: x + ((ox - x) / len) * 12, z: z + ((oz - z) / len) * 12, d, r };
    }
  }
  const b = best!;
  return [{ district: dist.id, x: b.x, z: b.z, half: b.r.half, axis: b.r.x0 === b.r.x1 ? 'ns' : 'ew' }];
});

// -------------------------------------------------------------------- helpers ---

export const insideWorld = (x: number, z: number): boolean => Math.abs(x) <= WORLD.HALF && Math.abs(z) <= WORLD.HALF;

/** Straight-line distance on the ground. */
export const groundDistance = (ax: number, az: number, bx: number, bz: number): number => Math.hypot(ax - bx, az - bz);

/** True inside the walled block of Main Street (its plazas, hedges and framing towers). */
export const inMainStreetBlock = (x: number, z: number): boolean => Math.abs(x) < STREET.LENGTH / 2 + 22 && Math.abs(z) < 50;
