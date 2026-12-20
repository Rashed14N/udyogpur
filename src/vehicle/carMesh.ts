/**
 * Builds a true 3D sculpted car model from its side outline (carProfiles.ts) with zero external assets.
 *
 * Instead of a flat extruded slab, both the lower body (tub) and the glasshouse (cabin) are built
 * as **closed 3D lofted meshes**:
 *   - Plan-view taper: rounded narrower front & rear bumper corners, flared wheel-arch shoulders
 *   - Tumblehome cross-section: tucked-in lower rocker, convex door belly, inward-leaning upper body
 *     and tapered cabin glasshouse (windshield & side windows angle inward like a real car)
 *   - Domed crown across hood, trunk and roof so sunlight sweeps smoothly across every surface
 *
 * Keeps draw calls lean (~12 per car) by merging geometry per material.
 * The model faces −z, like the walking camera.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { CarSpec } from '../config/cars';
import { profileOf, type Pt } from './carProfiles';

/** Strip a geometry down to position + normal (+ optional vertex colour), non-indexed, so everything merges. */
function plain(g: THREE.BufferGeometry, colour?: THREE.ColorRepresentation): THREE.BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g;
  if (out !== g) g.dispose();
  out.deleteAttribute('uv');
  out.deleteAttribute('uv1');
  out.clearGroups();
  if (colour !== undefined) {
    const c = new THREE.Color(colour);
    const n = out.getAttribute('position').count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      arr[i * 3] = c.r;
      arr[i * 3 + 1] = c.g;
      arr[i * 3 + 2] = c.b;
    }
    out.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  }
  return out;
}

/** Smooth Catmull-Rom resample of a closed 2D outline (returns evenly-spaced loop points). */
function sampleLoop(pts: readonly Pt[], samples = 36): Pt[] {
  const v = pts.map(([x, y]) => new THREE.Vector2(x, y));
  const curve = new THREE.SplineCurve([...v, v[0]]);
  return curve.getPoints(samples).slice(0, samples).map((p) => [p.x, p.y] as Pt);
}

/**
 * Compute top (yTop) & bottom (yBot) height of a 2D outline at longitudinal position x.
 */
function verticalSpanAt(loop: readonly Pt[], x: number): [number, number] {
  const ys: number[] = [];
  const n = loop.length;
  for (let i = 0; i < n; i++) {
    const [x1, y1] = loop[i];
    const [x2, y2] = loop[(i + 1) % n];
    if ((x1 <= x && x <= x2) || (x2 <= x && x <= x1)) {
      const dx = x2 - x1;
      if (Math.abs(dx) < 1e-6) {
        ys.push(y1, y2);
      } else {
        const t = (x - x1) / dx;
        if (t >= 0 && t <= 1) ys.push(y1 + (y2 - y1) * t);
      }
    }
  }
  if (!ys.length) {
    // Fallback to nearest point.
    let best = loop[0];
    let bestD = Infinity;
    for (const p of loop) {
      const d = Math.abs(p[0] - x);
      if (d < bestD) { bestD = d; best = p; }
    }
    return [best[1], best[1]];
  }
  return [Math.min(...ys), Math.max(...ys)];
}

/** Smooth Gaussian bump helper for rounded wheel-arch shoulders. */
const bump = (x: number, center: number, sigma: number): number => {
  const d = (x - center) / sigma;
  return Math.exp(-d * d);
};

interface LoftOpts {
  /** Max full width at mid-body shoulder. */
  width: number;
  /** Full car length (for plan-view bumper taper). */
  length: number;
  /** Axle x positions (for fender flares). */
  wheelX: readonly number[];
  /** Number of longitudinal slices. */
  slices: number;
  /** Number of vertical profile rings on each side (bottom → top). */
  rings: number;
  /** How much narrower the top edge is compared to mid-body (tumblehome). */
  topTaper: number;
  /** How much narrower the bottom rocker edge is compared to mid-body. */
  botTaper: number;
  /** How convex the side wall bulges outward at the waist (0 = flat, 0.08 = muscular). */
  sideBulge: number;
  /** Dome height added across the top surface (hood/roof crown). */
  crownTop: number;
  /** How strongly the front/rear bumper tips curve inward in plan view. */
  endTaper: number;
  /** Strength of flared wheel-arch shoulder bulge. */
  fenderFlare: number;
  /** Vertical clearance ratio factor (for cabin vs tub). */
  isCabin?: boolean;
}

