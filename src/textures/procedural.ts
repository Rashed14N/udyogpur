import * as THREE from 'three';

/**
 * Procedural, tileable PBR texture sets drawn on offscreen canvases.
 * No external images: albedo, normal and roughness are all generated here.
 */

export interface PbrSet {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
}

let maxAnisotropy = 8;
export function setMaxAnisotropy(value: number): void {
  maxAnisotropy = Math.max(1, value);
}

/** Texture resolution multiplier (0.5 on Low halves every generated map → ¼ the memory). */
let textureScale = 1;
export function setTextureScale(scale: number): void {
  textureScale = scale;
}
const scaled = (size: number) => Math.max(64, Math.round(size * textureScale));

// ---------------------------------------------------------------- noise ---

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Tileable value noise: lattice of `period` cells that wraps seamlessly. */
class TileNoise {
  private readonly values: Float32Array;
  constructor(private readonly period: number, seed: number) {
    const rnd = mulberry32(seed);
    this.values = new Float32Array(period * period);
    for (let i = 0; i < this.values.length; i++) this.values[i] = rnd();
  }
  /** u, v in [0,1) → noise in [0,1]. */
  sample(u: number, v: number): number {
    const p = this.period;
    const x = u * p;
    const y = v * p;
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;
    const x0 = ((xi % p) + p) % p;
    const y0 = ((yi % p) + p) % p;
    const x1 = (x0 + 1) % p;
    const y1 = (y0 + 1) % p;
    const sx = xf * xf * (3 - 2 * xf);
    const sy = yf * yf * (3 - 2 * yf);
    const v00 = this.values[y0 * p + x0];
    const v10 = this.values[y0 * p + x1];
    const v01 = this.values[y1 * p + x0];
    const v11 = this.values[y1 * p + x1];
    const a = v00 + (v10 - v00) * sx;
    const b = v01 + (v11 - v01) * sx;
    return a + (b - a) * sy;
  }
}

function fbmField(size: number, basePeriod: number, octaves: number, seed: number, stretchX = 1): Float32Array {
  const layers: TileNoise[] = [];
  for (let o = 0; o < octaves; o++) layers.push(new TileNoise(basePeriod << o, seed + o * 101));
  const out = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let amp = 0.5;
      let sum = 0;
      let norm = 0;
      const u = x / size;
      const v = y / size;
      for (let o = 0; o < octaves; o++) {
        sum += layers[o].sample(u * stretchX - Math.floor(u * stretchX), v) * amp;
        norm += amp;
        amp *= 0.5;
      }
      out[y * size + x] = sum / norm;
    }
  }
  return out;
}

// --------------------------------------------------------------- canvas ---

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('2D canvas not supported');
  return [c, ctx];
}

function hexToRgb(hex: string): [number, number, number] {
  const c = new THREE.Color(hex);
  return [c.r * 255, c.g * 255, c.b * 255];
}

