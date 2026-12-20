import * as THREE from 'three';
import { CARS, type CarSpec } from '../config/cars';
import { plotById } from '../config/cityPlan';
import type { Physics } from '../core/physics';
import { carPrice } from '../life/cars';
import { CarModel } from '../vehicle/carMesh';

const FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif';

function makeShowroomSignTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 192;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 1024, 192);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, 174, 1024, 18);
  ctx.fillRect(28, 36, 150, 66);
  ctx.fillStyle = '#0f172a';
  ctx.font = `900 38px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('E-02', 103, 69);

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.font = `900 58px ${FONT}`;
  ctx.fillText('CITY MOTORS · SHOWROOM', 206, 72);

  ctx.fillStyle = '#fcd34d';
  ctx.font = `700 28px ${FONT}`;
  ctx.fillText('10 MODELS ON DISPLAY · BUY WITH UC · OPEN PHONE → CAR', 208, 134);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCarPlacardTexture(spec: CarSpec, price: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = 'rgba(15,23,42,0.92)';
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 506, 154);

  ctx.fillStyle = '#ffffff';
  ctx.font = `800 38px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(spec.en, 22, 48);

  ctx.fillStyle = '#fbbf24';
  ctx.font = `900 42px ${FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText(`${price.toLocaleString()} UC`, 490, 48);

  ctx.fillStyle = '#94a3b8';
  ctx.font = `600 26px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText(`${spec.topKmh} km/h · ${spec.engine.toUpperCase()} · ${spec.wheels}W`, 22, 112);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Stage F: Physical, walkable 3D Car Showroom displaying all 10 sculpted cars
 * on rotating illuminated turntables with price placards, glass walls, sales desk,
 * and full Rapier physics collisions.
 */
export class CarShowroom {
  readonly plotId = 'E-02';
  readonly x: number;
  readonly z: number;
  readonly frontX: number;
  readonly frontZ: number;
  readonly yaw: number;

  private readonly group = new THREE.Group();
  private readonly turntables: THREE.Group[] = [];
  private readonly geos: THREE.BufferGeometry[] = [];
  private readonly mats: THREE.Material[] = [];
  private readonly texs: THREE.Texture[] = [];