/**
 * Generates a true closed, smooth 3D lofted shell facing −z (car x→−z, car lat→+x).
 */
function loftBody(outline: readonly Pt[], opts: LoftOpts): THREE.BufferGeometry {
  const loop = sampleLoop(outline, 40);
  const xs = loop.map((p) => p[0]);
  const xMin = Math.min(...xs);
  const xMax = Math.max(...xs);
  const spanLen = Math.max(0.1, xMax - xMin);

  // Number of points around the closed cross-section ring (bottom → right side → top crown → left side → back to bottom).
  const sideN = opts.rings; // bottom..top along right
  const topN = 6;           // right shoulder..left shoulder across top
  const ringPts = sideN * 2 + topN; // closed loop without duplicating start

  const positions: number[] = [];
  const indices: number[] = [];

  const halfLen = opts.length / 2;

  // Plan-view width multiplier at longitudinal coordinate x.
  const widthFactorAt = (x: number): number => {
    // Rounded bumper taper at very front & rear.
    const u = Math.min(1, Math.abs(x) / Math.max(0.1, halfLen));
    const endCurve = 1 - opts.endTaper * Math.pow(Math.max(0, (u - 0.62) / 0.38), 2.1);
    // Subtle fender flare over each axle.
    let flare = 0;
    if (!opts.isCabin) {
      for (const wx of opts.wheelX) flare = Math.max(flare, bump(x, wx, 0.56));
    }
    // Slight cabin plan-view taper at windshield & rear window.
    let cabTaper = 1;
    if (opts.isCabin) {
      const cu = Math.min(1, Math.abs(x - (xMin + xMax) / 2) / (spanLen / 2));
      cabTaper = 1 - 0.1 * cu * cu;
    }
    return Math.max(0.42, endCurve * cabTaper + opts.fenderFlare * flare);
  };

  for (let s = 0; s <= opts.slices; s++) {
    // Slight cosine spacing packs more slices at the rounded front & rear bumpers!
    const tRaw = s / opts.slices;
    const tCos = 0.5 - 0.5 * Math.cos(tRaw * Math.PI);
    const x = xMin + tCos * spanLen;
    const [yBot, yTop] = verticalSpanAt(loop, x);
    const h = Math.max(0.02, yTop - yBot);
    const wf = widthFactorAt(x);
    const hw = (opts.width / 2) * wf;

    // 1. Right side: bottom (v=0) → top shoulder (v=1)
    for (let r = 0; r < sideN; r++) {
      const v = r / (sideN - 1);
      const y = yBot + v * h;
      const taper = opts.botTaper * (1 - v) + opts.topTaper * v;
      // Convex door/fender bulge peaking near v=0.45.
      const bulge = opts.sideBulge * Math.sin(v * Math.PI);
      const z = hw * (taper + bulge);
      // Convert car (x fwd, y up, z right) → Three.js (lat=+x, y up, −fwd=z)
      positions.push(z, y, -x);
    }

    // 2. Top crown: right shoulder → center → left shoulder (excluding duplicate endpoints)
    for (let k = 1; k < topN; k++) {
      const u = k / topN; // 0 (right) → 1 (left)
      const latFrac = 1 - 2 * u; // +1 → -1
      const z = hw * opts.topTaper * latFrac;
      const crown = opts.crownTop * (1 - latFrac * latFrac);
      positions.push(z, yTop + crown, -x);
    }

    // 3. Left side: top shoulder (v=1) → bottom (v=0)
    for (let r = sideN - 1; r >= 0; r--) {
      const v = r / (sideN - 1);
      const y = yBot + v * h;
      const taper = opts.botTaper * (1 - v) + opts.topTaper * v;
      const bulge = opts.sideBulge * Math.sin(v * Math.PI);
      const z = -hw * (taper + bulge);
      positions.push(z, y, -x);
    }

    // Wait: count was sideN + (topN - 1) + sideN = ringPts - 1
  }

  // Exact stride per slice.
  const stride = sideN * 2 + (topN - 1);

  // Stitch quads between consecutive slices.
  for (let s = 0; s < opts.slices; s++) {
    const a = s * stride;
    const b = (s + 1) * stride;
    for (let i = 0; i < stride; i++) {
      const next = (i + 1) % stride;
      const i0 = a + i;
      const i1 = a + next;
      const i2 = b + next;
      const i3 = b + i;
      indices.push(i0, i2, i1, i0, i3, i2);
    }
  }

  // Close rear cap (s=0) & front cap (s=slices) with center fan vertices.
  const addCap = (sliceIdx: number, flip: boolean) => {
    const base = sliceIdx * stride;
    let cx = 0, cy = 0, cz = 0;
    for (let i = 0; i < stride; i++) {
      cx += positions[(base + i) * 3];
      cy += positions[(base + i) * 3 + 1];
      cz += positions[(base + i) * 3 + 2];
    }
    cx /= stride; cy /= stride; cz /= stride;
    const centerIdx = positions.length / 3;
    positions.push(cx, cy, cz);
    for (let i = 0; i < stride; i++) {
      const next = (i + 1) % stride;
      if (flip) indices.push(centerIdx, base + next, base + i);
      else indices.push(centerIdx, base + i, base + next);
    }
  };
  addCap(0, false);
  addCap(opts.slices, true);

  // Suppress unused variable notice if any.
  void ringPts;

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return plain(g);
}

