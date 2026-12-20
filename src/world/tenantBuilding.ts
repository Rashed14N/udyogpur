/**
 * A rented plot's building: the shared two-storey shell in the startup's colours, with its name on
 * the fascia, and the furniture and tech it bought at the City Center market inside.
 *
 * Split building: the ground-floor startup is on the fascia, the first-floor one on the blade sign.
 */
import * as THREE from 'three';
import { UPPER_FLOOR_Y } from '../config/dimensions';
import type { StoreConfig } from '../config/storesConfig';
import type { BuildingType } from '../economy/buildingTypes';
import type { ItemModel } from '../economy/catalog';
import { routeFurniture } from '../economy/furnishing';
import { packFloor } from '../economy/roomPacker';
import type { TenantView } from '../economy/occupancy';
import type { PlaceBuilding } from './building';
import { spotsFor } from './typedLayout';

export const TENANT_PREFIX = 'tenant-';

function mix(a: string, b: string, t: number): string {
  return `#${new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()}`;
}

/** A Super Mall's top floor is its food court and the one below its cinema, until a startup takes them. */
function mallFloor(type: BuildingType, f: number): [string, string] | null {
  if (type.family !== 'mall') return null;
  if (f === type.floors - 1) return ['Food court', 'ফুড কোর্ট'];
  if (f === type.floors - 2) return ['Cinema', 'সিনেমা'];
  return null;
}

export function tenantStore(v: TenantView): StoreConfig {
  const t = v.tenants;
  const at = (f: number) => t.whole ?? t.floors[f];
  const front = t.whole ?? t.floors.find(Boolean)!;
  const upper = at(1);
  const lower = at(0);
  const free = !t.whole && t.floors.some((x) => !x);
  const free0 = 'Free floor · book at the City Center';
  const freeBn = 'খালি তলা · সিটি সেন্টারে বুক করুন';
  const n = v.type.floors;
  // The startup has not yet chosen a design: the building stands as the default, with a note on the glass.
  const pending = !v.plot.street && !v.plot.typeId;
  return {
    id: `${TENANT_PREFIX}${v.plot.id}`,
    brandName: front.name,
    tagline: 'Udyogpur startup',
    category: 'Startup office',
    primaryColor: mix(front.colour, '#0c1118', 0.72),
    accentColor: front.colour,
    logo: { monogram: front.monogram, shape: 'circle' },
    typeface: 'sans',
    facadeColor: mix(front.colour, '#3a3f46', 0.78),
    interiorTheme: { flooring: 'oak', wallColor: '#eeece8', ceilingColor: '#f6f5f2', accentWallColor: mix(front.colour, '#ffffff', 0.25), lightingKelvin: 4000, fixtureStyle: 'tech' },
    exteriorSignage: {
      fasciaText: (lower ?? front).name.toUpperCase(),
      bladeText: (upper ?? front).monogram,
      windowDecal: pending ? 'DESIGN PENDING · CHOOSE AT THE ADMIN BUILDING' : free ? (t.floors.length === 2 ? (t.floors[0] ? 'FIRST FLOOR FREE · BOOK AT CITY CENTER' : 'GROUND FLOOR FREE · BOOK AT CITY CENTER') : 'FLOORS FREE · BOOK AT CITY CENTER') : `${front.name.toUpperCase()} · UDYOGPUR`,
      signGlow: 2.2,
    },
    floorNames: Array.from({ length: Math.max(n, 2) }, (_, f) => at(f)?.name ?? mallFloor(v.type, f)?.[0] ?? free0),
    bn: { tagline: 'উদ্যোগপুরের স্টার্টআপ', category: 'স্টার্টআপ অফিস', floorNames: Array.from({ length: Math.max(n, 2) }, (_, f) => at(f)?.name ?? mallFloor(v.type, f)?.[1] ?? freeBn) },
    url: '',
    plot: v.plot.id,
    products: [],
  };
}

// ---------------------------------------------------------------- furniture ---

/** Free spots on each floor (building-local x, z): clear of the door, the stair and the atrium. */
const SPOTS: [number, number][][] = [
  [[-7, -3.6], [-3.5, -3.6], [-7, -7], [-3.5, -7], [0, -7], [3.6, -7.5], [-7, -10.5], [-3.5, -10.5], [0, -10.5], [3.6, -11], [-7, -14], [-3.5, -14], [0, -14], [4, -14.2]],
  [[-7.5, -8.5], [-3.5, -8.5], [0.5, -8.5], [4.5, -8.5], [-7.5, -12], [-3.5, -12], [0.5, -12], [4.5, -12], [-7.5, -14.4], [-3.5, -14.4], [0.5, -14.4], [4.5, -14.6], [5.5, -2.6], [-7.6, -2.6]],
];

