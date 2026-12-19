import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  occupantOf,
  DISTRICTS,
  GATEWAYS,
  PAD_TOP,
  DISTRICT_EDGE,
  JUNCTIONS,
  PAVER_SURFACES,
  PLOTS,
  ROADS,
  ROAD_STYLES,
  WORLD,
  districtById,
  onPavement,
  plotAt,
  plotRect,
  roadRect,
  type District,
  type Plot,
  type RoadName,
  type RoadStyle,
  type RoadStyleId,
} from '../config/cityPlan';
import { STREET } from '../config/dimensions';
import type { Physics } from '../core/physics';
import { mulberry32 } from '../textures/procedural';
import { metricBox, metricGround } from './geometry';
import type { Materials } from './materials';

/**
 * The 2.4 km city around Main Street, built from the plan in config/cityPlan.ts:
 * ground, avenues, plot pads and sidewalks, a banner gateway for each district, and signs in front of
 * the plots that are still free. Everything is merged or instanced (a handful of draw calls); only the
 * signs near the visitor exist at any time. A second group — district colours, borders, the selected
 * plot and a "you are here" marker — is shown only in the sky view.
 */

const FONT = '"Inter", "Segoe UI", "Nirmala UI", "Noto Sans Bengali", "Hind Siliguri", Arial, sans-serif';
const GROUND_Y = -0.05; // visual ground; the collider's top is at −0.03 (the same as Main Street's far ground)
const SIGN_POOL = 18;
const SIGN_RANGE = 160;

/** A little variety so 5.8 km² of grass does not look like one colour (all stay green: the grass texture is dark). */
const GROUND_TINT: Record<District['id'], string> = {
  center: '#cdeab8',
  n: '#c4e8b9',
  ne: '#b9e8c6',
  e: '#ecedb0',
  se: '#cde8d3',
  s: '#b4ea95',
  sw: '#f0e6b4',
  w: '#dcf0b0',
  nw: '#d0e8d6',
};

const color = (c: string) => new THREE.Color(c);

function canvasTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Text that shrinks until it fits. */
function fitText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, size: number, weight = 700): void {
  let s = size;
  do {
    ctx.font = `${weight} ${s}px ${FONT}`;
    s -= 2;
  } while (ctx.measureText(text).width > maxW && s > 10);
  ctx.fillText(text, x, y);
}

function gatewayTexture(dist: District): THREE.CanvasTexture {
  return canvasTexture(1024, 236, (ctx) => {
    ctx.fillStyle = '#0f1318';
    ctx.fillRect(0, 0, 1024, 236);
    ctx.fillStyle = dist.color;
    ctx.fillRect(0, 0, 1024, 16);
    ctx.fillRect(0, 220, 1024, 16);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#f4f3ef';
    fitText(ctx, dist.en.toUpperCase(), 512, 100, 940, 78);
    ctx.fillStyle = dist.color;
    fitText(ctx, dist.bn, 512, 160, 940, 54, 600);
    ctx.fillStyle = 'rgba(244,243,239,0.7)';
    fitText(ctx, `${dist.tagEn}  ·  ${dist.tagBn}`, 512, 204, 940, 26, 500);
  });
}

function drawSign(ctx: CanvasRenderingContext2D, p: Plot): void {
  const dist = districtById(p.district);
  ctx.fillStyle = '#10151b';
  ctx.fillRect(0, 0, 512, 256);
  ctx.fillStyle = dist.color;
  ctx.fillRect(0, 0, 512, 14);
  ctx.fillRect(0, 242, 512, 14);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#8ee6a5';
  fitText(ctx, 'BUILD HERE', 256, 78, 470, 64, 800);
  ctx.fillStyle = '#f4f3ef';
  fitText(ctx, 'এখানে আপনার ভবন তৈরি করুন', 256, 124, 470, 34, 600);
  ctx.fillStyle = dist.color;
  fitText(ctx, `PLOT ${p.id}  ·  প্লট ${p.id}`, 256, 172, 470, 36, 700);
  ctx.fillStyle = 'rgba(244,243,239,0.8)';
  fitText(ctx, `${p.w} × ${p.d} m  ·  Book at the City Center (7) · সিটি সেন্টারে বুক করুন`, 256, 216, 470, 24, 500);
}

/** Sky-view colour of a plot: the occupant's colour, or the district's when free. */
function plotColour(p: Plot): THREE.Color {
  const occ = occupantOf(p);
  return color(occ ? occ.colour : districtById(p.district).color).lerp(color('#ffffff'), occ ? 0 : 0.18);
}

/** Where the signboard of a plot stands: just inside the plot, facing the road (on Main Street, beside the planters). */
function signSpot(p: Plot): { x: number; z: number } {
  const sx = p.street ? (p.frontX >= 0 ? 8 : -8) : 0;
  return { x: p.frontX + sx - Math.sin(p.yaw) * 2.2, z: p.frontZ - Math.cos(p.yaw) * 2.2 };
}

/** Flat quads lying on the ground, merged into one geometry. */
class QuadBatch {
  private readonly pos: number[] = [];
  private readonly idx: number[] = [];
  get empty(): boolean {
    return this.pos.length === 0;
  }
  rect(x0: number, z0: number, x1: number, z1: number, y: number): void {
    const i = this.pos.length / 3;
    this.pos.push(x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1);
    this.idx.push(i, i + 3, i + 1, i + 1, i + 3, i + 2);
  }
  /** A strip along a road: `across` is its line, `a`…`b` the run along the road. */
  strip(northSouth: boolean, across: number, a: number, b: number, width: number, y: number): void {
    if (northSouth) this.rect(across - width / 2, a, across + width / 2, b, y);
    else this.rect(a, across - width / 2, b, across + width / 2, y);
  }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    const n = new Float32Array(this.pos.length);
    for (let i = 1; i < n.length; i += 3) n[i] = 1;
    g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
    // Simple planar UVs (1 unit = 1 m) so textured materials (the grass on medians) tile.
    const uv = new Float32Array((this.pos.length / 3) * 2);
    for (let i = 0, j = 0; i < this.pos.length; i += 3, j += 2) {
      uv[j] = this.pos[i] / 4;
      uv[j + 1] = this.pos[i + 2] / 4;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(this.idx);
    return g;
  }
}