/** Box centred at (fwd, y, lat) in car terms: fwd forward, lat right. */
function box(fwd: number, y: number, lat: number, len: number, h: number, wid: number, colour?: THREE.ColorRepresentation): THREE.BufferGeometry {
  return plain(new THREE.BoxGeometry(wid, h, len).translate(lat, y, -fwd), colour);
}

/** Cylinder aligned along the axle (left-right, x-axis). */
function axleCyl(fwd: number, y: number, lat: number, rTop: number, rBot: number, width: number, segs = 16, colour?: THREE.ColorRepresentation): THREE.BufferGeometry {
  return plain(new THREE.CylinderGeometry(rTop, rBot, width, segs).rotateZ(Math.PI / 2).translate(lat, y, -fwd), colour);
}

/** Cylinder pointing forward-back (z-axis, e.g. exhaust pipes). */
function pipeCyl(fwd: number, y: number, lat: number, r: number, len: number, segs = 12, colour?: THREE.ColorRepresentation): THREE.BufferGeometry {
  return plain(new THREE.CylinderGeometry(r, r, len, segs).rotateX(Math.PI / 2).translate(lat, y, -fwd), colour);
}

const merge = (list: THREE.BufferGeometry[]): THREE.BufferGeometry => {
  const g = mergeGeometries(list, false);
  for (const x of list) x.dispose();
  return g;
};

/** Soft radial ground contact shadow texture (generated once and shared). */
let sharedShadowTex: THREE.CanvasTexture | null = null;
function contactShadowTexture(): THREE.CanvasTexture {
  if (sharedShadowTex) return sharedShadowTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 14, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0,0,0,0.72)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.36)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  sharedShadowTex = new THREE.CanvasTexture(c);
  sharedShadowTex.colorSpace = THREE.SRGBColorSpace;
  return sharedShadowTex;
}

export interface Wheel {
  pivot: THREE.Group;
  mesh: THREE.Mesh;
  front: boolean;
}

export class CarModel {
  readonly group = new THREE.Group();
  readonly body = new THREE.Group();
  readonly wheels: Wheel[] = [];
  readonly eye = new THREE.Vector3();

  private readonly paint: THREE.MeshPhysicalMaterial;
  private readonly rearLights: THREE.MeshBasicMaterial;
  private readonly geos: THREE.BufferGeometry[] = [];
  private readonly mats: THREE.Material[] = [];
  private spin = 0;
  private roll = 0;
  private pitch = 0;