const matCache = new Map<string, THREE.MeshStandardMaterial>();
export const mat = (c: string, rough = 0.6, metal = 0) => {
  const k = `${c}/${rough}/${metal}`;
  let m = matCache.get(k);
  if (!m) matCache.set(k, (m = new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal })));
  return m;
};
const geoCache = new Map<string, THREE.BoxGeometry>();
export function box(g: THREE.Group, w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material): THREE.Mesh {
  const k = `${w}/${h}/${d}`;
  let geo = geoCache.get(k);
  if (!geo) geoCache.set(k, (geo = new THREE.BoxGeometry(w, h, d)));
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.set(x, y + h / 2, z);
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  g.add(mesh);
  return mesh;
}

const WOOD = '#9a6a43';
const DARK = '#2a2e35';
const SCREEN = '#1b2a3a';

/** One item as a few boxes, its front facing +z (towards the shop front). */
export function itemModel(kind: ItemModel, accent: string): THREE.Group {
  const g = new THREE.Group();
  g.name = `item-${kind}`;
  const legs = (w: number, d: number, h: number, m: THREE.Material) => {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, 0.05, h, 0.05, sx * (w / 2 - 0.05), 0, sz * (d / 2 - 0.05), m);
  };
  switch (kind) {
    case 'desk':
      box(g, 1.4, 0.04, 0.7, 0, 0.72, 0, mat(WOOD));
      legs(1.4, 0.7, 0.72, mat(DARK, 0.4, 0.6));
      break;
    case 'chair':
      box(g, 0.48, 0.08, 0.46, 0, 0.44, 0, mat(DARK));
      box(g, 0.46, 0.5, 0.06, 0, 0.52, -0.22, mat(accent));
      box(g, 0.06, 0.44, 0.06, 0, 0, 0, mat('#555b63', 0.3, 0.8));
      box(g, 0.5, 0.03, 0.5, 0, 0, 0, mat('#555b63', 0.3, 0.8));
      break;
    case 'sofa':
      box(g, 2.0, 0.42, 0.85, 0, 0, 0, mat(accent, 0.9));
      box(g, 2.0, 0.45, 0.22, 0, 0.42, -0.32, mat(accent, 0.9));
      box(g, 0.2, 0.25, 0.85, -0.9, 0.42, 0, mat(accent, 0.9));
      box(g, 0.2, 0.25, 0.85, 0.9, 0.42, 0, mat(accent, 0.9));
      break;
    case 'shelf':
      for (let i = 0; i < 5; i++) box(g, 1.0, 0.03, 0.32, 0, i * 0.45, 0, mat(WOOD));
      box(g, 0.03, 1.85, 0.32, -0.5, 0, 0, mat(WOOD));
      box(g, 0.03, 1.85, 0.32, 0.5, 0, 0, mat(WOOD));
      for (let i = 0; i < 4; i++) box(g, 0.7, 0.3, 0.22, (i % 2) * 0.1 - 0.05, i * 0.45 + 0.03, 0, mat(['#b8473d', '#3d6db8', '#e3b341', '#4e9a5f'][i]));
      break;
    case 'table':
      box(g, 2.4, 0.05, 1.1, 0, 0.72, 0, mat(WOOD, 0.5));
      box(g, 0.12, 0.72, 0.6, -0.8, 0, 0, mat(DARK));
      box(g, 0.12, 0.72, 0.6, 0.8, 0, 0, mat(DARK));
      break;
    case 'plant':
      box(g, 0.36, 0.4, 0.36, 0, 0, 0, mat('#c9c3b8'));
      box(g, 0.5, 0.7, 0.5, 0, 0.4, 0, mat('#3f8a3f', 0.9));
      box(g, 0.34, 0.4, 0.34, 0.05, 1.05, 0.02, mat('#4fa04a', 0.9));
      break;
    case 'board':
      box(g, 1.5, 0.95, 0.04, 0, 0.9, 0, mat('#f7f7f5', 0.3));
      box(g, 1.56, 0.04, 0.08, 0, 0.86, 0.02, mat('#9aa1a8', 0.3, 0.7));
      legs(1.4, 0.4, 0.9, mat('#9aa1a8', 0.3, 0.7));
      break;
    case 'counter':
      box(g, 2.4, 1.05, 0.6, 0, 0, 0, mat(accent, 0.5));
      box(g, 2.5, 0.05, 0.7, 0, 1.05, 0, mat('#f2efe9', 0.35));
      break;
    case 'laptop':
      box(g, 0.8, 0.04, 0.5, 0, 0.7, 0, mat(WOOD));
      legs(0.8, 0.5, 0.7, mat(DARK));
      box(g, 0.34, 0.02, 0.24, 0, 0.74, 0.05, mat('#b9bec4', 0.3, 0.8));
      box(g, 0.34, 0.22, 0.015, 0, 0.75, -0.07, mat(SCREEN, 0.2));
      break;
    case 'pc':
      box(g, 1.2, 0.04, 0.6, 0, 0.72, 0, mat(WOOD));
      legs(1.2, 0.6, 0.72, mat(DARK));
      box(g, 0.56, 0.34, 0.03, 0, 0.9, -0.1, mat(SCREEN, 0.2));
      box(g, 0.2, 0.42, 0.42, 0.45, 0.76, 0, mat(DARK, 0.4, 0.3));
      break;
    case 'router':
      box(g, 0.4, 0.8, 0.4, 0, 0, 0, mat('#d8d4cc'));
      box(g, 0.26, 0.05, 0.18, 0, 0.8, 0, mat('#f4f4f4', 0.3));
      box(g, 0.02, 0.16, 0.02, -0.1, 0.85, -0.06, mat(DARK));
      box(g, 0.02, 0.16, 0.02, 0.1, 0.85, -0.06, mat(DARK));
      break;
    case 'printer':
      box(g, 0.6, 0.7, 0.5, 0, 0, 0, mat('#d8d4cc'));
      box(g, 0.48, 0.3, 0.4, 0, 0.7, 0, mat('#ecebe7', 0.4));
      break;
    case 'projector':
      box(g, 0.5, 0.7, 0.5, 0, 0, 0, mat(DARK));
      box(g, 0.32, 0.12, 0.26, 0, 0.7, 0, mat('#f0f0ee', 0.3));
      box(g, 1.8, 1.1, 0.03, 0, 0.9, -0.6, mat('#fbfbfa', 0.2));
      break;
    case 'cctv':
      box(g, 0.06, 2.2, 0.06, 0, 0, 0, mat('#9aa1a8', 0.3, 0.7));
      box(g, 0.14, 0.12, 0.3, 0, 2.15, 0.1, mat('#f2f2f0', 0.3));
      break;
    case 'tv':
      box(g, 1.3, 0.5, 0.4, 0, 0, 0, mat(WOOD));
      box(g, 1.2, 0.7, 0.05, 0, 0.55, 0, mat(SCREEN, 0.15));
      break;
    case 'rack':
      box(g, 0.6, 1.9, 0.8, 0, 0, 0, mat('#1d2026', 0.4, 0.5));
      for (let i = 0; i < 6; i++) box(g, 0.5, 0.02, 0.01, 0, 0.3 + i * 0.25, 0.41, mat(accent));
      break;
  }
  return g;
}

