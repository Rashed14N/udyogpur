/**
 * Builds a car's 3D model from its outline (carProfiles.ts). One car costs about nine draw calls:
 * paint, trim, glass, front lights, rear lights and one mesh per wheel (tyre and rim share a mesh
 * through vertex colours). The model faces −z, like the walking camera.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { CarSpec } from '../config/cars';
import { profileOf, type Pt } from './carProfiles';

/** Strip a geometry down to position + normal (+ colour), non-indexed, so everything merges. */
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

/** A side outline (x forward, y up) pushed out sideways to a width; the front ends up at −z. */
function prism(points: readonly Pt[], width: number): THREE.BufferGeometry {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false, curveSegments: 1 });
  g.translate(0, 0, -width / 2);
  g.rotateY(Math.PI / 2); // x (length) → −z, z (width) → x
  return plain(g);
}

/** A box centred at (fwd, y, lat) in car terms: fwd along the car, lat to the right. */
function box(fwd: number, y: number, lat: number, len: number, h: number, wid: number, colour?: THREE.ColorRepresentation): THREE.BufferGeometry {
  return plain(new THREE.BoxGeometry(wid, h, len).translate(lat, y, -fwd), colour);
}

const merge = (list: THREE.BufferGeometry[]): THREE.BufferGeometry => {
  const g = mergeGeometries(list, false);
  for (const x of list) x.dispose();
  return g;
};

export interface Wheel {
  /** Steers (front wheels) around y. */
  pivot: THREE.Group;
  /** Spins around x. */
  mesh: THREE.Mesh;
  front: boolean;
}

export class CarModel {
  readonly group = new THREE.Group();
  /** The body tilts (roll and pitch) without the wheels leaving the ground. */
  readonly body = new THREE.Group();
  readonly wheels: Wheel[] = [];
  /** Where the driver's eyes are (car space, −z is forward). */
  readonly eye = new THREE.Vector3();
  private readonly paint: THREE.MeshStandardMaterial;
  private readonly rearLights: THREE.MeshBasicMaterial;
  private readonly geos: THREE.BufferGeometry[] = [];
  private readonly mats: THREE.Material[] = [];
  private spin = 0;
  private roll = 0;
  private pitch = 0;