  constructor(readonly spec: CarSpec, colour: string = spec.colour) {
    const L = spec.length;
    const W = spec.width;
    const R = spec.wheelRadius;
    const p = profileOf(spec);
    const gl = W - 0.14;
    const nose = p.tub[4]?.[1] ?? p.tub[2][1];
    const tail = p.tub[p.tub.length - 3]?.[1] ?? p.tub[p.tub.length - 1][1];
    const xBase = p.cabin[0][0];
    const lastBase = p.cabin[p.cabin.length - 1][0];
    const roofLen = p.roofX[1] - p.roofX[0];
    const roofMid = (p.roofX[0] + p.roofX[1]) / 2;
    const isCng = spec.style === 'cng';
    const isEv = spec.engine === 'ev';
    const isSport = spec.style === 'super' || spec.style === 'coupe';
    const isTall = spec.style === 'suv' || spec.style === 'van' || spec.style === 'pickup' || isCng;

    const paint: THREE.BufferGeometry[] = [];
    const trim: THREE.BufferGeometry[] = [];
    const chrome: THREE.BufferGeometry[] = [];
    const glass: THREE.BufferGeometry[] = [];
    const front: THREE.BufferGeometry[] = [];
    const rear: THREE.BufferGeometry[] = [];
    const plates: THREE.BufferGeometry[] = [];
    const screen: THREE.BufferGeometry[] = [];

    // --- 1. True 3D sculpted lofted body (tub) & tapered tumblehome glasshouse (cabin) ---
    paint.push(loftBody(p.tub, {
      width: W,
      length: L,
      wheelX: p.wheelX,
      slices: 26,
      rings: 7,
      botTaper: isSport ? 0.9 : 0.92,
      topTaper: isSport ? 0.92 : 0.95,
      sideBulge: isSport ? 0.085 : isTall ? 0.045 : 0.065,
      crownTop: isSport ? 0.035 : 0.025,
      endTaper: isCng ? 0.24 : isSport ? 0.2 : 0.16,
      fenderFlare: isCng ? 0.02 : isSport ? 0.065 : spec.style === 'suv' || spec.style === 'pickup' ? 0.055 : 0.04,
    }));

    glass.push(loftBody(p.cabin, {
      width: gl,
      length: L,
      wheelX: p.wheelX,
      slices: 18,
      rings: 6,
      botTaper: 0.97,
      topTaper: isTall ? 0.86 : isSport ? 0.74 : 0.8,
      sideBulge: 0.03,
      crownTop: 0.032,
      endTaper: 0.08,
      fenderFlare: 0,
      isCabin: true,
    }));

    // Domed painted roof cap sitting snugly on top of the tapered glasshouse.
    const roofW = gl * (isTall ? 0.86 : isSport ? 0.75 : 0.81);
    const roofH = 0.065;
    const roofCap = plain(
      new THREE.BoxGeometry(roofW, roofH, roofLen + 0.14).translate(0, p.roofY - roofH / 2 + 0.015, -roofMid),
    );
    if (isCng) trim.push(roofCap);
    else paint.push(roofCap);

    // --- 2. Wheel arches / flared fenders & dark wheel wells ---
    const archR = R + 0.072;
    const axleXs = spec.wheels === 3
      ? [{ x: spec.wheelbase / 2, sides: [0] }, { x: -spec.wheelbase / 2, sides: [-1, 1] }]
      : [{ x: spec.wheelbase / 2, sides: [-1, 1] }, { x: -spec.wheelbase / 2, sides: [-1, 1] }];
    for (const ax of axleXs) {
      for (const s of ax.sides) {
        const lat = s === 0 ? 0 : s * (W / 2 - 0.005);
        if (s !== 0) {
          trim.push(axleCyl(ax.x, R + 0.015, s * (W / 2 - 0.15), archR - 0.005, archR - 0.005, 0.28, 16));
          if (!isCng) {
            const fenderGeo = new THREE.TorusGeometry(archR, spec.style === 'suv' || spec.style === 'pickup' ? 0.048 : 0.032, 7, 16, Math.PI);
            fenderGeo.rotateY(Math.PI / 2);
            fenderGeo.translate(lat, R + 0.015, -ax.x);
            (spec.style === 'suv' || spec.style === 'pickup' ? trim : paint).push(plain(fenderGeo));
          }
        }
      }
    }

    // --- 3. Lower aero, side skirts, grille & chrome exhaust ---
    const skirtY = p.clearance + 0.055;
    for (const s of [-1, 1]) {
      trim.push(box(0, skirtY, s * (W / 2 - 0.02), spec.wheelbase - R * 1.65, 0.095, 0.06));
    }
    trim.push(box(L / 2 - 0.04, p.clearance + 0.06, 0, 0.2, 0.1, W * 0.78));
    trim.push(box(-L / 2 + 0.04, p.clearance + 0.075, 0, 0.2, 0.12, W * 0.78));
    if (!isEv && !isCng) {
      const grY = (p.clearance + nose) / 2 + 0.02;
      const grH = Math.max(0.11, (nose - p.clearance) * 0.34);
      trim.push(box(L / 2 + 0.005, grY, 0, 0.08, grH, W * 0.5));
      chrome.push(box(L / 2 + 0.046, grY + grH * 0.18, 0, 0.018, 0.022, W * 0.46));
      if (spec.style === 'suv' || spec.style === 'pickup') {
        chrome.push(box(L / 2 + 0.046, grY - grH * 0.14, 0, 0.018, 0.022, W * 0.46));
      }
    } else if (isEv) {
      trim.push(box(L / 2, p.clearance + 0.1, 0, 0.07, 0.08, W * 0.46));
    }

    if (!isEv) {
      const exPos = isCng ? [0] : isSport ? [-0.38, 0.38] : [W * 0.26];
      for (const ex of exPos) {
        chrome.push(pipeCyl(-L / 2 - 0.03, p.clearance + 0.095, ex, isSport ? 0.048 : 0.036, 0.16, 12));
        trim.push(pipeCyl(-L / 2 - 0.105, p.clearance + 0.095, ex, isSport ? 0.034 : 0.025, 0.02, 10));
      }
    }

    // --- 4. Pillars, door handles, side mirrors, wipers & shark-fin antenna ---
    const pillarH = p.roofY - 0.05 - p.beltY;
    if (!isCng) {
      if (['hatch', 'sedan', 'coupe', 'suv', 'taxi', 'pickup', 'van'].includes(spec.style)) {
        trim.push(box((xBase + lastBase) / 2 - 0.04, p.beltY + pillarH / 2, 0, 0.075, pillarH, gl * 0.92));
      }
      for (const s of [-1, 1]) {
        const mirrorLat = s * (W / 2 + 0.085);
        trim.push(box(xBase + 0.04, p.beltY + 0.08, s * (W / 2 + 0.015), 0.08, 0.038, 0.11));
        paint.push(box(xBase + 0.05, p.beltY + 0.1, mirrorLat, 0.14, 0.095, 0.115));
        chrome.push(box(xBase - 0.015, p.beltY + 0.1, mirrorLat, 0.015, 0.075, 0.085));
        const hLen = isEv ? 0.18 : 0.14;
        const hMat = isEv ? trim : chrome;
        hMat.push(box(xBase - 0.58, p.beltY - 0.1, s * (W / 2 + 0.005), hLen, 0.03, 0.035));
        if (['sedan', 'suv', 'hatch', 'taxi', 'van'].includes(spec.style)) {
          hMat.push(box(xBase - 1.5, p.beltY - 0.1, s * (W / 2 + 0.005), hLen, 0.03, 0.035));
        }
      }
      for (const wl of [-0.26, 0.22]) {
        trim.push(plain(new THREE.BoxGeometry(0.42, 0.018, 0.025).rotateZ(0.08).translate(wl, p.beltY + 0.03, -(xBase + 0.04))));
      }
      if (spec.style !== 'pickup') {
        trim.push(plain(new THREE.ConeGeometry(0.055, 0.12, 4).scale(0.45, 1, 1.4).translate(0, p.roofY + 0.055, -(p.roofX[0] + 0.22))));
      }
    }

    // --- 5. Headlights (housing + DRL/LED), taillights (housing + LED bar) & license plates ---
    const lightY = nose - 0.07;
    if (isCng) {
      chrome.push(pipeCyl(L / 2 + 0.01, p.clearance + 0.42, 0, 0.11, 0.08, 16));
      front.push(pipeCyl(L / 2 + 0.045, p.clearance + 0.42, 0, 0.09, 0.02, 16, '#fff7dc'));
      for (const s of [-1, 1]) {
        rear.push(box(-L / 2 + 0.02, tail - 0.12, s * (W / 2 - 0.19), 0.08, 0.09, 0.18, '#ff3b30'));
        trim.push(box(-0.08, p.beltY + 0.18, s * (W / 2 - 0.02), L * 0.54, 0.035, 0.035));
      }
      paint.push(box(L / 2 - 0.18, R + 0.22, 0, 0.4, 0.12, 0.24));
    } else {
      for (const s of [-1, 1]) {
        const hW = spec.style === 'super' ? 0.38 : 0.32;
        const hH = spec.style === 'super' ? 0.068 : 0.1;
        const hLat = s * (W * 0.31);
        trim.push(box(L / 2 - 0.03, lightY, hLat, 0.12, hH + 0.025, hW + 0.04));
        front.push(box(L / 2 + 0.025, lightY + 0.005, hLat, 0.022, hH * 0.72, hW * 0.88, '#fff6df'));
        front.push(box(L / 2 + 0.03, lightY - hH * 0.35, hLat, 0.018, 0.02, hW * 0.94, '#ffffff'));
        front.push(box(L / 2 + 0.012, lightY, s * (W * 0.41), 0.04, hH * 0.55, 0.055, '#ffaa22'));

        const tLat = s * (W * 0.3);
        trim.push(box(-L / 2 + 0.02, tail - 0.11, tLat, 0.1, 0.12, 0.36));
        rear.push(box(-L / 2 - 0.028, tail - 0.11, tLat, 0.022, 0.078, 0.32, '#ff2d20'));
        front.push(box(-L / 2 - 0.03, tail - 0.135, s * (W * 0.22), 0.018, 0.025, 0.08, '#eef4ff'));
      }
      if (spec.style === 'super' || isEv) {
        rear.push(box(-L / 2 - 0.028, tail - 0.11, 0, 0.02, 0.03, W * 0.68, '#ff2d20'));
      }
    }

    const plateCol = spec.style === 'taxi' ? '#ffd942' : '#f1f2ec';
    trim.push(box(L / 2 + 0.028, p.clearance + 0.2, 0, 0.025, 0.12, 0.44));
    plates.push(box(L / 2 + 0.04, p.clearance + 0.2, 0, 0.012, 0.095, 0.4, plateCol));
    trim.push(box(-L / 2 - 0.028, p.clearance + 0.3, 0, 0.025, 0.12, 0.44));
    plates.push(box(-L / 2 - 0.04, p.clearance + 0.3, 0, 0.012, 0.095, 0.4, plateCol));

    // --- 6. Interior cabin (seats + headrests, dashboard, infotainment screen, steering wheel) ---
    const seatY = p.beltY + 0.09;
    const frontSeat = xBase - 0.9;
    const driverLat = isCng ? 0 : 0.36;
    for (const s of isCng ? [0] : [-1, 1]) {
      trim.push(box(frontSeat, seatY, s * 0.36, 0.45, 0.38, isCng ? 0.65 : 0.42));
      trim.push(box(frontSeat - 0.14, seatY + 0.28, s * 0.36, 0.13, 0.18, 0.22));
    }
    if (!['cng', 'pod', 'super'].includes(spec.style)) {
      trim.push(box(frontSeat - 0.74, seatY, 0, 0.42, 0.36, W * 0.62));
    }
    trim.push(box(xBase - 0.22, p.beltY + 0.05, 0, 0.34, 0.16, W * 0.72));
    screen.push(box(xBase - 0.39, p.beltY + 0.13, 0, 0.025, 0.085, 0.2, '#4cc9f0'));
    trim.push(plain(new THREE.TorusGeometry(0.15, 0.019, 8, 18).rotateX(-Math.PI / 2.6).translate(driverLat, p.beltY + 0.22, -(xBase - 0.54))));
    trim.push(box(xBase - 0.47, p.beltY + 0.18, driverLat, 0.16, 0.045, 0.055));
    if (!isCng) trim.push(box(p.roofX[1] - 0.08, p.roofY - 0.13, 0, 0.04, 0.05, 0.17));

    // --- 7. Style-specific signature extras ---
    switch (spec.style) {
      case 'super': {
        paint.push(box(-L / 2 + 0.26, tail + 0.32, 0, 0.34, 0.048, W - 0.14));
        for (const s of [-1, 1]) {
          trim.push(box(-L / 2 + 0.26, tail + 0.16, s * (W / 2 - 0.42), 0.1, 0.3, 0.05));
          paint.push(box(-L / 2 + 0.26, tail + 0.32, s * (W / 2 - 0.07), 0.38, 0.15, 0.025));
        }
        for (const fin of [-0.42, -0.14, 0.14, 0.42]) {
          trim.push(box(-L / 2 - 0.02, p.clearance + 0.08, fin, 0.14, 0.12, 0.025));
        }
        break;
      }
      case 'coupe': {
        paint.push(box(-L / 2 + 0.16, tail + 0.08, 0, 0.2, 0.065, W * 0.72));
        break;
      }
      case 'taxi': {
        trim.push(box(roofMid, p.roofY + 0.02, 0, 0.24, 0.04, 0.56));
        front.push(box(roofMid, p.roofY + 0.085, 0, 0.26, 0.11, 0.68, '#fff0a6'));
        trim.push(box(roofMid, p.roofY + 0.145, 0, 0.22, 0.02, 0.4));
        break;
      }
      case 'pickup': {
        const bedX = p.tub[p.tub.length - 4][0];
        const bedLen = bedX + L / 2;
        trim.push(box(-L / 2 + bedLen / 2, tail + 0.02, 0, Math.max(0.5, bedLen - 0.2), 0.02, W * 0.72));
        for (const s of [-1, 1]) {
          chrome.push(box(bedX - 0.1, p.beltY + 0.28, s * (W * 0.38), 0.06, 0.54, 0.06));
        }
        chrome.push(box(bedX - 0.1, p.beltY + 0.55, 0, 0.06, 0.06, W * 0.76));
        break;
      }
      case 'van': {
        trim.push(box(L * 0.08, p.beltY - 0.06, 0, 1.6, 0.042, W + 0.01));
        for (const s of [-1, 1]) front.push(box(L / 2 + 0.02, p.clearance + 0.18, s * (W * 0.3), 0.02, 0.06, 0.12, '#fff4cf'));
        break;
      }
      case 'pod': {
        front.push(box(L / 2 + 0.025, nose - 0.02, 0, 0.03, 0.038, W * 0.74, '#7ff7ee'));
        front.push(box(0, p.clearance + 0.035, 0, L - 0.58, 0.022, W * 0.88, '#35e0d2'));
        break;
      }
      case 'suv': {
        for (const s of [-1, 1]) trim.push(box(roofMid, p.roofY + 0.055, s * (roofW * 0.44), roofLen * 0.8, 0.045, 0.05));
        for (const cx of [roofMid - roofLen * 0.26, roofMid + roofLen * 0.2]) {
          trim.push(box(cx, p.roofY + 0.075, 0, 0.05, 0.03, roofW * 0.88));
        }
        break;
      }
      default:
    }

    // --- Materials ---
    this.paint = this.track(new THREE.MeshPhysicalMaterial({
      color: colour,
      metalness: 0.65,
      roughness: 0.22,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      reflectivity: 0.92,
      side: THREE.DoubleSide,
    }));
    const trimMat = this.track(new THREE.MeshStandardMaterial({ color: '#17191f', metalness: 0.12, roughness: 0.66, side: THREE.DoubleSide }));
    const chromeMat = this.track(new THREE.MeshStandardMaterial({ color: '#dce2eb', metalness: 0.96, roughness: 0.1 }));
    const glassMat = this.track(new THREE.MeshPhysicalMaterial({
      color: '#0c1824',
      metalness: 0.2,
      roughness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      transparent: true,
      opacity: 0.62,
    }));
    const frontMat = this.track(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
    this.rearLights = this.track(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
    const plateMat = this.track(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.05 }));
    const screenMat = this.track(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));

