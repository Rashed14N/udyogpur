/**
 * A rented plot's building in one of the 30 types: 1–15 floors, a facade of glass between floor bands,
 * an enclosed switchback stair, a lift for tall buildings, and (in a Super Mall) an atrium.
 *
 * Local frame as for every shop: x across the frontage, z towards the street (building line z = 0, the
 * facade stands YARD metres behind it), y = 0 at the ground-floor finish. Where things go is decided in
 * typedLayout.ts; this file turns those numbers into meshes and colliders.
 *
 * Draw calls: everything is merged per material, once for the always-visible shell and once per floor,
 * and floors far from the visitor are hidden (setVisitorFloor), so a 15-floor mall draws like a 5-floor one.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BUILDING, STAIR_RISER, STAIR_RUN, STAIR_TREAD_COUNT } from '../config/dimensions';
import type { StoreConfig } from '../config/storesConfig';
import { YARD, type BuildingType } from '../economy/buildingTypes';
import { packFloor } from '../economy/roomPacker';
import type { RoomSpec } from '../economy/rooms';
import type { Physics } from '../core/physics';
import { bladeSign, fasciaSign, windowDecal } from '../textures/brandTextures';
import { type PlaceBuilding } from './building';
import { SlidingDoor } from './doors';
import { FAMILY_DECORATORS } from './families';
import { PANEL, buildRooms } from './rooms3d';
import { Builder, metricBox, subtractRects } from './geometry';
import type { Materials } from './materials';
import type { ProductDisplay } from './products';
import { FLIGHT_W, FLOOR_PITCH, WALL, layoutFor, visibleFloors, type Rect, type TypedLayout } from './typedLayout';

const SLAB = BUILDING.SLAB_THICKNESS;
const CEIL = BUILDING.GROUND_CEILING; // clear height of every floor
const BAND_LO = 0.5; // a floor band reaches this far below the floor finish …
const BAND_HI = 0.25; // … and this far above it
const PARAPET = BUILDING.PARAPET_HEIGHT;
const FACADE_T = BUILDING.FACADE_THICKNESS;

/** What a family decorator gets: the layout and boxes it can place on a floor (or the shell). */
export interface TypedCtx {
  type: BuildingType;
  layout: TypedLayout;
  mats: Materials;
  store: StoreConfig;
  /** A box centred at (x, y, z); `floor` is a floor index or 'shell' (always visible). Solid by default. */
  box(floor: number | 'shell', size: [number, number, number], pos: [number, number, number], m: THREE.Material, solid?: boolean, tex?: number, rot?: [number, number, number]): void;
  /** The group of a floor, for non-merged parts (signs, glass). */
  group(floor: number | 'shell'): THREE.Group;
  /** Remember a texture / geometry so dispose() frees it. */
  own(x: THREE.Texture | THREE.BufferGeometry | THREE.Material): void;
}

export class TypedBuilding implements PlaceBuilding {
  readonly root = new THREE.Group();
  readonly doors: SlidingDoor[] = [];
  readonly displays: ProductDisplay[] = [];
  readonly pickables: THREE.Object3D[] = [];
  readonly layout: TypedLayout;
  private readonly b: Builder;
  private readonly inverse = new THREE.Matrix4();
  private readonly shell = new THREE.Group();
  private readonly floors: THREE.Group[] = [];
  private readonly parts = new Map<THREE.Group, Map<THREE.Material, THREE.BufferGeometry[]>>();
  private readonly owned: (THREE.Texture | THREE.BufferGeometry | THREE.Material | THREE.InstancedMesh)[] = [];
  private physicsParts: ReturnType<Physics['stopRecording']> = [];
  private physics: Physics | null = null;
  private shown = new Set<number>();
  private lastVisitor: number | null | undefined;
  /** The rects of each floor's built rooms, so the open floor's ceiling panels keep out of them. */
  private readonly roomRects = new Map<number, Rect[]>();