/** Height field → tangent-space normal map (Sobel, wraps at edges). */
function heightToNormal(height: Float32Array, size: number, strength: number): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(size);
  const img = ctx.createImageData(size, size);
  const h = (x: number, y: number) => height[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx =
        h(x + 1, y - 1) + 2 * h(x + 1, y) + h(x + 1, y + 1) - (h(x - 1, y - 1) + 2 * h(x - 1, y) + h(x - 1, y + 1));
      const dy =
        h(x - 1, y + 1) + 2 * h(x, y + 1) + h(x + 1, y + 1) - (h(x - 1, y - 1) + 2 * h(x, y - 1) + h(x + 1, y - 1));
      let nx = -dx * strength;
      let ny = -dy * strength;
      let nz = 1;
      const len = Math.hypot(nx, ny, nz);
      nx /= len;
      ny /= len;
      nz /= len;
      const i = (y * size + x) * 4;
      img.data[i] = (nx * 0.5 + 0.5) * 255;
      img.data[i + 1] = (-ny * 0.5 + 0.5) * 255; // canvas y points down
      img.data[i + 2] = (nz * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function fieldToCanvas(
  size: number,
  pixel: (x: number, y: number, i: number) => [number, number, number],
): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(size);
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const [r, g, b] = pixel(x, y, i);
      img.data[i * 4] = r;
      img.data[i * 4 + 1] = g;
      img.data[i * 4 + 2] = b;
      img.data[i * 4 + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function toTexture(canvas: HTMLCanvasElement, srgb: boolean, repeat: [number, number]): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = maxAnisotropy;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.needsUpdate = true;
  return t;
}

function makeSet(
  albedo: HTMLCanvasElement,
  normal: HTMLCanvasElement,
  rough: HTMLCanvasElement,
  repeat: [number, number] = [1, 1],
): PbrSet {
  return {
    map: toTexture(albedo, true, repeat),
    normalMap: toTexture(normal, false, repeat),
    roughnessMap: toTexture(rough, false, repeat),
  };
}

const clamp255 = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);

// ------------------------------------------------------------ materials ---

/** Cast / poured concrete with aggregate speckle and pores. Texture covers 2 × 2 m. */
export function concrete(tint = '#9a9894', seed = 11, size = 512, polished = false): PbrSet {
  size = scaled(size);
  const base = fbmField(size, 4, 6, seed);
  const fine = fbmField(size, 64, 2, seed + 7);
  const rnd = mulberry32(seed + 3);
  const pores = new Float32Array(size * size);
  for (let k = 0; k < size * (polished ? 1 : 9); k++) {
    const x = Math.floor(rnd() * size);
    const y = Math.floor(rnd() * size);
    pores[y * size + x] = 1;
  }
  const fineK = polished ? 0.05 : 0.18;
  const [tr, tg, tb] = hexToRgb(tint);
  const height = new Float32Array(size * size);
  for (let i = 0; i < height.length; i++) height[i] = base[i] * 0.4 + fine[i] * 0.6 - pores[i] * 0.8;
  const albedo = fieldToCanvas(size, (_x, _y, i) => {
    const k = 0.78 + base[i] * 0.35 + (fine[i] - 0.5) * fineK - pores[i] * 0.35;
    return [clamp255(tr * k), clamp255(tg * k), clamp255(tb * k)];
  });
  const rough = fieldToCanvas(size, (_x, _y, i) => {
    const r = 200 + (fine[i] - 0.5) * 60 - base[i] * 30;
    return [r, r, r];
  });
  return makeSet(albedo, heightToNormal(height, size, polished ? 0.12 : 2.2), rough);
}

/** Asphalt: dark binder, light aggregate, worn tyre tracks handled by geometry tint. 2 × 2 m. */
export function asphalt(seed = 21, size = 512): PbrSet {
  size = scaled(size);
  const base = fbmField(size, 8, 5, seed);
  const grain = fbmField(size, 128, 1, seed + 5);
  const rnd = mulberry32(seed);
  const stones = new Float32Array(size * size);
  for (let k = 0; k < size * 40; k++) {
    const x = Math.floor(rnd() * size);
    const y = Math.floor(rnd() * size);
    stones[y * size + x] = 0.4 + rnd() * 0.6;
  }
  const height = new Float32Array(size * size);
  for (let i = 0; i < height.length; i++) height[i] = grain[i] * 0.7 + stones[i] * 0.6;
  const albedo = fieldToCanvas(size, (_x, _y, i) => {
    const v = 46 + base[i] * 26 + (grain[i] - 0.5) * 22 + stones[i] * 55;
    return [clamp255(v), clamp255(v), clamp255(v * 1.03)];
  });
  const rough = fieldToCanvas(size, (_x, _y, i) => {
    const r = 225 - stones[i] * 40 + (grain[i] - 0.5) * 30;
    return [r, r, r];
  });
  return makeSet(albedo, heightToNormal(height, size, 3.0), rough);
}

/** Sidewalk pavers, 4 × 4 slabs of 0.5 m with mortar joints. Covers 2 × 2 m. */
export function pavers(tint = '#a8a39a', seed = 31, size = 512): PbrSet {
  size = scaled(size);
  const tiles = 4;
  const joint = 0.012;
  const noise = fbmField(size, 8, 5, seed);
  const fine = fbmField(size, 96, 1, seed + 1);
  const rnd = mulberry32(seed);
  const tileShade: number[] = [];
  for (let i = 0; i < tiles * tiles; i++) tileShade.push(0.88 + rnd() * 0.2);
  const [tr, tg, tb] = hexToRgb(tint);
  const height = new Float32Array(size * size);
  const isJoint = new Uint8Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * tiles;
      const v = (y / size) * tiles;
      const fu = u - Math.floor(u);
      const fv = v - Math.floor(v);
      const edge = Math.min(fu, 1 - fu, fv, 1 - fv);
      const i = y * size + x;
      const j = edge < joint * tiles ? 1 : 0;
      isJoint[i] = j;
      const bevel = Math.min(1, edge / (joint * tiles * 2.5));
      height[i] = j ? 0 : 0.6 + bevel * 0.4 + (fine[i] - 0.5) * 0.15;
    }
  }
  const albedo = fieldToCanvas(size, (x, y, i) => {
    if (isJoint[i]) return [70, 68, 64];
    const ti = Math.floor((y / size) * tiles) * tiles + Math.floor((x / size) * tiles);
    const k = tileShade[ti] * (0.85 + noise[i] * 0.25 + (fine[i] - 0.5) * 0.12);
    return [clamp255(tr * k), clamp255(tg * k), clamp255(tb * k)];
  });
  const rough = fieldToCanvas(size, (_x, _y, i) => {
    const r = isJoint[i] ? 245 : 205 + (fine[i] - 0.5) * 50;
    return [r, r, r];
  });
  return makeSet(albedo, heightToNormal(height, size, 4.0), rough);
}

