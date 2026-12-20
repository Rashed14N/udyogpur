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
    default:
      // Apartment buildings
      return { w: 22, d: 16, floors: 3, floorH: 3.8, wallColor: '#e2e8f0', trimColor: lm.color, roofColor: '#1e293b', glassColor: '#bae6fd', floorColor: '#d6c7b2', kind: 'apartment' };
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
      // FULL WALK-IN FURNISHED GROUND-FLOOR APARTMENT SUITE!
      // Wooden Bed + White Mattress + Pillow + Headboard (back-right)
      this.addBox(root, cx, cz, yaw, 5.8, groundY + 0.28, -4.4, 3.0, 0.45, 2.4, woodMat, true);
      this.addBox(root, cx, cz, yaw, 5.8, groundY + 0.62, -4.4, 2.75, 0.28, 2.15, this.trackMat(new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.9 })), false);
      this.addBox(root, cx, cz, yaw, 5.8, groundY + 0.85, -5.3, 2.2, 0.22, 0.55, trimMat, false);
      this.addBox(root, cx, cz, yaw, 5.8, groundY + 0.75, -5.65, 3.0, 1.4, 0.18, woodMat, true);

      // Walk-in Changing Room / Job Uniform Closet (back-left)
      this.addBox(root, cx, cz, yaw, -6.2, groundY + 1.25, -4.6, 2.8, 2.45, 1.6, darkMat, true);
      this.addBox(root, cx, cz, yaw, -6.2, groundY + 1.15, -3.76, 1.2, 2.05, 0.08, trimMat, false);
      const closetSignTex = makeBuildingSignTexture('CLOSET', 'JOB UNIFORMS', lm.color, 'PRESS C');
      this.sharedTex.push(closetSignTex);
      const csMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.65), this.trackMat(new THREE.MeshBasicMaterial({ map: closetSignTex })));
      csMesh.position.set(-6.2, groundY + 2.85, -3.75);
      root.add(csMesh);

      // Sofa + Coffee Table + Desk
      this.addBox(root, cx, cz, yaw, 0, groundY + 0.36, -3.8, 3.8, 0.62, 1.2, this.trackMat(new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.8 })), true);
      this.addBox(root, cx, cz, yaw, 0, groundY + 0.28, -1.6, 2.0, 0.42, 1.0, woodMat, true);
      this.addBox(root, cx, cz, yaw, -6.2, groundY + 0.46, 0.8, 2.4, 0.82, 1.1, woodMat, true);

      // Covered Garage Carport right beside the building (east side)
      const gx = s.w / 2 + 2.8;
      this.addBox(root, cx, cz, yaw, gx, groundY + 0.04, 0, 4.4, 0.08, 7.2, this.trackMat(new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.85 })), true, false);
      this.addBox(root, cx, cz, yaw, gx, groundY + 3.0, 0, 4.8, 0.22, 7.6, roofMat, true);
      for (const gz of [-3.3, 3.3]) {
        this.addBox(root, cx, cz, yaw, gx + 2.0, groundY + 1.5, gz, 0.22, 3.0, 0.22, darkMat, true);
      }
      const lineMat = this.trackMat(new THREE.MeshBasicMaterial({ color: '#facc15', side: THREE.DoubleSide }));
      for (const lx of [-1.7, 1.7]) {
        const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 5.8), lineMat);
        stripe.rotation.x = -Math.PI / 2;
        stripe.position.set(gx + lx, groundY + 0.1, 0);
        root.add(stripe);
      }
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
