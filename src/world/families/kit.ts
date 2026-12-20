/**
 * The vocabulary the six family modules draw their exteriors in: axis-aligned boxes (plus a few
 * rotated ones) in the footprint's own frame — x centred, the front face on z = 0, the building
 * running back to z = −d, y from the ground. Boxes only, so tests can prove no two faces fight.
 */
import type { BuildingType } from '../../economy/buildingTypes';
import { FLOOR_PITCH } from '../typedLayout';

export type PartMaterial = 'glass' | 'steel' | 'slab' | 'accent' | 'brick' | 'plaster' | 'stone' | 'concrete' | 'corrugated' | 'awning' | 'timber' | 'green' | 'solar' | 'sign' | 'dome';

export interface ExtBox {
  m: PartMaterial;
  size: [number, number, number];
  pos: [number, number, number];
  /** Only the Gallery model draws the body (walls, roof cap); a real building has its own and takes the decorations. */
  layer: 'body' | 'deco';
  solid: boolean;
  /** Euler rotation (escalators, sloped roofs). Skipped by the coplanar test. */
  rot?: [number, number, number];
}

export interface Exterior {
  boxes: ExtBox[];
  /** Total height to the roof finish. */
  height: number;
}

/** A recorder of boxes with the handful of shapes every family uses. */
export class Ext {
  readonly boxes: ExtBox[] = [];
  readonly w: number;
  readonly d: number;
  readonly F: number;
  /** Height to the roof finish. */
  readonly H: number;

  constructor(readonly t: BuildingType, readonly accent: string) {
    this.w = t.footprint.w;
    this.d = t.footprint.d;
    this.F = t.floors;
    this.H = t.floors * FLOOR_PITCH;
  }

  box(layer: 'body' | 'deco', m: PartMaterial, w: number, h: number, d: number, x: number, y: number, z: number, solid = false, rot?: [number, number, number]): void {
    this.boxes.push({ m, size: [w, h, d], pos: [x, y, z], layer, solid, rot });
  }

  deco(m: PartMaterial, w: number, h: number, d: number, x: number, y: number, z: number, solid = false, rot?: [number, number, number]): void {
    this.box('deco', m, w, h, d, x, y, z, solid, rot);
  }

  body(m: PartMaterial, w: number, h: number, d: number, x: number, y: number, z: number): void {
    this.box('body', m, w, h, d, x, y, z, false);
  }

  /** The body block: walls up to the roof cap, and the cap itself (body only). */
  block(m: PartMaterial, cap: PartMaterial = 'slab', w = this.w, d = this.d, height = this.H, z0 = 0): void {
    this.body(m, w, height - 0.3, d, 0, (height - 0.3) / 2, z0 - d / 2);
    this.body(cap, w + 0.12, 0.3, d + 0.12, 0, height - 0.15, z0 - d / 2);
  }

  /**
   * A strip round the building at a floor line, standing 0.06 proud of the walls (slab edges).
   * The four boxes only touch, never overlap (the sides run between the front and back strips),
   * so no two faces of the strip share a plane and the speckle texture cannot fight at the corners.
   */
  band(m: PartMaterial, y: number, h = 0.3, w = this.w, d = this.d, z0 = 0): void {
    const o = 0.06;
    const zf = z0 - 0.02; // the front strip starts 2 cm inside the facade, so fins on it never share its plane
    this.deco(m, w + 2 * o, h, z0 + o - zf, 0, y, (zf + z0 + o) / 2);
    this.deco(m, w + 2 * o, h, o, 0, y, z0 - d - o / 2);
    const sideD = zf - (z0 - d); // between the front strip's back and the back strip's front
    this.deco(m, o, h, sideD, -w / 2 - o / 2, y, (zf + z0 - d) / 2);
    this.deco(m, o, h, sideD, w / 2 + o / 2, y, (zf + z0 - d) / 2);
  }

  /** Vertical fins on the front, on a module, clear of the entrance on the ground floor. */
  fins(m: PartMaterial, step = 2.5, depth = 0.1, fromY = 0, toY = this.H - 0.3, wide = 0.08): void {
    for (let x = -this.w / 2 + step; x < this.w / 2 - 0.5; x += step) {
      const y0 = Math.abs(x) < 1.5 ? Math.max(fromY, FLOOR_PITCH - 0.5) : fromY;
      if (toY > y0) this.deco(m, wide, toY - y0, depth, x, (y0 + toY) / 2, depth / 2);
    }
  }

  /** The steel canopy over the entrance. */
  canopy(m: PartMaterial = 'steel'): void {
    this.deco(m, 4.4, 0.12, 1.6, 0, 2.95, 0.8);
  }

  /** Plant on the roof: air-handling boxes. */
  plant(m: PartMaterial = 'steel'): void {
    this.deco(m, 2.4, 1.2, 1.6, -this.w / 4, this.H + 0.6, -this.d * 0.6);
    this.deco(m, 1.6, 1.0, 1.2, this.w / 5, this.H + 0.5, -this.d * 0.75);
  }

  /** A vertical blade sign up the front corner, as tall as the building allows. */
  blade(m: PartMaterial = 'sign'): void {
    const h = Math.min(this.H - 5, 12);
    if (h > 1) this.deco(m, 0.5, h, 0.12, this.w / 2 - 0.7, 4.6 + h / 2, 0.06 + 0.7, false);
  }
}
