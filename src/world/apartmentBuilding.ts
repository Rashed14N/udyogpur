/**
 * An apartment building standing in the city: a TypedBuilding (facade, stair, lift, slabs, roof) with a
 * living layer inside: every unit has walls, a locked door, rooms and furniture; the lobby has a reception
 * and lounge. Only the person who rents a unit can open its door, and only residents get past the lobby door.
 * The tenant's own flat is fully usable: sleep in the bed, open the wardrobe, watch TV, cook, wash.
 *
 * Walls and the tenant's furniture get colliders only for the floors near the visitor, so a 12-floor tower
 * costs what a 3-floor one does.
 */
import * as THREE from 'three';
import type { StoreConfig } from '../config/storesConfig';
import type { Physics } from '../core/physics';
import { aptBuildingById, aptUnitById, aptTypeById, type AptBuilding } from '../housing/aptCatalog';
import { addWall, onSolid } from '../housing/apartmentScene';
import { furnishCommon, furnishUnit, styleFor, type Prop, type PropKind, type Style } from '../housing/apartmentFurnish';
import { MeshBuilder, addProp } from '../housing/apartmentGeometry';
import { DOOR_H, PART_T, planBuilding, type FloorPlan, type Unit } from '../housing/apartmentPlan';
import { onResidentChange, residentUnit } from '../housing/aptResident';
import { BUILDING } from '../config/dimensions';
import type { Materials } from './materials';
import type { ProductDisplay } from './products';
import { TypedBuilding } from './typedBuilding';
import { FLOOR_PITCH, visibleFloors } from './typedLayout';
import { type Interactable } from './doors';

/** What the building asks of the game when the tenant uses something. Set once by main.ts. */
export interface HomeServices {
  toast(msg: string): void;
  sleep(): void;
  wardrobe(): void;
}
let services: HomeServices = { toast: () => {}, sleep: () => {}, wardrobe: () => {} };
export const setHomeServices = (s: HomeServices): void => { services = s; };

/** A StoreConfig for an apartment building (TypedBuilding wants one for its sign). */
export function apartmentStore(b: AptBuilding): StoreConfig {
  const type = aptTypeById(b.typeId)!;
  return {
    id: `apt-${b.id}`,
    brandName: b.name.toUpperCase(),
    tagline: 'Apartments to rent',
    category: 'Apartments',
    primaryColor: '#1f2937',
    accentColor: '#10b981',
    logo: { monogram: b.name.slice(0, 1), shape: 'hex' },
    typeface: 'sans',
    facadeColor: '#cbd5e1',
    interiorTheme: { flooring: 'oak', wallColor: '#eeece8', ceilingColor: '#f6f5f2', accentWallColor: '#10b981', lightingKelvin: 3200, fixtureStyle: 'tech' },
    exteriorSignage: { fasciaText: b.name.toUpperCase(), bladeText: 'APT', windowDecal: 'RESIDENTS ONLY · APARTMENTS TO RENT', signGlow: 2 },
    floorNames: Array.from({ length: Math.max(type.floors, 2) }, (_, f) => (f === 0 ? 'Lobby' : `Floor ${f}`)),
    url: '',
    plot: b.plotId,
    products: [],
  };
}

