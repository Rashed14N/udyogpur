import * as THREE from 'three';
import { BUILDING, BUILDING_LINE_Z, STREET } from '../config/dimensions';
import type { Physics } from '../core/physics';
import { streetSign } from '../textures/brandTextures';
import { mulberry32 } from '../textures/procedural';
import { NORTH_HEDGE_GAPS, hedgeRuns } from '../config/civic';
import { PARK, PLAZA_EDGE_Z } from '../config/park';
import { Builder, metricGround } from './geometry';
import type { Materials } from './materials';

const RW = STREET.ROAD_HALF_WIDTH; // 5
const CURB = STREET.CURB_HEIGHT; // 0.15
const LEN = STREET.LENGTH; // 120
const HALF_LEN = LEN / 2;
const PLAZA_DEPTH = 22; // sidewalk/plaza extends 22 m from the curb

/** Places a set of instances from transform matrices. */
function instanced(geo: THREE.BufferGeometry, mat: THREE.Material, matrices: THREE.Matrix4[], cast = true): THREE.InstancedMesh {
  const m = new THREE.InstancedMesh(geo, mat, matrices.length);
  matrices.forEach((mx, i) => m.setMatrixAt(i, mx));
  m.instanceMatrix.needsUpdate = true;
  m.castShadow = cast;
  m.receiveShadow = true;
  m.computeBoundingSphere();
  return m;
}

const tmpQ = new THREE.Quaternion();
const tmpS = new THREE.Vector3(1, 1, 1);
const at = (x: number, y: number, z: number, rotY = 0, s = 1) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), tmpQ.setFromEuler(new THREE.Euler(0, rotY, 0)).clone(), tmpS.clone().setScalar(s));

export class Street {
  readonly root = new THREE.Group();
  readonly lampHeads: THREE.InstancedMesh;
  private readonly b: Builder;
  private readonly geometries: THREE.BufferGeometry[] = [];

  constructor(scene: THREE.Scene, private readonly physics: Physics, private readonly mats: Materials) {
    this.root.name = 'street';
    scene.add(this.root);
    this.b = new Builder(this.root, physics);

    this.buildGround();
    this.buildMarkings();
    this.lampHeads = this.buildStreetlights();
    this.buildTrees();
    this.buildFurniture();
    this.buildBounds();
  }

  private geo<T extends THREE.BufferGeometry>(g: T): T {
    this.geometries.push(g);
    return g;
  }

  private buildGround(): void {
    const { b, mats } = this;
    // Carriageway (top at y = 0).
    b.box({ size: [LEN, 0.3, RW * 2], pos: [0, -0.15, 0], material: mats.asphalt(), texMeters: 2.5, castShadow: false });
    // Far ground so the horizon is never empty.
    const far = new THREE.Mesh(this.geo(metricGround(600, 600, 4)), mats.concrete('#8a8780'));
    far.position.y = -0.03;
    far.receiveShadow = true;
    this.root.add(far);

    for (const side of [-1, 1]) {
      // Granite curb: 0.15 m reveal, 0.15 m wide.
      b.box({ size: [LEN, CURB + 0.15, 0.15], pos: [0, (CURB - 0.15) / 2, side * (RW + 0.075)], material: mats.curb(), texMeters: 1.5 });
      // Gutter strip.
      const gutter = new THREE.Mesh(this.geo(new THREE.PlaneGeometry(LEN, 0.3)), mats.concrete('#77746e'));
      gutter.rotation.x = -Math.PI / 2;
      gutter.position.set(0, 0.002, side * (RW - 0.15));
      gutter.receiveShadow = true;
      this.root.add(gutter);
      // Sidewalk in front of the buildings (curb → building line).
      const swDepth = BUILDING_LINE_Z - RW - 0.15;
      b.box({ size: [LEN, CURB + 0.15, swDepth], pos: [0, (CURB - 0.15) / 2, side * (RW + 0.15 + swDepth / 2)], material: mats.pavers(), texMeters: 2, castShadow: false });
      // Plazas left and right of each building (building footprint left open).
      const plazaW = HALF_LEN - BUILDING.WIDTH / 2;
      const plazaD = PLAZA_DEPTH - (BUILDING_LINE_Z - RW);
      for (const sx of [-1, 1]) {
        b.box({
          size: [plazaW, CURB + 0.15, plazaD],
          pos: [sx * (BUILDING.WIDTH / 2 + plazaW / 2), (CURB - 0.15) / 2, side * (BUILDING_LINE_Z + plazaD / 2)],
          material: mats.pavers(),
          texMeters: 2,
          castShadow: false,
        });
      }
      // Behind the buildings.
      const backD = RW + PLAZA_DEPTH - (BUILDING_LINE_Z + BUILDING.DEPTH);
      b.box({
        size: [BUILDING.WIDTH, CURB + 0.15, backD],
        pos: [0, (CURB - 0.15) / 2, side * (BUILDING_LINE_Z + BUILDING.DEPTH + backD / 2)],
        material: mats.pavers(),
        castShadow: false,
      });
    }
  }