    const paintMesh = this.mesh(merge(paint), this.paint);
    const trimMesh = this.mesh(merge(trim), trimMat);
    const chromeMesh = this.mesh(merge(chrome), chromeMat);
    const glassMesh = this.mesh(merge(glass), glassMat);
    const frontMesh = this.mesh(merge(front), frontMat);
    const rearMesh = this.mesh(merge(rear), this.rearLights);
    const plateMesh = this.mesh(merge(plates), plateMat);
    const screenMesh = this.mesh(merge(screen), screenMat);
    this.setBraking(false);

    glassMesh.renderOrder = 2;
    for (const m of [paintMesh, trimMesh, chromeMesh, glassMesh, frontMesh, rearMesh, plateMesh, screenMesh]) {
      m.castShadow = m === paintMesh || m === trimMesh;
      this.body.add(m);
    }
    this.group.add(this.body);

    // --- 8. Soft grounded contact shadow ---
    const shGeo = new THREE.PlaneGeometry(W + 0.55, L + 0.7).rotateX(-Math.PI / 2);
    const shMat = this.track(new THREE.MeshBasicMaterial({
      map: contactShadowTexture(),
      transparent: true,
      opacity: 0.76,
      depthWrite: false,
    }));
    const shMesh = this.mesh(shGeo, shMat);
    shMesh.position.y = 0.018;
    shMesh.renderOrder = 1;
    this.group.add(shMesh);