  constructor(scene: THREE.Scene, private readonly physics: Physics, groundY = 0.15) {
    const plot = plotById(this.plotId);
    this.x = plot?.x ?? 460;
    this.z = plot?.z ?? -80;
    this.frontX = plot?.frontX ?? this.x;
    this.frontZ = plot?.frontZ ?? this.z + 20;
    this.yaw = plot?.yaw ?? 0;

    this.group.name = 'car-showroom';
    this.group.position.set(this.x, 0, this.z);
    this.group.rotation.y = this.yaw;

    const W = 44;
    const D = 24;
    const H = 6.2;
    const T = 0.4;
    const doorW = 6.4;
    const doorH = 3.8;

    const floorMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.22, metalness: 0.35 }));
    const wallMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.55, metalness: 0.2 }));
    const trimMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.32, metalness: 0.5 }));
    const glassMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#bae6fd', roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.28 }));
    const roofMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#020617', roughness: 0.8 }));
    const padMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.3, metalness: 0.5 }));
    const ledMat = this.trackMat(new THREE.MeshBasicMaterial({ color: '#fbbf24' }));
    const ceilingGlow = this.trackMat(new THREE.MeshBasicMaterial({ color: '#f8fafc' }));

    // Foundation slab
    this.addBox(0, groundY + 0.04, 0, W, 0.08, D, floorMat, true, false);

    // Back, left, right walls
    this.addBox(0, groundY + H / 2, -D / 2 + T / 2, W, H, T, wallMat, true);
    this.addBox(-W / 2 + T / 2, groundY + H / 2, 0, T, H, D, wallMat, true);
    this.addBox(W / 2 - T / 2, groundY + H / 2, 0, T, H, D, wallMat, true);

    // Front glass curtain wall with wide open central doorway
    const sideW = (W - doorW) / 2;
    const fz = D / 2 - T / 2;
    for (const sx of [-1, 1]) {
      const wx = sx * (doorW / 2 + sideW / 2);
      this.addBox(wx, groundY + 0.45, fz, sideW, 0.9, T, wallMat, true);
      this.addBox(wx, groundY + H - 0.5, fz, sideW, 1.0, T, wallMat, true);
      this.addBox(wx, groundY + H / 2, fz, sideW - 0.6, H - 1.9, 0.1, glassMat, false, false);
    }
    this.addBox(0, groundY + doorH + (H - doorH) / 2, fz, doorW, H - doorH, T, wallMat, true);

    // Canopy + amber fascia band
    this.addBox(0, groundY + doorH + 0.18, D / 2 + 1.5, doorW + 4.4, 0.28, 3.0, trimMat, false);
    this.addBox(0, groundY + H + 0.2, 0, W + 0.6, 0.4, D + 0.6, roofMat, true);
    this.addBox(0, groundY + H + 0.45, D / 2 + 0.2, W + 0.6, 0.36, 0.26, trimMat, false);

    // Exterior showroom fascia sign
    const signTex = makeShowroomSignTexture();
    this.texs.push(signTex);
    const sGeo = new THREE.PlaneGeometry(18, 3.4);
    this.geos.push(sGeo);
    const signMesh = new THREE.Mesh(sGeo, this.trackMat(new THREE.MeshBasicMaterial({ map: signTex })));
    signMesh.position.set(0, groundY + H + 2.1, D / 2 + 0.32);
    this.group.add(signMesh);

    // Bright overhead skylight light strips
    for (const lz of [-5.2, 5.2]) {
      for (const lx of [-14, -7, 0, 7, 14]) {
        this.addBox(lx, groundY + H - 0.22, lz, 4.2, 0.08, 0.7, ceilingGlow, false, false);
      }
    }

    // Sales & license-plate counter centered near back
    this.addBox(0, groundY + 0.56, -0.4, 6.2, 1.04, 1.1, wallMat, true);
    this.addBox(0, groundY + 1.1, -0.4, 6.4, 0.08, 1.25, trimMat, false);

    // ALL 10 CARS ON ROTATING ILLUMINATED TURNTABLES (2 rows x 5 cols)
    CARS.forEach((spec, idx) => {
      const row = Math.floor(idx / 5);
      const col = idx % 5;
      const lx = -16 + col * 8.0;
      const lz = row === 0 ? 5.2 : -6.2;

      const stage = new THREE.Group();
      stage.position.set(lx, groundY + 0.08, lz);

      // Circular turntable pedestal
      const discGeo = new THREE.CylinderGeometry(2.8, 3.05, 0.22, 32);
      this.geos.push(discGeo);
      const disc = new THREE.Mesh(discGeo, padMat);
      disc.position.y = 0.11;
      disc.receiveShadow = true;
      stage.add(disc);

      // Glowing amber LED ring around turntable
      const ringGeo = new THREE.RingGeometry(2.82, 2.98, 32);
      this.geos.push(ringGeo);
      const ring = new THREE.Mesh(ringGeo, ledMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.23;
      stage.add(ring);

      // Actual sculpted 3D car model!
      const model = new CarModel(spec, spec.colour);
      model.group.position.set(0, 0.22, 0);
      model.group.rotation.y = Math.PI * 0.18;
      stage.add(model.group);

      this.group.add(stage);
      this.turntables.push(stage);

      // Floating price & specs placard above each car
      const pTex = makeCarPlacardTexture(spec, carPrice(spec.id));
      this.texs.push(pTex);
      const pMat = this.trackMat(new THREE.SpriteMaterial({ map: pTex, transparent: true }));
      const sprite = new THREE.Sprite(pMat);
      sprite.scale.set(3.2, 1.0, 1);
      sprite.position.set(lx, groundY + 2.85, lz);
      this.group.add(sprite);
    });

    scene.add(this.group);
  }

  update(elapsed: number): void {
    for (let i = 0; i < this.turntables.length; i++) {
      this.turntables[i].rotation.y = elapsed * 0.35 + i * 0.6;
    }
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.mats.push(m);
    return m;
  }

  private addBox(
    lx: number,
    ly: number,
    lz: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    solid = true,
    castShadow = true,
  ): void {
    const geo = new THREE.BoxGeometry(w, h, d);
    this.geos.push(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(lx, ly, lz);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    this.group.add(mesh);

    if (solid) {
      const cos = Math.cos(this.yaw);
      const sin = Math.sin(this.yaw);
      const wx = this.x + lx * cos + lz * sin;
      const wz = this.z - lx * sin + lz * cos;
      const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw);
      this.physics.addStaticBox(new THREE.Vector3(wx, ly, wz), new THREE.Vector3(w / 2, h / 2, d / 2), q);
    }
  }

  dispose(): void {
    this.geos.forEach((g) => g.dispose());
    this.mats.forEach((m) => m.dispose());
    this.texs.forEach((t) => t.dispose());
  }
}