interface SignSlot {
  group: THREE.Group;
  board: THREE.Mesh;
  canvas: HTMLCanvasElement;
  tex: THREE.CanvasTexture;
  plot: Plot | null;
}

export class CityLayout {
  readonly root = new THREE.Group();
  /** Everything that exists only in the sky view. */
  readonly skyOverlay = new THREE.Group();

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private readonly textures: THREE.Texture[] = [];
  private readonly signs: SignSlot[] = [];
  private signClock = 0;
  private readonly lampMaterials: THREE.MeshStandardMaterial[] = [];
  private readonly glowMaterials: THREE.MeshStandardMaterial[] = [];
  /** How many trees and lamp posts line the roads (for tests and the perf check). */
  roadsideCounts = { trees: 0, lamps: 0 };
  /** Plots that carry a signboard (every free one). */
  signboardCount = 0;
  /** Plots that had a signboard when the city was built, and the instanced posts and boards. */
  private signPlots: Plot[] = [];
  private signPosts: THREE.InstancedMesh | null = null;
  private signBlanks: THREE.InstancedMesh | null = null;
  private signMatrices: THREE.Matrix4[] = [];
  private plotOverlay: THREE.InstancedMesh | null = null;
  private readonly borders: THREE.Mesh[] = [];
  private readonly selection = new THREE.Group();
  private readonly selectionFill: THREE.Mesh;
  private readonly marker = new THREE.Group();
  private readonly markerRing: THREE.Mesh;

  constructor(
    scene: THREE.Scene,
    private readonly physics: Physics,
    private readonly mats: Materials,
  ) {
    this.root.name = 'city-layout';
    this.skyOverlay.name = 'sky-overlay';
    this.skyOverlay.visible = false;
    scene.add(this.root, this.skyOverlay);

    this.buildGround();
    this.buildRoads();
    this.buildPads();
    this.buildGateways();
    this.buildPerimeter();
    this.buildSignPool();
    this.buildOverlay();
    this.selectionFill = this.selection.children[0] as THREE.Mesh;
    this.markerRing = this.marker.children[0] as THREE.Mesh;
    this.skyOverlay.add(this.selection, this.marker);
  }

  // ----------------------------------------------------------------- helpers ---
  private geo<T extends THREE.BufferGeometry>(g: T): T {
    this.geometries.push(g);
    return g;
  }
  private mat<T extends THREE.Material>(m: T): T {
    this.materials.push(m);
    return m;
  }
  private tex<T extends THREE.Texture>(t: T): T {
    this.textures.push(t);
    return t;
  }

  // ------------------------------------------------------------------ ground ---
  private buildGround(): void {
    // An endless invisible floor (its top at −0.03, like Main Street's far ground), so a visitor can
    // stand anywhere in the 2.4 km square; the perimeter wall keeps them inside.
    this.physics.addGroundPlane(-0.03);

    // Water beyond the city wall, so the world has an edge instead of a void. It sits below everything
    // and is pushed back in depth, so the city never z-fights with it however high the camera is.
    const water = new THREE.Mesh(
      this.geo(new THREE.PlaneGeometry(60000, 60000).rotateX(-Math.PI / 2)),
      this.mat(new THREE.MeshStandardMaterial({ color: '#6f9fc0', roughness: 0.32, metalness: 0, polygonOffset: true, polygonOffsetFactor: 6, polygonOffsetUnits: 6 })),
    );
    water.position.y = -0.12;
    water.name = 'water';
    this.root.add(water);

    for (const dist of DISTRICTS) {
      const m = this.mat(this.mats.grass().clone());
      m.color.set(GROUND_TINT[dist.id]).multiplyScalar(1.3);
      m.polygonOffset = true;
      m.polygonOffsetFactor = 2;
      m.polygonOffsetUnits = 2;
      const w = dist.x1 - dist.x0;
      const d = dist.z1 - dist.z0;
      const mesh = new THREE.Mesh(this.geo(metricGround(w, d, 8)), m);
      mesh.position.set(dist.cx, GROUND_Y, dist.cz);
      mesh.receiveShadow = true;
      mesh.name = `ground-${dist.id}`;
      this.root.add(mesh);
    }
  }