    // --- 9. Multi-spoke alloy wheels + brake discs + calipers ---
    const ww = isCng ? 0.16 : isSport ? 0.27 : 0.24;
    const caliperCol = isSport ? '#e02424' : '#6c737f';
    const wheelGeo = merge([
      plain(new THREE.CylinderGeometry(R, R, ww, 30).rotateZ(Math.PI / 2), '#111216'),
      plain(new THREE.CylinderGeometry(R * 0.69, R * 0.69, ww + 0.025, 24).rotateZ(Math.PI / 2), '#ccd2dc'),
      plain(new THREE.CylinderGeometry(R * 0.61, R * 0.61, ww + 0.028, 20).rotateZ(Math.PI / 2), '#1c2026'),
      plain(new THREE.CylinderGeometry(R * 0.45, R * 0.45, ww + 0.032, 16).rotateZ(Math.PI / 2), '#818995'),
      plain(new THREE.BoxGeometry(ww + 0.038, R * 0.25, R * 0.18).translate(0, R * 0.12, R * 0.34), caliperCol),
      ...Array.from({ length: 5 }, (_, i) => {
        const a = (i / 5) * Math.PI * 2;
        return plain(new THREE.BoxGeometry(ww + 0.044, R * 0.62, R * 0.072).translate(0, R * 0.31, 0).rotateX(a), '#d8dee8');
      }),
      plain(new THREE.CylinderGeometry(R * 0.17, R * 0.17, ww + 0.055, 10).rotateZ(Math.PI / 2), '#2b2f36'),
    ]);
    this.geos.push(wheelGeo);
    const wheelMat = this.track(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.52, roughness: 0.35 }));
    const half = W / 2 - 0.04;
    const spots: { x: number; z: number; front: boolean }[] =
      spec.wheels === 3
        ? [{ x: 0, z: -spec.wheelbase / 2, front: true }, { x: -half, z: spec.wheelbase / 2, front: false }, { x: half, z: spec.wheelbase / 2, front: false }]
        : [-1, 1].flatMap((s) => [{ x: s * half, z: -spec.wheelbase / 2, front: true }, { x: s * half, z: spec.wheelbase / 2, front: false }]);
    for (const w of spots) {
      const pivot = new THREE.Group();
      pivot.position.set(w.x, R, w.z);
      const mesh = new THREE.Mesh(wheelGeo, wheelMat);
      mesh.castShadow = true;
      pivot.add(mesh);
      this.group.add(pivot);
      this.wheels.push({ pivot, mesh, front: w.front });
    }

    this.eye.set(driverLat, p.beltY + 0.55, -(xBase - 0.75));
    this.group.name = `car:${spec.id}`;
  }

  private track<T extends THREE.Material>(m: T): T {
    this.mats.push(m);
    return m;
  }

  private mesh(g: THREE.BufferGeometry, m: THREE.Material): THREE.Mesh {
    this.geos.push(g);
    return new THREE.Mesh(g, m);
  }

  setColour(hex: string): void {
    this.paint.color.set(hex);
  }

  setBraking(on: boolean): void {
    this.rearLights.color.setScalar(on ? 1.85 : 0.65);
  }

  animate(dt: number, speed: number, steer: number, rollTarget: number, pitchTarget: number): void {
    this.spin -= (speed / this.spec.wheelRadius) * dt;
    for (const w of this.wheels) {
      w.mesh.rotation.x = this.spin;
      if (w.front) w.pivot.rotation.y = -steer;
    }
    const k = 1 - Math.exp(-9 * dt);
    this.roll += (rollTarget - this.roll) * k;
    this.pitch += (pitchTarget - this.pitch) * k;
    this.body.rotation.set(this.pitch, 0, this.roll, 'YXZ');
  }

  dispose(): void {
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
    this.group.removeFromParent();
  }
}