/** How the tenant can use each kind of furniture: what the prompt says, and what happens. */
const USE: Partial<Record<PropKind, { prompt: string; msg?: string; act?: 'sleep' | 'wardrobe' | 'tv' }>> = {
  bed: { prompt: 'Sleep in bed', act: 'sleep' },
  bedSingle: { prompt: 'Sleep in bed', act: 'sleep' },
  wardrobe: { prompt: 'Open wardrobe (change clothes)', act: 'wardrobe' },
  tvUnit: { prompt: 'Watch TV', act: 'tv' },
  sofa: { prompt: 'Sit on the sofa', msg: 'You sink into the sofa and relax for a minute.' },
  armchair: { prompt: 'Sit in the armchair', msg: 'A comfy armchair. You breathe out.' },
  kitchenRun: { prompt: 'Cook a meal', msg: 'You cook a quick meal. It smells great.' },
  fridge: { prompt: 'Open the fridge', msg: 'You grab a cold drink and a snack.' },
  dining: { prompt: 'Have a meal at the table', msg: 'You sit down and eat dinner.' },
  toilet: { prompt: 'Use the toilet', msg: 'Flush. Done.' },
  vanity: { prompt: 'Wash up at the basin', msg: 'You wash your face. Fresh.' },
  shower: { prompt: 'Take a shower', msg: 'A hot shower. You feel clean and awake.' },
  tub: { prompt: 'Take a bath', msg: 'You soak in the tub for a while.' },
  washer: { prompt: 'Do laundry', msg: 'The washing machine hums. Laundry started.' },
  deskSet: { prompt: 'Sit at the desk', msg: 'You sit at the desk. A quiet place to work.' },
  bookshelf: { prompt: 'Read a book', msg: 'You flip through a book from the shelf.' },
  coffeeTable: { prompt: 'Look at the coffee table', msg: 'A few magazines and a cup.' },
  lamp: { prompt: 'Switch the lamp', msg: 'Click. The light changes.' },
  nightstand: { prompt: 'Check the nightstand', msg: 'An alarm clock and a glass of water.' },
  shoeRack: { prompt: 'Put on your shoes', msg: 'You slip your shoes on.' },
  reception: { prompt: 'Ask at reception', msg: 'Reception: "Welcome. Residents only past the lobby. Flats are rented on your phone, under Home."' },
  bench: { prompt: 'Sit on the bench', msg: 'You rest on the bench.' },
};

/** Collider heights of furniture that blocks the way. */
const HEIGHT: Partial<Record<PropKind, number>> = {
  bed: 0.6, bedSingle: 0.6, nightstand: 0.5, wardrobe: 2.2, sofa: 0.85, armchair: 0.85, coffeeTable: 0.4, tvUnit: 0.45,
  dining: 0.78, kitchenRun: 0.95, fridge: 1.8, tub: 0.55, toilet: 0.4, vanity: 0.8, washer: 0.85, deskSet: 0.76, bookshelf: 1.9,
  plant: 0.5, bigPlant: 1.0, shoeRack: 0.5, console: 0.75, bench: 0.45, reception: 1.1,
};

type Collider = ReturnType<Physics['addStaticBox']>;

let matMain: THREE.MeshStandardMaterial | null = null;
let matFloor: THREE.MeshStandardMaterial | null = null;
let matHit: THREE.MeshBasicMaterial | null = null;
const mats = () => {
  matMain ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.02 });
  matFloor ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 });
  matHit ??= new THREE.MeshBasicMaterial({ visible: false });
  return { main: matMain, floor: matFloor, hit: matHit };
};

const shade = (hex: number, f: number): number => {
  const r = Math.min(255, Math.round(((hex >> 16) & 255) * f));
  const g = Math.min(255, Math.round(((hex >> 8) & 255) * f));
  const b = Math.min(255, Math.round((hex & 255) * f));
  return (r << 16) | (g << 8) | b;
};

function drawPlate(canvas: HTMLCanvasElement, text: string, mine: boolean): void {
  const g = canvas.getContext('2d')!;
  g.clearRect(0, 0, canvas.width, canvas.height);
  g.fillStyle = mine ? 'rgba(16,185,129,0.95)' : 'rgba(15,23,42,0.88)';
  g.beginPath();
  g.roundRect(3, 3, canvas.width - 6, canvas.height - 6, 14);
  g.fill();
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.font = 'bold 40px system-ui, sans-serif';
  g.fillText(text, canvas.width / 2, 46);
  g.font = '20px system-ui, sans-serif';
  g.fillStyle = mine ? '#052e22' : '#94a3b8';
  g.fillText(mine ? 'YOUR HOME' : 'PRIVATE', canvas.width / 2, 74);
}

interface Plate { sprite: THREE.Sprite; canvas: HTMLCanvasElement; tex: THREE.CanvasTexture; unit: Unit }

export class ApartmentBuilding extends TypedBuilding {
  readonly apt: AptBuilding;
  private readonly aptPlans: FloorPlan[];
  private readonly layers: THREE.Group[] = [];
  private readonly doorMesh = new Map<number, THREE.Mesh>();
  private readonly plates: Plate[] = [];
  private readonly colliders = new Map<number, Collider[]>();
  private readonly hits: THREE.Mesh[] = [];
  private readonly geos: THREE.BufferGeometry[] = [];
  private readonly tvs: { mesh: THREE.Mesh; on: boolean }[] = [];
  private readonly styles = new Map<string, Style>();
  private readonly props = new Map<number, { unit: Map<string, Prop[]>; common: Prop[] }>();
  private cur = new Set<number>();
  private ready = false;
  private unsub: (() => void) | null = null;
  private readonly world: Physics;