  // ------------------------------------------------------------------- roads ---
  /** Each road style gets its own paving; lines, medians, trees and lamps follow the style. */
  private buildRoads(): void {
    // Surfaces: one merged mesh per style (roads and crossings together).
    const byStyle = new Map<RoadStyleId, THREE.BufferGeometry[]>();
    const addRect = (st: RoadStyleId, cx: number, cz: number, w: number, d: number) => {
      const g = metricGround(w, d, st === 'cobble' ? 0.55 : ROAD_STYLES[st].surface === 'pavers' ? 1.2 : 2.5);
      g.translate(cx, 0, cz);
      byStyle.set(st, [...(byStyle.get(st) ?? []), g]);
    };
    for (const r of ROADS) {
      const b = roadRect(r);
      addRect(r.style, (b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2, b.x1 - b.x0, b.z1 - b.z0);
    }
    for (const c of JUNCTIONS) addRect(c.style, c.x, c.z, c.hx * 2, c.hz * 2);
    for (const [st, list] of byStyle) {
      const merged = this.geo(mergeGeometries(list, false));
      list.forEach((g) => g.dispose());
      const mesh = new THREE.Mesh(merged, this.surface(ROAD_STYLES[st]));
      mesh.receiveShadow = true;
      mesh.name = `road-${st}`;
      this.root.add(mesh);
    }

    // Painted lines: white, yellow and (in Innovation Park) glowing cyan, one mesh each.
    const paints = { white: new QuadBatch(), yellow: new QuadBatch(), glow: new QuadBatch(), median: new QuadBatch() };
    const lw = STREET.LANE_LINE_WIDTH;
    for (const r of ROADS) {
      const st = ROAD_STYLES[r.style];
      const ns = r.x0 === r.x1;
      const a = Math.min(ns ? r.z0 : r.x0, ns ? r.z1 : r.x1) + 1;
      const b = Math.max(ns ? r.z0 : r.x0, ns ? r.z1 : r.x1) - 1;
      if (b - a < 4) continue;
      const line = r.x0 === r.x1 ? r.x0 : r.z0;
      // Solid line along the road at `off` from its centre.
      const solid = (batch: QuadBatch, off: number, width: number, y = 0.004) => batch.strip(ns, line + off, a, b, width, y);
      const dashed = (batch: QuadBatch, off: number) => {
        for (let t = a + 6; t + 3 <= b - 6; t += 9) batch.strip(ns, line + off, t, t + 3, lw, 0.004);
      };
      if (st.median) {
        solid(paints.median, 0, st.median, 0.006); // the planted strip
        const lane = (st.half + st.median / 2) / 2;
        dashed(paints.white, lane);
        dashed(paints.white, -lane);
      } else if (st.centre === 'dash') dashed(paints.white, 0);
      else if (st.centre === 'double-yellow') {
        solid(paints.yellow, 0.18, 0.12);
        solid(paints.yellow, -0.18, 0.12);
      }
      if (st.edges === 'white') for (const s of [-1, 1]) solid(paints.white, s * (st.half - 0.35), 0.15);
      if (st.edges === 'glow') for (const s of [-1, 1]) solid(paints.glow, s * (st.half - 0.35), 0.22);
    }
    // Zebra crossings on every arm of a junction (painted roads only) and a stop line on the
    // way in (traffic keeps left: the stop line covers the left half of the arriving road).
    for (const c of JUNCTIONS) {
      const st = ROAD_STYLES[c.style];
      if (st.surface === 'pavers' || st.id === 'lane') continue;
      for (const arm of c.arms) {
        const s = arm === 'e' || arm === 's' ? 1 : -1;
        if (arm === 'e' || arm === 'w') {
          const x = c.x + s * (c.hx + 1.6);
          for (let k = -c.hz + 0.8; k <= c.hz - 1.2; k += 1.4) paints.white.rect(x - 1.2, c.z + k, x + 1.2, c.z + k + 0.7, 0.005);
          const sx = c.x + s * (c.hx + 3.6);
          const [z0, z1] = arm === 'e' ? [c.z + 0.2, c.z + c.hz - 0.4] : [c.z - c.hz + 0.4, c.z - 0.2];
          paints.white.rect(sx - 0.2, z0, sx + 0.2, z1, 0.005);
        } else {
          const z = c.z + s * (c.hz + 1.6);
          for (let k = -c.hx + 0.8; k <= c.hx - 1.2; k += 1.4) paints.white.rect(c.x + k, z - 1.2, c.x + k + 0.7, z + 1.2, 0.005);
          const sz = c.z + s * (c.hz + 3.6);
          const [x0, x1] = arm === 'n' ? [c.x + 0.2, c.x + c.hx - 0.4] : [c.x - c.hx + 0.4, c.x - 0.2];
          paints.white.rect(x0, sz - 0.2, x1, sz + 0.2, 0.005);
        }
      }
    }
    const paintMat = (m: THREE.MeshStandardMaterial, offset: number) => {
      m.polygonOffset = true;
      m.polygonOffsetFactor = offset;
      m.polygonOffsetUnits = offset;
      return m;
    };
    const glowMat = this.mat(new THREE.MeshStandardMaterial({ color: '#7fe8ff', emissive: new THREE.Color('#3fd8ff'), emissiveIntensity: 0.7, roughness: 0.4 }));
    this.glowMaterials.push(glowMat);
    const medianMat = this.mat(this.mats.grass().clone());
    medianMat.color.set('#a8d890');
    for (const [batch, m, name] of [
      [paints.white, paintMat(this.mat(this.mats.roadPaint('#f1efe8').clone()), -4), 'road-lines'],
      [paints.yellow, paintMat(this.mat(this.mats.roadPaint('#f2c230').clone()), -4), 'road-lines-yellow'],
      [paints.glow, paintMat(glowMat, -4), 'road-lines-glow'],
      [paints.median, paintMat(medianMat, -3), 'road-medians'],
    ] as const) {
      if (batch.empty) continue;
      const mesh = new THREE.Mesh(this.geo(batch.geometry()), m);
      mesh.receiveShadow = true;
      mesh.name = name;
      this.root.add(mesh);
    }

    this.buildRoadside();
    this.buildStreetNames();
  }

  /** The paving material of a road style (cached per style). */
  private surface(st: RoadStyle): THREE.MeshStandardMaterial {
    const base = st.surface === 'pavers' ? this.mats.pavers() : st.surface === 'concrete' ? this.mats.concrete(st.tint) : this.mats.asphalt();
    const m = this.mat(base.clone());
    if (st.surface === 'pavers') m.color.set(st.tint);
    if (st.surface === 'darkAsphalt') m.color.set('#8a8c94');
    m.polygonOffset = true;
    m.polygonOffsetFactor = -2;
    m.polygonOffsetUnits = -2;
    return m;
  }

  /** Height of the ground at a point: pavements and plot pads are raised to the curb. */
  private groundY(x: number, z: number): number {
    if (onPavement(x, z)) return PAD_TOP;
    const p = plotAt(x, z);
    return p && !p.street ? PAD_TOP : -0.03;
  }

  /** Trees and lamp posts along the roads, instanced per district so the far ones are culled. */
  private buildRoadside(): void {
    const rnd = mulberry32(77);
    const trunkGeo = this.geo(new THREE.CylinderGeometry(0.12, 0.2, 3.4, 6).translate(0, 1.7, 0));
    const crownGeo = this.geo(new THREE.IcosahedronGeometry(1, 1));
    const bark = this.mats.matte('#4a3b2c', 0.95);
    const leaves: Record<string, THREE.MeshStandardMaterial> = {};
    const leafOf = (c: string) => (leaves[c] ??= this.mat(new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, flatShading: true })));
    const LEAF: Partial<Record<RoadStyleId, string>> = { ring: '#4f7f3a', promenade: '#3f7a52', brick: '#5d8a34', lane: '#6a9a3a' };
    const lampKinds = {
      modern: { h: 6, head: new THREE.BoxGeometry(0.3, 0.12, 0.7).translate(0, 0, -0.3), color: '#ffe1b0' },
      tall: { h: 9, head: new THREE.BoxGeometry(0.34, 0.14, 1.0).translate(0, 0, -0.45), color: '#fff1d6' },
      lantern: { h: 3.4, head: new THREE.BoxGeometry(0.36, 0.5, 0.36).translate(0, 0.25, 0), color: '#ffc77a' },
      glow: { h: 5, head: new THREE.TorusGeometry(0.35, 0.06, 6, 20).rotateX(Math.PI / 2), color: '#7fe8ff' },
    } as const;
    type Bucket = { trunks: THREE.Matrix4[]; crowns: THREE.Matrix4[]; leaf: string; poles: Record<string, THREE.Matrix4[]>; heads: Record<string, THREE.Matrix4[]> };
    const buckets = new Map<string, Bucket>();
    const bucket = (d: string, leaf: string): Bucket => {
      const key = `${d}:${leaf}`;
      let b = buckets.get(key);
      if (!b) buckets.set(key, (b = { trunks: [], crowns: [], leaf, poles: {}, heads: {} }));
      return b;
    };
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const tree = (b: Bucket, x: number, z: number) => {
      const y = this.groundY(x, z);
      const sc = 0.85 + rnd() * 0.4;
      b.trunks.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(0, rnd() * 6, 0)), new THREE.Vector3(sc, sc, sc)));
      b.crowns.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y + 3.4 * sc + 1.1, z), q.setFromEuler(e.set(0, rnd() * 6, 0)), new THREE.Vector3(2.1 * sc, 1.8 * sc, 2.1 * sc)));
      this.physics.addStaticCylinder(new THREE.Vector3(x, y + 1.5, z), 1.5, 0.22);
    };
    const lamp = (b: Bucket, kind: keyof typeof lampKinds, x: number, z: number, faceYaw: number) => {
      const k = lampKinds[kind];
      const y = this.groundY(x, z);
      (b.poles[kind] ??= []).push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(1, k.h, 1)));
      (b.heads[kind] ??= []).push(new THREE.Matrix4().compose(new THREE.Vector3(x, y + k.h, z), q.setFromEuler(e.set(0, faceYaw, 0)), new THREE.Vector3(1, 1, 1)));
      this.physics.addStaticCylinder(new THREE.Vector3(x, y + k.h / 2, z), k.h / 2, 0.12);
    };
    for (const r of ROADS) {
      const st = ROAD_STYLES[r.style];
      const ns = r.x0 === r.x1;
      const a = Math.min(ns ? r.z0 : r.x0, ns ? r.z1 : r.x1) + 8;
      const b = Math.max(ns ? r.z0 : r.x0, ns ? r.z1 : r.x1) - 8;
      const line = ns ? r.x0 : r.z0;
      const P = (t: number, off: number): [number, number] => (ns ? [line + off, t] : [t, line + off]);
      const bk = bucket(r.district, LEAF[r.style] ?? '#4d7a3a');
      if (st.trees) {
        for (let t = a; t <= b; t += st.trees) {
          if (st.median) tree(bk, ...P(t, 0));
          else for (const s of [-1, 1]) tree(bk, ...P(t + (s > 0 ? st.trees / 2 : 0), s * (st.half + 1.4)));
        }
      }
      if (st.lamps) {
        let side = 1;
        for (let t = a + 4; t <= b; t += st.lamps) {
          const off = st.median ? 0 : side * (st.half + 0.6);
          // The head faces the road: towards −off.
          const yaw = ns ? (side > 0 ? Math.PI / 2 : -Math.PI / 2) : side > 0 ? 0 : Math.PI;
          lamp(bk, st.lampStyle, ...P(t + (st.median ? st.trees / 2 : 0), off), st.median ? 0 : yaw);
          side = -side;
        }
      }
    }
    const pole = this.geo(new THREE.CylinderGeometry(0.06, 0.09, 1, 8).translate(0, 0.5, 0));
    const metal = this.mats.darkMetal();
    const heads: Record<string, THREE.MeshStandardMaterial> = {};
    for (const [k, v] of Object.entries(lampKinds)) {
      heads[k] = this.mat(new THREE.MeshStandardMaterial({ color: '#2a2a2a', emissive: new THREE.Color(v.color), emissiveIntensity: 0.4 }));
      this.lampMaterials.push(heads[k]);
      this.geo(v.head);
    }
    const add = (g: THREE.BufferGeometry, m: THREE.Material, list: THREE.Matrix4[], shadow: boolean, name: string) => {
      if (!list.length) return;
      const inst = new THREE.InstancedMesh(g, m, list.length);
      list.forEach((mx, i) => inst.setMatrixAt(i, mx));
      inst.instanceMatrix.needsUpdate = true;
      inst.castShadow = shadow;
      inst.receiveShadow = true;
      inst.computeBoundingSphere();
      inst.name = name;
      this.root.add(inst);
    };
    for (const [key, b] of buckets) {
      add(trunkGeo, bark, b.trunks, true, `trees-${key}`);
      add(crownGeo, leafOf(b.leaf), b.crowns, true, `crowns-${key}`);
      for (const k of Object.keys(lampKinds) as (keyof typeof lampKinds)[]) {
        add(pole, metal, b.poles[k] ?? [], false, `lamp-poles-${key}`);
        add(lampKinds[k].head, heads[k], b.heads[k] ?? [], false, `lamp-heads-${key}`);
      }
    }
    this.roadsideCounts = { trees: [...buckets.values()].reduce((n, b) => n + b.trunks.length, 0), lamps: [...buckets.values()].reduce((n, b) => n + Object.values(b.poles).reduce((m, l) => m + l.length, 0), 0) };
  }

  /** A street-name sign at a corner of every crossing: one blade for each road. */
  private buildStreetNames(): void {
    const blade = this.geo(new THREE.PlaneGeometry(2.6, 0.5));
    const poleGeo = this.geo(new THREE.CylinderGeometry(0.05, 0.05, 3.4, 8).translate(0, 1.7, 0));
    const poles: THREE.Matrix4[] = [];
    const blades = new Map<string, { name: RoadName; mats: THREE.Matrix4[] }>();
    const addBlade = (name: RoadName, m: THREE.Matrix4) => {
      const e = blades.get(name.key) ?? { name, mats: [] };
      e.mats.push(m);
      blades.set(name.key, e);
    };
    const q = new THREE.Quaternion();
    for (const c of JUNCTIONS) {
      const x = c.x + c.hx + 1.2;
      const z = c.z + c.hz + 1.2;
      const y = this.groundY(x, z);
      poles.push(new THREE.Matrix4().makeTranslation(x, y, z));
      this.physics.addStaticCylinder(new THREE.Vector3(x, y + 1.7, z), 1.7, 0.08);
      // East–west road: a blade parallel to it (seen from that road), both faces readable.
      for (const back of [0, Math.PI]) {
        addBlade(c.ew, new THREE.Matrix4().compose(new THREE.Vector3(x - 1.3, y + 3.1, z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), back), new THREE.Vector3(1, 1, 1)));
        addBlade(c.ns, new THREE.Matrix4().compose(new THREE.Vector3(x, y + 2.5, z - 1.3), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2 + back), new THREE.Vector3(1, 1, 1)));
      }
    }
    const pm = new THREE.InstancedMesh(poleGeo, this.mats.darkMetal(), poles.length);
    poles.forEach((m, i) => pm.setMatrixAt(i, m));
    pm.computeBoundingSphere();
    pm.name = 'street-name-poles';
    this.root.add(pm);
    // All the names share one texture (an atlas, one cell per street) and one merged mesh: one
    // draw call for every blade in the city, however many streets there are.
    const list = [...blades.values()];
    const COLS = 4;
    const CW = 512;
    const CH = 100;
    const rows = Math.ceil(list.length / COLS);
    const atlas = this.tex(
      canvasTexture(CW * COLS, CH * rows, (ctx) => {
        list.forEach(({ name }, i) => {
          ctx.save();
          ctx.translate((i % COLS) * CW, Math.floor(i / COLS) * CH);
          ctx.fillStyle = '#1d5e3a';
          ctx.fillRect(0, 0, CW, CH);
          ctx.strokeStyle = '#f4f3ef';
          ctx.lineWidth = 4;
          ctx.strokeRect(5, 5, CW - 10, CH - 10);
          ctx.fillStyle = '#f4f3ef';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          fitText(ctx, name.en, CW / 2, 36, 470, 34);
          fitText(ctx, name.bn, CW / 2, 74, 470, 28, 600);
          ctx.restore();
        });
      }),
    );
    const parts: THREE.BufferGeometry[] = [];
    list.forEach(({ mats }, i) => {
      const u0 = (i % COLS) / COLS;
      const v1 = 1 - Math.floor(i / COLS) / rows;
      const v0 = v1 - 1 / rows;
      for (const m of mats) {
        const g = blade.clone();
        const uv = g.attributes.uv as THREE.BufferAttribute;
        for (let k = 0; k < uv.count; k++) uv.setXY(k, u0 + uv.getX(k) / COLS, v0 + uv.getY(k) * (v1 - v0));
        g.applyMatrix4(m);
        parts.push(g);
      }
    });
    if (parts.length) {
      const merged = this.geo(mergeGeometries(parts, false));
      parts.forEach((g) => g.dispose());
      const mesh = new THREE.Mesh(merged, this.mat(new THREE.MeshStandardMaterial({ map: atlas, roughness: 0.6 })));
      mesh.name = 'street-names';
      this.root.add(mesh);
    }
  }

  /** Lamps and glowing lines brighten as the sun sets. */
  setNightFactor(f: number): void {
    for (const m of this.lampMaterials) m.emissiveIntensity = 0.4 + f * 6;
    for (const m of this.glowMaterials) m.emissiveIntensity = 0.7 + f * 2.5;
  }

  // -------------------------------------------------------------------- pads ---
  private buildPads(): void {
    const half = 0.15;
    // Pads for every plot except Main Street's own (the street already has its paving).
    const sizes = new Map<string, Plot[]>();
    for (const p of PLOTS) {
      if (p.street) continue;
      const key = `${p.w}x${p.d}`;
      sizes.set(key, [...(sizes.get(key) ?? []), p]);
    }
    const up = new THREE.Vector3(0, 1, 0);
    const turn = new THREE.Quaternion();
    const one = new THREE.Vector3(1, 1, 1);
    const padMat = this.mat(this.mats.concrete('#d9d7d1').clone());
    // A rented plot's building floor sits exactly on the pad top: push the pad back so the floor always wins (no flicker).
    padMat.polygonOffset = true;
    padMat.polygonOffsetFactor = 2;
    padMat.polygonOffsetUnits = 2;
    const m4 = new THREE.Matrix4();
    for (const list of sizes.values()) {
      const g = this.geo(metricBox(list[0].w - 1, half * 2, list[0].d - 1, 3));
      const inst = new THREE.InstancedMesh(g, padMat, list.length);
      list.forEach((p, i) => {
        // The box is w along local x and d along local z; the plot's yaw turns it to face its street.
        m4.compose(new THREE.Vector3(p.x, PAD_TOP - half, p.z), turn.setFromAxisAngle(up, p.yaw), one);
        inst.setMatrixAt(i, m4);
        inst.setColorAt(i, color(p.status === 'available' ? '#e9f2e3' : '#e4e8ee'));
        const r = plotRect(p);
        this.physics.addStaticBox(new THREE.Vector3(p.x, PAD_TOP - half, p.z), new THREE.Vector3((r.x1 - r.x0 - 1) / 2, half, (r.z1 - r.z0 - 1) / 2));
      });
      inst.instanceMatrix.needsUpdate = true;
      inst.receiveShadow = true;
      inst.computeBoundingSphere();
      inst.name = 'plot-pads';
      this.root.add(inst);
    }

    // Every pavement, level with the pads, merged into one mesh (one draw call for the whole city).
    // In front of plots it reaches 0.5 m further, up to the inset pads, so no grass seam shows.
    const boxes: THREE.BufferGeometry[] = [];
    for (const r of PAVER_SURFACES) {
      const w = r.x1 - r.x0;
      const d = r.z1 - r.z0;
      if (w <= 0 || d <= 0) continue;
      const g = metricBox(w, half * 2, d, 2);
      g.translate((r.x0 + r.x1) / 2, PAD_TOP - half, (r.z0 + r.z1) / 2);
      boxes.push(g);
      this.physics.addStaticBox(new THREE.Vector3((r.x0 + r.x1) / 2, PAD_TOP - half, (r.z0 + r.z1) / 2), new THREE.Vector3(w / 2, half, d / 2));
    }
    const merged = this.geo(mergeGeometries(boxes, false));
    boxes.forEach((g) => g.dispose());
    const mesh = new THREE.Mesh(merged, this.mats.pavers());
    mesh.receiveShadow = true;
    mesh.name = 'pavements';
    this.root.add(mesh);
  }

  // ---------------------------------------------------------------- gateways ---
  private buildGateways(): void {
    const metal = this.mats.darkMetal();
    const postGeo = this.geo(new THREE.CylinderGeometry(0.32, 0.4, 10, 14).translate(0, 5, 0));
    const beamGeos = new Map<number, THREE.BoxGeometry>();
    const bannerGeo = this.geo(new THREE.PlaneGeometry(13, 2.95));
    const texOf = new Map<District['id'], THREE.CanvasTexture>();
    for (const gw of GATEWAYS) {
      const dist = districtById(gw.district);
      let tex = texOf.get(dist.id);
      if (!tex) {
        tex = this.tex(gatewayTexture(dist));
        texOf.set(dist.id, tex);
      }
      const bannerMat = this.mat(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, emissiveMap: tex, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.35 }));
      const g = new THREE.Group();
      g.position.set(gw.x, 0, gw.z);
      // Built for a road along x (posts at ±z); turned a quarter for a road along z.
      const ns = gw.axis === 'ns';
      if (ns) g.rotation.y = Math.PI / 2;
      for (const s of [-1, 1]) {
        const post = new THREE.Mesh(postGeo, metal);
        post.position.set(0, PAD_TOP, s * (gw.half + 1.6));
        post.castShadow = true;
        g.add(post);
        const o = s * (gw.half + 1.6);
        this.physics.addStaticCylinder(new THREE.Vector3(gw.x + (ns ? o : 0), PAD_TOP + 5, gw.z + (ns ? 0 : o)), 5, 0.4);
      }
      let beamGeo = beamGeos.get(gw.half);
      if (!beamGeo) beamGeos.set(gw.half, (beamGeo = this.geo(new THREE.BoxGeometry(0.5, 0.5, 2 * (gw.half + 1.6) + 1.2))));
      const beam = new THREE.Mesh(beamGeo, metal);
      beam.position.set(0, 9.7 + PAD_TOP, 0);
      g.add(beam);
      for (const s of [-1, 1]) {
        const banner = new THREE.Mesh(bannerGeo, bannerMat);
        banner.position.set(s * 0.28, 8.0 + PAD_TOP, 0);
        banner.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2;
        g.add(banner);
      }
      this.root.add(g);
    }
  }

  // --------------------------------------------------------------- perimeter ---
  /** A low wall round the edge of the world, with an invisible taller one behind it. */
  private buildPerimeter(): void {
    const H = WORLD.HALF;
    const wallMat = this.mats.concrete('#8c8a85');
    const t = 1.2;
    for (const [x, z, w, d] of [
      [0, -H - t / 2, WORLD.SIZE + 2 * t, t],
      [0, H + t / 2, WORLD.SIZE + 2 * t, t],
      [-H - t / 2, 0, t, WORLD.SIZE],
      [H + t / 2, 0, t, WORLD.SIZE],
    ] as const) {
      const mesh = new THREE.Mesh(this.geo(metricBox(w, 2.6, d, 3)), wallMat);
      mesh.position.set(x, 1.3 - 0.05, z);
      mesh.receiveShadow = true;
      this.root.add(mesh);
      this.physics.addStaticBox(new THREE.Vector3(x, 4, z), new THREE.Vector3(w / 2, 4, d / 2));
    }
  }

  // ------------------------------------------------------------------- signs ---
  private buildSignPool(): void {
    // Every free plot has a signboard: a plain board in the district's colour from afar,
    // and the full "Build here" text on the ones near the visitor (a small pool of canvases).
    const free = PLOTS.filter((p) => p.status === 'available');
    const postGeo = this.geo(new THREE.BoxGeometry(0.12, 2.4, 0.12).translate(0, 1.2, -0.1)); // behind the board, never over its text
    const blankGeo = this.geo(new THREE.BoxGeometry(3.2, 1.6, 0.06).translate(0, 2.6, -0.04));
    const boardGeo = this.geo(new THREE.PlaneGeometry(3.2, 1.6));
    const metal = this.mats.darkMetal();
    const posts = new THREE.InstancedMesh(postGeo, metal, free.length * 2);
    const blanks = new THREE.InstancedMesh(blankGeo, this.mat(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6 })), free.length);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    free.forEach((p, i) => {
      const at = signSpot(p);
      q.setFromAxisAngle(up, p.yaw);
      for (const [k, dx] of [[0, -1.4], [1, 1.4]] as const) {
        const off = new THREE.Vector3(dx, 0, 0).applyQuaternion(q);
        posts.setMatrixAt(i * 2 + k, m4.compose(new THREE.Vector3(at.x + off.x, PAD_TOP, at.z + off.z), q, new THREE.Vector3(1, 1, 1)));
      }
      blanks.setMatrixAt(i, m4.compose(new THREE.Vector3(at.x, PAD_TOP, at.z), q, new THREE.Vector3(1, 1, 1)));
      blanks.setColorAt(i, color(districtById(p.district).color).lerp(color('#10151b'), 0.35));
    });
    for (const inst of [posts, blanks]) {
      inst.instanceMatrix.needsUpdate = true;
      inst.castShadow = true;
      inst.computeBoundingSphere();
      this.root.add(inst);
    }
    posts.name = 'plot-sign-posts';
    blanks.name = 'plot-signboards';
    this.signPlots = free;
    this.signPosts = posts;
    this.signBlanks = blanks;
    for (let i = 0; i < posts.count; i++) this.signMatrices.push(posts.getMatrixAt(i, new THREE.Matrix4()).clone());
    for (let i = 0; i < blanks.count; i++) this.signMatrices.push(blanks.getMatrixAt(i, new THREE.Matrix4()).clone());
    this.signboardCount = free.length;
    for (let i = 0; i < SIGN_POOL; i++) {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 256;
      const tex = this.tex(new THREE.CanvasTexture(canvas));
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 8;
      const board = new THREE.Mesh(boardGeo, this.mat(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, emissiveMap: tex, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.18 })));
      board.position.y = 2.6;
      board.position.z = 0.005; // just in front of the plain board
      const group = new THREE.Group();
      group.add(board);
      group.visible = false;
      this.root.add(group);
      this.signs.push({ group, board, canvas, tex, plot: null });
    }
  }

  /** Shows signs in front of the free plots near the visitor. Cheap enough to call every frame. */
  update(at: THREE.Vector3, dt: number): void {
    this.signClock -= dt;
    if (this.signClock > 0) return;
    this.signClock = 0.4;
    const near = PLOTS.filter((p) => p.status === 'available')
      .map((p) => ({ p, d: Math.hypot(at.x - p.frontX, at.z - p.frontZ) }))
      .filter((e) => e.d < SIGN_RANGE)
      .sort((a, b) => a.d - b.d)
      .slice(0, SIGN_POOL)
      .map((e) => e.p);
    const wanted = new Set(near);
    for (const s of this.signs) {
      if (s.plot && !wanted.has(s.plot)) {
        s.plot = null;
        s.group.visible = false;
      }
    }
    const shown = new Set(this.signs.map((s) => s.plot));
    for (const p of near) {
      if (shown.has(p)) continue;
      const slot = this.signs.find((s) => !s.plot);
      if (!slot) break;
      slot.plot = p;
      drawSign(slot.canvas.getContext('2d')!, p);
      slot.tex.needsUpdate = true;
      const at = signSpot(p);
      slot.group.position.set(at.x, PAD_TOP, at.z);
      slot.group.rotation.y = p.yaw;
      slot.group.visible = true;
    }
  }

  /**
   * After plots were rented or freed (City Center, live): signboards only on free plots, and the
   * sky-view plot colours.
   */
  refreshPlots(): void {
    const posts = this.signPosts;
    const blanks = this.signBlanks;
    if (posts && blanks) {
      const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
      let shown = 0;
      this.signPlots.forEach((p, i) => {
        const free = p.status === 'available';
        if (free) shown++;
        posts.setMatrixAt(i * 2, free ? this.signMatrices[i * 2] : hidden);
        posts.setMatrixAt(i * 2 + 1, free ? this.signMatrices[i * 2 + 1] : hidden);
        blanks.setMatrixAt(i, free ? this.signMatrices[posts.count + i] : hidden);
      });
      posts.instanceMatrix.needsUpdate = true;
      blanks.instanceMatrix.needsUpdate = true;
      this.signboardCount = shown;
    }
    if (this.plotOverlay) {
      PLOTS.forEach((p, i) => this.plotOverlay!.setColorAt(i, plotColour(p)));
      this.plotOverlay.instanceColor!.needsUpdate = true;
    }
    this.signClock = 0; // the near signs follow on the next update
  }

  /** Plots that currently have a sign (for tests). */
  get visibleSigns(): string[] {
    return this.signs.filter((s) => s.plot).map((s) => s.plot!.id);
  }

  // --------------------------------------------------------------- sky overlay ---
  private buildOverlay(): void {
    const flat = (w: number, d: number) => this.geo(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2));
    const basic = (c: string, opacity: number) =>
      this.mat(new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }));

    // District colours.
    for (const dist of DISTRICTS) {
      const m = new THREE.Mesh(flat(dist.x1 - dist.x0, dist.z1 - dist.z0), basic(dist.color, 0.16));
      m.position.set(dist.cx, 0.3, dist.cz);
      m.renderOrder = 1;
      this.skyOverlay.add(m);
    }

    // District borders (kept a few pixels wide whatever the zoom: see setSkyView).
    const lineMat = basic('#ffffff', 0.55);
    for (const [x, z, alongX] of [
      [0, -DISTRICT_EDGE, true],
      [0, DISTRICT_EDGE, true],
      [-DISTRICT_EDGE, 0, false],
      [DISTRICT_EDGE, 0, false],
    ] as const) {
      const m = new THREE.Mesh(this.geo(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), lineMat);
      m.position.set(x, 0.34, z);
      m.userData.alongX = alongX;
      m.renderOrder = 2;
      this.borders.push(m);
      this.skyOverlay.add(m);
    }

    // Plots: green when free, the brand's colour when taken.
    const quad = this.geo(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
    const inst = new THREE.InstancedMesh(quad, basic('#ffffff', 0.78), PLOTS.length);
    const m4 = new THREE.Matrix4();
    PLOTS.forEach((p, i) => {
      const r = plotRect(p);
      m4.compose(new THREE.Vector3(p.x, 0.36, p.z), new THREE.Quaternion(), new THREE.Vector3(r.x1 - r.x0 - 1.5, 1, r.z1 - r.z0 - 1.5));
      inst.setMatrixAt(i, m4);
      inst.setColorAt(i, plotColour(p));
    });
    this.plotOverlay = inst;
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    inst.renderOrder = 3;
    this.skyOverlay.add(inst);

    // Selected plot.
    const fill = new THREE.Mesh(quad, basic('#ffffff', 0.5));
    fill.renderOrder = 4;
    const outline = new THREE.LineLoop(
      this.geo(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, 0, -0.5), new THREE.Vector3(0.5, 0, 0.5), new THREE.Vector3(-0.5, 0, 0.5)])),
      this.mat(new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, depthTest: false, toneMapped: false })),
    );
    outline.renderOrder = 5;
    this.selection.add(fill, outline);
    this.selection.visible = false;
    this.selection.position.y = 0.4;

    // "You are here": a ring and an arrow that always read at any zoom (drawn over everything).
    const markMat = (c: string) => this.mat(new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false, toneMapped: false }));
    const ring = new THREE.Mesh(this.geo(new THREE.RingGeometry(0.85, 1, 48).rotateX(-Math.PI / 2)), markMat('#ffffff'));
    const dot = new THREE.Mesh(this.geo(new THREE.CircleGeometry(0.62, 32).rotateX(-Math.PI / 2)), markMat('#38c6f4'));
    // Arrow pointing along −z (the way the visitor looks at yaw 0).
    const arrow = new THREE.Mesh(this.geo(new THREE.ConeGeometry(0.34, 0.9, 3).rotateX(-Math.PI / 2).translate(0, 0, -0.35)), markMat('#ffffff'));
    for (const m of [ring, dot, arrow]) m.renderOrder = 10;
    this.marker.add(ring, dot, arrow);
    this.marker.position.y = 0.5;
  }

  /** Called every frame in the sky view: keeps lines and the marker the same size on screen. */
  setSkyView(on: boolean, dist = 400): void {
    this.skyOverlay.visible = on;
    if (!on) return;
    const line = Math.max(2, dist * 0.004);
    for (const b of this.borders) b.scale.set(b.userData.alongX ? WORLD.SIZE : line, 1, b.userData.alongX ? line : WORLD.SIZE);
    this.marker.scale.setScalar(Math.max(4, dist * 0.022));
  }

  setMarker(x: number, z: number, yaw: number): void {
    this.marker.position.set(x, 0.5, z);
    this.marker.rotation.y = yaw;
    this.markerRing.rotation.y = -yaw; // the ring is round: nothing to show
  }

  highlight(plot: Plot | null, point?: { x: number; z: number }): void {
    if (plot) {
      this.selection.visible = true;
      const r = plotRect(plot);
      this.selection.position.set(plot.x, 0.4, plot.z);
      this.selection.scale.set(r.x1 - r.x0 + 2, 1, r.z1 - r.z0 + 2);
      this.selectionFill.visible = true;
    } else if (point) {
      this.selection.visible = true;
      this.selection.position.set(point.x, 0.4, point.z);
      this.selection.scale.set(18, 1, 18);
      this.selectionFill.visible = false;
    } else this.selection.visible = false;
  }

  dispose(): void {
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
    this.textures.forEach((t) => t.dispose());
    this.root.removeFromParent();
    this.skyOverlay.removeFromParent();
  }
}