  private buildMarkings(): void {
    const white = this.mats.roadPaint('#f1efe8');
    const yellow = this.mats.roadPaint('#e8b931');
    const y = 0.004;
    const stripeGeo = this.geo(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
    const mats: THREE.Matrix4[] = [];
    // Zebra crossings: bars parallel to traffic, 0.5 m wide, 0.5 m gaps.
    for (const cx of STREET.CROSSWALK_X) {
      for (let z = -RW + 0.6; z <= RW - 0.6; z += STREET.CROSSWALK_STRIPE_WIDTH + STREET.CROSSWALK_STRIPE_GAP) {
        mats.push(new THREE.Matrix4().compose(new THREE.Vector3(cx, y, z + 0.25), new THREE.Quaternion(), new THREE.Vector3(STREET.CROSSWALK_DEPTH, 1, STREET.CROSSWALK_STRIPE_WIDTH)));
      }
      // Stop lines.
      for (const s of [-1, 1]) {
        mats.push(new THREE.Matrix4().compose(new THREE.Vector3(cx + s * 2.6, y, s * -RW / 2), new THREE.Quaternion(), new THREE.Vector3(0.3, 1, RW - 0.2)));
      }
    }
    // Centre dashes (3 m dash, 6 m gap), skipping crossings.
    for (let x = -HALF_LEN + 2; x < HALF_LEN - 2; x += 9) {
      if (STREET.CROSSWALK_X.some((c) => Math.abs(x - c) < 4.5)) continue;
      mats.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, 0), new THREE.Quaternion(), new THREE.Vector3(3, 1, STREET.LANE_LINE_WIDTH)));
    }
    this.root.add(instanced(stripeGeo, white, mats, false));
    // Parking-lane edge lines.
    const edges: THREE.Matrix4[] = [];
    for (const s of [-1, 1]) edges.push(new THREE.Matrix4().compose(new THREE.Vector3(0, y, s * (RW - 1.5)), new THREE.Quaternion(), new THREE.Vector3(LEN, 1, 0.1)));
    this.root.add(instanced(stripeGeo, yellow, edges, false));

    // Tactile paving at crossings.
    const tactile = this.mats.matte('#d9a72b', 0.8);
    const tm: THREE.Matrix4[] = [];
    for (const cx of STREET.CROSSWALK_X) for (const s of [-1, 1]) tm.push(new THREE.Matrix4().compose(new THREE.Vector3(cx, CURB + 0.003, s * (RW + 0.7)), new THREE.Quaternion(), new THREE.Vector3(3, 1, 0.9)));
    this.root.add(instanced(stripeGeo, tactile, tm, false));
  }

  private buildStreetlights(): THREE.InstancedMesh {
    const H = STREET.STREETLIGHT_HEIGHT;
    const metal = this.mats.darkMetal();
    const pole = this.geo(new THREE.CylinderGeometry(0.06, 0.09, H, 16).translate(0, H / 2, 0));
    const base = this.geo(new THREE.CylinderGeometry(0.16, 0.18, 0.5, 16).translate(0, 0.25, 0));
    const arm = this.geo(new THREE.BoxGeometry(0.06, 0.06, 1.6).translate(0, H - 0.1, -0.75));
    const head = this.geo(new THREE.BoxGeometry(0.28, 0.08, 0.6).translate(0, H - 0.17, -1.4));
    const lens = this.geo(new THREE.PlaneGeometry(0.24, 0.52).rotateX(Math.PI / 2).translate(0, H - 0.212, -1.4));
    const poles: THREE.Matrix4[] = [];
    // Spaced along the curb, kept clear of the two shop entrances (x ≈ 0).
    for (const x of [-48, -32, -16, -7, 7, 16, 32, 48]) {
      for (const s of [-1, 1]) {
        const z = s * (RW + 0.55);
        // Arm reaches over the road: local −z points to the road.
        poles.push(at(x, CURB, z, s < 0 ? Math.PI : 0));
        this.physics.addStaticCylinder(new THREE.Vector3(x, CURB + H / 2, z), H / 2, 0.12);
      }
    }
    for (const g of [pole, base, arm, head]) this.root.add(instanced(g, metal, poles));
    const lampMat = new THREE.MeshStandardMaterial({ color: '#222', emissive: new THREE.Color('#ffd9a0'), emissiveIntensity: 0.4 });
    const lenses = instanced(lens, lampMat, poles, false);
    this.root.add(lenses);
    return lenses;
  }

  private buildTrees(): void {
    const rnd = mulberry32(2024);
    const bark = this.mats.matte('#4a3b2c', 0.95);
    const leaf = new THREE.MeshStandardMaterial({ color: '#4d7a3a', roughness: 0.85, flatShading: true });
    const trunk = this.geo(new THREE.CylinderGeometry(0.1, 0.16, 3.2, 10).translate(0, 1.6, 0));
    const crownGeo = this.geo(this.blobGeometry());
    const grate = this.geo(new THREE.BoxGeometry(1.4, 0.02, 1.4).translate(0, 0.01, 0));
    const trunks: THREE.Matrix4[] = [];
    const crowns: THREE.Matrix4[] = [];
    const grates: THREE.Matrix4[] = [];
    for (let x = -HALF_LEN + 16; x <= HALF_LEN - 8; x += STREET.TREE_SPACING) {
      for (const s of [-1, 1]) {
        if (Math.abs(x) < 3) continue; // keep entrances clear
        const z = s * (RW + 1.6);
        const sc = 0.9 + rnd() * 0.3;
        trunks.push(at(x, CURB, z, rnd() * 6, sc));
        crowns.push(new THREE.Matrix4().compose(new THREE.Vector3(x, CURB + 3.0 * sc + 1.2, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rnd() * 6, 0)), new THREE.Vector3(1.9 * sc, 1.6 * sc, 1.9 * sc)));
        grates.push(at(x, CURB, z));
        this.physics.addStaticCylinder(new THREE.Vector3(x, CURB + 1.5, z), 1.5, 0.2);
      }
    }
    this.root.add(instanced(trunk, bark, trunks));
    this.root.add(instanced(crownGeo, leaf, crowns));
    this.root.add(instanced(grate, this.mats.darkMetal(), grates, false));
  }

  /** Lumpy foliage blob (displaced icosphere). */
  private blobGeometry(): THREE.BufferGeometry {
    const g = new THREE.IcosahedronGeometry(1, 3);
    const pos = g.attributes.position as THREE.BufferAttribute;
    const rnd = mulberry32(7);
    const offsets = new Map<string, number>();
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const key = `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`;
      let k = offsets.get(key);
      if (k === undefined) {
        k = 0.82 + rnd() * 0.3 + Math.sin(v.x * 4) * 0.05;
        offsets.set(key, k);
      }
      v.multiplyScalar(k);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    return g;
  }

  private buildFurniture(): void {
    const { mats } = this;
    const wood = mats.wood('#c49a6c');
    const metal = mats.darkMetal();
    // Benches: 1.8 m long, seat at 0.45 m, facing the road.
    const seat = this.geo(new THREE.BoxGeometry(1.8, 0.05, 0.45).translate(0, 0.45, 0));
    const back = this.geo(new THREE.BoxGeometry(1.8, 0.4, 0.04).translate(0, 0.72, -0.22));
    const legs = this.geo(new THREE.BoxGeometry(1.6, 0.44, 0.4).translate(0, 0.22, -0.02));
    const benchM: THREE.Matrix4[] = [];
    for (let x = -HALF_LEN + 24; x <= HALF_LEN - 8; x += 16) {
      for (const s of [-1, 1]) {
        if (Math.abs(x) < 6) continue;
        const z = s * (RW + 3.4);
        benchM.push(at(x, CURB, z, s < 0 ? 0 : Math.PI));
        this.b.collider([1.8, 0.9, 0.5], [x, CURB + 0.45, z]);
      }
    }
    this.root.add(instanced(seat, wood, benchM));
    this.root.add(instanced(back, wood, benchM));
    this.root.add(instanced(legs, metal, benchM));

    // Bollards at the curb in front of each entrance.
    const bollard = this.geo(new THREE.CylinderGeometry(0.1, 0.1, 0.9, 16).translate(0, 0.45, 0));
    const cap = this.geo(new THREE.SphereGeometry(0.1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.9, 0));
    const bm: THREE.Matrix4[] = [];
    for (const s of [-1, 1]) {
      for (let x = -4.5; x <= 4.5; x += 1.8) {
        const z = s * (RW + 0.5);
        bm.push(at(x, CURB, z));
        this.physics.addStaticCylinder(new THREE.Vector3(x, CURB + 0.45, z), 0.45, 0.1);
      }
    }
    const steel = mats.matte('#9ca1a6', 0.3, 1);
    this.root.add(instanced(bollard, steel, bm));
    this.root.add(instanced(cap, steel, bm));

    // Concrete planters with shrubs on the plazas.
    const planter = this.geo(new THREE.BoxGeometry(2.4, 0.6, 1.2).translate(0, 0.3, 0));
    const soil = this.geo(new THREE.BoxGeometry(2.2, 0.02, 1.0).translate(0, 0.59, 0));
    const shrub = this.geo(this.blobGeometry());
    const pm: THREE.Matrix4[] = [];
    const sm: THREE.Matrix4[] = [];
    const rnd = mulberry32(99);
    for (const s of [-1, 1]) {
      for (const x of [-15, -22, 15, 22]) {
        const z = s * (BUILDING_LINE_Z + 3);
        pm.push(at(x, CURB, z));
        this.b.collider([2.4, 0.6, 1.2], [x, CURB + 0.3, z]);
        for (let k = -1; k <= 1; k++) sm.push(new THREE.Matrix4().compose(new THREE.Vector3(x + k * 0.7, CURB + 0.85, z), new THREE.Quaternion(), new THREE.Vector3(0.45, 0.4 + rnd() * 0.15, 0.45)));
      }
    }
    this.root.add(instanced(planter, mats.concrete('#b8b4ab'), pm));
    this.root.add(instanced(soil, mats.matte('#3b2d22', 1), pm, false));
    this.root.add(instanced(shrub, new THREE.MeshStandardMaterial({ color: '#3f6b33', roughness: 0.9, flatShading: true }), sm));

    // Street name sign at the crossing.
    const signTex = streetSign('MAIN STREET');
    mats.textures.add(signTex);
    const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.5 });
    const post = new THREE.Mesh(this.geo(new THREE.CylinderGeometry(0.04, 0.04, 2.8, 10)), mats.darkMetal());
    post.position.set(STREET.CROSSWALK_X[1] + 2.4, CURB + 1.4, RW + 0.6);
    post.castShadow = true;
    this.root.add(post);
    this.physics.addStaticCylinder(post.position.clone(), 1.4, 0.06);
    for (const s of [-1, 1]) {
      const plate = new THREE.Mesh(this.geo(new THREE.PlaneGeometry(1.0, 0.25)), signMat);
      plate.position.set(post.position.x, CURB + 2.65, post.position.z + s * 0.012);
      plate.rotation.y = s < 0 ? Math.PI : 0;
      this.root.add(plate);
    }
  }

  /**
   * Invisible walls behind the plazas keep visitors out of the shops' back lots. The two ends are open:
   * Main Street carries on as Main Avenue into the rest of the city (see world/cityLayout.ts).
   */
  private buildBounds(): void {
    const H = 4;
    const zEdge = PLAZA_EDGE_Z; // RW + PLAZA_DEPTH
    // Low hedges marking the plaza edges: the park gate is in the south one, the civic row's three gates in the north one.
    const hedge = new THREE.MeshStandardMaterial({ color: '#3d5f33', roughness: 0.95 });
    const runs = (s: number): [number, number][] =>
      s > 0
        ? [[-LEN / 2, PARK.gate.x - PARK.gate.w / 2], [PARK.gate.x + PARK.gate.w / 2, LEN / 2]]
        : hedgeRuns(NORTH_HEDGE_GAPS, LEN);
    for (const s of [-1, 1]) {
      for (const [a, b] of runs(s)) {
        this.b.collider([b - a, H, 0.4], [(a + b) / 2, H / 2, s * zEdge]);
        const len = b - a - (a <= -LEN / 2 ? 4 : 0) - (b >= LEN / 2 ? 4 : 0);
        const mid = (a + b) / 2 + (a <= -LEN / 2 ? 2 : 0) - (b >= LEN / 2 ? 2 : 0);
        const h1 = new THREE.Mesh(this.geo(new THREE.BoxGeometry(len, 0.9, 0.8)), hedge);
        h1.position.set(mid, CURB + 0.45, s * (zEdge - 0.6));
        h1.castShadow = h1.receiveShadow = true;
        this.root.add(h1);
      }
    }
  }

  /** Streetlights glow brighter as the sun sets. */
  setNightFactor(f: number): void {
    (this.lampHeads.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.4 + f * 6;
  }

  dispose(): void {
    this.geometries.forEach((g) => g.dispose());
  }
}