  constructor(readonly spec: CarSpec, colour: string = spec.colour) {
    const L = spec.length;
    const W = spec.width;
    const p = profileOf(spec);
    const gl = W - 0.2; // glass width: a little narrower than the body
    const nose = p.tub[2][1];
    const tail = p.tub[p.tub.length - 1][1];
    const xBase = p.cabin[0][0];

    // --- paint: the tub, the roof panel, pillars, mirrors and style extras.
    const paint: THREE.BufferGeometry[] = [prism(p.tub, W)];
    const trim: THREE.BufferGeometry[] = [];
    const glass: THREE.BufferGeometry[] = [prism(p.cabin, gl)];
    const front: THREE.BufferGeometry[] = [];
    const rear: THREE.BufferGeometry[] = [];

    const roofLen = p.roofX[1] - p.roofX[0];
    const roofMid = (p.roofX[0] + p.roofX[1]) / 2;
    const roofPanel = box(roofMid, p.roofY - 0.035, 0, roofLen, 0.07, gl + 0.04);
    if (spec.style === 'cng') trim.push(roofPanel);
    else paint.push(roofPanel);

    // B pillar and mirrors (skipped where there is no door line to show).
    const lastBase = p.cabin[p.cabin.length - 1][0];
    if (['hatch', 'sedan', 'coupe', 'suv', 'taxi', 'pickup'].includes(spec.style)) {
      const pillarH = p.roofY - 0.04 - p.beltY;
      paint.push(box((xBase + lastBase) / 2 - 0.05, p.beltY + pillarH / 2, 0, 0.07, pillarH, gl + 0.06));
    }
    if (spec.style !== 'cng') {
      for (const s of [-1, 1]) paint.push(box(xBase + 0.12, p.beltY + 0.1, s * (W / 2 + 0.05), 0.14, 0.1, 0.12));
    }

    // Bumpers and grille.
    trim.push(box(L / 2 - 0.0, p.clearance + 0.09, 0, 0.12, 0.18, W - 0.06));
    trim.push(box(-L / 2 + 0.0, p.clearance + 0.09, 0, 0.12, 0.18, W - 0.06));
    if (spec.engine !== 'ev') trim.push(box(L / 2, (p.clearance + nose) / 2 + 0.03, 0, 0.06, Math.max(0.1, (nose - p.clearance) * 0.3), W * 0.5));

    // Lights.
    const lightY = nose - 0.1;
    for (const s of [-1, 1]) {
      front.push(box(L / 2 - 0.02, lightY, s * (W / 2 - 0.3), 0.1, spec.style === 'super' ? 0.06 : 0.1, spec.style === 'super' ? 0.46 : 0.34, '#fff4d8'));
      rear.push(box(-L / 2 + 0.02, tail - 0.11, s * (W / 2 - 0.3), 0.1, 0.1, 0.4, '#ff3b30'));
    }

    // Seats, dashboard and a steering wheel, seen through the glass and from the driver's seat
    // (they sit above the belt line; below it the body is solid).
    const seatY = p.beltY + 0.14;
    const frontSeat = xBase - 0.95;
    const driverLat = spec.style === 'cng' ? 0 : 0.4;
    for (const s of spec.style === 'cng' ? [0] : [-1, 1]) trim.push(box(frontSeat, seatY, s * 0.4, 0.5, 0.42, spec.style === 'cng' ? 0.7 : 0.46));
    if (!['cng', 'pod', 'super'].includes(spec.style)) trim.push(box(frontSeat - 0.75, seatY, 0, 0.5, 0.42, W - 0.5));
    trim.push(box(xBase - 0.2, p.beltY + 0.07, 0, 0.35, 0.16, W - 0.3));
    trim.push(plain(new THREE.TorusGeometry(0.16, 0.018, 6, 16).rotateX(-Math.PI / 2.6).translate(driverLat, p.beltY + 0.24, -(xBase - 0.55))));

    // Style extras.
    switch (spec.style) {
      case 'super': {
        // Rear wing on two posts.
        paint.push(box(-L / 2 + 0.25, tail + 0.34, 0, 0.3, 0.05, W - 0.2));
        for (const s of [-1, 1]) trim.push(box(-L / 2 + 0.25, tail + 0.17, s * (W / 2 - 0.4), 0.08, 0.3, 0.05));
        break;
      }
      case 'taxi': {
        front.push(box(roofMid, p.roofY + 0.07, 0, 0.3, 0.14, 0.75, '#fff7d6'));
        trim.push(box(roofMid, p.roofY + 0.13, 0, 0.3, 0.03, 0.4)); // a dark stripe on the sign
        break;
      }
      case 'pickup': {
        const bedX = p.tub[p.tub.length - 2][0];
        const bedLen = bedX - -L / 2;
        trim.push(box(-L / 2 + bedLen / 2, p.tub[p.tub.length - 1][1] + 0.006, 0, bedLen - 0.2, 0.012, W - 0.3)); // bed liner
        for (const s of [-1, 1]) paint.push(box(-L / 2 + bedLen / 2, tail + 0.07, s * (W / 2 - 0.05), bedLen, 0.14, 0.1));
        paint.push(box(-L / 2 + 0.05, tail + 0.07, 0, 0.1, 0.14, W - 0.2));
        break;
      }
      case 'van': {
        trim.push(box(L * 0.1, p.beltY - 0.04, 0, 1.6, 0.05, W + 0.01)); // sliding-door rail line
        break;
      }
      case 'pod': {
        front.push(box(L / 2 - 0.02, nose - 0.04, 0, 0.1, 0.05, W * 0.78, '#7ff7ee')); // light bar
        front.push(box(0, p.clearance + 0.04, 0, L - 0.5, 0.02, W - 0.1, '#35e0d2')); // underglow strip
        break;
      }
      case 'suv': {
        trim.push(box(roofMid, p.roofY + 0.03, 0, roofLen * 0.8, 0.04, W - 0.5)); // roof rails
        break;
      }
      default:
    }

    this.paint = this.track(new THREE.MeshStandardMaterial({ color: colour, metalness: 0.45, roughness: 0.34, side: THREE.DoubleSide }));
    this.rearLights = this.track(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
    this.setBraking(false);
    const paintMesh = this.mesh(merge(paint), this.paint);
    const trimMesh = this.mesh(merge(trim), this.track(new THREE.MeshStandardMaterial({ color: '#16181c', metalness: 0.1, roughness: 0.75, side: THREE.DoubleSide })));
    const glassMesh = this.mesh(merge(glass), this.track(new THREE.MeshStandardMaterial({ color: '#0e1a24', metalness: 0.85, roughness: 0.08, transparent: true, opacity: 0.7 })));
    const frontMesh = this.mesh(merge(front), this.track(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })));
    const rearMesh = this.mesh(merge(rear), this.rearLights);
    glassMesh.renderOrder = 2;
    for (const m of [paintMesh, trimMesh, glassMesh, frontMesh, rearMesh]) {
      m.castShadow = m !== frontMesh && m !== rearMesh;
      this.body.add(m);
    }
    this.group.add(this.body);

    // Wheels: a tyre and a rim in one mesh.
    const R = spec.wheelRadius;
    const ww = spec.wheels === 3 ? 0.16 : 0.23;
    const wheelGeo = merge([
      plain(new THREE.CylinderGeometry(R, R, ww, 22).rotateZ(Math.PI / 2), '#101114'),
      plain(new THREE.CylinderGeometry(R * 0.62, R * 0.62, ww + 0.03, 14).rotateZ(Math.PI / 2), '#b9bec6'),
      plain(new THREE.CylinderGeometry(R * 0.18, R * 0.18, ww + 0.05, 8).rotateZ(Math.PI / 2), '#33363b'),
      // Five spokes so the spin shows.
      ...Array.from({ length: 5 }, (_, i) => plain(new THREE.BoxGeometry(ww + 0.045, R * 0.1, R * 1.1).rotateX((i / 5) * Math.PI), '#555a62')),
    ]);
    this.geos.push(wheelGeo);
    const wheelMat = this.track(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.2, roughness: 0.7 }));
    const half = W / 2 - 0.06;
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

    // The driver sits on the right (Bangladesh drives on the left), in the middle of an auto-rickshaw.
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
    this.rearLights.color.setScalar(on ? 1.7 : 0.55);
  }

  /**
   * Per-frame visuals: wheels turn with the road and steer, the body leans into corners and dips
   * under braking.
   */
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
