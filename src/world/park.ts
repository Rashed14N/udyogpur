import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BENCHES, BENCH_LEN, PARK, PARK_PATHS, PLAZA_EDGE_Z, SEAT_H, onParkPath } from '../config/park';
import type { Physics } from '../core/physics';
import { mulberry32 } from '../textures/procedural';
import type { Materials } from './materials';

/**
 * Kodomtola Park: lawns, paths, a fountain pond, flower beds, trees (krishnachura,
 * kadam, mango), lamps, a low fence with a gate, and the benches people sit on.
 * Everything repeated is instanced; benches, trees, lamps, fence and pond are solid.
 */
export class Park {
  readonly root = new THREE.Group();
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private readonly water: THREE.Mesh;

  constructor(scene: THREE.Scene, private readonly physics: Physics, private readonly mats: Materials) {
    this.root.name = 'park';
    scene.add(this.root);
    this.buildGround();
    this.water = this.buildPond();
    this.buildFence();
    this.buildTrees();
    this.buildFlowers();
    this.buildBenches();
    this.buildLamps();
    this.buildSign();
  }

  private geo<T extends THREE.BufferGeometry>(g: T): T {
    this.geometries.push(g);
    return g;
  }

  private mat<T extends THREE.Material>(m: T): T {
    this.materials.push(m);
    return m;
  }

  private instanced(geo: THREE.BufferGeometry, mat: THREE.Material, matrices: THREE.Matrix4[], name: string, colours?: THREE.Color[]): THREE.InstancedMesh {
    const m = new THREE.InstancedMesh(geo, mat, matrices.length);
    matrices.forEach((mx, i) => m.setMatrixAt(i, mx));
    colours?.forEach((c, i) => m.setColorAt(i, c));
    m.castShadow = true;
    m.receiveShadow = true;
    m.name = name;
    m.computeBoundingSphere();
    this.root.add(m);
    return m;
  }

  private buildGround(): void {
    const { x0, x1, z1 } = PARK;
    // Lawn, with a little mowing-stripe pattern.
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d')!;
    g.fillStyle = '#5c9a45';
    g.fillRect(0, 0, 256, 256);
    const rnd = mulberry32(8);
    for (let k = 0; k < 4000; k++) {
      g.fillStyle = rnd() < 0.5 ? 'rgba(30,70,20,0.25)' : 'rgba(170,210,110,0.22)';
      g.fillRect(rnd() * 256, rnd() * 256, 1 + rnd() * 2, 2 + rnd() * 3);
    }
    g.fillStyle = 'rgba(255,255,255,0.05)';
    g.fillRect(0, 0, 128, 256);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    const lz0 = PLAZA_EDGE_Z; // the lawn runs up to the plaza edge
    tex.repeat.set((x1 - x0) / 8, (z1 - lz0) / 8);
    const lawnMat = this.mat(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
    const lawn = new THREE.Mesh(this.geo(new THREE.PlaneGeometry(x1 - x0, z1 - lz0).rotateX(-Math.PI / 2)), lawnMat);
    lawn.position.set((x0 + x1) / 2, PARK.y + 0.004, (lz0 + z1) / 2);
    lawn.receiveShadow = true;
    lawn.name = 'park-lawn';
    this.root.add(lawn);

    // Paths: one merged mesh of warm pavers.
    const quads: THREE.BufferGeometry[] = PARK_PATHS.map((p) => {
      const q = new THREE.PlaneGeometry(p.x1 - p.x0, p.z1 - p.z0).rotateX(-Math.PI / 2);
      q.translate((p.x0 + p.x1) / 2, 0, (p.z0 + p.z1) / 2);
      const uv = q.attributes.uv as THREE.BufferAttribute;
      const pos = q.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / 2, pos.getZ(i) / 2);
      return q;
    });
    const merged = this.geo(mergeAll(quads));
    const pathMat = this.mats.pavers().clone();
    pathMat.color.set('#d9b48c');
    pathMat.polygonOffset = true;
    pathMat.polygonOffsetFactor = -2;
    pathMat.polygonOffsetUnits = -2;
    this.mat(pathMat);
    const paths = new THREE.Mesh(merged, pathMat);
    paths.position.y = PARK.y + 0.008;
    paths.receiveShadow = true;
    paths.name = 'park-paths';
    this.root.add(paths);
  }

