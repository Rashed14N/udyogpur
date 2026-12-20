import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { COUNTER_D } from '../config/centre';
import { STATIONS, civicFloorY, type CivicBuilding, type Station, type StationId } from '../config/civic';
import type { Physics } from '../core/physics';
import { metricBox } from './geometry';
import type { Materials } from './materials';

/**
 * One building of the civic row (Admin Building, City Center, Bank), built from its CivicBuilding
 * data: a paved forecourt, floors behind a glass front, a lift when it has more than one floor,
 * counters you press E at with a sign above each, and the floor names. Static parts are merged per
 * material (a handful of draw calls); every wall, slab, counter and the lift shaft is solid.
 */

/** The sign above each counter: English-only City Life sign and colour. */
export const STATION_SIGNS: Record<StationId, { en: string; bn: string; colour: string }> = {
  register: { en: 'APPLY FOR JOBS', bn: '', colour: '#0f766e' },
  furniture: { en: 'FREELANCE GIGS', bn: '', colour: '#0284c7' },
  tech: { en: 'CITY ERRANDS', bn: '', colour: '#0ea5e9' },
  services: { en: 'CITIZEN SERVICES', bn: '', colour: '#16a34a' },
  booking: { en: 'LICENCES & PERMITS', bn: '', colour: '#7c3aed' },
  agreements: { en: 'TOWN HALL DESK', bn: '', colour: '#db2777' },
  'choose-type': { en: 'REPORT A CRIME', bn: '', colour: '#2563eb' },
  'design-rooms': { en: 'DISPATCH & CASES', bn: '', colour: '#1d4ed8' },
  balance: { en: 'DEPOSIT / WITHDRAW', bn: '', colour: '#d97706' },
  statement: { en: 'BANK STATEMENT', bn: '', colour: '#b45309' },
  daily: { en: '24/7 ATM', bn: '', colour: '#eab308' },
  lift: { en: 'LIFT', bn: '', colour: '#64748b' },
  'type-card': { en: 'CITY MODEL', bn: '', colour: '#2563eb' },
};

export const FONT_EN = '"Segoe UI", system-ui, sans-serif';
export const FONT_BN = '"Noto Sans Bengali", "Nirmala UI", "Hind Siliguri", system-ui, sans-serif';

export class CivicHall {
  readonly root = new THREE.Group();
  protected readonly stations: readonly Station[];
  private readonly parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  protected readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  protected readonly textures: THREE.Texture[] = [];
  /** Live boards a building redraws (kept here: subclass fields do not exist yet during extras()). */
  protected readonly boards: { canvas: HTMLCanvasElement; tex: THREE.CanvasTexture }[] = [];

  constructor(
    scene: THREE.Scene,
    protected readonly physics: Physics,
    protected readonly mats: Materials,
    readonly b: CivicBuilding,
    name: string,
  ) {
    this.root.name = name;
    this.stations = STATIONS.filter((s) => s.building === b.id);
    scene.add(this.root);
    this.buildForecourt();
    this.buildShell();
    if (b.lift) this.buildLift();
    this.buildCounters();
    this.buildSigns();
    this.extras();
    this.flush();
  }

  /** What a particular building adds (boards, props); runs before the merge, from the base constructor, so it may use only base fields. */
  protected extras(): void {}

  protected y(f: number): number {
    return civicFloorY(this.b, f);
  }

