import * as THREE from 'three';
import { plotById, type Plot } from '../config/cityPlan';
import type { Physics } from '../core/physics';
import { CITY_LANDMARKS, type CityLandmark } from '../life/landmarks';

export interface BuiltLandmark {
  landmark: CityLandmark;
  /** World-space center of the building entrance / interior work zone. */
  x: number;
  z: number;
  /** World-space front door / pavement arrival point. */
  frontX: number;
  frontZ: number;
  /** Facing angle (radians, local +z faces the street). */
  yaw: number;
  /** Whether a new physical 3D shell was constructed here. */
  builtShell: boolean;
}

const FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif';

function makeBuildingSignTexture(plotId: string, title: string, accent: string, tag: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 768;
  c.height = 192;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = accent;
  ctx.fillRect(0, c.height - 14, c.width, 14);
  ctx.fillRect(24, 30, 140, 62);

  ctx.fillStyle = '#0f172a';
  ctx.font = `900 36px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(plotId, 94, 62);

  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(540, 34, 200, 54);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = `700 24px ${FONT}`;
  ctx.fillText(tag.toUpperCase(), 640, 62);

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  let fs = 54;
  ctx.font = `800 ${fs}px ${FONT}`;
  while (ctx.measureText(title).width > 716 && fs > 24) {
    fs -= 2;
    ctx.font = `800 ${fs}px ${FONT}`;
  }
  ctx.fillText(title, 26, 134);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeWindowGridTexture(rows: number, cols: number, bg: string, glass: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 512);

  const padX = 28;
  const padY = 26;
  const cellW = (512 - padX * (cols + 1)) / cols;
  const cellH = (512 - padY * (rows + 1)) / rows;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const x = padX + col * (cellW + padX);
      const y = padY + r * (cellH + padY);
      ctx.fillStyle = (r + col) % 3 === 0 ? '#fef3c7' : glass;
      ctx.fillRect(x, y, cellW, cellH);
      ctx.strokeStyle = 'rgba(15,23,42,0.45)';
      ctx.lineWidth = 4;
      ctx.strokeRect(x, y, cellW, cellH);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

interface BuildStyle {
  w: number;
  d: number;
  floors: number;
  floorH: number;
  wallColor: string;
  trimColor: string;
  roofColor: string;
  glassColor: string;
  floorColor: string;
  kind: 'office' | 'medical' | 'shop' | 'cafe' | 'warehouse' | 'garage' | 'school' | 'boutique' | 'shelter' | 'apartment';
}

function styleForLandmark(lm: CityLandmark): BuildStyle {
  switch (lm.id) {
    case 'hospital':
      return { w: 26, d: 18, floors: 3, floorH: 4.2, wallColor: '#f1f5f9', trimColor: '#06b6d4', roofColor: '#cbd5e1', glassColor: '#7dd3fc', floorColor: '#e2e8f0', kind: 'medical' };
    case 'pharmacy':
      return { w: 16, d: 13, floors: 1, floorH: 4.2, wallColor: '#f8fafc', trimColor: '#0891b2', roofColor: '#94a3b8', glassColor: '#bae6fd', floorColor: '#e2e8f0', kind: 'medical' };
    case 'supermarket':
      return { w: 26, d: 18, floors: 1, floorH: 4.8, wallColor: '#f1f5f9', trimColor: '#0f766e', roofColor: '#334155', glassColor: '#99f6e4', floorColor: '#cbd5e1', kind: 'shop' };
    case 'super_mall':
      return { w: 20, d: 15, floors: 2, floorH: 4.5, wallColor: '#e2e8f0', trimColor: '#14b8a6', roofColor: '#1e293b', glassColor: '#67e8f9', floorColor: '#d6d3d1', kind: 'shop' };
    case 'bazaar':
      return { w: 24, d: 16, floors: 1, floorH: 4.6, wallColor: '#fef3c7', trimColor: '#d97706', roofColor: '#78350f', glassColor: '#fde68a', floorColor: '#d6d3d1', kind: 'shop' };
    case 'cafe':
    case 'food_court':
      return { w: 18, d: 14, floors: 1, floorH: 4.2, wallColor: '#fef3c7', trimColor: lm.id === 'cafe' ? '#92400e' : '#ea580c', roofColor: '#451a03', glassColor: '#fed7aa', floorColor: '#d6b38c', kind: 'cafe' };
    case 'harbour':
    case 'courier_hub':
      return { w: 26, d: 18, floors: 1, floorH: 5.4, wallColor: '#475569', trimColor: lm.color, roofColor: '#1e293b', glassColor: '#94a3b8', floorColor: '#64748b', kind: 'warehouse' };
    case 'garage':
      return { w: 22, d: 16, floors: 1, floorH: 4.8, wallColor: '#334155', trimColor: '#f59e0b', roofColor: '#0f172a', glassColor: '#cbd5e1', floorColor: '#475569', kind: 'garage' };
    case 'builders':
      return { w: 24, d: 16, floors: 1, floorH: 5.0, wallColor: '#d6d3d1', trimColor: '#c2410c', roofColor: '#44403c', glassColor: '#fdba74', floorColor: '#a8a29e', kind: 'warehouse' };
    case 'school':
      return { w: 26, d: 17, floors: 2, floorH: 4.1, wallColor: '#fef9c3', trimColor: '#16a34a', roofColor: '#14532d', glassColor: '#bbf7d0', floorColor: '#e7e5e4', kind: 'school' };
    case 'skyline_tower':
    case 'innovation_park':
      return { w: 22, d: 18, floors: lm.id === 'skyline_tower' ? 5 : 4, floorH: 4.0, wallColor: '#1e293b', trimColor: lm.color, roofColor: '#0f172a', glassColor: '#38bdf8', floorColor: '#cbd5e1', kind: 'office' };
    case 'salon':
    case 'old_town_atelier':
      return { w: 16, d: 13, floors: 1, floorH: 4.2, wallColor: '#fdf2f8', trimColor: lm.color, roofColor: '#4c0519', glassColor: '#fbcfe8', floorColor: '#f5d0fe', kind: 'boutique' };
    case 'taxi_stand':
    case 'transit':
      return { w: 10, d: 4.6, floors: 1, floorH: 3.4, wallColor: '#1e293b', trimColor: '#eab308', roofColor: '#0f172a', glassColor: '#fef08a', floorColor: '#475569', kind: 'shelter' };
    case 'apt-r101':
    case 'apt-r204':
      return { w: 24, d: 18, floors: 4, floorH: 3.9, wallColor: '#f5f0e6', trimColor: '#0f766e', roofColor: '#1e293b', glassColor: '#99f6e4', floorColor: '#c9a982', kind: 'apartment' };
    case 'apt-o102':
      return { w: 24, d: 18, floors: 3, floorH: 3.9, wallColor: '#c26d4a', trimColor: '#1e293b', roofColor: '#292524', glassColor: '#fde68a', floorColor: '#b89470', kind: 'apartment' };
    case 'apt-s401':
      return { w: 24, d: 18, floors: 5, floorH: 3.9, wallColor: '#f8fafc', trimColor: '#0284c7', roofColor: '#0f172a', glassColor: '#7dd3fc', floorColor: '#cbd5e1', kind: 'apartment' };
    case 'apt-g105':
      return { w: 24, d: 18, floors: 3, floorH: 3.9, wallColor: '#ecfdf5', trimColor: '#15803d', roofColor: '#14532d', glassColor: '#bbf7d0', floorColor: '#d4b895', kind: 'apartment' };
    default:
      // Apartment buildings
      return { w: 24, d: 18, floors: 4, floorH: 3.9, wallColor: '#f1f5f9', trimColor: lm.color, roofColor: '#1e293b', glassColor: '#bae6fd', floorColor: '#d6c7b2', kind: 'apartment' };
  }
}

/**
 * Physically constructs real, solid, walkable 3D buildings with Rapier physics colliders,
 * open doorways, windows, roofs, illuminated signage, and furnished interiors for every
 * City Life workplace, shop, transit shelter, and apartment building.
 */
export class LifeBuildings {
  private readonly group = new THREE.Group();
  private readonly built = new Map<string, BuiltLandmark>();
  private readonly sharedGeos: THREE.BufferGeometry[] = [];
  private readonly sharedMats: THREE.Material[] = [];
  private readonly sharedTex: THREE.Texture[] = [];

  constructor(scene: THREE.Scene, private readonly physics: Physics, groundY = 0.15) {
    this.group.name = 'life-buildings';
    const seenPlots = new Set<string>();

    for (const lm of CITY_LANDMARKS) {
      // Skip duplicate apartment units sharing the same building (e.g. apt-r101 & apt-r204 -> Riverside Flats)
      const plot: Plot | undefined = plotById(lm.plotId);
      const yaw = plot?.yaw ?? 0;
      const cx = plot?.x ?? lm.x;
      const cz = plot?.z ?? lm.z;
      const fx = plot?.frontX ?? lm.x;
      const fz = plot?.frontZ ?? lm.z;

      // Civic row buildings already have full rebuilt 3D shells (Stage D).
      // Car Showroom (E-02) has its own dedicated 3D showroom with 10 turntables (Stage F).
      if (lm.kind === 'civic' || lm.id === 'car_showroom') {
        if (lm.kind === 'civic') {
          const civicX = lm.id === 'city_bank' ? 44 : lm.id === 'police_hq' ? -44 : 0;
          this.built.set(lm.id, {
            landmark: lm,
            x: civicX,
            z: -56,
            frontX: civicX,
            frontZ: -41,
            yaw: 0,
            builtShell: false,
          });
        } else {
          this.built.set(lm.id, {
            landmark: lm,
            x: cx,
            z: cz,
            frontX: fx,
            frontZ: fz,
            yaw,
            builtShell: false,
          });
        }
        continue;
      }

      if (seenPlots.has(lm.plotId)) {
        const existing = [...this.built.values()].find((b) => b.landmark.plotId === lm.plotId);
        if (existing) this.built.set(lm.id, { ...existing, landmark: lm });
        continue;
      }
      seenPlots.add(lm.plotId);

      // Don't double-build on Main Street plots occupied by the two demo shells (x=0, north/south)
      const style = styleForLandmark(lm);
      const center = this.buildStructure(lm, style, cx, cz, yaw, groundY);
      this.built.set(lm.id, {
        landmark: lm,
        x: center.x,
        z: center.z,
        frontX: fx,
        frontZ: fz,
        yaw,
        builtShell: true,
      });
    }

    scene.add(this.group);
  }

  get(id: string): BuiltLandmark | undefined {
    return this.built.get(id);
  }

  all(): readonly BuiltLandmark[] {
    return [...this.built.values()];
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.sharedMats.push(m);
    return m;
  }

  private addBox(
    root: THREE.Group,
    cx: number,
    cz: number,
    yaw: number,
    lx: number,
    ly: number,
    lz: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    solid = true,
    castShadow = true,
  ): THREE.Mesh {
    const geo = new THREE.BoxGeometry(w, h, d);
    this.sharedGeos.push(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(lx, ly, lz);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    root.add(mesh);

    if (solid) {
      const cos = Math.cos(yaw);
      const sin = Math.sin(yaw);
      const wx = cx + lx * cos + lz * sin;
      const wz = cz - lx * sin + lz * cos;
      const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
      this.physics.addStaticBox(new THREE.Vector3(wx, ly, wz), new THREE.Vector3(w / 2, h / 2, d / 2), q);
    }
    return mesh;
  }

  private buildStructure(
    lm: CityLandmark,
    s: BuildStyle,
    cx: number,
    cz: number,
    yaw: number,
    groundY: number,
  ): { x: number; z: number } {
    const root = new THREE.Group();
    root.name = `life-bldg-${lm.id}`;
    root.position.set(cx, 0, cz);
    root.rotation.y = yaw;

    const totalH = s.floors * s.floorH;
    const T = 0.36;
    const doorW = Math.min(4.6, s.w * 0.36);
    const doorH = Math.min(3.3, s.floorH - 0.6);

    const wallMat = this.trackMat(new THREE.MeshStandardMaterial({ color: s.wallColor, roughness: 0.78 }));
    const trimMat = this.trackMat(new THREE.MeshStandardMaterial({ color: s.trimColor, roughness: 0.42, metalness: 0.15 }));
    const roofMat = this.trackMat(new THREE.MeshStandardMaterial({ color: s.roofColor, roughness: 0.85 }));
    const floorMat = this.trackMat(new THREE.MeshStandardMaterial({ color: s.floorColor, roughness: 0.72 }));
    const glassMat = this.trackMat(new THREE.MeshStandardMaterial({ color: s.glassColor, roughness: 0.12, metalness: 0.25, transparent: true, opacity: 0.5 }));
    const glowMat = this.trackMat(new THREE.MeshBasicMaterial({ color: '#fef9c3' }));
    const woodMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#6b4423', roughness: 0.68 }));
    const darkMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.5, metalness: 0.3 }));

    if (s.kind === 'shelter') {
      // Open-air covered Taxi Stand / Central Transit shelter
      this.addBox(root, cx, cz, yaw, 0, groundY + 0.04, 0, s.w, 0.08, s.d, floorMat, true, false);
      // Back wall
      this.addBox(root, cx, cz, yaw, 0, groundY + s.floorH / 2, -s.d / 2 + 0.15, s.w, s.floorH, 0.24, wallMat, true);
      // Side pillars
      for (const sx of [-1, 1]) {
        this.addBox(root, cx, cz, yaw, sx * (s.w / 2 - 0.25), groundY + s.floorH / 2, s.d / 2 - 0.25, 0.32, s.floorH, 0.32, darkMat, true);
      }
      // Roof canopy + yellow transit trim
      this.addBox(root, cx, cz, yaw, 0, groundY + s.floorH, 0, s.w + 0.8, 0.28, s.d + 0.8, roofMat, true);
      this.addBox(root, cx, cz, yaw, 0, groundY + s.floorH + 0.05, s.d / 2 + 0.42, s.w + 0.8, 0.22, 0.08, trimMat, false);
      // Benches
      this.addBox(root, cx, cz, yaw, -2.4, groundY + 0.32, -1.2, 3.0, 0.45, 0.6, woodMat, true);
      this.addBox(root, cx, cz, yaw, 2.4, groundY + 0.32, -1.2, 3.0, 0.45, 0.6, woodMat, true);
      // Big roof sign
      const signTex = makeBuildingSignTexture(lm.plotId, lm.name, lm.color, 'TRANSIT');
      this.sharedTex.push(signTex);
      const signMat = this.trackMat(new THREE.MeshBasicMaterial({ map: signTex }));
      const sGeo = new THREE.PlaneGeometry(7.2, 1.8);
      this.sharedGeos.push(sGeo);
      const signMesh = new THREE.Mesh(sGeo, signMat);
      signMesh.position.set(0, groundY + s.floorH + 1.1, s.d / 2 + 0.45);
      root.add(signMesh);

      this.group.add(root);
      return { x: cx, z: cz };
    }

    // 1. Solid walkable foundation floor slab
    this.addBox(root, cx, cz, yaw, 0, groundY + 0.04, 0, s.w, 0.08, s.d, floorMat, true, false);

    // 2. Ground-floor solid back, left, right walls
    this.addBox(root, cx, cz, yaw, 0, groundY + s.floorH / 2, -s.d / 2 + T / 2, s.w, s.floorH, T, wallMat, true);
    this.addBox(root, cx, cz, yaw, -s.w / 2 + T / 2, groundY + s.floorH / 2, 0, T, s.floorH, s.d, wallMat, true);
    this.addBox(root, cx, cz, yaw, s.w / 2 - T / 2, groundY + s.floorH / 2, 0, T, s.floorH, s.d, wallMat, true);

    // 3. Front wall split left & right around open walk-in doorway (+ glass windows)
    const sideW = (s.w - doorW) / 2;
    const fz = s.d / 2 - T / 2;
    for (const sx of [-1, 1]) {
      const wx = sx * (doorW / 2 + sideW / 2);
      // Lower solid wall waist + upper lintel + glass window pane
      this.addBox(root, cx, cz, yaw, wx, groundY + 0.55, fz, sideW, 1.1, T, wallMat, true);
      this.addBox(root, cx, cz, yaw, wx, groundY + s.floorH - 0.5, fz, sideW, 1.0, T, wallMat, true);
      this.addBox(root, cx, cz, yaw, wx, groundY + 2.15, fz, sideW - 0.6, s.floorH - 2.1, 0.12, glassMat, false, false);
    }
    // Header above doorway
    this.addBox(root, cx, cz, yaw, 0, groundY + doorH + (s.floorH - doorH) / 2, fz, doorW, s.floorH - doorH, T, wallMat, true);

    // Entrance canopy + accent band
    this.addBox(root, cx, cz, yaw, 0, groundY + doorH + 0.18, s.d / 2 + 1.3, doorW + 3.2, 0.24, 2.6, trimMat, false);
    this.addBox(root, cx, cz, yaw, 0, groundY + s.floorH, s.d / 2 + 0.08, s.w + 0.3, 0.32, 0.2, trimMat, false);

    // Ground-floor interior ceiling light panels (no z-fighting: suspended slightly below slab)
    for (const lx of [-s.w * 0.25, 0, s.w * 0.25]) {
      this.addBox(root, cx, cz, yaw, lx, groundY + s.floorH - 0.24, 0, 2.8, 0.08, 0.7, glowMat, false, false);
    }

    // 4. Upper floors (if multi-storey) with textured window grids
    if (s.floors > 1) {
      const upperH = (s.floors - 1) * s.floorH;
      const winTex = makeWindowGridTexture(Math.max(1, s.floors - 1), Math.max(3, Math.round(s.w / 4.2)), s.wallColor, s.glassColor);
      this.sharedTex.push(winTex);
      const upperMat = this.trackMat(new THREE.MeshStandardMaterial({ map: winTex, roughness: 0.45, metalness: 0.15 }));
      this.addBox(root, cx, cz, yaw, 0, groundY + s.floorH + upperH / 2, 0, s.w, upperH, s.d, upperMat, true);
      // Floor divider bands
      for (let f = 1; f < s.floors; f++) {
        this.addBox(root, cx, cz, yaw, 0, groundY + f * s.floorH, 0, s.w + 0.4, 0.28, s.d + 0.4, trimMat, false);
      }
    }

    // 5. Roof slab + parapet rim
    this.addBox(root, cx, cz, yaw, 0, groundY + totalH + 0.18, 0, s.w + 0.5, 0.36, s.d + 0.5, roofMat, true);
    this.addBox(root, cx, cz, yaw, 0, groundY + totalH + 0.55, s.d / 2 + 0.12, s.w + 0.5, 0.42, 0.25, trimMat, false);

    // 6. Big crisp English-only exterior sign facing the street
    const tag = s.kind === 'apartment' ? 'APARTMENTS' : lm.kind.toUpperCase();
    const signTex = makeBuildingSignTexture(lm.plotId, lm.name, lm.color, tag);
    this.sharedTex.push(signTex);
    const signMat = this.trackMat(new THREE.MeshBasicMaterial({ map: signTex }));
    const signW = Math.min(s.w - 2, 11.5);
    const signH = signW * 0.25;
    const sGeo = new THREE.PlaneGeometry(signW, signH);
    this.sharedGeos.push(sGeo);
    const signMesh = new THREE.Mesh(sGeo, signMat);
    signMesh.position.set(0, groundY + s.floorH + signH * 0.55 + 0.15, s.d / 2 + 0.28);
    root.add(signMesh);

    // 7. Theme-specific exterior emblems & furnished walk-in interiors!
    if (s.kind === 'medical') {
      const crossMat = this.trackMat(new THREE.MeshBasicMaterial({ color: lm.id === 'hospital' ? '#ef4444' : '#14b8a6' }));
      this.addBox(root, cx, cz, yaw, -signW / 2 - 1.2, groundY + s.floorH + 1.4, s.d / 2 + 0.32, 0.65, 2.1, 0.18, crossMat, false);
      this.addBox(root, cx, cz, yaw, -signW / 2 - 1.2, groundY + s.floorH + 1.4, s.d / 2 + 0.32, 2.1, 0.65, 0.18, crossMat, false);
      // Reception desk + waiting seats
      this.addBox(root, cx, cz, yaw, 0, groundY + 0.58, -2.8, 5.2, 1.05, 0.9, trimMat, true);
      this.addBox(root, cx, cz, yaw, -5.2, groundY + 0.34, 1.6, 3.2, 0.5, 0.7, darkMat, true);
      this.addBox(root, cx, cz, yaw, 5.2, groundY + 0.34, 1.6, 3.2, 0.5, 0.7, darkMat, true);
    } else if (s.kind === 'shop') {
      // Supermarket / Mall / Bazaar checkout counter + stocked shelves
      this.addBox(root, cx, cz, yaw, -s.w * 0.24, groundY + 0.58, 1.5, 3.8, 1.05, 0.9, trimMat, true);
      this.addBox(root, cx, cz, yaw, s.w * 0.24, groundY + 0.58, 1.5, 3.8, 1.05, 0.9, trimMat, true);
      for (const sx of [-6.5, 0, 6.5]) {
        if (Math.abs(sx) < s.w / 2 - 2) {
          this.addBox(root, cx, cz, yaw, sx, groundY + 1.05, -4.4, 1.2, 2.0, 5.2, darkMat, true);
        }
      }
    } else if (s.kind === 'cafe') {
      // Espresso counter + dining tables
      this.addBox(root, cx, cz, yaw, 0, groundY + 0.58, -3.5, 6.4, 1.05, 1.0, woodMat, true);
      for (const tx of [-4.6, 4.6]) {
        this.addBox(root, cx, cz, yaw, tx, groundY + 0.42, 1.8, 1.8, 0.75, 1.2, woodMat, true);
      }
    } else if (s.kind === 'warehouse' || s.kind === 'garage') {
      // Stacked crates / workbench / tool desk
      this.addBox(root, cx, cz, yaw, -s.w / 2 + 2.8, groundY + 0.7, -s.d / 2 + 2.8, 3.2, 1.3, 2.2, woodMat, true);
      this.addBox(root, cx, cz, yaw, s.w / 2 - 2.8, groundY + 0.55, -s.d / 2 + 2.6, 3.8, 1.0, 1.2, trimMat, true);
      if (s.kind === 'garage') {
        // Painted yellow service bay pad inside
        const bayMat = this.trackMat(new THREE.MeshBasicMaterial({ color: '#facc15', transparent: true, opacity: 0.28, side: THREE.DoubleSide }));
        const bay = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 6.5), bayMat);
        bay.rotation.x = -Math.PI / 2;
        bay.position.set(0, groundY + 0.1, 0.5);
        root.add(bay);
      }
    } else if (s.kind === 'school') {
      // Green chalkboard on back wall + teacher desk + student desks
      const boardMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#14532d', roughness: 0.85 }));
      this.addBox(root, cx, cz, yaw, 0, groundY + 2.0, -s.d / 2 + 0.45, 7.6, 2.0, 0.12, boardMat, false);
      this.addBox(root, cx, cz, yaw, 0, groundY + 0.45, -s.d / 2 + 3.0, 3.2, 0.8, 1.1, woodMat, true);
      for (const lx of [-5.2, 5.2]) {
        this.addBox(root, cx, cz, yaw, lx, groundY + 0.4, 1.0, 3.2, 0.75, 1.1, woodMat, true);
      }
    } else if (s.kind === 'boutique') {
      // Changing booth + display rack + cashier counter
      this.addBox(root, cx, cz, yaw, -s.w / 2 + 2.4, groundY + 1.2, -s.d / 2 + 2.2, 2.4, 2.35, 2.2, trimMat, true);
      this.addBox(root, cx, cz, yaw, 3.4, groundY + 0.58, -2.5, 4.0, 1.05, 0.9, woodMat, true);
    } else if (s.kind === 'office') {
      // Reception desk + glowing vertical accent fins
      this.addBox(root, cx, cz, yaw, 0, groundY + 0.58, -2.8, 6.2, 1.05, 1.0, darkMat, true);
      for (const sx of [-1, 1]) {
        this.addBox(root, cx, cz, yaw, sx * (s.w / 2 - 0.5), groundY + totalH / 2, s.d / 2 + 0.18, 0.42, totalH, 0.24, trimMat, false);
      }
    } else if (s.kind === 'apartment') {
      // ================================================================
      // NEWLY BUILT & LUXURY-DECORATED APARTMENT RESIDENCE
      // ================================================================
      const walnutMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#4a2f1d', roughness: 0.6 }));
      const creamMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#faf7f2', roughness: 0.88 }));
      const linenMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.9 }));
      const stoneMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#d6d3d1', roughness: 0.45 }));
      const shrubMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.9 }));
      const goldMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#d97706', metalness: 0.72, roughness: 0.3 }));
      const steelMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.75, roughness: 0.25 }));
      const warmLight = this.trackMat(new THREE.MeshBasicMaterial({ color: '#fef3c7' }));
      const railGlass = this.trackMat(new THREE.MeshStandardMaterial({ color: '#bae6fd', transparent: true, opacity: 0.38, roughness: 0.1 }));

      // --- EXTERIOR LUXURY ARCHITECTURE ---
      // Protruding balconies with glass railings & warm soffits on every upper floor
      for (let f = 1; f < s.floors; f++) {
        const by = groundY + f * s.floorH;
        for (const bx of [-s.w * 0.28, s.w * 0.28]) {
          this.addBox(root, cx, cz, yaw, bx, by + 0.12, s.d / 2 + 1.05, 6.2, 0.22, 2.0, stoneMat, false);
          this.addBox(root, cx, cz, yaw, bx, by + 0.72, s.d / 2 + 2.0, 6.2, 1.05, 0.08, railGlass, false, false);
          this.addBox(root, cx, cz, yaw, bx, by + 1.24, s.d / 2 + 2.0, 6.28, 0.08, 0.14, darkMat, false);
          // Warm balcony planter box
          this.addBox(root, cx, cz, yaw, bx - 2.1, by + 0.38, s.d / 2 + 1.65, 1.4, 0.34, 0.45, walnutMat, false);
          this.addBox(root, cx, cz, yaw, bx - 2.1, by + 0.68, s.d / 2 + 1.65, 1.2, 0.36, 0.36, shrubMat, false);
        }
      }

      // Vertical architectural fins & glowing wall sconces flanking the lobby
      for (const sx of [-1, 1]) {
        this.addBox(root, cx, cz, yaw, sx * (s.w / 2 - 0.35), groundY + totalH / 2, s.d / 2 + 0.22, 0.48, totalH, 0.36, walnutMat, false);
        // Entrance sconce lamp
        this.addBox(root, cx, cz, yaw, sx * (doorW / 2 + 0.9), groundY + 2.45, s.d / 2 + 0.24, 0.24, 0.56, 0.18, darkMat, false);
        this.addBox(root, cx, cz, yaw, sx * (doorW / 2 + 0.9), groundY + 2.45, s.d / 2 + 0.34, 0.18, 0.42, 0.06, warmLight, false, false);
        // Landscaped entrance planters with shrubs
        this.addBox(root, cx, cz, yaw, sx * (doorW / 2 + 2.6), groundY + 0.38, s.d / 2 + 1.15, 2.8, 0.68, 1.0, stoneMat, true);
        this.addBox(root, cx, cz, yaw, sx * (doorW / 2 + 2.6), groundY + 0.92, s.d / 2 + 1.15, 2.4, 0.52, 0.72, shrubMat, false);
      }

      // Rooftop garden pergola beams + warm glowing crown band
      this.addBox(root, cx, cz, yaw, 0, groundY + totalH + 0.76, s.d / 2 + 0.16, s.w + 0.5, 0.14, 0.14, warmLight, false, false);
      for (const px of [-6, -2, 2, 6]) {
        this.addBox(root, cx, cz, yaw, px, groundY + totalH + 1.35, -1.5, 0.28, 2.0, 0.28, walnutMat, false);
      }
      for (const bz of [-3.2, -1.5, 0.2]) {
        this.addBox(root, cx, cz, yaw, 0, groundY + totalH + 2.38, bz, 13.4, 0.22, 0.24, walnutMat, false);
      }

      // --- DESIGNER WALK-IN GROUND-FLOOR SUITE ---
      // Plush woven area rug under living zone (lifted slightly to avoid z-fighting)
      const rugMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#e7e5e4', roughness: 0.96 }));
      this.addBox(root, cx, cz, yaw, 0, groundY + 0.105, -1.8, 7.2, 0.03, 5.2, rugMat, false, false);

      // Accent feature wall behind the bed + warm LED cove strip + framed art
      this.addBox(root, cx, cz, yaw, 6.2, groundY + s.floorH / 2, -s.d / 2 + 0.45, 7.4, s.floorH - 0.1, 0.18, trimMat, false);
      this.addBox(root, cx, cz, yaw, 6.2, groundY + 2.1, -s.d / 2 + 0.58, 4.2, 0.08, 0.06, warmLight, false, false);
      this.addBox(root, cx, cz, yaw, 6.2, groundY + 2.75, -s.d / 2 + 0.58, 2.6, 1.0, 0.08, goldMat, false);

      // Designer King Bed: walnut frame, crisp mattress, accent throw, 2 plush pillows
      this.addBox(root, cx, cz, yaw, 6.2, groundY + 0.28, -5.0, 3.4, 0.44, 2.6, walnutMat, true);
      this.addBox(root, cx, cz, yaw, 6.2, groundY + 0.62, -5.0, 3.15, 0.28, 2.35, creamMat, false);
      this.addBox(root, cx, cz, yaw, 6.2, groundY + 0.78, -4.25, 3.15, 0.08, 0.85, trimMat, false);
      for (const px of [5.4, 7.0]) {
        this.addBox(root, cx, cz, yaw, px, groundY + 0.86, -5.75, 1.0, 0.22, 0.55, linenMat, false);
      }
      this.addBox(root, cx, cz, yaw, 6.2, groundY + 0.85, -6.22, 3.4, 1.45, 0.18, walnutMat, true);
      // Dual bedside nightstands + glowing bedside lamps
      for (const nx of [4.0, 8.4]) {
        this.addBox(root, cx, cz, yaw, nx, groundY + 0.34, -5.6, 0.85, 0.56, 0.75, walnutMat, true);
        this.addBox(root, cx, cz, yaw, nx, groundY + 0.82, -5.6, 0.36, 0.38, 0.36, warmLight, false, false);
      }

      // Walk-in Changing Room / Job Uniform Closet (back-left) + mirror
      this.addBox(root, cx, cz, yaw, -6.8, groundY + 1.3, -5.4, 3.8, 2.55, 1.65, darkMat, true);
      this.addBox(root, cx, cz, yaw, -7.75, groundY + 1.2, -4.55, 1.5, 2.15, 0.06, railGlass, false, false);
      this.addBox(root, cx, cz, yaw, -5.85, groundY + 1.2, -4.55, 1.5, 2.15, 0.06, trimMat, false);
      this.addBox(root, cx, cz, yaw, -6.8, groundY + 2.58, -4.55, 3.8, 0.08, 0.12, warmLight, false, false);
      const closetSignTex = makeBuildingSignTexture('CLOSET', 'JOB UNIFORMS', lm.color, 'PRESS C');
      this.sharedTex.push(closetSignTex);
      const csMesh = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.75), this.trackMat(new THREE.MeshBasicMaterial({ map: closetSignTex })));
      csMesh.position.set(-6.8, groundY + 3.05, -4.52);
      root.add(csMesh);

      // Living Zone: L-shaped plush sofa + throw pillows + coffee table + flat-screen TV console
      const sofaMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.82 }));
      this.addBox(root, cx, cz, yaw, 0, groundY + 0.36, -3.9, 4.2, 0.62, 1.25, sofaMat, true);
      this.addBox(root, cx, cz, yaw, -1.65, groundY + 0.36, -2.55, 1.25, 0.62, 2.2, sofaMat, true);
      // Throw pillows
      this.addBox(root, cx, cz, yaw, 1.4, groundY + 0.78, -4.15, 0.55, 0.42, 0.25, trimMat, false);
      this.addBox(root, cx, cz, yaw, -1.4, groundY + 0.78, -4.15, 0.55, 0.42, 0.25, goldMat, false);
      // Coffee table
      this.addBox(root, cx, cz, yaw, 0.4, groundY + 0.28, -1.8, 2.1, 0.42, 1.05, walnutMat, true);
      // TV media console + flat-screen glowing TV
      this.addBox(root, cx, cz, yaw, 0.4, groundY + 0.34, 0.85, 3.2, 0.56, 0.62, walnutMat, true);
      this.addBox(root, cx, cz, yaw, 0.4, groundY + 1.22, 0.85, 2.5, 1.28, 0.1, darkMat, false);
      this.addBox(root, cx, cz, yaw, 0.4, groundY + 1.22, 0.78, 2.34, 1.12, 0.04, this.trackMat(new THREE.MeshBasicMaterial({ color: '#1e3a8a' })), false, false);

      // Mini Kitchenette (east side near front): counter, sink, upper cabinets, stainless fridge
      this.addBox(root, cx, cz, yaw, 8.8, groundY + 0.5, 1.6, 1.1, 0.92, 4.4, stoneMat, true);
      this.addBox(root, cx, cz, yaw, 8.8, groundY + 2.35, 1.6, 0.7, 0.85, 3.2, walnutMat, false);
      this.addBox(root, cx, cz, yaw, 8.8, groundY + 1.05, 4.6, 1.1, 2.0, 1.2, steelMat, true);

      // Study Desk + Chair + Glowing Desk Lamp (west side)
      this.addBox(root, cx, cz, yaw, -7.8, groundY + 0.46, 1.4, 2.4, 0.82, 1.1, walnutMat, true);
      this.addBox(root, cx, cz, yaw, -7.8, groundY + 1.1, 1.4, 0.32, 0.45, 0.32, warmLight, false, false);
      this.addBox(root, cx, cz, yaw, -7.8, groundY + 0.34, 2.45, 0.72, 0.56, 0.72, darkMat, true);

      // Indoor potted corner plants
      for (const [px, pz] of [[-9.6, -6.2], [9.6, -6.2], [-9.6, 5.4]] as const) {
        this.addBox(root, cx, cz, yaw, px, groundY + 0.34, pz, 0.7, 0.58, 0.7, stoneMat, true);
        this.addBox(root, cx, cz, yaw, px, groundY + 1.08, pz, 0.85, 1.05, 0.85, shrubMat, false);
      }

      // --- EXTRA LUXURY DECOR LAYERS ---
      // 1. Half-height walnut wood-slat room divider (separating bedroom & living room)
      for (let i = 0; i < 6; i++) {
        this.addBox(root, cx, cz, yaw, 3.0, groundY + 1.25, -6.0 + i * 0.52, 0.12, 2.4, 0.16, walnutMat, true);
      }

      // 2. Dining nook (walnut table + 4 chairs + glowing pendant lamp)
      this.addBox(root, cx, cz, yaw, 4.6, groundY + 0.42, 3.8, 2.2, 0.76, 1.4, walnutMat, true);
      for (const [cxOff, czOff] of [[-0.65, -0.95], [0.65, -0.95], [-0.65, 0.95], [0.65, 0.95]] as const) {
        this.addBox(root, cx, cz, yaw, 4.6 + cxOff, groundY + 0.28, 3.8 + czOff, 0.5, 0.48, 0.5, trimMat, true);
      }
      this.addBox(root, cx, cz, yaw, 4.6, groundY + 2.75, 3.8, 0.9, 0.14, 0.9, warmLight, false, false);
      this.addBox(root, cx, cz, yaw, 4.6, groundY + 3.25, 3.8, 0.06, 0.9, 0.06, darkMat, false, false);

      // 3. Kitchen backsplash & stainless range hood
      this.addBox(root, cx, cz, yaw, 9.45, groundY + 1.42, 1.6, 0.12, 1.0, 4.2, creamMat, false);
      this.addBox(root, cx, cz, yaw, 8.95, groundY + 2.38, 1.6, 0.72, 0.32, 1.1, steelMat, false);

      // 4. Designer bookshelf with accent books beside the study desk
      this.addBox(root, cx, cz, yaw, -9.85, groundY + 1.15, 1.4, 0.55, 2.2, 1.8, walnutMat, true);
      const bookColors = ['#0284c7', '#dc2626', '#16a34a', '#d97706'];
      bookColors.forEach((col, bi) => {
        this.addBox(root, cx, cz, yaw, -9.62, groundY + 0.55 + bi * 0.48, 1.4, 0.24, 0.28, 1.35, this.trackMat(new THREE.MeshStandardMaterial({ color: col, roughness: 0.7 })), false);
      });

      // 5. En-suite bathroom corner (glass shower partition + vanity mirror + light)
      this.addBox(root, cx, cz, yaw, -9.5, groundY + 1.25, -2.1, 2.0, 2.4, 0.08, railGlass, false, false);
      this.addBox(root, cx, cz, yaw, -10.8, groundY + 0.52, -3.2, 0.75, 0.9, 1.6, stoneMat, true);
      this.addBox(root, cx, cz, yaw, -11.2, groundY + 1.6, -3.2, 0.06, 1.1, 1.2, railGlass, false, false);
      this.addBox(root, cx, cz, yaw, -11.18, groundY + 2.22, -3.2, 0.08, 0.1, 1.2, warmLight, false, false);

      // 6. Sheer floor-to-ceiling curtains framing the front glass windows
      for (const curX of [-doorW / 2 - 0.5, doorW / 2 + 0.5, -s.w / 2 + 1.1, s.w / 2 - 1.1]) {
        this.addBox(root, cx, cz, yaw, curX, groundY + s.floorH / 2 - 0.1, s.d / 2 - 0.65, 0.85, s.floorH - 0.45, 0.14, linenMat, false, false);
      }

      // 7. Living room chandelier pendant fixture
      this.addBox(root, cx, cz, yaw, 0.4, groundY + 2.95, -1.8, 1.9, 0.1, 1.9, goldMat, false, false);
      this.addBox(root, cx, cz, yaw, 0.4, groundY + 2.9, -1.8, 1.6, 0.08, 1.6, warmLight, false, false);
      this.addBox(root, cx, cz, yaw, 0.4, groundY + 3.4, -1.8, 0.08, 0.85, 0.08, darkMat, false, false);

      // --- MODERN COVERED CARPORT GARAGE (east side) ---
      const gx = s.w / 2 + 2.8;
      this.addBox(root, cx, cz, yaw, gx, groundY + 0.04, 0, 4.6, 0.08, 7.6, this.trackMat(new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.85 })), true, false);
      this.addBox(root, cx, cz, yaw, gx, groundY + 3.05, 0, 5.0, 0.24, 8.0, roofMat, true);
      this.addBox(root, cx, cz, yaw, gx, groundY + 2.88, 0, 0.35, 0.06, 6.2, warmLight, false, false);
      for (const gz of [-3.5, 3.5]) {
        this.addBox(root, cx, cz, yaw, gx + 2.1, groundY + 1.52, gz, 0.24, 3.05, 0.24, darkMat, true);
      }
      const lineMat = this.trackMat(new THREE.MeshBasicMaterial({ color: '#facc15', side: THREE.DoubleSide }));
      for (const lx of [-1.8, 1.8]) {
        const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 6.0), lineMat);
        stripe.rotation.x = -Math.PI / 2;
        stripe.position.set(gx + lx, groundY + 0.1, 0);
        root.add(stripe);
      }
      const pkgTex = makeBuildingSignTexture('GARAGE', 'RESIDENT PARKING', '#facc15', 'PRIVATE');
      this.sharedTex.push(pkgTex);
      const pkgMesh = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 0.9), this.trackMat(new THREE.MeshBasicMaterial({ map: pkgTex })));
      pkgMesh.position.set(gx, groundY + 3.65, 3.98);
      root.add(pkgMesh);
    }

    this.group.add(root);
    return { x: cx, z: cz };
  }

  dispose(): void {
    this.sharedGeos.forEach((g) => g.dispose());
    this.sharedMats.forEach((m) => m.dispose());
    this.sharedTex.forEach((t) => t.dispose());
  }
}