/** Oak plank flooring, 6 planks × 0.19 m with staggered butt joints. Covers ~1.14 × 2.4 m. */
export function oakPlanks(seed = 41, size = 512): PbrSet {
  size = scaled(size);
  const planks = 6;
  const rnd = mulberry32(seed);
  const grain = fbmField(size, 4, 5, seed, 1);
  const streak = fbmField(size, 64, 3, seed + 9);
  const plankTone: number[] = [];
  const offsets: number[] = [];
  for (let i = 0; i < planks; i++) {
    plankTone.push(0.82 + rnd() * 0.3);
    offsets.push(rnd());
  }
  const height = new Float32Array(size * size);
  const albedoField = new Float32Array(size * size * 3);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const pu = (x / size) * planks;
      const p = Math.floor(pu);
      const fu = pu - p;
      const vv = (y / size + offsets[p]) % 1;
      const seam = fu < 0.012 || fu > 0.988 || vv < 0.004 ? 1 : 0;
      // Elongated grain: sample noise stretched along v.
      const g = streak[y * size + (Math.floor(fu * 40 + p * 13) % size)];
      const rings = Math.sin((fu * 6 + grain[i] * 7 + p) * Math.PI * 2) * 0.5 + 0.5;
      const tone = plankTone[p] * (0.86 + rings * 0.1 + (g - 0.5) * 0.25);
      height[i] = seam ? 0 : 0.7 + rings * 0.05 + g * 0.1;
      const base = seam ? [70, 48, 30] : [178 * tone, 132 * tone, 88 * tone];
      albedoField[i * 3] = base[0];
      albedoField[i * 3 + 1] = base[1];
      albedoField[i * 3 + 2] = base[2];
    }
  }
  const albedo = fieldToCanvas(size, (_x, _y, i) => [
    clamp255(albedoField[i * 3]),
    clamp255(albedoField[i * 3 + 1]),
    clamp255(albedoField[i * 3 + 2]),
  ]);
  const rough = fieldToCanvas(size, (_x, _y, i) => {
    const r = height[i] === 0 ? 235 : 120 + (streak[i] - 0.5) * 60;
    return [r, r, r];
  });
  return makeSet(albedo, heightToNormal(height, size, 2.0), rough);
}

/** Polished terrazzo: cement matrix with marble chips. Covers 1.5 × 1.5 m. */
export function terrazzo(seed = 51, size = 512, chipColors = ['#e9e3d8', '#b9b2a6', '#7d746a', '#c8a46a']): PbrSet {
  size = scaled(size);
  const [c, ctx] = makeCanvas(size);
  ctx.fillStyle = '#d8d2c8';
  ctx.fillRect(0, 0, size, size);
  const rnd = mulberry32(seed);
  for (let k = 0; k < 1400; k++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const r = 1 + rnd() * rnd() * 9;
    ctx.fillStyle = chipColors[Math.floor(rnd() * chipColors.length)];
    const sides = 5 + Math.floor(rnd() * 3);
    const pts: Array<[number, number]> = [];
    for (let s = 0; s < sides; s++) {
      const a = (s / sides) * Math.PI * 2 + rnd() * 0.5;
      const rr = r * (0.6 + rnd() * 0.5);
      pts.push([Math.cos(a) * rr, Math.sin(a) * rr]);
    }
    // Draw the chip at wrapped offsets so the texture tiles seamlessly.
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        ctx.beginPath();
        pts.forEach(([px, py], s) => (s === 0 ? ctx.moveTo(x + ox + px, y + oy + py) : ctx.lineTo(x + ox + px, y + oy + py)));
        ctx.closePath();
        ctx.fill();
      }
    }
  }
  const flat = new Float32Array(size * size).fill(0.5);
  const fine = fbmField(size, 64, 2, seed);
  for (let i = 0; i < flat.length; i++) flat[i] += (fine[i] - 0.5) * 0.05;
  const rough = fieldToCanvas(size, (_x, _y, i) => {
    const r = 55 + fine[i] * 40;
    return [r, r, r];
  });
  return makeSet(c, heightToNormal(flat, size, 1.0), rough);
}