  private buildPond(): THREE.Mesh {
    const { pond } = PARK;
    const stone = this.mats.concrete('#b9b2a6');
    const rim = new THREE.Mesh(this.geo(new THREE.TorusGeometry(pond.r, 0.35, 10, 64).rotateX(Math.PI / 2)), stone);
    rim.position.set(pond.x, PARK.y + 0.3, pond.z);
    rim.castShadow = rim.receiveShadow = true;
    this.root.add(rim);
    const water = new THREE.Mesh(
      this.geo(new THREE.CircleGeometry(pond.r, 64).rotateX(-Math.PI / 2)),
      this.mat(new THREE.MeshStandardMaterial({ color: '#2f6f86', roughness: 0.06, metalness: 0.2, transparent: true, opacity: 0.92 })),
    );
    water.position.set(pond.x, PARK.y + 0.22, pond.z);
    water.name = 'park-pond';
    this.root.add(water);
    // Fountain: a stone bowl on a column, and a tall jet.
    const column = new THREE.Mesh(this.geo(new THREE.CylinderGeometry(0.45, 0.7, 1.4, 20)), stone);
    column.position.set(pond.x, PARK.y + 0.7, pond.z);
    const bowl = new THREE.Mesh(this.geo(new THREE.CylinderGeometry(1.6, 0.8, 0.4, 28)), stone);
    bowl.position.set(pond.x, PARK.y + 1.5, pond.z);
    for (const m of [column, bowl]) {
      m.castShadow = m.receiveShadow = true;
      this.root.add(m);
    }
    const jetMat = this.mat(new THREE.MeshStandardMaterial({ color: '#dff4ff', transparent: true, opacity: 0.55, roughness: 0.1, depthWrite: false, emissive: '#9fd8ff', emissiveIntensity: 0.15 }));
    const jet = new THREE.Mesh(this.geo(new THREE.ConeGeometry(0.35, 2.6, 16, 1, true)), jetMat);
    jet.position.set(pond.x, PARK.y + 3, pond.z);
    jet.rotation.x = Math.PI;
    jet.name = 'park-fountain';
    this.root.add(jet);
    // Solid: you walk round the pond, not into it.
    this.physics.addStaticCylinder(new THREE.Vector3(pond.x, PARK.y + 0.4, pond.z), 0.4, pond.r + 0.35);
    return water;
  }

