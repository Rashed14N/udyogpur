import * as THREE from 'three';
import {
  BUILDING,
  ROOF_Y,
  STAIR_END_Z,
  STAIR_RISER,
  STAIR_TREAD_COUNT,
  UPPER_FLOOR_Y,
} from '../config/dimensions';
import { DISPLAY_SLOTS, type StoreConfig } from '../config/storesConfig';
import { kelvinToColor } from '../core/color';
import type { Physics } from '../core/physics';
import { bladeSign, fasciaSign, wallGraphic, windowDecal } from '../textures/brandTextures';
import { mulberry32 } from '../textures/procedural';
import type { BuildingType } from '../economy/buildingTypes';
import { SlidingDoor } from './doors';
import { Builder, subtractRects, type Rect } from './geometry';
import type { Materials, Quality } from './materials';
import { ProductDisplay } from './products';

const HW = BUILDING.WIDTH / 2; // 10
const D = BUILDING.DEPTH; // 16
const T = BUILDING.WALL_THICKNESS;
const SLAB = BUILDING.SLAB_THICKNESS;
const GC = BUILDING.GROUND_CEILING; // 3.6
const UF = UPPER_FLOOR_Y; // 3.9
const SPANDREL_BOTTOM = GC - 0.2; // 3.4
const SPANDREL_TOP = UF + 0.25; // 4.15
const PARAPET_TOP = ROOF_Y + SLAB + BUILDING.PARAPET_HEIGHT; // 8.4
const ST = BUILDING.STAIR;

/**
 * One two-story commercial building. Shell geometry is shared by every brand;
 * colours, flooring, fixtures, lighting temperature, signage and products come
 * from the StoreConfig.
 *
 * Local frame: x across the frontage (−10…10), z from the facade (0) back into
 * the block (−16), y = 0 at the ground-floor finish.
 */
/** What the streamer, the sound and the HUD need from any place a visitor can walk into. */
export interface PlaceBuilding {
  readonly root: THREE.Group;
  readonly doors: SlidingDoor[];
  readonly displays: ProductDisplay[];
  readonly pickables: THREE.Object3D[];
  readonly store: StoreConfig;
  /** Present on typed buildings: their type, and the group of each floor (furniture goes in it so far floors can be hidden). */
  readonly type?: BuildingType;
  floorGroup?(f: number): THREE.Object3D;
  setVisitorFloor?(floor: number | null): void;
  /** Typed buildings: where to stand to use the lift / stair on a floor (local frame; null without a lift). */
  liftLobby?(floor: number): { x: number; y: number; z: number; yaw: number } | null;
  stairFoot?(floor: number): { x: number; y: number; z: number; yaw: number };
  floorAt(world: THREE.Vector3): number | null;
  toLocal(world: THREE.Vector3, out?: THREE.Vector3): THREE.Vector3;
  spawn(localX: number, localY: number, localZ: number, faceLocalYaw: number): { pos: THREE.Vector3; yaw: number };
  dispose(): void;
  applyQuality(q: Quality): void;
}

export class Building implements PlaceBuilding {
  readonly root = new THREE.Group();
  readonly doors: SlidingDoor[] = [];
  readonly displays: ProductDisplay[] = [];
  readonly pickables: THREE.Object3D[] = [];
  private readonly spotLights: THREE.SpotLight[] = [];
  private readonly areaLights: THREE.RectAreaLight[] = [];
  private readonly b: Builder;
  private readonly inverse = new THREE.Matrix4();
  private physicsParts: ReturnType<Physics['stopRecording']> = [];
  private physics: Physics | null = null;

