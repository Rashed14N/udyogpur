/**
 * Furniture and fittings as coloured boxes. One MeshBuilder collects any number of boxes (rotated about Y)
 * into a single BufferGeometry with vertex colours, so a whole floor's furniture is one draw call.
 */
import * as THREE from 'three';
import type { Prop } from './apartmentFurnish';

const tmp = new THREE.Color();

export class MeshBuilder {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private idx: number[] = [];
  private cache = new Map<number, [number, number, number]>();

  private rgb(hex: number): [number, number, number] {
    let c = this.cache.get(hex);
    if (!c) {
      tmp.setHex(hex);
      c = [tmp.r, tmp.g, tmp.b];
      this.cache.set(hex, c);
    }
    return c;
  }

  get empty(): boolean { return this.idx.length === 0; }

  /** A box with its bottom at y0, centred at (cx, cz), sx along its own x and sz along its own z, turned by yaw. */
  box(cx: number, y0: number, cz: number, sx: number, sy: number, sz: number, yaw: number, color: number): void {
    const s = Math.sin(yaw);
    const c = Math.cos(yaw);
    const X: [number, number, number] = [c, 0, -s];
    const Y: [number, number, number] = [0, 1, 0];
    const Z: [number, number, number] = [s, 0, c];
    const h: [number, number, number] = [sx / 2, sy / 2, sz / 2];
    const ctr: [number, number, number] = [cx, y0 + sy / 2, cz];
    const rgb = this.rgb(color);
    const faces: [[number, number, number], number, [number, number, number], number, [number, number, number], number, number][] = [
      // normal axis, its half size, tangent 1, its half size, tangent 2, its half size, sign
      [Y, h[1], Z, h[2], X, h[0], 1],
      [Y, h[1], X, h[0], Z, h[2], -1],
      [X, h[0], Y, h[1], Z, h[2], 1],
      [X, h[0], Z, h[2], Y, h[1], -1],
      [Z, h[2], X, h[0], Y, h[1], 1],
      [Z, h[2], Y, h[1], X, h[0], -1],
    ];
    for (const [n, hn, t1, h1, t2, h2, sign] of faces) {
      const base = this.pos.length / 3;
      const nx = n[0] * sign;
      const ny = n[1] * sign;
      const nz = n[2] * sign;
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        this.pos.push(
          ctr[0] + nx * hn + t1[0] * h1 * a + t2[0] * h2 * b,
          ctr[1] + ny * hn + t1[1] * h1 * a + t2[1] * h2 * b,
          ctr[2] + nz * hn + t1[2] * h1 * a + t2[2] * h2 * b,
        );
        this.nor.push(nx, ny, nz);
        this.col.push(rgb[0], rgb[1], rgb[2]);
      }
      this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

const shade = (hex: number, f: number): number => {
  const r = Math.min(255, Math.round(((hex >> 16) & 255) * f));
  const g = Math.min(255, Math.round(((hex >> 8) & 255) * f));
  const b = Math.min(255, Math.round((hex & 255) * f));
  return (r << 16) | (g << 8) | b;
};

const FOLIAGE = [0x3f7d3a, 0x4f9a46, 0x2f6a35, 0x5aa84f];
const BOOKS = [0xb91c1c, 0x1d4ed8, 0xca8a04, 0x15803d, 0x7e22ce, 0xe5e7eb, 0x0f766e, 0xc2410c];

/** Adds one prop's boxes to a builder. */
export function addProp(b: MeshBuilder, p: Prop): void {
  const yaw = p.yaw;
  const s = Math.sin(yaw);
  const co = Math.cos(yaw);
  const [c0, c1, c2] = p.c;
  const { w, d } = p;
  /** A box in the prop's own frame: x right, z front, y0 = bottom. */
  const bx = (x: number, y0: number, z: number, sx: number, sy: number, sz: number, color: number, extraYaw = 0): void => {
    b.box(p.x + x * co + z * s, y0, p.z - x * s + z * co, sx, sy, sz, yaw + extraYaw, color);
  };
  switch (p.kind) {
    case 'bed':
    case 'bedSingle': {
      bx(0, 0, 0, w, 0.32, d, c0);
      bx(0, 0.32, 0.04, w - 0.1, 0.24, d - 0.12, 0xf3f3f1);
      bx(0, 0.56, d * 0.2, w - 0.08, 0.05, d * 0.55, c1);
      bx(0, 0.56, d * 0.2 - d * 0.27, w - 0.08, 0.057, 0.34, c2);
      const n = p.kind === 'bed' ? 2 : 1;
      for (let i = 0; i < n; i++) bx(n === 1 ? 0 : (i ? 1 : -1) * w * 0.24, 0.56, -d / 2 + 0.3, n === 1 ? 0.6 : 0.62, 0.14, 0.34, 0xfafafa);
      bx(0, 0, -d / 2 + 0.04, w + 0.06, 0.95, 0.08, c0);
      break;
    }
    case 'nightstand':
      bx(0, 0, 0, w, 0.5, d, c0);
      bx(0, 0.5, 0, w + 0.02, 0.025, d + 0.02, shade(c0, 0.8));
      bx(0, 0.525, 0, 0.12, 0.26, 0.12, c1);
      bx(0, 0.785, 0, 0.2, 0.05, 0.2, 0xfff1c9);
      break;
    case 'wardrobe':
      bx(0, 0, 0, w, 2.2, d, c0);
      bx(-w / 4, 0.05, d / 2 + 0.01, w / 2 - 0.04, 2.1, 0.02, c1);
      bx(w / 4, 0.05, d / 2 + 0.01, w / 2 - 0.04, 2.1, 0.02, c1);
      bx(-0.06, 1.0, d / 2 + 0.03, 0.025, 0.25, 0.025, 0x555a60);
      bx(0.06, 1.0, d / 2 + 0.03, 0.025, 0.25, 0.025, 0x555a60);
      break;
    case 'sofa':
    case 'armchair': {
      const arm = p.kind === 'sofa' ? 0.2 : 0.16;
      bx(0, 0, 0, w, 0.4, d, c0);
      bx(0, 0.4, -d / 2 + 0.12, w, 0.45, 0.24, c0);
      bx(-(w / 2 - arm / 2), 0.4, 0.1, arm, 0.25, d - 0.28, shade(c0, 0.85));
      bx(w / 2 - arm / 2, 0.4, 0.1, arm, 0.25, d - 0.28, shade(c0, 0.85));
      const n = p.kind === 'sofa' ? 3 : 1;
      const cw = (w - 2 * arm) / n;
      for (let i = 0; i < n; i++) bx(-((n - 1) / 2) * cw + i * cw, 0.4, 0.14, cw - 0.03, 0.1, d - 0.4, shade(c0, 1.12));
      bx(p.kind === 'sofa' ? -w * 0.32 : -w * 0.25, 0.5, -d / 2 + 0.32, 0.4, 0.38, 0.12, c1, 0.1);
      break;
    }
    case 'coffeeTable':
      bx(0, 0.36, 0, w, 0.04, d, c0);
      bx(0, 0.4, 0, w * 0.3, 0.012, d * 0.3, c2);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(sx * (w / 2 - 0.06), 0, sz * (d / 2 - 0.06), 0.05, 0.36, 0.05, shade(c0, 0.7));
      break;
    case 'tvUnit':
      bx(0, 0, 0, w, 0.45, d, c0);
      bx(0, 0.45, 0, w, 0.025, d, shade(c0, 0.75));
      bx(0, 0.9, -d / 2 + 0.03, 1.3, 0.75, 0.04, 0x14161a);
      bx(0, 0.93, -d / 2 + 0.056, 1.22, 0.69, 0.012, 0x233447);
      break;
    case 'dining': {
      bx(0, 0.72, 0, 1.4, 0.04, 0.9, c0);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(sx * 0.63, 0, sz * 0.38, 0.06, 0.72, 0.06, shade(c0, 0.7));
      bx(0, 0.76, 0, 0.3, 0.012, 0.3, c2);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          bx(sx * 0.4, 0.44, sz * 0.56, 0.42, 0.05, 0.42, c1);
          bx(sx * 0.4, 0, sz * 0.56, 0.36, 0.44, 0.36, shade(c1, 0.55));
          bx(sx * 0.4, 0.49, sz * (0.56 + 0.2), 0.42, 0.45, 0.05, c1);
        }
      }
      break;
    }
    case 'kitchenRun': {
      bx(0, 0, 0, w, 0.86, d - 0.02, c0);
      bx(0, 0.86, 0, w + 0.02, 0.04, d, c1);
      bx(0, 0.9, -d / 2 + 0.01, w, 0.5, 0.02, 0xe9ecef);
      bx(0, 1.5, -d / 2 + 0.17, w, 0.7, 0.34, c0);
      for (let i = 1; i < Math.floor(w / 0.6); i++) bx(-w / 2 + i * 0.6, 0.05, d / 2 - 0.005, 0.01, 0.7, 0.012, shade(c0, 0.6));
      const sinkX = -w / 4;
      bx(sinkX, 0.89, 0.02, 0.6, 0.02, 0.4, 0x9aa0a6);
      bx(sinkX, 0.91, -0.2, 0.04, 0.2, 0.04, 0xbfc3c8);
      const hobX = w / 4;
      bx(hobX, 0.9, 0.02, 0.58, 0.015, 0.5, 0x16181c);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(hobX + sx * 0.14, 0.915, 0.02 + sz * 0.12, 0.12, 0.01, 0.12, 0x6b7076);
      bx(hobX, 1.2, -d / 2 + 0.12, 0.6, 0.12, 0.2, 0x9aa0a6);
      break;
    }
    case 'fridge':
      bx(0, 0, 0, w, 1.8, d - 0.02, c0);
      bx(0, 1.15, d / 2 - 0.005, w - 0.02, 0.012, 0.012, 0x777c82);
      bx(-w / 2 + 0.1, 0.5, d / 2 + 0.01, 0.03, 0.5, 0.03, c1);
      bx(-w / 2 + 0.1, 1.3, d / 2 + 0.01, 0.03, 0.3, 0.03, c1);
      break;
    case 'toilet':
      bx(0, 0, 0.1, 0.36, 0.4, 0.5, 0xf8f8f6);
      bx(0, 0.4, 0.1, 0.34, 0.03, 0.44, 0xe9ecef);
      bx(0, 0.3, -0.24, 0.36, 0.45, 0.18, 0xf8f8f6);
      bx(0.1, 0.75, -0.24, 0.05, 0.02, 0.05, 0x9aa0a6);
      break;
    case 'vanity':
      bx(0, 0, 0, w, 0.75, d, c0);
      bx(0, 0.75, 0, w + 0.02, 0.04, d + 0.02, c1);
      bx(0, 0.79, 0.04, 0.4, 0.012, 0.28, 0xbfe3f2);
      bx(0, 0.79, -d / 2 + 0.06, 0.03, 0.16, 0.03, 0xbfc3c8);
      break;
    case 'shower':
      bx(0, 0, 0, w, 0.06, d, 0xf8f8f6);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(sx * (w / 2 - 0.02), 0.06, sz * (d / 2 - 0.02), 0.03, 1.9, 0.03, 0xbfc3c8);
      bx(0, 1.93, d / 2 - 0.02, w, 0.03, 0.03, 0xbfc3c8);
      bx(w / 2 - 0.02, 1.93, 0, 0.03, 0.03, d, 0xbfc3c8);
      bx(-w / 2 + 0.1, 1.95, -d / 2 + 0.1, 0.2, 0.03, 0.2, 0xbfc3c8);
      bx(-w / 2 + 0.1, 0.9, -d / 2 + 0.03, 0.03, 1.05, 0.03, 0xbfc3c8);
      break;
    case 'tub':
      bx(0, 0, 0, w, 0.55, d, 0xf8f8f6);
      bx(0, 0.55, 0.0, w - 0.16, 0.012, d - 0.16, 0xbfe3f2);
      bx(w / 2 - 0.1, 0.55, -d / 2 + 0.08, 0.05, 0.2, 0.05, 0xbfc3c8);
      break;
    case 'washer':
      bx(0, 0, 0, w, 0.85, d - 0.02, c0);
      bx(0, 0.25, d / 2 - 0.01, 0.34, 0.34, 0.02, 0x2b3037);
      bx(0, 0.7, d / 2 - 0.01, 0.4, 0.06, 0.02, c1);
      break;
    case 'deskSet':
      bx(0, 0.72, -d / 2 + 0.325, w, 0.04, 0.65, c0);
      for (const sx of [-1, 1]) bx(sx * (w / 2 - 0.03), 0, -d / 2 + 0.325, 0.04, 0.72, 0.6, shade(c0, 0.8));
      bx(0, 0.76, -d / 2 + 0.2, 0.6, 0.36, 0.03, 0x14161a);
      bx(0, 0.76, -d / 2 + 0.2, 0.08, 0.12, 0.08, 0x555a60);
      bx(0, 0.76, -d / 2 + 0.5, 0.42, 0.015, 0.14, 0x2b3037);
      bx(0, 0.43, 0.3, 0.45, 0.06, 0.45, c1);
      bx(0, 0, 0.3, 0.05, 0.43, 0.05, 0x333840);
      bx(0, 0.49, 0.3 + 0.2, 0.45, 0.5, 0.05, c1);
      break;
    case 'bookshelf': {
      bx(0, 0, -d / 2 + 0.01, w, 1.9, 0.02, c0);
      for (const sx of [-1, 1]) bx(sx * (w / 2 - 0.015), 0, 0, 0.03, 1.9, d, c0);
      const rows = [0, 0.45, 0.9, 1.35, 1.87];
      for (const y of rows) bx(0, y, 0, w - 0.06, 0.03, d - 0.02, c0);
      for (let r = 0; r < 4; r++) {
        let x = -w / 2 + 0.08;
        let i = 0;
        while (x < w / 2 - 0.14) {
          const bw = 0.04 + ((r * 7 + i * 3) % 4) * 0.012;
          const bh = 0.24 + ((r * 5 + i * 2) % 5) * 0.035;
          bx(x + bw / 2, rows[r] + 0.03, 0, bw, bh, d - 0.1, BOOKS[(r * 3 + i) % BOOKS.length]);
          x += bw + 0.006;
          i++;
          if (i > 9) break;
        }
      }
      break;
    }
    case 'plant':
      bx(0, 0, 0, 0.3, 0.3, 0.3, c0);
      bx(0, 0.3, 0, 0.36, 0.3, 0.36, FOLIAGE[0]);
      bx(0, 0.3, 0, 0.36, 0.3, 0.36, FOLIAGE[1], Math.PI / 4);
      bx(0, 0.6, 0, 0.26, 0.28, 0.26, FOLIAGE[3]);
      break;
    case 'bigPlant':
      bx(0, 0, 0, 0.5, 0.45, 0.5, c0);
      bx(0, 0.45, 0, 0.08, 0.6, 0.08, 0x6b4f3a);
      for (let i = 0; i < 3; i++) {
        const sz = 0.78 - i * 0.14;
        bx(0, 0.8 + i * 0.32, 0, sz, 0.34, sz, FOLIAGE[i % FOLIAGE.length], i * 0.6);
      }
      break;
    case 'lamp':
      bx(0, 0, 0, 0.3, 0.03, 0.3, c2);
      bx(0, 0.03, 0, 0.03, 1.4, 0.03, c2);
      bx(0, 1.4, 0, 0.3, 0.25, 0.3, 0xfff1c9);
      break;
    case 'shoeRack':
      bx(0, 0, 0, w, 0.5, d, c0);
      for (let i = 0; i < 3; i++) bx(-w / 3 + i * (w / 3), 0.5, 0.0, 0.1, 0.07, 0.26, BOOKS[i * 2 % BOOKS.length]);
      break;
    case 'console':
      bx(0, 0.72, 0, w, 0.04, d, c0);
      for (const sx of [-1, 1]) bx(sx * (w / 2 - 0.04), 0, 0, 0.04, 0.72, d - 0.06, c0);
      bx(-w / 4, 0.76, 0, 0.1, 0.26, 0.1, c1);
      bx(w / 4, 0.76, 0, 0.18, 0.04, 0.12, c2);
      break;
    case 'rug':
      bx(0, 0.002, 0, w, 0.012, d, c0);
      bx(0, 0.014, 0, w - 0.24, 0.002, d - 0.24, c1);
      break;
    case 'mat':
      bx(0, 0.002, 0, w, 0.014, d, c0);
      bx(0, 0.016, 0, w - 0.14, 0.002, d - 0.14, c2);
      break;
    case 'art':
      bx(0, 1.35, 0, w, 0.6, 0.03, c2);
      bx(0, 1.39, 0.02, w - 0.08, 0.52, 0.012, c0);
      bx(-0.15, 1.45, 0.03, 0.3, 0.3, 0.006, c1);
      bx(0.2, 1.5, 0.03, 0.2, 0.2, 0.006, shade(c0, 1.2));
      break;
    case 'mirror':
      bx(0, 1.0, 0, w, 0.9, 0.03, c2);
      bx(0, 1.03, 0.02, w - 0.07, 0.84, 0.012, c0);
      break;
    case 'bench':
      bx(0, 0.42, 0, w, 0.06, d, c0);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(sx * (w / 2 - 0.06), 0, sz * (d / 2 - 0.06), 0.05, 0.42, 0.05, shade(c0, 0.6));
      bx(0, 0.48, 0, w - 0.1, 0.05, d - 0.08, c1);
      break;
    case 'reception':
      bx(0, 0, -0.1, w, 1.05, 0.7, c0);
      bx(0, 1.05, 0, w + 0.04, 0.05, d, c1);
      bx(0, 0.3, 0.26, w - 0.2, 0.4, 0.02, c2);
      bx(-0.5, 1.1, -0.15, 0.5, 0.3, 0.03, 0x14161a);
      bx(0.6, 1.1, 0.0, 0.1, 0.05, 0.1, c2);
      break;
    case 'mailboxes':
      bx(0, 0.9, 0, w, 1.2, d, c0);
      for (let r = 0; r < 3; r++) for (let i = 0; i < 8; i++) bx(-w / 2 + 0.17 + i * 0.295, 1.0 + r * 0.38, d / 2 + 0.005, 0.26, 0.32, 0.012, (r + i) % 2 ? shade(c0, 1.15) : shade(c0, 0.85));
      break;
    default:
      break;
  }
}