/** Puts the startup's bought items in the building (or clears them). */
export function furnish(b: PlaceBuilding, v: TenantView): THREE.Group {
  const root = new THREE.Group();
  // On a typed building each floor holds its own 'tenant-furniture' group (so a hidden floor hides its furniture).
  root.name = b.floorGroup ? 'tenant-furniture-root' : 'tenant-furniture';
  const perFloor = new Map<number, THREE.Group>();
  const accent = (v.tenants.whole ?? v.tenants.floors.find(Boolean))!.colour;
  v.furniture.forEach((items, floor) => {
    const owner = v.tenants.whole ?? v.tenants.floors[floor];
    // A typed building has free spots computed per floor; the shared shell has two fixed lists.
    const packed = b.type && v.plans[floor]?.length ? packFloor(v.type, floor, v.plans[floor]) : null;
    const routed = packed && packed.ok ? routeFurniture(items, packed.packing) : null;
    const spots = routed ? [] : b.type ? spotsFor(b.type, floor) : SPOTS[floor];
    if (!spots) return;
    // Each floor's furniture hangs in that floor's group, so a far floor is hidden with its furniture.
    let parent: THREE.Object3D = root;
    if (b.floorGroup) {
      let g = perFloor.get(floor);
      if (!g) {
        g = new THREE.Group();
        g.name = 'tenant-furniture';
        b.floorGroup(floor).add(g);
        perFloor.set(floor, g);
      }
      parent = g;
    }
    routed?.forEach(({ kind, x, z, yaw }) => {
      const m = itemModel(kind, owner?.colour ?? accent);
      m.position.set(x, floor * UPPER_FLOOR_Y, z);
      m.rotation.y = yaw;
      parent.add(m);
    });
    items.slice(0, spots.length).forEach((kind, i) => {
      const [x, z] = spots[i];
      const m = itemModel(kind, owner?.colour ?? accent);
      m.position.set(x, floor * UPPER_FLOOR_Y, z);
      parent.add(m);
    });
  });
  b.root.add(root);
  return root;
}