  constructor(
    scene: THREE.Scene,
    physics: Physics,
    private readonly mats: Materials,
    readonly store: StoreConfig,
    readonly type: BuildingType,
    origin: THREE.Vector3,
    rotationY: number,
    onInspect: (d: ProductDisplay) => void,
    /** The rooms planned on each floor (floor-indexed); a floor without a plan, or one that no longer packs, stays open. */
    private readonly plans: RoomSpec[][] = [],
  ) {
    void onInspect; // typed buildings have no product pedestals
    this.layout = layoutFor(type);
    this.root.name = `building-${store.id}`;
    this.root.position.copy(origin);
    this.root.rotation.y = rotationY;
    scene.add(this.root);
    this.root.updateMatrixWorld(true);
    this.inverse.copy(this.root.matrixWorld).invert();
    this.b = new Builder(this.root, physics);
    this.shell.name = 'shell';
    this.root.add(this.shell);
    for (let f = 0; f < type.floors; f++) {
      const g = new THREE.Group();
      g.name = `floor-${f}`;
      this.floors.push(g);
      this.root.add(g);
    }
    physics.startRecording();

    this.buildShell();
    this.buildFacade();
    for (let f = 0; f < type.floors; f++) this.buildFloor(f);
    this.buildStair();
    this.buildLift();
    this.buildSigns();
    FAMILY_DECORATORS[type.family]?.(this.ctx());

    this.flush();
    for (const d of this.doors) this.pickables.push(...d.meshes);
    this.physicsParts = physics.stopRecording();
    this.physics = physics;
    this.setVisitorFloor(null);
  }

  // ------------------------------------------------------------- plumbing
  private ctx(): TypedCtx {
    return {
      type: this.type,
      layout: this.layout,
      mats: this.mats,
      store: this.store,
      box: (floor, size, pos, m, solid, tex, rot) => this.box(floor, size, pos, m, solid ?? true, tex ?? 2, rot),
      group: (floor) => this.groupOf(floor),
      own: (x) => void this.owned.push(x),
    };
  }

  private groupOf(floor: number | 'shell'): THREE.Group {
    return floor === 'shell' ? this.shell : this.floors[Math.max(0, Math.min(this.type.floors - 1, floor))];
  }