  private buildFence(): void {
    const { x0, x1, z0, z1, gate } = PARK;
    const posts: THREE.Matrix4[] = [];
    const rails: THREE.Matrix4[] = [];
    const H = 1.0;
    const gx0 = gate.x - gate.w / 2;
    const gx1 = gate.x + gate.w / 2;
    const side = (ax: number, az: number, bx: number, bz: number) => {
      const len = Math.hypot(bx - ax, bz - az);
      const n = Math.max(1, Math.round(len / 2.5));
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        posts.push(new THREE.Matrix4().makeTranslation(ax + (bx - ax) * t, PARK.y, az + (bz - az) * t));
      }
      const rot = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(-(bz - az), bx - ax));
      for (const y of [0.35, 0.85]) {
        rails.push(new THREE.Matrix4().compose(new THREE.Vector3((ax + bx) / 2, PARK.y + y, (az + bz) / 2), rot, new THREE.Vector3(len, 1, 1)));
      }
      // Collider along the run.
      const along = Math.abs(bx - ax) > Math.abs(bz - az);
      this.physics.addStaticBox(
        new THREE.Vector3((ax + bx) / 2, PARK.y + 0.6, (az + bz) / 2),
        new THREE.Vector3(along ? len / 2 : 0.08, 0.6, along ? 0.08 : len / 2),
      );
    };
    side(x0, z0, gx0, z0);
    side(gx1, z0, x1, z0);
    side(x1, z0, x1, z1);
    side(x1, z1, x0, z1);
    side(x0, z1, x0, z0);
    const iron = this.mat(new THREE.MeshStandardMaterial({ color: '#2b3a33', roughness: 0.5, metalness: 0.6 }));
    this.instanced(this.geo(new THREE.BoxGeometry(0.08, H, 0.08).translate(0, H / 2, 0)), iron, posts, 'park-fence-posts');
    this.instanced(this.geo(new THREE.BoxGeometry(1, 0.05, 0.04)), iron, rails, 'park-fence-rails');
    // Gate pillars and arch.
    const brick = this.mats.matte('#a4553d', 0.9);
    for (const x of [gx0 - 0.35, gx1 + 0.35]) {
      const p = new THREE.Mesh(this.geo(new THREE.BoxGeometry(0.7, 3.4, 0.7)), brick);
      p.position.set(x, PARK.y + 1.7, z0);
      p.castShadow = p.receiveShadow = true;
      this.root.add(p);
      this.physics.addStaticBox(new THREE.Vector3(x, PARK.y + 1.7, z0), new THREE.Vector3(0.35, 1.7, 0.35));
    }
  }

  private buildSign(): void {
    const { gate, z0 } = PARK;
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 192;
    const g = c.getContext('2d')!;
    g.fillStyle = '#1f3d2b';
    g.fillRect(0, 0, 1024, 192);
    g.strokeStyle = '#e8c15a';
    g.lineWidth = 8;
    g.strokeRect(10, 10, 1004, 172);
    g.fillStyle = '#f5f0e1';
    g.textAlign = 'center';
    g.font = 'bold 64px "Segoe UI", system-ui, sans-serif';
    g.fillText(PARK.en, 512, 82);
    g.font = '600 56px "Noto Sans Bengali", "Nirmala UI", system-ui, sans-serif';
    g.fillStyle = '#e8c15a';
    g.fillText(PARK.bn, 512, 152);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = this.mat(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }));
    const board = new THREE.Mesh(this.geo(new THREE.BoxGeometry(gate.w + 1.4, 1.3, 0.12)), [
      this.mats.matte('#1f3d2b'), this.mats.matte('#1f3d2b'), this.mats.matte('#1f3d2b'), this.mats.matte('#1f3d2b'),
      mat, mat,
    ]);
    // Readable from the plaza (north side faces −z: the +z face of the box shows to the south, so turn it).
    board.position.set(gate.x, PARK.y + 3.6, z0);
    board.rotation.y = Math.PI;
    board.castShadow = true;
    board.name = 'park-sign';
    this.root.add(board);
  }

  private buildTrees(): void {
    const rnd = mulberry32(31);
    const kinds = [
      { leaf: '#e2452b', weight: 0.25 }, // krishnachura in bloom
      { leaf: '#4f8a36', weight: 0.4 }, // kadam
      { leaf: '#3b6e2c', weight: 0.35 }, // mango
    ];
    const trunks: THREE.Matrix4[] = [];
    const crowns: THREE.Matrix4[] = [];
    const colours: THREE.Color[] = [];
    const placed: { x: number; z: number }[] = [];
    const clear = (x: number, z: number) => {
      if (Math.hypot(x - PARK.pond.x, z - PARK.pond.z) < PARK.pond.r + 9) return false;
      if (onParkPath(x, z) || onParkPath(x + 2, z) || onParkPath(x - 2, z) || onParkPath(x, z + 2) || onParkPath(x, z - 2)) return false;
      if (BENCHES.some((b) => Math.hypot(b.x - x, b.z - z) < 4)) return false;
      if (Math.abs(x - PARK.gate.x) < 6 && z < 46) return false;
      return placed.every((p) => Math.hypot(p.x - x, p.z - z) > 7);
    };
    for (let tries = 0; tries < 1500 && placed.length < 42; tries++) {
      const x = PARK.x0 + 3 + rnd() * (PARK.x1 - PARK.x0 - 6);
      const z = PARK.z0 + 3 + rnd() * (PARK.z1 - PARK.z0 - 6);
      if (!clear(x, z)) continue;
      placed.push({ x, z });
      const s = 0.9 + rnd() * 0.5;
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rnd() * 6, 0));
      trunks.push(new THREE.Matrix4().compose(new THREE.Vector3(x, PARK.y, z), q, new THREE.Vector3(s, s, s)));
      crowns.push(new THREE.Matrix4().compose(new THREE.Vector3(x, PARK.y + 3.4 * s + 1.4 * s, z), q, new THREE.Vector3(2.6 * s, 2.0 * s, 2.6 * s)));
      let pick = rnd();
      const kind = kinds.find((k) => (pick -= k.weight) < 0) ?? kinds[1];
      colours.push(new THREE.Color(kind.leaf).offsetHSL(0, 0, (rnd() - 0.5) * 0.06));
      this.physics.addStaticCylinder(new THREE.Vector3(x, PARK.y + 1.5, z), 1.5, 0.25 * s);
    }
    const bark = this.mats.matte('#4a3b2c', 0.95);
    const leaves = this.mat(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85, flatShading: true }));
    this.instanced(this.geo(new THREE.CylinderGeometry(0.14, 0.24, 3.6, 7).translate(0, 1.8, 0)), bark, trunks, 'park-trunks');
    this.instanced(this.geo(new THREE.IcosahedronGeometry(1, 2)), leaves, crowns, 'park-crowns', colours);
  }

  private buildFlowers(): void {
    const rnd = mulberry32(5);
    const beds: { x: number; z: number; w: number; d: number }[] = [
      { x: PARK.gate.x - 5, z: 35, w: 4, d: 4 },
      { x: PARK.gate.x + 5, z: 35, w: 4, d: 4 },
      { x: -6, z: 50, w: 3, d: 8 },
      { x: 6, z: 50, w: 3, d: 8 },
      { x: -6, z: 94, w: 3, d: 8 },
      { x: 6, z: 94, w: 3, d: 8 },
    ];
    const soil: THREE.Matrix4[] = [];
    const blooms: THREE.Matrix4[] = [];
    const colours: THREE.Color[] = [];
    const palette = ['#f2c14e', '#e84d5b', '#f78fb3', '#ffffff', '#ff8c1a', '#b56cf0'];
    for (const b of beds) {
      soil.push(new THREE.Matrix4().compose(new THREE.Vector3(b.x, PARK.y + 0.1, b.z), new THREE.Quaternion(), new THREE.Vector3(b.w, 0.2, b.d)));
      this.physics.addStaticBox(new THREE.Vector3(b.x, PARK.y + 0.15, b.z), new THREE.Vector3(b.w / 2, 0.15, b.d / 2));
      const n = Math.round(b.w * b.d * 6);
      for (let k = 0; k < n; k++) {
        const x = b.x + (rnd() - 0.5) * (b.w - 0.3);
        const z = b.z + (rnd() - 0.5) * (b.d - 0.3);
        const s = 0.08 + rnd() * 0.07;
        blooms.push(new THREE.Matrix4().compose(new THREE.Vector3(x, PARK.y + 0.25 + rnd() * 0.15, z), new THREE.Quaternion(), new THREE.Vector3(s, s, s)));
        colours.push(new THREE.Color(palette[Math.floor(rnd() * palette.length)]));
      }
    }
    this.instanced(this.geo(new THREE.BoxGeometry(1, 1, 1)), this.mats.matte('#4b3626', 1), soil, 'park-beds');
    const flowerMat = this.mat(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7 }));
    const m = this.instanced(this.geo(new THREE.IcosahedronGeometry(1, 0)), flowerMat, blooms, 'park-flowers', colours);
    m.castShadow = false;
  }

  private buildBenches(): void {
    const seats: THREE.Matrix4[] = [];
    const backs: THREE.Matrix4[] = [];
    const legs: THREE.Matrix4[] = [];
    const q = new THREE.Quaternion();
    for (const b of BENCHES) {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), b.yaw);
      const root = new THREE.Matrix4().compose(new THREE.Vector3(b.x, PARK.y, b.z), q, new THREE.Vector3(1, 1, 1));
      seats.push(root.clone());
      backs.push(root.clone());
      legs.push(root.clone());
      // Solid seat block (the sitter's own seat is taken care of by the sitting code).
      const back = new THREE.Vector3(0, 0, 0.12).applyQuaternion(q);
      this.physics.addStaticBox(new THREE.Vector3(b.x + back.x, PARK.y + 0.45, b.z + back.z), new THREE.Vector3(BENCH_LEN / 2, 0.45, 0.32), q.clone());
    }
    const wood = this.mats.wood('#c58b52');
    const metal = this.mats.darkMetal();
    // Local frame: the sitter faces −z, so the backrest is at +z.
    const slats: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 4; k++) slats.push(new THREE.BoxGeometry(BENCH_LEN, 0.04, 0.1).translate(0, SEAT_H - 0.02, -0.18 + k * 0.12));
    const seatGeo = this.geo(mergeAll(slats));
    const backSlats: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 3; k++) backSlats.push(new THREE.BoxGeometry(BENCH_LEN, 0.1, 0.035).rotateX(-0.2).translate(0, SEAT_H + 0.16 + k * 0.14, 0.27 + k * 0.03));
    const backGeo = this.geo(mergeAll(backSlats));
    const legParts: THREE.BufferGeometry[] = [];
    for (const x of [-BENCH_LEN / 2 + 0.12, BENCH_LEN / 2 - 0.12]) {
      legParts.push(new THREE.BoxGeometry(0.06, SEAT_H, 0.06).translate(x, SEAT_H / 2, -0.2));
      legParts.push(new THREE.BoxGeometry(0.06, SEAT_H + 0.6, 0.06).rotateX(-0.12).translate(x, (SEAT_H + 0.6) / 2, 0.24));
      legParts.push(new THREE.BoxGeometry(0.06, 0.06, 0.5).translate(x, SEAT_H - 0.06, 0.02));
    }
    const legGeo = this.geo(mergeAll(legParts));
    this.instanced(seatGeo, wood, seats, 'park-bench-seats');
    this.instanced(backGeo, wood, backs, 'park-bench-backs');
    this.instanced(legGeo, metal, legs, 'park-bench-frames');
  }

  private buildLamps(): void {
    const spots: [number, number][] = [[-46, 40], [-16, 40], [16, 40], [46, 40], [-46, 104], [0, 104], [46, 104], [-46, 72], [46, 72], [0, 40]];
    const poles: THREE.Matrix4[] = [];
    const heads: THREE.Matrix4[] = [];
    for (const [x, z] of spots) {
      const ox = x < 0 ? -2.2 : 2.2; // beside the walk, not on it
      const oz = z === 40 ? -2 : z === 104 ? 2 : 0;
      const px = Math.abs(x) === 46 ? x + ox : x;
      const pz = Math.abs(x) === 46 ? z : z + oz;
      poles.push(new THREE.Matrix4().makeTranslation(px, PARK.y, pz));
      heads.push(new THREE.Matrix4().makeTranslation(px, PARK.y + 3.6, pz));
      this.physics.addStaticCylinder(new THREE.Vector3(px, PARK.y + 1.8, pz), 1.8, 0.1);
    }
    this.instanced(this.geo(new THREE.CylinderGeometry(0.05, 0.08, 3.6, 8).translate(0, 1.8, 0)), this.mats.darkMetal(), poles, 'park-lamp-poles');
    const glow = this.mat(new THREE.MeshStandardMaterial({ color: '#fff4d6', emissive: '#ffd58a', emissiveIntensity: 0.6, roughness: 0.3 }));
    this.instanced(this.geo(new THREE.SphereGeometry(0.22, 14, 10)), glow, heads, 'park-lamp-heads');
  }

  /** Ripples on the pond. */
  update(elapsed: number): void {
    const m = this.water.material as THREE.MeshStandardMaterial;
    m.roughness = 0.06 + Math.sin(elapsed * 1.3) * 0.03;
  }

  dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    this.root.removeFromParent();
  }
}

function mergeAll(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = mergeGeometries(parts)!;
  for (const p of parts) p.dispose();
  return g;
}
