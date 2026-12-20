import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ADMIN, GALLERY_COLS } from '../config/civic';
import { typeById } from '../economy/buildingTypes';
import type { Physics } from '../core/physics';
import { CivicHall } from './civicHall';
import type { Materials } from './materials';
import { familyExterior, materialFor } from './families';
import { itemModel } from './tenantBuilding';

/**
 * Police HQ (west civic building): Report a Crime desk and City Models bay on the ground floor,
 * Dispatch & Investigation desk upstairs.
 */
const SCALE = 30;
export class AdminHall extends CivicHall {
  constructor(scene: THREE.Scene, physics: Physics, mats: Materials) {
    super(scene, physics, mats, ADMIN, 'admin-building');
  }

  protected override nameAccent(): string {
    return '#60a5fa';
  }

  protected override extras(): void {
    const { x0, x1, z0, wall } = this.b;
    // Police HQ dispatch board.
    const board = this.canvasPlane(9, 2.6, 1024, (g, w, h) => {
      g.fillStyle = '#0f172a';
      g.fillRect(0, 0, w, h);
      g.fillStyle = this.b.colour;
      g.fillRect(0, 0, w, 14);
      g.fillStyle = '#ffffff';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = `800 ${h * 0.22}px "Segoe UI", system-ui, sans-serif`;
      g.fillText('POLICE HQ · DISPATCH & CASES', w / 2, h * 0.36);
      g.fillStyle = '#93c5fd';
      g.font = `600 ${h * 0.11}px "Segoe UI", system-ui, sans-serif`;
      g.fillText('Report theft or lost cars · Press E at a desk or P → Police', w / 2, h * 0.66);
      g.fillStyle = '#cbd5e1';
      g.font = `500 ${h * 0.085}px "Segoe UI", system-ui, sans-serif`;
      g.fillText('Only hired Police Officers may investigate & close cases', w / 2, h * 0.84);
    }, 0.7);
    board.mesh.position.set(x0 + wall + 0.03, this.y(0) + 2.7, z0 + 16.8);
    board.mesh.rotation.y = Math.PI / 2;
    // Blue police stripe above the front entrance.
    this.box(x1 - x0, 0.22, 0.08, (x0 + x1) / 2, this.y(1) - 0.35, this.b.z1 + 0.03, this.mats.emissive('#2563eb', 1.2), false);
    this.buildGallery();
    for (const [x, f] of [[x1 - 2, 0], [x1 - 2, 1], [x0 + 9, 1]] as const) {
      const p = itemModel('plant', '#3f8a3f');
      p.position.set(x, this.y(f), -50);
      this.root.add(p);
    }
  }

  /** City architectural models on plinths, English-only plaques. */
  private buildGallery(): void {
    const plinth = this.mats.concrete('#cbd5e1');
    const gallery = ADMIN.gallery ?? [];
    const rows = [...new Set(gallery.map((g) => g.z))].sort((a, b) => b - a);
    const CW = 512;
    const CH = 128;
    const cols = GALLERY_COLS.length;
    const canvas = document.createElement('canvas');
    canvas.width = CW * cols;
    canvas.height = CH * rows.length;
    const g2 = canvas.getContext('2d')!;
    const quads: THREE.BufferGeometry[] = [];
    for (const p of gallery) {
      const type = typeById(p.typeId)!;
      const row = rows.indexOf(p.z);
      const col = GALLERY_COLS.indexOf(p.x as (typeof GALLERY_COLS)[number]);
      const h = row === rows.length - 1 ? 1.3 : 0.9;
      this.box(1.6, h, 1.6, p.x, this.y(0) + h / 2, p.z, plinth);
      const top = this.y(0) + h;
      const ext = familyExterior(type, this.b.colour);
      for (const b of ext.boxes) {
        const [w, hh, d] = b.size;
        this.box(w / SCALE, hh / SCALE, d / SCALE, p.x + b.pos[0] / SCALE, top + b.pos[1] / SCALE, p.z + (b.pos[2] + type.footprint.d / 2) / SCALE, materialFor(b.m, this.mats, this.b.colour), false, 0.4, b.rot);
      }
      const cx = col * CW;
      const cy = row * CH;
      g2.fillStyle = '#0f172a';
      g2.fillRect(cx, cy, CW, CH);
      g2.fillStyle = this.b.colour;
      g2.fillRect(cx, cy, 10, CH);
      g2.fillStyle = '#ffffff';
      g2.textBaseline = 'middle';
      g2.font = '700 40px "Segoe UI", system-ui, sans-serif';
      g2.fillText(type.en, cx + 26, cy + 44, CW - 40);
      g2.fillStyle = '#93c5fd';
      g2.font = '500 24px "Segoe UI", system-ui, sans-serif';
      g2.fillText(`${type.floors} floor${type.floors > 1 ? 's' : ''} · ${type.footprint.w}×${type.footprint.d} m`, cx + 26, cy + 92, CW - 40);
      const quad = new THREE.PlaneGeometry(1.5, 0.375);
      const uv = quad.attributes.uv as THREE.BufferAttribute;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, (col + uv.getX(k)) / cols, 1 - (row + 1 - uv.getY(k)) / rows.length);
      quad.translate(p.x, this.y(0) + h * 0.5, p.z + 0.81);
      quads.push(quad);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    this.textures.push(tex);
    const merged = mergeGeometries(quads, false)!;
    quads.forEach((q) => q.dispose());
    this.geometries.push(merged);
    const mesh = new THREE.Mesh(merged, this.mat(new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: 0.45, roughness: 0.6 })));
    this.root.add(mesh);
  }
}