  constructor(scene: THREE.Scene, physics: Physics, m: Materials, store: StoreConfig, readonly aptId: string, origin: THREE.Vector3, rotationY: number, onInspect: (d: ProductDisplay) => void) {
    const apt = aptBuildingById(aptId)!;
    super(scene, physics, m, store, aptTypeById(apt.typeId)!, origin, rotationY, onInspect);
    this.apt = apt;
    this.world = physics;
    this.aptPlans = planBuilding(this.type);
    this.buildLayers();
    this.ready = true;
    this.refreshAccess();
    this.applyFloors(visibleFloors(this.type.floors, null));
    this.unsub = onResidentChange(() => this.refreshAccess());
  }

  // -------------------------------------------------------------------------------- building
  private styleOf(f: number, u: Unit): Style {
    const k = `${f}:${u.id}`;
    let s = this.styles.get(k);
    if (!s) {
      s = styleFor(this.type.family, u.id, this.type.id);
      this.styles.set(k, s);
    }
    return s;
  }

  private mk(b: MeshBuilder, mat: THREE.Material, name: string, group: THREE.Group, cast = true): void {
    if (b.empty) return;
    const g = b.build();
    this.geos.push(g);
    const mesh = new THREE.Mesh(g, mat);
    mesh.name = name;
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  private buildLayers(): void {
    const { main, floor: floorMat } = mats();
    const lay = this.layout;
    for (const plan of this.aptPlans) {
      const f = plan.floor;
      const g = new THREE.Group();
      g.name = `apt-floor-${f}`;
      g.position.y = plan.y;
      this.root.add(g);
      this.layers.push(g);
      const common = styleFor(this.type.family, `common${f}`, this.type.id);
      const finB = new MeshBuilder();
      const wallB = new MeshBuilder();
      const furB = new MeshBuilder();
      const unitProps = new Map<string, Prop[]>();

      for (const c of plan.common) {
        if (c.kind === 'court' || c.kind === 'corridor') continue; // the slab's own finish shows
        const col = c.kind === 'lobby' ? common.common : shade(common.common, 0.98);
        finB.box((c.rect.x0 + c.rect.x1) / 2, 0.003, (c.rect.z0 + c.rect.z1) / 2, c.rect.x1 - c.rect.x0, 0.012, c.rect.z1 - c.rect.z0, 0, col);
      }
      for (const c of plan.common) {
        if (c.kind !== 'corridor') continue;
        const r = c.rect;
        finB.box(0, 0.003, (r.z0 + r.z1) / 2, 0.9, 0.012, r.z1 - r.z0 - 0.4, 0, common.carpet);
      }

      const seen = new Set<string>();
      const solids = [plan.interior, ...plan.cores.map((c) => c.rect)];
      for (const u of plan.units) {
        const s = this.styleOf(f, u);
        for (const rm of u.rooms) {
          const k = rm.kind;
          const col = k === 'living' ? s.floorLiving : k === 'bedroom' || k === 'master' ? s.floorBed : k === 'hall' ? s.floorHall : s.floorWet;
          finB.box((rm.rect.x0 + rm.rect.x1) / 2, 0.003, (rm.rect.z0 + rm.rect.z1) / 2, rm.rect.x1 - rm.rect.x0, 0.012, rm.rect.z1 - rm.rect.z0, 0, col);
        }
        for (const w of u.walls) {
          if (w.outline && onSolid(w, solids)) continue;
          const key = `${w.axis}|${w.at.toFixed(3)}|${w.a.toFixed(3)}|${w.b.toFixed(3)}`;
          if (seen.has(key)) continue;
          seen.add(key);
          addWall(wallB, w, plan.ceil, s.wall, s.trim);
        }
        for (const d of u.doors) {
          const T = PART_T + 0.04;
          for (const e of [d.g0, d.g1]) {
            if (d.axis === 'x') wallB.box(e, 0, d.at, 0.05, DOOR_H, T, 0, shade(s.trim, 0.55));
            else wallB.box(d.at, 0, e, T, DOOR_H, 0.05, 0, shade(s.trim, 0.55));
          }
        }
        this.curtains(wallB, u, s, plan);
        const props = furnishUnit(u, s);
        unitProps.set(u.id, props);
        for (const p of props) addProp(furB, p);
      }
      const commonProps = furnishCommon(plan, common);
      for (const p of commonProps) addProp(furB, p);
      this.props.set(f, { unit: unitProps, common: commonProps });

      this.mk(finB, floorMat, 'apt-floors', g, false);
      this.mk(wallB, main, 'apt-walls', g);
      this.mk(furB, main, 'apt-furniture', g);

      // Unit plates, one per apartment, above its door.
      for (const u of plan.units) {
        const d = u.doors.find((x) => x.entry)!;
        const mid = (d.g0 + d.g1) / 2;
        const x = d.axis === 'z' ? d.at - d.into[0] * 0.45 : mid;
        const z = d.axis === 'z' ? mid : d.at - d.into[1] * 0.45;
        const canvas = document.createElement('canvas');
        canvas.width = 192;
        canvas.height = 96;
        const tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
        sp.scale.set(0.8, 0.4, 1);
        sp.position.set(x, 2.45, z);
        g.add(sp);
        this.plates.push({ sprite: sp, canvas, tex, unit: u });
      }
      void lay;
    }
  }

  /** Curtains behind the facade glass so nobody on the street sees into a flat. */
  private curtains(wallB: MeshBuilder, u: Unit, s: Style, plan: FloorPlan): void {
    const i = plan.interior;
    const r = u.rect;
    const inset = 0.16;
    const edge = (len: number, pos: number, along: 'x' | 'z', at: number) => {
      const a = len * 0.36;
      for (const sg of [-1, 1]) {
        const c = pos + sg * (len / 2 - a / 2 - 0.1);
        if (along === 'x') wallB.box(c, 0.25, at, a, 3.1, 0.04, 0, s.curtain);
        else wallB.box(at, 0.25, c, 0.04, 3.1, a, 0, s.curtain);
      }
    };
    const eps = 0.05;
    if (Math.abs(r.x0 - i.x0) < eps) edge(r.z1 - r.z0, (r.z0 + r.z1) / 2, 'z', i.x0 + inset);
    if (Math.abs(r.x1 - i.x1) < eps) edge(r.z1 - r.z0, (r.z0 + r.z1) / 2, 'z', i.x1 - inset);
    if (Math.abs(r.z0 - i.z0) < eps) edge(r.x1 - r.x0, (r.x0 + r.x1) / 2, 'x', i.z0 + inset);
    if (Math.abs(r.z1 - i.z1) < eps) edge(r.x1 - r.x0, (r.x0 + r.x1) / 2, 'x', i.z1 - inset);
  }

  // ---------------------------------------------------------------------------------- access
  /** The unit (building plan id) the player lives in here, or null. */
  private residentHere(): string | null {
    const id = residentUnit();
    const def = id ? aptUnitById(id) : undefined;
    return def && def.buildingId === this.apt.id ? def.planId : null;
  }

  private refreshAccess(): void {
    const mine = this.residentHere();
    const lobby = this.doors[0];
    if (lobby) {
      lobby.locked = !mine;
      lobby.lockedText = `${this.apt.name}: residents only. Rent a flat on your phone (Home).`;
    }
    for (const pl of this.plates) {
      const isMine = mine === pl.unit.id;
      drawPlate(pl.canvas, pl.unit.id, isMine);
      pl.tex.needsUpdate = true;
    }
    this.rebuildDoors(mine);
    // Hit boxes for the tenant's flat and the lobby.
    for (const h of this.hits) {
      h.removeFromParent();
      const i = this.pickables.indexOf(h);
      if (i >= 0) this.pickables.splice(i, 1);
    }
    this.hits.length = 0;
    this.tvs.length = 0;
    for (const plan of this.aptPlans) this.addHits(plan, mine);
    // Colliders depend on who lives where: rebuild the ones standing.
    const want = new Set(this.cur);
    for (const f of [...this.colliders.keys()]) this.dropColliders(f);
    for (const f of want) this.addColliders(f);
  }

  private rebuildDoors(mine: string | null): void {
    for (const m of this.doorMesh.values()) { m.removeFromParent(); }
    this.doorMesh.clear();
    for (const plan of this.aptPlans) {
      const b = new MeshBuilder();
      for (const u of plan.units) {
        const d = u.doors.find((x) => x.entry)!;
        const s = this.styleOf(plan.floor, u);
        const wd = d.g1 - d.g0 - 0.04;
        if (u.id === mine) {
          if (d.axis === 'z') b.box(d.at + d.into[0] * wd / 2, 0.02, d.g0 + 0.04, wd, DOOR_H - 0.05, 0.04, 0, s.accent);
          else b.box(d.g0 + 0.04, 0.02, d.at + d.into[1] * wd / 2, 0.04, DOOR_H - 0.05, wd, 0, s.accent);
        } else {
          const mid = (d.g0 + d.g1) / 2;
          if (d.axis === 'z') {
            b.box(d.at, 0.02, mid, 0.06, DOOR_H - 0.05, wd, 0, shade(s.accent, 0.7));
            b.box(d.at - d.into[0] * 0.05, 1.0, d.g1 - 0.15, 0.04, 0.04, 0.16, 0, 0xd4d4d8);
          } else {
            b.box(mid, 0.02, d.at, wd, DOOR_H - 0.05, 0.06, 0, shade(s.accent, 0.7));
            b.box(d.g1 - 0.15, 1.0, d.at - d.into[1] * 0.05, 0.16, 0.04, 0.04, 0, 0xd4d4d8);
          }
        }
      }
      if (b.empty) continue;
      const g = b.build();
      this.geos.push(g);
      const mesh = new THREE.Mesh(g, mats().main);
      mesh.name = 'apt-doors';
      mesh.castShadow = true;
      this.layers[plan.floor].add(mesh);
      this.doorMesh.set(plan.floor, mesh);
    }
  }

  private addHits(plan: FloorPlan, mine: string | null): void {
    const group = this.layers[plan.floor];
    const bag = this.props.get(plan.floor)!;
    const list: Prop[] = [...bag.common];
    if (mine) list.push(...(bag.unit.get(mine) ?? []));
    for (const p of list) {
      const use = USE[p.kind];
      if (!use || p.mounted) continue;
      const h = HEIGHT[p.kind] ?? 0.9;
      const geo = new THREE.BoxGeometry(p.w, h, p.d);
      this.geos.push(geo);
      const mesh = new THREE.Mesh(geo, mats().hit);
      mesh.position.set(p.x, h / 2, p.z);
      mesh.rotation.y = p.yaw;
      const it: Interactable = {
        kind: 'home',
        prompt: () => use.prompt,
        activate: () => this.use(p, use, mesh),
      };
      mesh.userData.interactable = it;
      group.add(mesh);
      this.hits.push(mesh);
      this.pickables.push(mesh);
      if (use.act === 'tv') {
        const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.22, 0.69), new THREE.MeshBasicMaterial({ color: '#233447' }));
        this.geos.push(screen.geometry);
        const s = Math.sin(p.yaw);
        const c = Math.cos(p.yaw);
        const lz = -p.d / 2 + 0.056 + 0.008;
        screen.position.set(p.x + lz * s, 1.275, p.z + lz * c);
        screen.rotation.y = p.yaw;
        group.add(screen);
        this.hits.push(screen);
        this.tvs.push({ mesh: screen, on: false });
      }
    }
  }

  private use(p: Prop, use: NonNullable<(typeof USE)[PropKind]>, hit: THREE.Mesh): void {
    void hit;
    if (use.act === 'sleep') { services.sleep(); return; }
    if (use.act === 'wardrobe') { services.wardrobe(); return; }
    if (use.act === 'tv') {
      const tv = this.tvs.find((t) => Math.hypot(t.mesh.position.x - p.x, t.mesh.position.z - p.z) < 0.6 && Math.abs(t.mesh.position.y - 1.275) < 1e-6);
      if (tv) {
        tv.on = !tv.on;
        (tv.mesh.material as THREE.MeshBasicMaterial).color.set(tv.on ? '#8bd0ff' : '#233447');
        services.toast(tv.on ? 'TV on: the evening news.' : 'TV off.');
      }
      return;
    }
    if (use.msg) services.toast(use.msg);
  }

  // -------------------------------------------------------------------------------- colliders
  private wallBox(list: Collider[], size: [number, number, number], pos: [number, number, number], yaw = 0): void {
    this.root.updateMatrixWorld(true);
    const centre = new THREE.Vector3(pos[0], pos[1], pos[2]).applyMatrix4(this.root.matrixWorld);
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.root.rotation.y + yaw);
    list.push(this.world.addStaticBox(centre, new THREE.Vector3(size[0] / 2, size[1] / 2, size[2] / 2), q));
  }

  private addColliders(f: number): void {
    if (this.colliders.has(f)) return;
    const plan = this.aptPlans[f];
    const list: Collider[] = [];
    const mine = this.residentHere();
    const y0 = plan.y;
    const seen = new Set<string>();
    const solids = [plan.interior, ...plan.cores.map((c) => c.rect)];
    const h = PART_T / 2;
    for (const u of plan.units) {
      for (const w of u.walls) {
        if (w.outline && onSolid(w, solids)) continue;
        const key = `${w.axis}|${w.at.toFixed(3)}|${w.a.toFixed(3)}|${w.b.toFixed(3)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const pieces: [number, number][] = [];
        let cur = w.a - h;
        for (const [g0, g1] of w.gaps) { if (g0 > cur + 1e-6) pieces.push([cur, g0]); cur = g1; }
        pieces.push([cur, w.b + h]);
        for (const [a, b] of pieces) {
          if (b - a < 0.02) continue;
          const len = b - a;
          const mid = (a + b) / 2;
          if (w.axis === 'x') this.wallBox(list, [len, plan.ceil, PART_T], [mid, y0 + plan.ceil / 2, w.at]);
          else this.wallBox(list, [PART_T, plan.ceil, len], [w.at, y0 + plan.ceil / 2, mid]);
        }
      }
      // A locked door: a slab in the gap, except on your own flat.
      if (u.id !== mine) {
        const d = u.doors.find((x) => x.entry)!;
        const mid = (d.g0 + d.g1) / 2;
        const len = d.g1 - d.g0;
        if (d.axis === 'x') this.wallBox(list, [len, DOOR_H, 0.1], [mid, y0 + DOOR_H / 2, d.at]);
        else this.wallBox(list, [0.1, DOOR_H, len], [d.at, y0 + DOOR_H / 2, mid]);
      }
    }
    // Furniture you can bump into: the lobby/corridors and your own flat.
    const bag = this.props.get(f)!;
    const solid = [...bag.common, ...(mine ? bag.unit.get(mine) ?? [] : [])];
    for (const p of solid) {
      const ph = HEIGHT[p.kind];
      if (!ph || p.mounted) continue;
      const swap = Math.abs(Math.sin(p.yaw)) > 0.5;
      this.wallBox(list, [swap ? p.d : p.w, ph, swap ? p.w : p.d], [p.x, y0 + ph / 2, p.z]);
    }
    this.colliders.set(f, list);
  }

  private dropColliders(f: number): void {
    const l = this.colliders.get(f);
    if (!l) return;
    this.world.remove(l);
    this.colliders.delete(f);
  }

  private applyFloors(want: Set<number>): void {
    this.layers.forEach((g, f) => {
      g.visible = want.has(f);
      if (want.has(f)) this.addColliders(f);
      else this.dropColliders(f);
    });
    this.cur = want;
  }

  override setVisitorFloor(floor: number | null): void {
    super.setVisitorFloor(floor);
    if (!this.ready) return;
    const want = visibleFloors(this.type.floors, floor);
    if (want.size === this.cur.size && [...want].every((x) => this.cur.has(x))) return;
    this.applyFloors(want);
  }

  /** World position and facing of the tenant's front door, inside: where to put them when they step in. */
  homeSpot(planId: string): { pos: THREE.Vector3; yaw: number } | null {
    for (const plan of this.aptPlans) {
      const u = plan.units.find((x) => x.id === planId);
      if (!u) continue;
      const d = u.doors.find((x) => x.entry)!;
      const mid = (d.g0 + d.g1) / 2;
      const lx = d.axis === 'z' ? d.at + d.into[0] * 1.0 : mid;
      const lz = d.axis === 'z' ? mid : d.at + d.into[1] * 1.0;
      return this.spawn(lx, plan.floor * FLOOR_PITCH, lz, Math.atan2(d.into[0], d.into[1]));
    }
    return null;
  }

  override dispose(): void {
    this.unsub?.();
    for (const f of [...this.colliders.keys()]) this.dropColliders(f);
    for (const p of this.plates) { p.tex.dispose(); (p.sprite.material as THREE.Material).dispose(); }
    this.geos.forEach((g) => g.dispose());
    for (const h of this.hits) {
      const m = (h as THREE.Mesh).material;
      if (m !== matHit) (m as THREE.Material).dispose();
    }
    super.dispose();
  }
}

void BUILDING;
