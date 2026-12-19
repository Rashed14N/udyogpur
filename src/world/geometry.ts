import * as THREE from 'three';
import type { Physics } from '../core/physics';

/**
 * Box geometry whose UVs are in metres / texMeters, so a texture that covers
 * `texMeters` metres keeps real-world scale on any box size.
 */
export function metricBox(w: number, h: number, d: number, texMeters = 2): THREE.BoxGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  // Face order: +x, -x, +y, -y, +z, -z — 4 vertices each.
  const faceDims: Array<[number, number]> = [
    [d, h],
    [d, h],
    [w, d],
    [w, d],
    [w, h],
    [w, h],
  ];
  for (let f = 0; f < 6; f++) {
    const [su, sv] = faceDims[f];
    for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      uv.setXY(i, (uv.getX(i) * su) / texMeters, (uv.getY(i) * sv) / texMeters);
    }
  }
  uv.needsUpdate = true;
  return g;
}

/** Plane lying on XZ, UVs in metres / texMeters. */
export function metricGround(w: number, d: number, texMeters = 2): THREE.PlaneGeometry {
  const g = new THREE.PlaneGeometry(w, d);
  g.rotateX(-Math.PI / 2);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / texMeters, (uv.getY(i) * d) / texMeters);
  uv.needsUpdate = true;
  return g;
}

export interface BoxOptions {
  size: [number, number, number];
  pos: [number, number, number];
  material: THREE.Material | THREE.Material[];
  /** Create a static collider (default true). */
  collide?: boolean;
  castShadow?: boolean;
  receiveShadow?: boolean;
  rotY?: number;
  texMeters?: number;
  parent?: THREE.Object3D;
  name?: string;
}

const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _m = new THREE.Matrix4();

/**
 * Builds meshes inside a (possibly rotated) root group and mirrors each one
 * as a Rapier collider in world space. The root must already be positioned.
 */
export class Builder {
  readonly geometries = new Set<THREE.BufferGeometry>();

  constructor(
    readonly root: THREE.Object3D,
    readonly physics: Physics,
  ) {}

  box(o: BoxOptions): THREE.Mesh {
    const [w, h, d] = o.size;
    const geom = metricBox(w, h, d, o.texMeters ?? 2);
    this.geometries.add(geom);
    const mesh = new THREE.Mesh(geom, o.material);
    mesh.position.set(...o.pos);
    if (o.rotY) mesh.rotation.y = o.rotY;
    mesh.castShadow = o.castShadow ?? true;
    mesh.receiveShadow = o.receiveShadow ?? true;
    if (o.name) mesh.name = o.name;
    (o.parent ?? this.root).add(mesh);
    if (o.collide !== false) this.colliderFor(mesh, w, h, d);
    return mesh;
  }

  /** Collider matching an object's world transform with local half extents w/2,h/2,d/2. */
  colliderFor(obj: THREE.Object3D, w: number, h: number, d: number) {
    obj.updateWorldMatrix(true, false);
    obj.matrixWorld.decompose(_p, _q, _s);
    return this.physics.addStaticBox(
      _p.clone(),
      new THREE.Vector3((w / 2) * Math.abs(_s.x), (h / 2) * Math.abs(_s.y), (d / 2) * Math.abs(_s.z)),
      _q.clone(),
    );
  }

  /** Invisible collider in root-local coordinates, optional local rotation. */
  collider(size: [number, number, number], pos: [number, number, number], localRot?: THREE.Euler) {
    const helper = new THREE.Object3D();
    helper.position.set(...pos);
    if (localRot) helper.rotation.copy(localRot);
    this.root.add(helper);
    const c = this.colliderFor(helper, ...size);
    this.root.remove(helper);
    return c;
  }

  /** Convert root-local point to world. */
  toWorld(x: number, y: number, z: number): THREE.Vector3 {
    this.root.updateWorldMatrix(true, false);
    return new THREE.Vector3(x, y, z).applyMatrix4(this.root.matrixWorld);
  }

  /** Root's world quaternion composed with a local one. */
  worldQuat(local?: THREE.Quaternion): THREE.Quaternion {
    this.root.updateWorldMatrix(true, false);
    this.root.matrixWorld.decompose(_p, _q, _s);
    return local ? _q.clone().multiply(local) : _q.clone();
  }

  /** Instanced boxes of identical size/material (steps, mullions, posts). */
  instancedBoxes(
    size: [number, number, number],
    positions: Array<[number, number, number]>,
    material: THREE.Material,
    opts: { collide?: boolean; texMeters?: number; castShadow?: boolean } = {},
  ): THREE.InstancedMesh {
    const geom = metricBox(size[0], size[1], size[2], opts.texMeters ?? 2);
    this.geometries.add(geom);
    const inst = new THREE.InstancedMesh(geom, material, positions.length);
    inst.castShadow = opts.castShadow ?? true;
    inst.receiveShadow = true;
    positions.forEach((p, i) => {
      _m.makeTranslation(p[0], p[1], p[2]);
      inst.setMatrixAt(i, _m);
      if (opts.collide) this.collider(size, p);
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    this.root.add(inst);
    return inst;
  }
}

/**
 * Subtract axis-aligned rectangular holes from a rectangle.
 * Returns non-overlapping rectangles covering outer − holes (row-merged).
 */
export interface Rect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

export function subtractRects(outer: Rect, holes: Rect[]): Rect[] {
  const xs = [outer.x0, outer.x1];
  const zs = [outer.z0, outer.z1];
  for (const h of holes) {
    xs.push(Math.min(Math.max(h.x0, outer.x0), outer.x1), Math.min(Math.max(h.x1, outer.x0), outer.x1));
    zs.push(Math.min(Math.max(h.z0, outer.z0), outer.z1), Math.min(Math.max(h.z1, outer.z0), outer.z1));
  }
  const ux = [...new Set(xs)].sort((a, b) => a - b);
  const uz = [...new Set(zs)].sort((a, b) => a - b);
  const out: Rect[] = [];
  for (let j = 0; j < uz.length - 1; j++) {
    let run: Rect | null = null;
    for (let i = 0; i < ux.length - 1; i++) {
      const cx = (ux[i] + ux[i + 1]) / 2;
      const cz = (uz[j] + uz[j + 1]) / 2;
      const inHole = holes.some((h) => cx > h.x0 && cx < h.x1 && cz > h.z0 && cz < h.z1);
      if (!inHole) {
        if (run && run.x1 === ux[i]) run.x1 = ux[i + 1];
        else {
          run = { x0: ux[i], x1: ux[i + 1], z0: uz[j], z1: uz[j + 1] };
          out.push(run);
        }
      } else run = null;
    }
  }
  return out;
}