  /** A merged-per-material box in the shell or a floor, with a matching collider unless `solid` is false. */
  private box(floor: number | 'shell', size: [number, number, number], pos: [number, number, number], m: THREE.Material, solid = true, tex = 2, rot?: [number, number, number]): void {
    const g = metricBox(size[0], size[1], size[2], tex);
    if (rot) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot)));
    g.translate(pos[0], pos[1], pos[2]);
    const group = this.groupOf(floor);
    let byMat = this.parts.get(group);
    if (!byMat) this.parts.set(group, (byMat = new Map()));
    const list = byMat.get(m) ?? [];
    list.push(g);
    byMat.set(m, list);
    if (solid) this.b.collider(size, pos, rot ? new THREE.Euler(...rot) : undefined);
  }

  private flush(): void {
    for (const [group, byMat] of this.parts) {
      for (const [m, list] of byMat) {
        const merged = mergeGeometries(list, false);
        list.forEach((g) => g.dispose());
        if (!merged) continue;
        this.owned.push(merged);
        const mesh = new THREE.Mesh(merged, m);
        mesh.castShadow = !(m as THREE.MeshStandardMaterial).transparent;
        mesh.receiveShadow = true;
        group.add(mesh);
      }
    }
    this.parts.clear();
  }

  private pane(group: THREE.Group, w: number, h: number, x: number, y: number, z: number, m: THREE.Material, solid = true): void {
    const geo = new THREE.BoxGeometry(w, h, 0.012);
    this.owned.push(geo);
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    group.add(mesh);
    if (solid) this.b.collider([w, h, FACADE_T], [x, y, z]);
  }

  // ---------------------------------------------------------------- shell
  private get tex(): number {
    return 2.4;
  }

  private buildShell(): void {
    const { layout: l, mats, type } = this;
    const F = type.floors;
    const w = type.footprint.w;
    const d = type.footprint.d;
    const clad = mats.cladding(this.styleColour('clad'));
    const wallIn = mats.plaster('#eeece8');
    const roofTop = mats.concrete('#8d8b86');
    const topY = F * FLOOR_PITCH + PARAPET;
    const cz = (l.zFront + l.zBack) / 2;

    // Ground slab: its top is the ground-floor finish.
    this.box(0, [w, 0.15, d], [0, -0.075, cz], mats.flooring('concrete'), true, this.tex);
    // Side and back walls, full height (inside face plaster, outside cladding): [+x, −x, +y, −y, +z, −z].
    this.box('shell', [WALL, topY, d], [l.x0 + WALL / 2, topY / 2, cz], clad);
    this.box('shell', [WALL, topY, d], [l.x1 - WALL / 2, topY / 2, cz], clad);
    this.box('shell', [w, topY, WALL], [0, topY / 2, l.zBack + WALL / 2], clad);
    void wallIn;
    // Roof slab and coping.
    const roofY = F * FLOOR_PITCH;
    const roofIn: Rect = { x0: l.x0 + WALL, x1: l.x1 - WALL, z0: l.zBack + WALL, z1: l.zFront - FACADE_T };
    for (const r of subtractRects(roofIn, l.atrium ? [l.atrium] : [])) this.box('shell', [r.x1 - r.x0, SLAB, r.z1 - r.z0], [(r.x0 + r.x1) / 2, roofY - SLAB / 2, (r.z0 + r.z1) / 2], roofTop);
    this.box('shell', [w + 0.1, 0.06, d + 0.1], [0, topY + 0.03, cz], mats.aluminium(), false);
    // Floor plates just behind the glass for floors that are hidden from outside, so the building reads as many floors.
    for (let f = 3; f < F; f++) this.box('shell', [w - 2 * WALL - 0.02, 0.1, 3], [0, f * FLOOR_PITCH - 0.07, l.zFront - FACADE_T - 1.55], mats.concrete('#a9a7a1'), false);
  }

  private styleColour(kind: 'clad' | 'glass'): string {
    const c: Record<string, [string, string]> = {
      glass: ['#6d7782', '#e4f1f0'],
      brick: ['#a4553a', '#dfe8e6'],
      workshop: ['#7b8088', '#e8eceb'],
      bazaar: ['#c28a3b', '#e9efe6'],
      eco: ['#58805b', '#e1f0e6'],
      mall: ['#c9ccd2', '#d8ecf2'],
    };
    return c[this.type.family][kind === 'clad' ? 0 : 1];
  }

  // --------------------------------------------------------------- facade
  private buildFacade(): void {
    const { layout: l, mats, type } = this;
    const F = type.floors;
    const alu = mats.darkMetal();
    const clad = mats.cladding(this.styleColour('clad'));
    const glass = mats.glassPane(this.styleColour('glass'));
    const fz = l.zFront - FACADE_T / 2;
    const w = type.footprint.w;
    const dw = BUILDING.DOOR_WIDTH / 2 + 0.15;
    const dh = BUILDING.DOOR_HEIGHT;
    const bandLo = FLOOR_PITCH - BAND_LO; // 3.4: bottom of the first band
    const sh = this.shell;

    // Ground-floor glazing either side of the entrance, and the transom above it.
    for (const side of [-1, 1]) {
      const x0 = side < 0 ? l.x0 + WALL : dw;
      const x1 = side < 0 ? -dw : l.x1 - WALL;
      this.pane(sh, x1 - x0, bandLo, (x0 + x1) / 2, bandLo / 2, fz, glass);
    }
    const transH = bandLo - (dh + 0.18);
    this.pane(sh, dw * 2, transH, 0, dh + 0.18 + transH / 2, fz, glass);
    for (const side of [-1, 1]) this.box('shell', [0.1, dh + 0.18, FACADE_T], [side * (dw - 0.05), (dh + 0.18) / 2, fz], alu);

    // A band at every floor line (sign zone on the first) and glass between the bands.
    for (let f = 1; f <= F; f++) {
      const y0 = f * FLOOR_PITCH - BAND_LO;
      const top = f === F ? F * FLOOR_PITCH + PARAPET : f * FLOOR_PITCH + BAND_HI;
      this.box('shell', [w, top - y0, 0.3], [0, (y0 + top) / 2, fz], clad);
      if (f < F) {
        const g0 = f * FLOOR_PITCH + BAND_HI;
        const g1 = (f + 1) * FLOOR_PITCH - BAND_LO;
        this.pane(sh, w - 2 * WALL, g1 - g0, 0, (g0 + g1) / 2, fz, glass);
        // Mullions on the 2.5 m module.
        for (let x = l.x0 + 2.5; x < l.x1 - 0.5; x += 2.5) this.box('shell', [0.06, g1 - g0, 0.16], [x, (g0 + g1) / 2, fz], alu, false);
      }
    }
    // Ground-floor mullions.
    for (let x = l.x0 + 2.5; x < l.x1 - 0.5; x += 2.5) if (Math.abs(x) > dw + 0.2) this.box('shell', [0.06, bandLo, 0.16], [x, bandLo / 2, fz], alu, false);

    // The way in from the building line, 4 m of paving (visual only; the plot ground carries the visitor).
    const path = new THREE.Mesh(this.own(metricBox(5.2, 0.02, YARD, 2)), mats.concrete('#b8b5ae'));
    path.position.set(0, 0.011, l.zFront / 2);
    path.receiveShadow = true;
    sh.add(path);

    this.doors.push(new SlidingDoor(this.b, mats, 0, l.zFront, this.store.brandName));
    const mat = new THREE.Mesh(this.own(new THREE.BoxGeometry(2.4, 0.012, 1.6)), mats.matte('#2b2b2b', 0.98));
    mat.position.set(0, 0.006, l.zFront - 1.0);
    mat.receiveShadow = true;
    sh.add(mat);
  }

  private own<T extends THREE.BufferGeometry>(g: T): T {
    this.owned.push(g);
    return g;
  }

  // ---------------------------------------------------------------- floors
  private buildFloor(f: number): void {
    const { layout: l, mats, type } = this;
    const y = f * FLOOR_PITCH;
    const floorMat = mats.flooring('oak');
    const ceiling = mats.plaster('#f6f5f2');
    const wallIn = mats.plaster('#eeece8');
    const w = type.footprint.w;

    // The slab under this floor (the ground slab was made in buildShell), with the stair, lift and atrium cut out.
    if (f >= 1) {
      const inner: Rect = { x0: l.x0 + WALL, x1: l.x1 - WALL, z0: l.zBack + WALL, z1: l.zFront - FACADE_T };
      for (const r of subtractRects(inner, l.holesAt(f))) {
        this.box(f, [r.x1 - r.x0, SLAB, r.z1 - r.z0], [(r.x0 + r.x1) / 2, y - SLAB / 2, (r.z0 + r.z1) / 2], [ceiling, ceiling, floorMat, ceiling, ceiling, ceiling] as never, true, this.tex);
      }
      // Guard rails round every opening, on this floor.
      for (const h of l.holesAt(f)) this.rails(f, h, l.tower && h === l.tower.flights[f - 1].hole ? 'stair' : 'open');
    }

    // The rooms planned on this floor (walls, doors, signs and their own lights), when the plan still packs.
    const plan = this.plans[f];
    if (plan?.length) {
      const packed = packFloor(type, f, plan);
      if (packed.ok) {
        this.roomRects.set(f, packed.packing.rooms.map((r) => r.rect));
        buildRooms(this.floors[f], packed.packing, mats, {
          y,
          box: (size, pos, m, solid) => this.box(f, size, pos, m, solid, this.tex),
          collider: (size, pos) => this.b.collider(size, pos),
          own: (x) => void this.owned.push(x),
        }, { seed: `${this.store.plot ?? this.store.id}:${f}`, accent: this.store.accentColor });
      }
    }

    // Light panels on the ceiling, so the floor is lit without a single real light.
    const panel = mats.emissive('#fff4dd', 2.2);
    for (let z = l.zFront - 4; z > l.zBack + 3; z -= 7) for (let x = Math.ceil((l.x0 + 4) / 7) * 7; x < l.x1 - 3; x += 7) {
      if (this.blocked(f, x, z)) continue;
      this.box(f, PANEL, [x, y + CEIL - 0.012, z], panel, false);
    }

    // The tower's walls on this floor: left side, partition, and the front wall with its doorway.
    if (l.tower) {
      const T = l.tower;
      const wallH = FLOOR_PITCH;
      const wy = y + (wallH - SLAB) / 2 + (f === 0 ? 0 : 0);
      const wh = f === 0 ? CEIL : wallH;
      void wy;
      const cy = y + wh / 2;
      if (T.sideDoorAt(f)) {
        // The back landing opens into the floor, or flight f would be the only way on.
        const D = T.sideDoor;
        const dh0 = 2.4;
        const seg = (za: number, zb2: number) => this.box(f, [WALL, wh, zb2 - za], [T.rect.x0 + WALL / 2, cy, (za + zb2) / 2], wallIn);
        seg(T.rect.z0, D.z0);
        seg(D.z1, T.rect.z1);
        this.box(f, [WALL, wh - dh0, D.z1 - D.z0], [T.rect.x0 + WALL / 2, y + dh0 + (wh - dh0) / 2, (D.z0 + D.z1) / 2], wallIn);
      } else {
        this.box(f, [WALL, wh, T.rect.z1 - T.rect.z0], [T.rect.x0 + WALL / 2, cy, (T.rect.z0 + T.rect.z1) / 2], wallIn);
      }
      const pz0 = T.colA.z0;
      const pz1 = T.colA.z1;
      this.box(f, [T.colB.x0 - T.colA.x1, wh, pz1 - pz0], [(T.colA.x1 + T.colB.x0) / 2, cy, (pz0 + pz1) / 2], wallIn);
      const fz = T.doorway.z;
      const dh = 2.4;
      this.box(f, [T.doorway.x0 - T.rect.x0, wh, WALL], [(T.rect.x0 + T.doorway.x0) / 2, cy, fz], wallIn);
      this.box(f, [T.rect.x1 - T.doorway.x1, wh, WALL], [(T.doorway.x1 + T.rect.x1) / 2, cy, fz], wallIn);
      this.box(f, [T.doorway.x1 - T.doorway.x0, wh - dh, WALL], [(T.doorway.x0 + T.doorway.x1) / 2, y + dh + (wh - dh) / 2, fz], wallIn);
    }
    void w;
  }

  /** True where a ceiling panel would hang over the stair, lift or atrium, or touch a room on floor f (rooms carry their own). */
  private blocked(f: number, x: number, z: number): boolean {
    const l = this.layout;
    const rs: Rect[] = [];
    if (l.tower) rs.push(l.tower.rect);
    if (l.lift) rs.push(l.lift.rect);
    if (l.atrium) rs.push(l.atrium);
    if (rs.some((r) => x > r.x0 - 1 && x < r.x1 + 1 && z > r.z0 - 0.6 && z < r.z1 + 0.6)) return true;
    const hx = PANEL[0] / 2 + 0.1;
    const hz = PANEL[2] / 2 + 0.1;
    return (this.roomRects.get(f) ?? []).some((r) => x > r.x0 - hx && x < r.x1 + hx && z > r.z0 - hz && z < r.z1 + hz);
  }

  /** A guard (glass over a handrail) round an opening, standing on the floor finish. */
  private rails(f: number, r: Rect, kind: 'stair' | 'open'): void {
    const { mats } = this;
    const y = f * FLOOR_PITCH;
    const h = BUILDING.RAILING_HEIGHT;
    const glass = mats.railingGlass();
    const steel = mats.stainless();
    const l = this.layout;
    const edges: [number, number, number, number][] = [];
    if (kind === 'stair') {
      // Only the end where the flight starts is open to the drop; the long sides are walls.
      const fl = l.tower!.flights[f - 1];
      const z = fl.startZ === fl.rect.z1 ? r.z1 : r.z0;
      edges.push([r.x0, z, r.x1, z]);
    } else if (l.lift && r === l.lift.rect) return;
    else edges.push([r.x0, r.z0, r.x1, r.z0], [r.x0, r.z1, r.x1, r.z1], [r.x0, r.z0, r.x0, r.z1], [r.x1, r.z0, r.x1, r.z1]);
    for (const [x0, z0, x1, z1] of edges) {
      const len = Math.hypot(x1 - x0, z1 - z0);
      const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
      const cx = (x0 + x1) / 2;
      const cz = (z0 + z1) / 2;
      const g = this.own(new THREE.BoxGeometry(alongX ? len : 0.012, h - 0.1, alongX ? 0.012 : len));
      const glassMesh = new THREE.Mesh(g, glass);
      glassMesh.position.set(cx, y + (h - 0.1) / 2 + 0.05, cz);
      glassMesh.renderOrder = 2;
      this.floors[f].add(glassMesh);
      const rg = this.own(new THREE.CylinderGeometry(0.022, 0.022, len, 12));
      const rail = new THREE.Mesh(rg, steel);
      rail.rotation.set(alongX ? 0 : Math.PI / 2, 0, alongX ? Math.PI / 2 : 0);
      rail.position.set(cx, y + h, cz);
      this.floors[f].add(rail);
      this.b.collider([alongX ? len : 0.1, h, alongX ? 0.1 : len], [cx, y + h / 2, cz]);
    }
  }

  // ----------------------------------------------------------------- stair
  private buildStair(): void {
    const T = this.layout.tower;
    if (!T) return;
    const r = STAIR_RISER;
    const tr = BUILDING.STAIR.TREAD;
    const n = STAIR_TREAD_COUNT;
    const stone = this.mats.plaster('#d9d6cf');
    T.flights.forEach((fl, k) => {
      const up = fl.col === 'A'; // A climbs towards −z
      const shape = new THREE.Shape();
      shape.moveTo(0, 0);
      for (let i = 1; i <= n + 1; i++) {
        const u = (i - 1) * tr;
        shape.lineTo(u, i * r);
        if (i <= n) shape.lineTo(u + tr, i * r);
      }
      shape.lineTo(STAIR_RUN, 0);
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, { depth: FLIGHT_W, bevelEnabled: false });
      if (up) {
        geo.rotateY(Math.PI / 2); // shape-x → −z, extrusion → +x
        geo.translate(fl.rect.x0, k * FLOOR_PITCH, fl.startZ);
      } else {
        geo.rotateY(-Math.PI / 2); // shape-x → +z, extrusion → −x
        geo.translate(fl.rect.x1, k * FLOOR_PITCH, fl.startZ);
      }
      this.owned.push(geo);
      const mass = new THREE.Mesh(geo, stone);
      mass.castShadow = mass.receiveShadow = true;
      // The flight is seen from its own floor and the one above it.
      this.floors[k].add(mass);

      // Physics: one smooth ramp through the nosings.
      const s = up ? 1 : -1;
      const z0 = fl.startZ + s * tr;
      const z1 = fl.endZ;
      const run = Math.abs(z0 - z1);
      const rise = FLOOR_PITCH;
      const L = Math.hypot(run, rise);
      const theta = Math.atan2(rise, run);
      const dz = Math.sign(z1 - z0); // −1 for A, +1 for B
      const dir = new THREE.Vector3(0, rise, dz * run).normalize();
      const normal = new THREE.Vector3(0, run, -dz * rise).normalize();
      const ext = 0.35;
      const mid = new THREE.Vector3((fl.rect.x0 + fl.rect.x1) / 2, k * FLOOR_PITCH, z0).addScaledVector(dir, (L - ext) / 2).addScaledVector(normal, -0.1);
      this.b.collider([FLIGHT_W, 0.2, L + ext], [mid.x, mid.y, mid.z], new THREE.Euler(-dz * theta, 0, 0));
    });
  }

  // ------------------------------------------------------------------ lift
  private buildLift(): void {
    const { layout: l, mats, type } = this;
    if (!l.lift) return;
    const R = l.lift.rect;
    const F = type.floors;
    const topY = F * FLOOR_PITCH + PARAPET * 0.5;
    this.box('shell', [R.x1 - R.x0, topY, R.z1 - R.z0], [(R.x0 + R.x1) / 2, topY / 2, (R.z0 + R.z1) / 2], mats.matte('#cfd3d6', 0.5, 0.3));
    // A door and a call button on every floor.
    const door = mats.matte('#8a9097', 0.35, 0.8);
    const lamp = mats.emissive('#59d3ff', 2.4);
    for (let f = 0; f < F; f++) {
      const y = f * FLOOR_PITCH;
      this.box(f, [1.2, 2.2, 0.04], [l.lift.doorX, y + 1.1, R.z1 + 0.02], door, false);
      this.box(f, [0.1, 0.14, 0.03], [l.lift.doorX + 0.85, y + 1.2, R.z1 + 0.03], lamp, false);
    }
  }

  /** Where a visitor stands to use the lift on a floor: in front of its door (local frame). */
  liftDoor(floor: number): { x: number; y: number; z: number } | null {
    const p = this.layout.liftLobby(floor);
    return p ? { x: p.x, y: p.y, z: p.z } : null;
  }

  liftLobby(floor: number): { x: number; y: number; z: number; yaw: number } | null {
    return this.layout.liftLobby(floor);
  }

  stairFoot(floor: number): { x: number; y: number; z: number; yaw: number } {
    return this.layout.stairFoot(floor);
  }

  // ----------------------------------------------------------------- signs
  private buildSigns(): void {
    const { layout: l, store, mats } = this;
    const sh = this.shell;
    const fz = l.zFront - FACADE_T / 2;
    const bandMid = FLOOR_PITCH - BAND_LO + (BAND_LO + BAND_HI) / 2;
    const f = fasciaSign(store);
    mats.textures.add(f.map).add(f.emissiveMap);
    const h = 0.62;
    const sign = new THREE.Mesh(
      this.own(new THREE.BoxGeometry(h * f.aspect, h, 0.08)),
      [
        mats.darkMetal(), mats.darkMetal(), mats.darkMetal(), mats.darkMetal(),
        new THREE.MeshStandardMaterial({ map: f.map, emissive: '#ffffff', emissiveMap: f.emissiveMap, emissiveIntensity: store.exteriorSignage.signGlow, roughness: 0.4 }),
        mats.darkMetal(),
      ],
    );
    sign.position.set(0, bandMid, l.zFront + 0.04);
    sh.add(sign);

    const bl = bladeSign(store);
    mats.textures.add(bl.map).add(bl.emissiveMap);
    const bladeMat = new THREE.MeshStandardMaterial({ map: bl.map, emissive: '#ffffff', emissiveMap: bl.emissiveMap, emissiveIntensity: store.exteriorSignage.signGlow * 0.8, roughness: 0.45 });
    const blade = new THREE.Group();
    blade.position.set(l.x0 + 0.6, 5.2, l.zFront + 0.75);
    for (const s of [-1, 1]) {
      const face = new THREE.Mesh(this.own(new THREE.PlaneGeometry(0.85, 0.85)), bladeMat);
      face.rotation.y = (s * Math.PI) / 2;
      face.position.x = s * 0.026;
      blade.add(face);
    }
    blade.add(new THREE.Mesh(this.own(new THREE.BoxGeometry(0.05, 0.86, 0.86)), mats.darkMetal()));
    sh.add(blade);

    const decal = windowDecal(store);
    mats.textures.add(decal);
    const decalMat = new THREE.MeshBasicMaterial({ map: decal, transparent: true, depthWrite: false, toneMapped: false, opacity: 0.85 });
    for (const x of [-5.6, 5.6]) {
      const dm = new THREE.Mesh(this.own(new THREE.PlaneGeometry(6.4, 0.8)), decalMat);
      dm.position.set(x, 1.55, fz + 0.008);
      dm.renderOrder = 3;
      sh.add(dm);
    }

    // The directory by the door: which startup is on which floor.
    const names = store.floorNames;
    if (names.length > 1) {
      const rows = Math.min(names.length, 16);
      const cv = document.createElement('canvas');
      cv.width = 512;
      cv.height = 48 + rows * 38;
      const g = cv.getContext('2d')!;
      g.fillStyle = 'rgba(14,20,28,0.88)';
      g.fillRect(0, 0, cv.width, cv.height);
      g.fillStyle = '#ffffff';
      g.font = '600 28px "Segoe UI", Arial, sans-serif';
      g.fillText(store.brandName, 16, 34);
      g.font = '400 24px "Segoe UI", Arial, sans-serif';
      for (let i = 0; i < rows; i++) g.fillText(`${names.length - 1 - i}  ·  ${names[names.length - 1 - i]}`.slice(0, 34), 16, 70 + i * 38);
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace;
      mats.textures.add(tex);
      const hh = 0.5 + rows * 0.09;
      const board = new THREE.Mesh(this.own(new THREE.PlaneGeometry(1.2, hh)), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false }));
      board.position.set(2.4, 0.3 + hh / 2 + 0.7, fz + 0.01);
      sh.add(board);
    }
  }

  // ----------------------------------------------------------------- query
  toLocal(world: THREE.Vector3, out = new THREE.Vector3()): THREE.Vector3 {
    return out.copy(world).applyMatrix4(this.inverse);
  }

  /** The floor index if the point (feet) is inside the building, else null. */
  floorAt(world: THREE.Vector3): number | null {
    const l = this.toLocal(world);
    const p = this.layout;
    if (l.x < p.x0 || l.x > p.x1 || l.z < p.zBack || l.z > p.zFront) return null;
    return Math.max(0, Math.min(this.type.floors - 1, Math.floor((l.y + 0.6) / FLOOR_PITCH)));
  }

  spawn(localX: number, localY: number, localZ: number, faceLocalYaw: number): { pos: THREE.Vector3; yaw: number } {
    return { pos: this.b.toWorld(localX, localY, localZ), yaw: faceLocalYaw + this.root.rotation.y };
  }

  floorGroup(f: number): THREE.Object3D {
    return this.floors[Math.max(0, Math.min(this.type.floors - 1, f))];
  }

  /** Draws only the floors near the visitor (null = outside). */
  setVisitorFloor(floor: number | null): void {
    if (floor === this.lastVisitor) return;
    this.lastVisitor = floor;
    const want = visibleFloors(this.type.floors, floor);
    this.floors.forEach((g, f) => {
      const on = want.has(f);
      if (on !== this.shown.has(f) || g.visible !== on) g.visible = on;
    });
    this.shown = want;
  }

  dispose(): void {
    this.root.removeFromParent();
    this.physics?.remove(this.physicsParts);
    this.physicsParts = [];
    for (const o of this.owned) o.dispose();
    this.owned.length = 0;
  }

  applyQuality(): void {}
}