  constructor(
    scene: THREE.Scene,
    physics: Physics,
    private readonly mats: Materials,
    readonly store: StoreConfig,
    origin: THREE.Vector3,
    rotationY: number,
    onInspect: (d: ProductDisplay) => void,
  ) {
    this.root.name = `building-${store.id}`;
    this.root.position.copy(origin);
    this.root.rotation.y = rotationY;
    scene.add(this.root);
    this.root.updateMatrixWorld(true);
    this.inverse.copy(this.root.matrixWorld).invert();
    this.b = new Builder(this.root, physics);
    physics.startRecording();

    this.buildShell();
    this.buildFacade();
    this.buildStair();
    this.buildRailings();
    this.buildFixtures();
    this.buildLighting();
    this.buildSignage();

    for (const p of store.products) {
      const slot = DISPLAY_SLOTS[p.slot];
      const floorY = slot.floor === 0 ? 0 : UF;
      const d = new ProductDisplay(this.b, mats, store, p, slot.x, floorY, slot.z, onInspect);
      this.displays.push(d);
      this.pickables.push(...d.pickables);
    }
    for (const door of this.doors) this.pickables.push(...door.meshes);
    this.physicsParts = physics.stopRecording();
    this.physics = physics;

    // Small interior parts never meaningfully shadow the sun-lit street:
    // dropping them from the shadow pass roughly halves shadow draw calls.
    const sphere = new THREE.Sphere();
    this.root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || (mesh as unknown as THREE.InstancedMesh).isInstancedMesh) return;
      if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
      sphere.copy(mesh.geometry.boundingSphere!);
      if (sphere.radius * Math.max(mesh.scale.x, mesh.scale.y, mesh.scale.z) < 0.6) mesh.castShadow = false;
    });
  }

  // ------------------------------------------------------------------ shell
  private buildShell(): void {
    const { b, mats, store } = this;
    const theme = store.interiorTheme;
    const floorMat = mats.flooring(theme.flooring);
    const wallIn = mats.plaster(theme.wallColor);
    const ceiling = mats.plaster(theme.ceilingColor);
    const clad = mats.cladding(store.facadeColor);
    const roofTop = mats.concrete('#8d8b86');

    // Ground-floor slab (top at local y=0 = sidewalk level).
    b.box({ size: [BUILDING.WIDTH, 0.15, D], pos: [0, -0.075, -D / 2], material: floorMat, texMeters: theme.flooring === 'oak' ? 2.4 : 2, castShadow: false });

    // Exterior walls: [+x, −x, +y, −y, +z, −z] face materials.
    const wallH = PARAPET_TOP;
    b.box({ size: [T, wallH, D], pos: [-HW + T / 2, wallH / 2, -D / 2], material: [wallIn, clad, clad, clad, clad, clad] });
    b.box({ size: [T, wallH, D], pos: [HW - T / 2, wallH / 2, -D / 2], material: [clad, wallIn, clad, clad, clad, clad] });
    b.box({ size: [BUILDING.WIDTH, wallH, T], pos: [0, wallH / 2, -D + T / 2], material: [clad, clad, clad, clad, wallIn, clad] });

    // Upper slab with atrium + stair voids.
    const inner: Rect = { x0: -HW + T, x1: HW - T, z0: -D + T, z1: -BUILDING.FACADE_THICKNESS };
    const holes: Rect[] = [
      BUILDING.ATRIUM,
      { x0: ST.X0, x1: ST.X1, z0: STAIR_END_Z, z1: ST.START_Z },
    ];
    const slabMats = [ceiling, ceiling, floorMat, ceiling, ceiling, ceiling];
    for (const r of subtractRects(inner, holes)) {
      const w = r.x1 - r.x0;
      const d = r.z1 - r.z0;
      b.box({ size: [w, SLAB, d], pos: [(r.x0 + r.x1) / 2, GC + SLAB / 2, (r.z0 + r.z1) / 2], material: slabMats, texMeters: theme.flooring === 'oak' ? 2.4 : 2 });
    }
    // Roof slab.
    b.box({ size: [BUILDING.WIDTH - 2 * T, SLAB, D - T], pos: [0, ROOF_Y + SLAB / 2, -(D - T) / 2], material: [clad, clad, roofTop, ceiling, clad, clad] });
    // Roof plant: HVAC units (visible from the street, gives scale).
    const hvac = mats.matte('#a9adb1', 0.55, 0.6);
    b.box({ size: [2.4, 1.2, 1.6], pos: [-5, ROOF_Y + SLAB + 0.6, -11], material: hvac });
    b.box({ size: [1.6, 1.0, 1.2], pos: [4.5, ROOF_Y + SLAB + 0.5, -12.5], material: hvac });
  }

  // ----------------------------------------------------------------- facade
  private buildFacade(): void {
    const { b, mats, store } = this;
    const clad = mats.cladding(store.facadeColor);
    const glass = mats.glassPane();
    const alu = mats.darkMetal();
    const ft = BUILDING.FACADE_THICKNESS;
    const fz = -ft / 2;
    const dw = BUILDING.DOOR_WIDTH / 2 + 0.15; // half opening incl. jambs
    const dh = BUILDING.DOOR_HEIGHT;

    // Ground-floor glazing (fixed panes either side of the entrance).
    for (const side of [-1, 1]) {
      const x0 = side < 0 ? -HW + T : dw;
      const x1 = side < 0 ? -dw : HW - T;
      const pane = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, SPANDREL_BOTTOM, 0.012), glass);
      pane.position.set((x0 + x1) / 2, SPANDREL_BOTTOM / 2, fz);
      b.root.add(pane);
      b.collider([x1 - x0, SPANDREL_BOTTOM, ft], [(x0 + x1) / 2, SPANDREL_BOTTOM / 2, fz]);
    }
    // Transom above the door.
    const transH = SPANDREL_BOTTOM - (dh + 0.18);
    const trans = new THREE.Mesh(new THREE.BoxGeometry(dw * 2, transH, 0.012), glass);
    trans.position.set(0, dh + 0.18 + transH / 2, fz);
    b.root.add(trans);
    b.collider([dw * 2, transH, ft], [0, dh + 0.18 + transH / 2, fz]);
    // Door jambs.
    for (const side of [-1, 1]) b.box({ size: [0.1, dh + 0.18, ft], pos: [side * (dw - 0.05), (dh + 0.18) / 2, fz], material: alu });

    // Spandrel band (sign zone) and upper glazing.
    b.box({ size: [BUILDING.WIDTH, SPANDREL_TOP - SPANDREL_BOTTOM, 0.3], pos: [0, (SPANDREL_BOTTOM + SPANDREL_TOP) / 2, -0.15], material: clad });
    const upH = ROOF_Y - 0.1 - SPANDREL_TOP;
    const up = new THREE.Mesh(new THREE.BoxGeometry(BUILDING.WIDTH - 2 * T, upH, 0.012), glass);
    up.position.set(0, SPANDREL_TOP + upH / 2, fz);
    b.root.add(up);
    b.collider([BUILDING.WIDTH - 2 * T, upH, ft], [0, SPANDREL_TOP + upH / 2, fz]);
    // Parapet / roof band.
    b.box({ size: [BUILDING.WIDTH, PARAPET_TOP - (ROOF_Y - 0.1), 0.3], pos: [0, (ROOF_Y - 0.1 + PARAPET_TOP) / 2, -0.15], material: clad });
    // Coping.
    b.box({ size: [BUILDING.WIDTH + 0.1, 0.06, D + 0.1], pos: [0, PARAPET_TOP + 0.03, -D / 2], material: mats.aluminium(), collide: false });

    // Mullions (instanced): 2.5 m module, both levels.
    const mullX: number[] = [];
    for (let x = -HW + 2.5; x < HW - 0.5; x += 2.5) if (Math.abs(x) > dw + 0.2) mullX.push(x);
    b.instancedBoxes([0.06, SPANDREL_BOTTOM, 0.16], mullX.map((x) => [x, SPANDREL_BOTTOM / 2, fz] as [number, number, number]), alu);
    const upMull: Array<[number, number, number]> = [];
    for (let x = -HW + 2.5; x < HW - 0.5; x += 2.5) upMull.push([x, SPANDREL_TOP + upH / 2, fz]);
    b.instancedBoxes([0.06, upH, 0.16], upMull, alu);
    // Transoms at 2.7 m on the upper level.
    b.box({ size: [BUILDING.WIDTH - 2 * T, 0.06, 0.16], pos: [0, SPANDREL_TOP + 2.0, fz], material: alu, collide: false });

    // Entrance canopy: steel blade 1.6 m deep at 2.9 m.
    b.box({ size: [4.4, 0.12, 1.6], pos: [0, 2.95, 0.8], material: alu });
    for (const side of [-1, 1]) {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.0, 8), mats.stainless());
      rod.position.set(side * 2.0, 3.4, 0.8);
      rod.rotation.x = 0.98;
      b.root.add(rod);
    }

    // Automatic doors.
    this.doors.push(new SlidingDoor(b, mats, 0, 0, store.brandName));

    // Door mat.
    const mat = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.012, 1.6), mats.matte('#2b2b2b', 0.98));
    mat.position.set(0, 0.006, -1.0);
    mat.receiveShadow = true;
    b.root.add(mat);
  }

  // ------------------------------------------------------------------ stair
  private buildStair(): void {
    const { b, mats, store } = this;
    const width = ST.X1 - ST.X0;
    const r = STAIR_RISER;
    const tr = ST.TREAD;
    const n = STAIR_TREAD_COUNT;

    // Solid stair mass: sawtooth profile extruded across the stair width.
    const shape = new THREE.Shape();
    shape.moveTo(-ST.START_Z, 0);
    for (let i = 1; i <= n + 1; i++) {
      const u = -ST.START_Z + (i - 1) * tr;
      shape.lineTo(u, i * r);
      if (i <= n) shape.lineTo(u + tr, i * r);
    }
    shape.lineTo(-STAIR_END_Z, 0);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
    geo.rotateY(Math.PI / 2); // shape-x → −z, extrusion → +x
    geo.translate(ST.X0, 0, 0);
    const mass = new THREE.Mesh(geo, mats.plaster(store.interiorTheme.wallColor));
    mass.castShadow = mass.receiveShadow = true;
    b.root.add(mass);
    b.geometries.add(geo);

    // Oak / concrete treads with 20 mm nosing, instanced.
    const treadMat = store.interiorTheme.fixtureStyle === 'boutique' ? mats.flooring('oak') : mats.matte('#2a2d31', 0.45, 0.2);
    const treads: Array<[number, number, number]> = [];
    for (let i = 1; i <= n; i++) treads.push([(ST.X0 + ST.X1) / 2, i * r + 0.015, ST.START_Z - (i - 1) * tr - tr / 2 + 0.02]);
    b.instancedBoxes([width - 0.02, 0.03, tr + 0.02], treads, treadMat, { texMeters: 1.2 });

    // Physics: one smooth ramp through the nosings (no step snagging).
    const z0 = ST.START_Z + tr; // nosing line meets y = 0
    const z1 = STAIR_END_Z; // meets the upper slab
    const rise = UF;
    const run = z0 - z1;
    const L = Math.hypot(run, rise);
    const theta = Math.atan2(rise, run);
    const dir = new THREE.Vector3(0, rise, -run).normalize();
    const normal = new THREE.Vector3(0, run, rise).normalize();
    const thick = 0.2;
    const ext = 0.35; // extend below the ground floor at the bottom only
    const mid = new THREE.Vector3((ST.X0 + ST.X1) / 2, 0, z0).addScaledVector(dir, (L - ext) / 2).addScaledVector(normal, -thick / 2);
    b.collider([width, thick, L + ext], [mid.x, mid.y, mid.z], new THREE.Euler(theta, 0, 0));

    // Side guard collider (open side, x = X0): from the floor to 1.0 m above the nosings.
    const cos = Math.cos(theta);
    const top = 1.0 * cos;
    const bottom = -(rise + 0.2) * cos;
    const guardCenter = new THREE.Vector3(ST.X0 - 0.03, 0, z0).addScaledVector(dir, L / 2).addScaledVector(normal, (top + bottom) / 2);
    b.collider([0.06, top - bottom, L], [guardCenter.x, guardCenter.y, guardCenter.z], new THREE.Euler(theta, 0, 0));
    // Closure wall behind the stair on the ground floor.
    b.box({ size: [width, GC, 0.12], pos: [(ST.X0 + ST.X1) / 2, GC / 2, STAIR_END_Z - 0.06], material: mats.plaster(store.interiorTheme.wallColor) });

    // Glass balustrade (parallelogram, vertical edges) + handrails.
    const gz0 = ST.START_Z;
    const gy0 = r;
    const gz1 = STAIR_END_Z;
    const gy1 = UF;
    const pg = new THREE.BufferGeometry();
    const x = ST.X0 + 0.02;
    const verts = new Float32Array([
      x, gy0 - 0.12, gz0, x, gy1 - 0.12, gz1, x, gy1 + 0.92, gz1,
      x, gy0 - 0.12, gz0, x, gy1 + 0.92, gz1, x, gy0 + 0.92, gz0,
    ]);
    pg.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    pg.computeVertexNormals();
    const panel = new THREE.Mesh(pg, mats.railingGlass());
    panel.renderOrder = 2;
    b.root.add(panel);
    b.geometries.add(pg);
    const railDir = new THREE.Vector3(0, gy1 - gy0, gz1 - gz0);
    const railLen = railDir.length();
    railDir.normalize();
    const railQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), railDir);
    for (const [rx, h] of [[ST.X0 + 0.02, 0.95], [ST.X1 - 0.07, 0.9]] as const) {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, railLen, 16), mats.stainless());
      rail.quaternion.copy(railQuat);
      rail.position.set(rx, (gy0 + gy1) / 2 + h, (gz0 + gz1) / 2);
      rail.castShadow = true;
      b.root.add(rail);
    }
    // Shoe channel under the glass.
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, railLen), mats.aluminium());
    shoe.quaternion.setFromEuler(new THREE.Euler(theta, 0, 0));
    shoe.position.set(ST.X0 + 0.02, (gy0 + gy1) / 2 - 0.1, (gz0 + gz1) / 2);
    b.root.add(shoe);
  }

  // --------------------------------------------------------------- railings
  /** Straight glass guard on the upper floor between two points (axis-aligned). */
  private railing(x0: number, z0: number, x1: number, z1: number): void {
    const { b, mats } = this;
    const h = BUILDING.RAILING_HEIGHT;
    const len = Math.hypot(x1 - x0, z1 - z0);
    const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    const glass = new THREE.Mesh(new THREE.BoxGeometry(alongX ? len : 0.012, h - 0.1, alongX ? 0.012 : len), mats.railingGlass());
    glass.position.set(cx, UF + (h - 0.1) / 2 + 0.05, cz);
    glass.renderOrder = 2;
    b.root.add(glass);
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, len, 12), mats.stainless());
    rail.rotation.set(alongX ? 0 : Math.PI / 2, 0, alongX ? Math.PI / 2 : 0);
    rail.position.set(cx, UF + h, cz);
    rail.castShadow = true;
    b.root.add(rail);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(alongX ? len : 0.06, 0.1, alongX ? 0.06 : len), mats.aluminium());
    shoe.position.set(cx, UF + 0.05, cz);
    b.root.add(shoe);
    b.collider([alongX ? len : 0.1, h, alongX ? 0.1 : len], [cx, UF + h / 2, cz]);
  }

  private buildRailings(): void {
    const a = BUILDING.ATRIUM;
    this.railing(a.x0, a.z0, a.x1, a.z0);
    this.railing(a.x0, a.z1, a.x1, a.z1);
    this.railing(a.x0, a.z0, a.x0, a.z1);
    this.railing(a.x1, a.z0, a.x1, a.z1);
    // Stair void on the upper floor: long side + the drop at the low end.
    this.railing(ST.X0, STAIR_END_Z + 0.02, ST.X0, ST.START_Z);
    this.railing(ST.X0, ST.START_Z, ST.X1, ST.START_Z);
  }

  // --------------------------------------------------------------- fixtures
  private buildFixtures(): void {
    const { b, mats, store } = this;
    const theme = store.interiorTheme;
    const boutique = theme.fixtureStyle === 'boutique';
    const wood = mats.wood(boutique ? '#e9d5bc' : '#d9c7ad');
    const dark = mats.matte(store.primaryColor, 0.5, 0.2);
    const white = mats.matte('#f2f2f0', 0.35);
    const accent = mats.emissive(store.accentColor, 1.6);

    // Cash / reception desk.
    b.box({ size: [2.6, 1.02, 0.75], pos: [-6.8, 0.51, -13.4], material: boutique ? wood : dark });
    b.box({ size: [2.7, 0.04, 0.85], pos: [-6.8, 1.04, -13.4], material: boutique ? mats.flooring('terrazzo') : white, collide: false });
    b.box({ size: [2.6, 0.02, 0.02], pos: [-6.8, 0.06, -13.0], material: accent, collide: false, castShadow: false });
    // Payment terminal + tablet on the desk.
    const term = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.18), mats.matte('#1a1a1a', 0.4));
    term.position.set(-6.2, 1.13, -13.3);
    term.rotation.x = -0.4;
    b.root.add(term);

    // Feature wall graphic, ground floor back wall.
    const gTex = wallGraphic(store, store.floorNames[0]);
    const g = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 2.8), new THREE.MeshStandardMaterial({ map: gTex, roughness: 0.6, emissive: '#ffffff', emissiveMap: gTex, emissiveIntensity: 0.25 }));
    g.position.set(0.2, 1.9, -D + T + 0.01);
    b.root.add(g);
    this.mats.textures.add(gTex);

    const plant = (x: number, y: number, z: number) => this.plant(x, y, z);

    if (boutique) {
      // Wall shelving with folded knitwear (left wall): back panel, sides, 4 boards.
      for (let k = 0; k < 3; k++) {
        const z = -6 - k * 2.2;
        const x0 = -HW + T;
        b.box({ size: [0.03, 2.4, 2.0], pos: [x0 + 0.015, 1.2, z], material: wood, collide: false, texMeters: 1.2 });
        for (const sz of [-1, 1]) b.box({ size: [0.42, 2.4, 0.03], pos: [x0 + 0.21, 1.2, z + sz * 0.985], material: wood, collide: false, texMeters: 1.2 });
        b.collider([0.42, 2.4, 2.0], [x0 + 0.21, 1.2, z]);
        const rnd = mulberry32(17 + k);
        for (let s = 0; s < 4; s++) {
          const by = 0.3 + s * 0.55;
          b.box({ size: [0.4, 0.03, 1.94], pos: [x0 + 0.22, by, z], material: wood, collide: false, texMeters: 1.2 });
          for (let f = 0; f < 3; f++) {
            const col = ['#c8b8a2', '#56603f', '#a2543a', '#2b3a55', '#e7e1d6'][Math.floor(rnd() * 5)];
            const fh = 0.12 + rnd() * 0.05;
            const fold = new THREE.Mesh(new THREE.BoxGeometry(0.32, fh, 0.4), mats.matte(col, 0.95));
            fold.position.set(x0 + 0.24, by + 0.015 + fh / 2, z - 0.6 + f * 0.6);
            fold.castShadow = true;
            b.root.add(fold);
          }
        }
      }
      // Clothing rails.
      this.clothingRail(-6.0, 0, -10.6, 0);
      this.clothingRail(4.6, 0, -13.4, Math.PI / 2);
      // Fitting rooms in the back-right corner.
      for (let k = 0; k < 2; k++) {
        const x = 6.9 + k * 1.4;
        b.box({ size: [0.06, 2.4, 1.9], pos: [x - 0.7, 1.2, -D + T + 0.95], material: wood });
        const curtain = new THREE.Mesh(new THREE.BoxGeometry(1.34, 2.2, 0.03), mats.matte('#5b4636', 0.98));
        curtain.position.set(x, 1.15, -D + T + 1.9);
        curtain.castShadow = true;
        b.root.add(curtain);
        b.collider([1.34, 2.2, 0.06], [x, 1.15, -D + T + 1.9]);
      }
      b.box({ size: [0.06, 2.4, 1.9], pos: [6.9 + 1.4 + 0.7, 1.2, -D + T + 0.95], material: wood });
      const mirror = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.9), new THREE.MeshStandardMaterial({ color: '#dfe5e8', metalness: 1, roughness: 0.04 }));
      mirror.position.set(5.6, 1.1, -D + T + 0.02);
      b.root.add(mirror);

      // Upper floor gallery: framed prints + bench + rug.
      for (let k = 0; k < 3; k++) this.framedPrint(-HW + T + 0.03, UF + 1.6, -6 - k * 3, Math.PI / 2, k);
      for (let k = 0; k < 2; k++) this.framedPrint(-4 + k * 6, UF + 1.6, -D + T + 0.03, 0, k + 3);
      b.box({ size: [1.8, 0.44, 0.45], pos: [0, UF + 0.22, -9], material: wood });
      const rug = new THREE.Mesh(new THREE.BoxGeometry(3, 0.01, 2), mats.matte('#cdbba0', 1));
      rug.position.set(-6.5, UF + 0.006, -12.6);
      rug.receiveShadow = true;
      b.root.add(rug);
      this.sofa(-6.5, UF, -14.0);
    } else {
      // Tech: long oak display tables with devices.
      this.displayTable(-7.0, 0, -8.6);
      this.displayTable(5.0, 0, -13.0);
      // Upper floor: demo bar, lounge and a big screen.
      b.box({ size: [2.0, 1.05, 0.8], pos: [4.8, UF + 0.525, -8.2], material: dark });
      b.box({ size: [2.1, 0.04, 0.9], pos: [4.8, UF + 1.07, -8.2], material: white, collide: false });
      const scrTex = wallGraphic(store, 'Demo Lounge · Live product demos');
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 2.25), new THREE.MeshStandardMaterial({ color: '#000', emissive: '#fff', emissiveMap: scrTex, emissiveIntensity: 0.9, roughness: 0.1 }));
      screen.position.set(0.5, UF + 1.7, -D + T + 0.04);
      b.root.add(screen);
      this.mats.textures.add(scrTex);
      b.box({ size: [4.1, 2.35, 0.05], pos: [0.5, UF + 1.7, -D + T + 0.015], material: mats.matte('#0c0c0c', 0.3), collide: false });
      const rug = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.01, 2.2), mats.matte('#3b4350', 1));
      rug.position.set(-6.5, UF + 0.006, -12.6);
      rug.receiveShadow = true;
      b.root.add(rug);
      this.sofa(-6.5, UF, -14.0);
    }
    b.box({ size: [1.1, 0.4, 0.6], pos: [-6.5, UF + 0.2, -12.4], material: wood });
    plant(-9.1, 0, -1.2);
    plant(9.1, 0, -1.2);
    plant(-9.1, UF, -15.1);
    plant(-9.1, UF, -1.0);
    plant(6.8, UF, -15.1);
  }

  private plant(x: number, y: number, z: number): void {
    const { b, mats } = this;
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.2, 0.55, 24), mats.matte('#d8d2c8', 0.6));
    pot.position.set(x, y + 0.275, z);
    pot.castShadow = pot.receiveShadow = true;
    b.root.add(pot);
    b.collider([0.5, 0.55, 0.5], [x, y + 0.275, z]);
    const leaf = mats.matte('#3f6b3a', 0.8);
    const rnd = mulberry32(Math.floor(x * 31 + z * 17 + y * 7) >>> 0);
    for (let i = 0; i < 6; i++) {
      const blob = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22 + rnd() * 0.1, 1), leaf);
      blob.position.set(x + (rnd() - 0.5) * 0.35, y + 0.75 + rnd() * 0.7, z + (rnd() - 0.5) * 0.35);
      blob.castShadow = true;
      b.root.add(blob);
    }
  }

  private sofa(x: number, y: number, z: number): void {
    const { b, mats, store } = this;
    const fabric = mats.matte(store.interiorTheme.fixtureStyle === 'boutique' ? '#b9a88f' : '#4a5565', 0.95);
    b.box({ size: [2.2, 0.42, 0.9], pos: [x, y + 0.21, z], material: fabric });
    b.box({ size: [2.2, 0.45, 0.2], pos: [x, y + 0.62, z - 0.35], material: fabric, collide: false });
    for (const s of [-1, 1]) b.box({ size: [0.2, 0.62, 0.9], pos: [x + s * 1.0, y + 0.31, z], material: fabric, collide: false });
  }

  private displayTable(x: number, y: number, z: number): void {
    const { b, mats } = this;
    const top = mats.wood('#d9c7ad');
    b.box({ size: [2.4, 0.05, 1.0], pos: [x, y + 0.9, z], material: top, texMeters: 1.2 });
    const legMat = mats.matte('#e9e9e7', 0.4);
    for (const sx of [-1, 1]) b.box({ size: [0.08, 0.875, 0.9], pos: [x + sx * 1.05, y + 0.4375, z], material: legMat, collide: false });
    b.collider([2.4, 0.9, 1.0], [x, y + 0.45, z]);
    // a row of small devices: tablets lying flat
    for (let i = 0; i < 4; i++) {
      const tab = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.007, 0.25), mats.matte('#1d2026', 0.25, 0.6));
      tab.position.set(x - 0.9 + i * 0.6, y + 0.93, z);
      tab.rotation.y = 0.05;
      tab.castShadow = true;
      b.root.add(tab);
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.155, 0.23), mats.emissive(this.store.accentColor, 0.35));
      scr.rotation.x = -Math.PI / 2;
      scr.position.set(x - 0.9 + i * 0.6, y + 0.9345, z);
      b.root.add(scr);
    }
  }

  private clothingRail(x: number, y: number, z: number, rotY: number): void {
    const { b, mats } = this;
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    b.root.add(g);
    const brass = mats.matte('#c8a46a', 0.3, 1);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1.8, 12), brass);
    bar.rotation.z = Math.PI / 2;
    bar.position.y = 1.55;
    g.add(bar);
    for (const s of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1.55, 12), brass);
      post.position.set(s * 0.9, 0.775, 0);
      g.add(post);
    }
    const colors = ['#56603f', '#e7e1d6', '#2b3a55', '#a2543a', '#c8b8a2', '#1d1a17', '#7a4a2c'];
    const rnd = mulberry32(Math.floor(x * 100) >>> 0);
    for (let i = 0; i < 9; i++) {
      const garment = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.85 + rnd() * 0.25, 0.5), mats.matte(colors[i % colors.length], 0.95));
      garment.position.set(-0.75 + i * 0.19, 1.52 - garment.geometry.parameters.height / 2, 0);
      garment.castShadow = true;
      g.add(garment);
    }
    this.b.collider([rotY ? 0.6 : 1.9, 1.6, rotY ? 1.9 : 0.6], [x, y + 0.8, z]);
  }

  private framedPrint(x: number, y: number, z: number, rotY: number, seed: number): void {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 640;
    const ctx = c.getContext('2d')!;
    const rnd = mulberry32(seed * 977 + 13);
    ctx.fillStyle = '#efe9df';
    ctx.fillRect(0, 0, 512, 640);
    const palette = ['#c8a46a', '#56603f', '#a2543a', '#2b3a55', '#1d1a17', '#d9c7ad'];
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = palette[Math.floor(rnd() * palette.length)];
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      if (rnd() < 0.5) ctx.arc(80 + rnd() * 352, 100 + rnd() * 440, 40 + rnd() * 120, 0, Math.PI * 2);
      else ctx.rect(40 + rnd() * 300, 60 + rnd() * 400, 60 + rnd() * 200, 40 + rnd() * 220);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    this.mats.textures.add(t);
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.24, 0.04), this.mats.matte('#1d1a17', 0.5));
    const art = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 1.08), new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 }));
    art.position.z = 0.021;
    g.add(frame, art);
    this.b.root.add(g);
  }

  // --------------------------------------------------------------- lighting
  private buildLighting(): void {
    const { b, store, mats } = this;
    const warm = kelvinToColor(store.interiorTheme.lightingKelvin);

    // Recessed downlights: emissive trims on a 2.4 m grid (instanced, no cost per light).
    const downMat = new THREE.MeshStandardMaterial({ color: '#222', emissive: warm, emissiveIntensity: 4 });
    const disc = new THREE.CylinderGeometry(0.09, 0.09, 0.02, 24);
    b.geometries.add(disc);
    const inHole = (x: number, z: number) => {
      const a = BUILDING.ATRIUM;
      if (x > a.x0 - 0.3 && x < a.x1 + 0.3 && z > a.z0 - 0.3 && z < a.z1 + 0.3) return true;
      return x > ST.X0 - 0.3 && z > STAIR_END_Z - 0.3 && z < ST.START_Z + 0.3;
    };
    const spots: THREE.Vector3[] = [];
    for (let x = -8.4; x <= 8.5; x += 2.4) {
      for (let z = -14.4; z <= -1.2; z += 2.4) {
        spots.push(new THREE.Vector3(x, ROOF_Y - 0.011, z));
        if (!inHole(x, z)) spots.push(new THREE.Vector3(x, GC - 0.011, z));
      }
    }
    const inst = new THREE.InstancedMesh(disc, downMat, spots.length);
    const m = new THREE.Matrix4();
    spots.forEach((p, i) => inst.setMatrixAt(i, m.makeTranslation(p.x, p.y, p.z)));
    inst.instanceMatrix.needsUpdate = true;
    b.root.add(inst);

    // Linear light slot over the atrium edge.
    const strip = new THREE.Mesh(new THREE.BoxGeometry(8, 0.02, 0.06), mats.emissive('#ffffff', 3));
    strip.position.set(-1, ROOF_Y - 0.012, -3.9);
    b.root.add(strip);

    // Area washes (one per floor) — physically based soft interior fill.
    for (const [y, intensity] of [[GC - 0.02, 0.9], [ROOF_Y - 0.02, 0.8]] as const) {
      const rl = new THREE.RectAreaLight(warm, intensity, 15, 11);
      rl.position.set(-1, y, -8.5);
      rl.rotation.set(-Math.PI / 2, 0, 0);
      b.root.add(rl);
      this.areaLights.push(rl);
    }

    // Track spots aimed at each product pedestal.
    for (const p of store.products) {
      const slot = DISPLAY_SLOTS[p.slot];
      const floorY = slot.floor === 0 ? 0 : UF;
      const a = BUILDING.ATRIUM;
      const underAtrium = slot.x > a.x0 && slot.x < a.x1 && slot.z > a.z0 && slot.z < a.z1;
      const ceilingY = slot.floor === 0 && !underAtrium ? GC : ROOF_Y;
      const spot = new THREE.SpotLight(warm, 14, 9, 0.38, 0.65, 2);
      spot.position.set(slot.x + 0.6, ceilingY - 0.15, slot.z + 1.0);
      spot.target.position.set(slot.x, floorY + 1.0, slot.z);
      b.root.add(spot, spot.target);
      this.spotLights.push(spot);
      // Visible track head.
      const head = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.065, 0.16, 16), mats.matte('#1a1a1a', 0.4, 0.6));
      head.position.copy(spot.position);
      b.root.add(head);
      head.lookAt(b.toWorld(slot.x, floorY + 1.0, slot.z));
      head.rotateX(Math.PI / 2);
    }
  }

  // ---------------------------------------------------------------- signage
  private buildSignage(): void {
    const { b, store } = this;
    const fz = -BUILDING.FACADE_THICKNESS / 2;
    // Illuminated fascia sign on the spandrel.
    const f = fasciaSign(store);
    this.mats.textures.add(f.map).add(f.emissiveMap);
    const h = 0.62;
    const w = h * f.aspect;
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, 0.08),
      [
        this.mats.darkMetal(), this.mats.darkMetal(), this.mats.darkMetal(), this.mats.darkMetal(),
        new THREE.MeshStandardMaterial({ map: f.map, emissive: '#ffffff', emissiveMap: f.emissiveMap, emissiveIntensity: store.exteriorSignage.signGlow, roughness: 0.4 }),
        this.mats.darkMetal(),
      ],
    );
    sign.position.set(0, (SPANDREL_BOTTOM + SPANDREL_TOP) / 2, 0.04);
    b.root.add(sign);

    // Hanging blade sign at the corner.
    const bl = bladeSign(store);
    this.mats.textures.add(bl.map).add(bl.emissiveMap);
    const bladeMat = new THREE.MeshStandardMaterial({ map: bl.map, emissive: '#ffffff', emissiveMap: bl.emissiveMap, emissiveIntensity: store.exteriorSignage.signGlow * 0.8, roughness: 0.45 });
    const blade = new THREE.Group();
    blade.position.set(-HW + 0.6, 5.2, 0.75);
    for (const s of [-1, 1]) {
      const face = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.85), bladeMat);
      face.rotation.y = s * Math.PI / 2;
      face.position.x = s * 0.026;
      blade.add(face);
    }
    const core = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.86, 0.86), this.mats.darkMetal());
    blade.add(core);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 1.0), this.mats.darkMetal());
    arm.position.set(0, 0.48, -0.25);
    blade.add(arm);
    b.root.add(blade);

    // Window decals, outside face of the ground-floor glass.
    const decal = windowDecal(store);
    this.mats.textures.add(decal);
    const decalMat = new THREE.MeshBasicMaterial({ map: decal, transparent: true, depthWrite: false, toneMapped: false, opacity: 0.85 });
    for (const x of [-5.6, 5.6]) {
      const d = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 0.8), decalMat);
      d.position.set(x, 1.55, fz + 0.008);
      d.renderOrder = 3;
      b.root.add(d);
    }
    // Opening hours vinyl by the door.
    const hours = document.createElement('canvas');
    hours.width = 256;
    hours.height = 320;
    const hc = hours.getContext('2d')!;
    hc.fillStyle = 'rgba(255,255,255,0.9)';
    hc.font = '600 28px "Segoe UI", Arial, sans-serif';
    hc.textAlign = 'center';
    hc.fillText(store.brandName, 128, 50);
    hc.font = '400 22px "Segoe UI", Arial, sans-serif';
    ['Mon–Fri  10–20', 'Sat  10–19', 'Sun  11–17', '', store.floorNames[0], `Level 1 · ${store.floorNames[1]}`].forEach((l, i) => hc.fillText(l, 128, 110 + i * 34));
    const ht = new THREE.CanvasTexture(hours);
    ht.colorSpace = THREE.SRGBColorSpace;
    this.mats.textures.add(ht);
    const hm = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.4), new THREE.MeshBasicMaterial({ map: ht, transparent: true, depthWrite: false, toneMapped: false }));
    hm.position.set(1.55, 1.45, fz + 0.008);
    b.root.add(hm);
  }

  // ------------------------------------------------------------------ query
  /** World → building-local. */
  toLocal(world: THREE.Vector3, out = new THREE.Vector3()): THREE.Vector3 {
    return out.copy(world).applyMatrix4(this.inverse);
  }

  /** Returns 0/1 floor index if the point (feet) is inside the building, else null. */
  floorAt(world: THREE.Vector3): number | null {
    const l = this.toLocal(world);
    if (l.x < -HW || l.x > HW || l.z < -D || l.z > 0) return null;
    return l.y > UF - 0.6 ? 1 : 0;
  }

  /** World-space spawn point + yaw for a teleport target in local coords. */
  spawn(localX: number, localY: number, localZ: number, faceLocalYaw: number): { pos: THREE.Vector3; yaw: number } {
    return { pos: this.b.toWorld(localX, localY, localZ), yaw: faceLocalYaw + this.root.rotation.y };
  }

  /** Takes the building out of the world again (a rented plot whose agreement ended or changed). */
  dispose(): void {
    this.root.removeFromParent();
    this.physics?.remove(this.physicsParts);
    this.physicsParts = [];
    for (const l of [...this.spotLights, ...this.areaLights]) l.dispose();
  }

  applyQuality(q: Quality): void {
    for (const s of this.spotLights) s.visible = q !== 'low';
    for (const a of this.areaLights) a.visible = q === 'high';
  }
}