/** Matte plaster / painted gypsum. Covers 2 × 2 m. */
export function plaster(tint = '#ecebe7', seed = 61, size = 256): PbrSet {
  size = scaled(size);
  const base = fbmField(size, 8, 5, seed);
  const [tr, tg, tb] = hexToRgb(tint);
  const albedo = fieldToCanvas(size, (_x, _y, i) => {
    const k = 0.95 + (base[i] - 0.5) * 0.07;
    return [clamp255(tr * k), clamp255(tg * k), clamp255(tb * k)];
  });
  const rough = fieldToCanvas(size, (_x, _y, i) => {
    const r = 225 + (base[i] - 0.5) * 30;
    return [r, r, r];
  });
  return makeSet(albedo, heightToNormal(base, size, 0.3), rough);
}

/** Brushed aluminium: anisotropic horizontal streaks. Covers 1 × 1 m. */
export function brushedMetal(tint = '#c4c7cb', seed = 71, size = 256): PbrSet {
  size = scaled(size);
  const rnd = mulberry32(seed);
  const rows = new Float32Array(size);
  for (let y = 0; y < size; y++) rows[y] = rnd();
  const field = new Float32Array(size * size);
  const n = fbmField(size, 4, 3, seed);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      field[i] = rows[y] * 0.6 + rows[(y + 1) % size] * 0.4 + (n[i] - 0.5) * 0.2;
    }
  }
  const [tr, tg, tb] = hexToRgb(tint);
  const albedo = fieldToCanvas(size, (_x, _y, i) => {
    const k = 0.9 + field[i] * 0.12;
    return [clamp255(tr * k), clamp255(tg * k), clamp255(tb * k)];
  });
  const rough = fieldToCanvas(size, (_x, _y, i) => {
    const r = 70 + field[i] * 55;
    return [r, r, r];
  });
  return makeSet(albedo, heightToNormal(field, size, 0.6), rough);
}

/** Lawn / planter soil with grass blades. Covers 2 × 2 m. */
export function grass(seed = 81, size = 256): PbrSet {
  size = scaled(size);
  const base = fbmField(size, 8, 5, seed);
  const blades = fbmField(size, 128, 1, seed + 2);
  const height = new Float32Array(size * size);
  for (let i = 0; i < height.length; i++) height[i] = blades[i];
  const albedo = fieldToCanvas(size, (_x, _y, i) => {
    const k = 0.7 + base[i] * 0.5 + (blades[i] - 0.5) * 0.4;
    return [clamp255(58 * k), clamp255(92 * k), clamp255(38 * k)];
  });
  const rough = fieldToCanvas(size, () => [235, 235, 235]);
  return makeSet(albedo, heightToNormal(height, size, 3), rough);
}

/** Generic office-tower facade for the background blocks: window grid with lit/unlit panes. */
export function towerFacade(seed = 91, base = '#6f747b', size = 512): THREE.CanvasTexture {
  size = scaled(size);
  const [c, ctx] = makeCanvas(size);
  const rnd = mulberry32(seed);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  const cols = 8;
  const rows = 8;
  const cw = size / cols;
  const rh = size / rows;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const lit = rnd() < 0.18;
      const shade = 40 + rnd() * 50;
      const g = ctx.createLinearGradient(0, r * rh, 0, (r + 1) * rh);
      if (lit) {
        g.addColorStop(0, '#f3dfb4');
        g.addColorStop(1, '#c9b48a');
      } else {
        g.addColorStop(0, `rgb(${shade + 40},${shade + 55},${shade + 70})`);
        g.addColorStop(1, `rgb(${shade},${shade + 8},${shade + 18})`);
      }
      ctx.fillStyle = g;
      ctx.fillRect(col * cw + cw * 0.12, r * rh + rh * 0.18, cw * 0.76, rh * 0.62);
    }
  }
  return toTexture(c, true, [1, 1]);
}