  /** A box (world centre, size); solid unless told otherwise. */
  protected box(w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material, solid = true, tex = 2, rot?: [number, number, number]): void {
    const g = metricBox(w, h, d, tex);
    if (rot) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot)));
    g.translate(x, y, z);
    const list = this.parts.get(m) ?? [];
    list.push(g);
    this.parts.set(m, list);
    if (solid) this.physics.addStaticBox(new THREE.Vector3(x, y, z), new THREE.Vector3(w / 2, h / 2, d / 2));
  }

  private flush(): void {
    for (const [m, list] of this.parts) {
      const merged = mergeGeometries(list, false);
      list.forEach((g) => g.dispose());
      if (!merged) continue;
      this.geometries.push(merged);
      const mesh = new THREE.Mesh(merged, m);
      mesh.castShadow = !(m as THREE.MeshStandardMaterial).transparent;
      mesh.receiveShadow = true;
      this.root.add(mesh);
    }
    this.parts.clear();
  }

  protected mat<T extends THREE.Material>(m: T): T {
    this.materials.push(m);
    return m;
  }

  protected canvasPlane(w: number, h: number, px: number, draw: (g: CanvasRenderingContext2D, cw: number, ch: number) => void, glow = 0.35): { mesh: THREE.Mesh; canvas: HTMLCanvasElement; tex: THREE.CanvasTexture } {
    const canvas = document.createElement('canvas');
    canvas.width = px;
    canvas.height = Math.round((px * h) / w);
    draw(canvas.getContext('2d')!, canvas.width, canvas.height);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    this.textures.push(tex);
    const geo = new THREE.PlaneGeometry(w, h);
    this.geometries.push(geo);
    const mesh = new THREE.Mesh(geo, this.mat(new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: glow, roughness: 0.5 })));
    this.root.add(mesh);
    return { mesh, canvas, tex };
  }

  /** A dark sign with a crisp English title (and optional subtitle) and coloured strip. */
  protected sign(w: number, h: number, en: string, bn: string, colour: string, glow = 0.6): THREE.Mesh {
    return this.canvasPlane(w, h, 512, (g, cw, ch) => {
      g.fillStyle = '#0f172a';
      g.fillRect(0, 0, cw, ch);
      g.fillStyle = colour;
      g.fillRect(0, ch - 10, cw, 10);
      g.fillStyle = '#ffffff';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      if (bn) {
        g.font = `700 ${ch * 0.3}px ${FONT_EN}`;
        g.fillText(en, cw / 2, ch * 0.3, cw - 20);
        g.font = `600 ${ch * 0.28}px ${FONT_BN}`;
        g.fillText(bn, cw / 2, ch * 0.68, cw - 20);
      } else {
        g.font = `800 ${ch * 0.36}px ${FONT_EN}`;
        g.fillText(en, cw / 2, ch * 0.46, cw - 24);
      }
    }, glow).mesh;
  }

  // ------------------------------------------------------------- forecourt ---
  private buildForecourt(): void {
    const { x0, x1, z0, z1 } = this.b.forecourt;
    const paving = this.mats.pavers();
    // Paving slab from the hedge to the front door, solid down to the ground plane (-0.03): without it the
    // step from bare ground up onto the plaza (0.15) or into the hall is too tall to climb, and you can't walk out.
    this.box(x1 - x0, 0.05, z1 - z0, (x0 + x1) / 2, -0.005, (z0 + z1) / 2, paving, true, 3);
    // Planters along the sides, and two lamp posts at the door.
    const planter = this.mats.concrete('#b5b0a6');
    const green = this.mats.matte('#3f7a3c', 0.95);
    for (const px of [x0 + 3, x1 - 3]) {
      for (const z of [-33, -39]) {
        this.box(3, 0.6, 1.4, px, 0.3, z, planter);
        this.box(2.7, 0.35, 1.1, px, 0.75, z, green, false);
      }
    }
    for (const sx of [-1, 1]) {
      const lx = this.b.door.x + sx * 5;
      this.box(0.18, 4.2, 0.18, lx, 2.1, this.b.z1 + 2.5, this.mats.darkMetal());
      this.box(0.5, 0.2, 0.5, lx, 4.25, this.b.z1 + 2.5, this.mats.emissive('#fff3d6', 2.2), false);
    }
  }

  // ----------------------------------------------------------------- shell ---
  private buildShell(): void {
    const { x0, x1, z0, z1, wall: T, floors, door } = this.b;
    const W = x1 - x0;
    const D = z1 - z0;
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    const top = this.y(floors);
    const clad = this.mats.cladding('#d9dde2');
    const dark = this.mats.cladding('#2c3440');
    const wallIn = this.mats.plaster('#f1efea');
    const floorMat = this.mats.flooring('terrazzo');
    // Lit from below only by the sky's bounce light: a little self-glow keeps it from looking brown.
    const ceiling = this.mat(new THREE.MeshStandardMaterial({ color: '#f3f1ec', emissive: '#f3f1ec', emissiveIntensity: 0.45, roughness: 0.9 }));
    const glass = this.mats.glassPane('#cfe6f2');
    const lightCols = Math.max(1, Math.floor((W - 8) / 12) + 1);

    // Slabs: the ground slab, the upper floors, the roof.
    this.box(W, this.b.y0, D, cx, this.b.y0 / 2, cz, floorMat);
    for (let f = 1; f <= floors; f++) {
      const y = this.y(f);
      this.box(W, 0.3, D, cx, y - 0.15, cz, f === floors ? this.mats.concrete('#8d8b86') : floorMat);
      // Ceiling skin just under each slab, so the floor texture never shows from below.
      this.box(W - 2 * T, 0.02, D - 2 * T, cx, y - 0.31, cz, ceiling, false);
      // Light panels on the ceiling.
      for (let i = 0; i < lightCols; i++) for (let k = 0; k < 3; k++) this.box(5, 0.04, 1.2, cx + (i - (lightCols - 1) / 2) * 12, y - 0.34, z0 + 6 + k * 8, this.mats.emissive('#fffaf0', 1.6), false);
    }
    // Side and back walls (full height + parapet).
    const H = top + 1.2;
    for (const [w, d, x, z] of [
      [T, D, x0 + T / 2, cz],
      [T, D, x1 - T / 2, cz],
      [W, T, cx, z0 + T / 2],
    ] as const) {
      this.box(w, H, d, x, H / 2, z, clad);
      // Inner plaster face.
      const inX = w === T ? (x < cx ? x + T / 2 + 0.01 : x - T / 2 - 0.01) : x;
      const inZ = d === T ? z + T / 2 + 0.01 : z;
      this.box(w === T ? 0.02 : W - 2 * T, top, d === T ? 0.02 : D - 2 * T, inX, top / 2, inZ, wallIn, false);
    }
    // Front: glass on every floor between dark spandrel bands; the door opening on the ground floor.
    const bays = Math.round(W / 4);
    for (let f = 0; f < floors; f++) {
      const y = this.y(f);
      const yTop = this.y(f + 1) - 0.3;
      this.box(W, 0.9, 0.4, cx, yTop - 0.15, z1 - 0.2, dark, false);
      const gh = yTop - y;
      if (f === 0) {
        // Glass both sides of the door, a transom above it.
        const left = door.x - door.w / 2 - x0;
        const right = x1 - (door.x + door.w / 2);
        this.box(left - 0.1, gh, 0.06, x0 + left / 2, y + gh / 2, z1 - 0.15, glass);
        this.box(right - 0.1, gh, 0.06, x1 - right / 2, y + gh / 2, z1 - 0.15, glass);
        this.box(door.w, gh - door.h, 0.06, door.x, y + door.h + (gh - door.h) / 2, z1 - 0.15, glass);
        // Door frame.
        for (const sx of [-1, 1]) this.box(0.16, door.h, 0.3, door.x + sx * (door.w / 2 + 0.08), y + door.h / 2, z1 - 0.15, dark);
        this.box(door.w + 0.32, 0.16, 0.3, door.x, y + door.h + 0.08, z1 - 0.15, dark, false);
      } else this.box(W - 0.2, gh, 0.06, cx, y + gh / 2, z1 - 0.15, glass);
      // Mullions.
      for (let i = 1; i < bays; i++) {
        const x = x0 + (W * i) / bays;
        if (f === 0 && Math.abs(x - door.x) < door.w / 2 + 0.3) continue;
        this.box(0.08, gh, 0.12, x, y + gh / 2, z1 - 0.1, dark, false);
      }
    }
    // Parapet band and canopy over the door.
    this.box(W, 1.2, 0.4, cx, top + 0.6, z1 - 0.2, dark);
    this.box(door.w + 3, 0.2, 2.4, door.x, this.y(0) + door.h + 0.6, z1 + 1.2, dark, false);
  }

  // ------------------------------------------------------------------ lift ---
  private buildLift(): void {
    const L = this.b.lift!;
    const steel = this.mats.stainless();
    const frame = this.mats.cladding('#2c3440');
    for (let f = 0; f < this.b.floors; f++) {
      const y = this.y(f);
      const h = this.b.floorH - 0.3;
      // Shaft walls (solid), doors in the south face.
      this.box(L.w, h, L.d, L.x, y + h / 2, L.z, frame);
      for (const sx of [-1, 1]) this.box(L.w / 4 - 0.04, 2.4, 0.04, L.x + (sx * L.w) / 8, y + 1.2, L.z + L.d / 2 + 0.03, steel, false);
      // Call panel beside the doors.
      this.box(0.3, 0.5, 0.05, L.x + L.w / 2 - 0.25, y + 1.3, L.z + L.d / 2 + 0.05, this.mats.emissive('#7fd0ff', 1.2), false);
    }
  }

  // -------------------------------------------------------------- counters ---
  /** One counter body per station colour (shared materials keep the draw calls down). */
  private readonly bodies = new Map<string, THREE.Material>();
  protected counterBody(colour: string): THREE.Material {
    let m = this.bodies.get(colour);
    if (!m) {
      m = this.mat(new THREE.MeshStandardMaterial({ color: colour, roughness: 0.5 }));
      this.bodies.set(colour, m);
    }
    return m;
  }

  private buildCounters(): void {
    const top = this.mats.matte('#f2efe9', 0.35);
    for (const s of this.stations) {
      if (s.id === 'lift' || s.id === 'type-card') continue;
      const y = this.y(s.floor);
      this.box(3.4, 1.0, 0.7, s.x, y + 0.5, s.z, this.counterBody(STATION_SIGNS[s.id].colour));
      this.box(3.6, 0.05, 0.85, s.x, y + 1.025, s.z, top, false);
      // A screen on the counter, facing the visitor.
      this.box(0.6, 0.38, 0.04, s.x + 0.9, y + 1.25, s.z - 0.1, this.mats.emissive('#20394f', 0.8), false);
    }
  }

  // ----------------------------------------------------------------- signs ---
  private buildSigns(): void {
    const { x0, x1, z1, z0, floors, wall } = this.b;
    const W = x1 - x0;
    // Name across the top of the front.
    const nameW = Math.min(30, W - 4);
    const name = this.canvasPlane(nameW, 1.1, 2048, (g, w, h) => {
      g.fillStyle = '#0f172a';
      g.fillRect(0, 0, w, h);
      g.fillStyle = this.b.colour;
      g.fillRect(0, h - 10, w, 10);
      g.fillStyle = '#ffffff';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      if (this.b.bn) {
        g.font = `700 ${h * 0.36}px ${FONT_EN}`;
        g.fillText(this.b.en.toUpperCase(), w / 2, h * 0.3, w - 40);
        g.fillStyle = this.nameAccent();
        g.font = `600 ${h * 0.34}px ${FONT_BN}`;
        g.fillText(this.b.bn, w / 2, h * 0.74, w - 40);
      } else {
        g.font = `800 ${h * 0.48}px ${FONT_EN}`;
        g.fillText(this.b.en.toUpperCase(), w / 2, h * 0.46, w - 48);
      }
    }, 0.9);
    name.mesh.position.set((x0 + x1) / 2, this.y(floors) + 0.6, z1 + 0.02);

    // Each counter's sign hangs above it, facing the door.
    for (const s of this.stations) {
      if (s.id === 'type-card') continue; // gallery models have name plates on their plinths
      const t = STATION_SIGNS[s.id];
      const lift = s.id === 'lift';
      const m = this.sign(lift ? 1.4 : 3.2, lift ? 0.5 : 0.8, t.en, t.bn, t.colour);
      const L = this.b.lift;
      if (lift && L) m.position.set(L.x, this.y(s.floor) + 2.9, L.z + L.d / 2 + 0.05);
      else m.position.set(s.x, this.y(s.floor) + 2.7, s.z - COUNTER_D + 0.2);
    }

    // The floor's name on the back wall of every floor.
    const cx = (x0 + x1) / 2;
    this.b.floorNames.forEach((n, f) => {
      const plate = this.canvasPlane(6, 1.2, 1024, (g, w, h) => {
        g.fillStyle = '#ffffff';
        g.fillRect(0, 0, w, h);
        g.fillStyle = this.b.colour;
        g.fillRect(0, 0, 18, h);
        g.fillStyle = '#16202c';
        g.textBaseline = 'middle';
        if (n.bn) {
          g.font = `700 ${h * 0.3}px ${FONT_EN}`;
          g.fillText(`${f === 0 ? 'G' : f} · ${n.en}`, 40, h * 0.32);
          g.font = `600 ${h * 0.28}px ${FONT_BN}`;
          g.fillText(n.bn, 40, h * 0.72);
        } else {
          g.font = `800 ${h * 0.36}px ${FONT_EN}`;
          g.fillText(`${f === 0 ? 'G' : f} · ${n.en}`, 40, h * 0.5);
        }
      }, 0.25);
      plate.mesh.position.set(cx - 6, this.y(f) + 3.1, z0 + wall + 0.03);
    });
  }

  /** The colour of the Bangla name on the front. */
  protected nameAccent(): string {
    return '#9fd0ff';
  }

  dispose(): void {
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
    this.textures.forEach((t) => t.dispose());
  }
}
