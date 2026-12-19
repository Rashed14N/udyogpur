import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Look } from '../config/people';
import { mulberry32 } from '../textures/procedural';

/**
 * What makes the people of Udyogpur look like people: painted faces (eyes with
 * iris and lids, brows, nose shading, lips, stubble, wrinkles), cloth patterns
 * (checked lungi, bordered saree, embroidered kameez and panjabi, shirt plackets,
 * suit lapels), and body shapes turned on a lathe (waist, chest, thigh, calf).
 * Faces and clothes live in two texture atlases, one tile per person, picked in the
 * shader by a per-instance tile number, so the crowd still costs one draw per part.
 */

export const FACE_COLS = 8; // 8 × 8 tiles of 256 px
export const CLOTH_COLS = 16; // 16 × 16 tiles of 128 px
const FACE_PX = 256;
const CLOTH_PX = 128;

/** '#rrggbb' as raw sRGB numbers (canvas space, no colour management). */
function srgb(hex: string): THREE.Color {
  const n = parseInt(hex.replace('#', ''), 16);
  const c = new THREE.Color();
  c.r = ((n >> 16) & 255) / 255;
  c.g = ((n >> 8) & 255) / 255;
  c.b = (n & 255) / 255;
  return c;
}
const css = (c: THREE.Color, a = 1) => `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${a})`;
const scale = (c: THREE.Color, k: number) => {
  const o = c.clone();
  o.r = Math.min(1, c.r * k);
  o.g = Math.min(1, c.g * k);
  o.b = Math.min(1, c.b * k);
  return o;
};
const shade = (hex: string, k: number) => scale(srgb(hex), k);
function mix(a: string, b: string, t: number): THREE.Color {
  const ca = srgb(a);
  const cb = srgb(b);
  ca.r += (cb.r - ca.r) * t;
  ca.g += (cb.g - ca.g) * t;
  ca.b += (cb.b - ca.b) * t;
  return ca;
}

// --------------------------------------------------------------------- atlas ---

export class PersonAtlas {
  readonly face: THREE.CanvasTexture;
  readonly cloth: THREE.CanvasTexture;
  private readonly fctx: CanvasRenderingContext2D;
  private readonly cctx: CanvasRenderingContext2D;

  constructor(anisotropy = 4) {
    const make = (px: number) => {
      const c = document.createElement('canvas');
      c.width = c.height = px;
      return c;
    };
    const fc = make(FACE_COLS * FACE_PX);
    const cc = make(CLOTH_COLS * CLOTH_PX);
    this.fctx = fc.getContext('2d')!;
    this.cctx = cc.getContext('2d')!;
    this.face = new THREE.CanvasTexture(fc);
    this.cloth = new THREE.CanvasTexture(cc);
    for (const t of [this.face, this.cloth]) {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = anisotropy;
    }
  }

  /** Paint person i's face (tile i) and clothes (tiles 2i: torso, 2i + 1: skirt). */
  paint(i: number, look: Look, seed: number): void {
    const fx = (i % FACE_COLS) * FACE_PX;
    const fy = (FACE_COLS - 1 - Math.floor(i / FACE_COLS)) * FACE_PX;
    paintFace(this.fctx, fx, fy, look, seed);
    for (const [k, fn] of [[2 * i, paintTop], [2 * i + 1, paintSkirt]] as const) {
      const cx = (k % CLOTH_COLS) * CLOTH_PX;
      const cy = (CLOTH_COLS - 1 - Math.floor(k / CLOTH_COLS)) * CLOTH_PX;
      fn(this.cctx, cx, cy, look, seed);
    }
    this.face.needsUpdate = true;
    this.cloth.needsUpdate = true;
  }

  dispose(): void {
    this.face.dispose();
    this.cloth.dispose();
  }
}

// ---------------------------------------------------------------------- faces ---

const IRIS = ['#3a2213', '#2a180d', '#4a2e17', '#24160e'];

function paintFace(g: CanvasRenderingContext2D, x0: number, y0: number, l: Look, seed: number): void {
  const S = FACE_PX;
  const rnd = mulberry32(seed * 977 + 13);
  const fem = l.sex === 'f';
  const old = l.hair === '#8e8a85' || l.hair === '#dcd8d1';
  g.save();
  g.beginPath();
  g.rect(x0, y0, S, S);
  g.clip();
  g.translate(x0, y0);
  // The tile is the front half of the head: x 0…256 = 90° right … 90° left (as seen), y 0…256 = crown … under the chin.
  g.fillStyle = css(srgb(l.skin));
  g.fillRect(0, 0, S, S);
  // Soft modelling: lit forehead and cheeks, darker temples and jaw.
  let grd = g.createRadialGradient(128, 118, 10, 128, 128, 150);
  grd.addColorStop(0, css(shade(l.skin, 1.07), 0.9));
  grd.addColorStop(0.55, css(shade(l.skin, 1.0), 0));
  grd.addColorStop(1, css(shade(l.skin, 0.78), 0.9));
  g.fillStyle = grd;
  g.fillRect(0, 0, S, S);
  grd = g.createLinearGradient(0, 175, 0, 230);
  grd.addColorStop(0, css(shade(l.skin, 0.85), 0));
  grd.addColorStop(1, css(shade(l.skin, 0.72), 0.7));
  g.fillStyle = grd;
  g.fillRect(0, 175, S, 81);
  // Cheeks.
  for (const s of [-1, 1]) {
    grd = g.createRadialGradient(128 + s * 40, 150, 2, 128 + s * 40, 150, 26);
    grd.addColorStop(0, `rgba(190,80,70,${fem ? 0.16 : 0.08})`);
    grd.addColorStop(1, 'rgba(190,80,70,0)');
    g.fillStyle = grd;
    g.fillRect(0, 100, S, 100);
  }

  const ink = css(shade(l.skin, 0.35));
  const eyeY = 121;
  const iris = IRIS[Math.floor(rnd() * IRIS.length)];
  for (const s of [-1, 1]) {
    const cx = 128 + s * 27;
    // Socket shadow.
    grd = g.createRadialGradient(cx, eyeY - 2, 2, cx, eyeY - 2, 19);
    grd.addColorStop(0, css(shade(l.skin, 0.7), 0.45));
    grd.addColorStop(1, css(shade(l.skin, 0.7), 0));
    g.fillStyle = grd;
    g.fillRect(cx - 22, eyeY - 22, 44, 40);
    // Almond eye.
    g.beginPath();
    g.moveTo(cx - s * 12, eyeY + 1);
    g.quadraticCurveTo(cx + s * 2, eyeY - 8.5, cx + s * 12, eyeY);
    g.quadraticCurveTo(cx - s * 1, eyeY + 6.5, cx - s * 12, eyeY + 1);
    g.closePath();
    g.fillStyle = '#efe8dc';
    g.fill();
    g.save();
    g.clip();
    g.fillStyle = iris;
    g.beginPath();
    g.arc(cx + s * -0.5, eyeY - 0.5, 5.6, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#0a0605';
    g.beginPath();
    g.arc(cx + s * -0.5, eyeY - 0.5, 2.6, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.85)';
    g.beginPath();
    g.arc(cx + s * -0.5 - 1.8, eyeY - 2.4, 1.3, 0, Math.PI * 2);
    g.fill();
    g.restore();
    // Upper lid and lashes (kajal on some women), lower lid.
    g.strokeStyle = fem ? '#120b08' : ink;
    g.lineWidth = fem ? 2.8 : 2;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(cx - s * 12.5, eyeY + 1);
    g.quadraticCurveTo(cx + s * 2, eyeY - 9, cx + s * 12.5, eyeY);
    if (fem) g.lineTo(cx + s * 16, eyeY - 3); // a flick of kajal
    g.stroke();
    g.strokeStyle = css(shade(l.skin, 0.62), 0.6);
    g.lineWidth = 1.1;
    g.beginPath();
    g.moveTo(cx - 10, eyeY + 2.5);
    g.quadraticCurveTo(cx, eyeY + 7.5, cx + 11, eyeY + 1.5);
    g.stroke();
    // Lid crease.
    g.strokeStyle = css(shade(l.skin, 0.7), 0.5);
    g.beginPath();
    g.moveTo(cx - 10, eyeY - 6);
    g.quadraticCurveTo(cx - 1, eyeY - 13, cx + 11, eyeY - 5);
    g.stroke();
    // Brow.
    const brow = l.hair === '#dcd8d1' ? '#9a948c' : l.hair;
    g.strokeStyle = css(srgb(brow), 0.92);
    g.lineWidth = fem ? 3 : 4.6;
    g.beginPath();
    const inner = cx - s * 13;
    const outer = cx + s * 14;
    g.moveTo(inner, eyeY - 14);
    g.quadraticCurveTo(cx + s * 2, eyeY - (fem ? 22 : 20), outer, eyeY - 13);
    g.stroke();
  }
  // Nose: bridge shadows, tip, nostrils.
  g.strokeStyle = css(shade(l.skin, 0.7), 0.35);
  g.lineWidth = 3;
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(128 + s * 8, 122);
    g.quadraticCurveTo(128 + s * 9, 136, 128 + s * 10, 145);
    g.stroke();
  }
  g.fillStyle = css(shade(l.skin, 0.4), 0.75);
  for (const s of [-1, 1]) {
    g.beginPath();
    g.ellipse(128 + s * 5.5, 148, 3.2, 1.8, s * 0.3, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = css(shade(l.skin, 1.12), 0.6);
  g.beginPath();
  g.ellipse(128, 140, 4, 3, 0, 0, Math.PI * 2);
  g.fill();
  // Philtrum shadow.
  g.fillStyle = css(shade(l.skin, 0.8), 0.35);
  g.fillRect(126, 151, 4, 9);

  // Lips.
  const lip = fem && rnd() < 0.6 ? mix(l.skin, rnd() < 0.5 ? '#a3243a' : '#9b4a4a', 0.55) : mix(l.skin, '#7d3a33', 0.38);
  const my = 167;
  g.fillStyle = css(scale(lip, 0.85));
  g.beginPath();
  g.moveTo(112, my);
  g.quadraticCurveTo(120, my - 6, 128, my - 3);
  g.quadraticCurveTo(136, my - 6, 144, my);
  g.quadraticCurveTo(128, my + 1.5, 112, my);
  g.fill();
  g.fillStyle = css(lip);
  g.beginPath();
  g.moveTo(114, my + 0.5);
  g.quadraticCurveTo(128, my + 11, 142, my + 0.5);
  g.quadraticCurveTo(128, my + 2.5, 114, my + 0.5);
  g.fill();
  g.strokeStyle = css(shade(l.skin, 0.32), 0.85);
  g.lineWidth = 1.4;
  g.beginPath();
  g.moveTo(112, my);
  g.quadraticCurveTo(128, my + 2.2, 144, my);
  g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.18)';
  g.beginPath();
  g.ellipse(128, my + 5, 6, 1.6, 0, 0, Math.PI * 2);
  g.fill();

  // Age lines.
  if (old) {
    g.strokeStyle = css(shade(l.skin, 0.66), 0.55);
    g.lineWidth = 1.3;
    for (const y of [86, 94]) {
      g.beginPath();
      g.moveTo(104, y);
      g.quadraticCurveTo(128, y - 4, 152, y);
      g.stroke();
    }
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(128 + s * 12, 150);
      g.quadraticCurveTo(128 + s * 22, 160, 128 + s * 20, 176);
      g.stroke();
      g.beginPath();
      g.moveTo(128 + s * 40, 124);
      g.lineTo(128 + s * 46, 120);
      g.stroke();
    }
  }
  // Stubble or beard shadow around the mouth and jaw.
  if (l.beard !== 'none') {
    const hair = srgb(l.hair);
    const dense = l.beard === 'full' ? 0.75 : 0.32;
    g.fillStyle = css(hair, dense * 0.5);
    g.beginPath();
    g.moveTo(70, 150);
    g.quadraticCurveTo(80, 225, 128, 232);
    g.quadraticCurveTo(176, 225, 186, 150);
    g.quadraticCurveTo(160, 182, 128, 178);
    g.quadraticCurveTo(96, 182, 70, 150);
    g.fill();
    // Moustache.
    g.beginPath();
    g.moveTo(110, my - 2);
    g.quadraticCurveTo(128, my - 13, 146, my - 2);
    g.quadraticCurveTo(128, my - 6, 110, my - 2);
    g.fill();
    const r2 = mulberry32(seed + 5);
    g.fillStyle = css(hair, dense);
    for (let k = 0; k < 900; k++) {
      const x = 64 + r2() * 128;
      const y = 148 + r2() * 90;
      const inMouth = Math.abs(x - 128) < 17 && Math.abs(y - (my + 2)) < 7;
      const onCheek = y < 160 + Math.abs(x - 128) * 0.25 - 10;
      if (inMouth || onCheek) continue;
      g.fillRect(x, y, 1.3, 1.3);
    }
  }
  g.restore();
}

// -------------------------------------------------------------------- clothes ---

function paintTop(g: CanvasRenderingContext2D, x0: number, y0: number, l: Look, seed: number): void {
  const S = CLOTH_PX;
  const rnd = mulberry32(seed * 31 + 7);
  g.save();
  g.beginPath();
  g.rect(x0, y0, S, S);
  g.clip();
  g.translate(x0, y0);
  // x: 0 = back, 64 = front, 128 = back again. y: 0 = shoulders, 128 = waist.
  const base = srgb(l.top);
  g.fillStyle = css(base);
  g.fillRect(0, 0, S, S);
  weave(g, S, l.outfit === 'jersey' ? 0.05 : 0.09, seed);
  const dark = css(shade(l.top, 0.62));
  const light = css(shade(l.top, 1.25), 0.8);
  const accent = l.accent ?? '#d4a017';
  switch (l.outfit) {
    case 'shirt': {
      if (rnd() < 0.45) checks(g, S, shade(l.top, 0.7), 10 + Math.floor(rnd() * 6), 0.35);
      g.fillStyle = dark;
      g.fillRect(63, 6, 1.6, S);
      for (let y = 16; y < S; y += 18) dot(g, 66.5, y, 1.6, '#f0f0f0');
      collar(g, dark);
      // Breast pocket.
      g.strokeStyle = dark;
      g.lineWidth = 1;
      g.strokeRect(70, 28, 12, 14);
      break;
    }
    case 'tshirt':
      g.fillStyle = css(srgb(l.skin));
      g.beginPath();
      g.ellipse(64, 0, 12, 8, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = dark;
      g.lineWidth = 2;
      g.beginPath();
      g.ellipse(64, 0, 13, 9, 0, 0, Math.PI);
      g.stroke();
      if (rnd() < 0.6) {
        // Chest print.
        g.fillStyle = light;
        g.beginPath();
        g.arc(64, 44, 10, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = dark;
        g.font = 'bold 9px sans-serif';
        g.textAlign = 'center';
        g.fillText(['UDY', 'BD', '★', '♪'][Math.floor(rnd() * 4)], 64, 47);
      }
      break;
    case 'jersey':
      g.fillStyle = '#c8102e';
      g.fillRect(20, 0, 10, S);
      g.fillRect(98, 0, 10, S);
      g.fillStyle = 'rgba(255,255,255,0.9)';
      g.font = 'bold 30px sans-serif';
      g.textAlign = 'center';
      g.fillText(String(7 + Math.floor(rnd() * 70)), 0, 70);
      g.fillText(String(7 + Math.floor(rnd() * 70)), 128, 70);
      g.strokeStyle = '#c8102e';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(52, 0);
      g.lineTo(64, 14);
      g.lineTo(76, 0);
      g.stroke();
      break;
    case 'panjabi':
      // Embroidered placket and mandarin collar.
      g.fillStyle = css(srgb(accent), 0.85);
      g.fillRect(60, 0, 8, 58);
      g.fillStyle = css(shade(accent, 1.3));
      for (let y = 6; y < 56; y += 7) dot(g, 64, y, 1.6, css(shade(accent, 1.4)));
      g.fillStyle = dark;
      g.fillRect(40, 0, 48, 4);
      embroidery(g, 64, 62, accent);
      break;
    case 'salwar':
      // Neckline, embroidery and an all-over print.
      motifs(g, S, accent, seed);
      g.fillStyle = css(shade(l.top, 0.55));
      g.beginPath();
      g.moveTo(48, 0);
      g.quadraticCurveTo(64, 22, 80, 0);
      g.fill();
      g.strokeStyle = css(srgb(accent));
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(46, 0);
      g.quadraticCurveTo(64, 25, 82, 0);
      g.stroke();
      embroidery(g, 64, 34, accent);
      break;
    case 'saree':
      // Short blouse: the pallu is a separate sash; show bare midriff at the waist.
      g.fillStyle = css(srgb(l.skin));
      g.fillRect(0, 96, S, 32);
      g.fillStyle = css(srgb(l.accent ?? l.top));
      g.fillRect(0, 92, S, 5);
      g.fillStyle = css(shade(l.top, 0.5));
      g.beginPath();
      g.moveTo(50, 0);
      g.quadraticCurveTo(64, 18, 78, 0);
      g.fill();
      break;
    case 'suit': {
      // Shirt V, lapels, buttons, pocket square.
      g.fillStyle = '#f4f4f2';
      g.beginPath();
      g.moveTo(48, 0);
      g.lineTo(64, 58);
      g.lineTo(80, 0);
      g.fill();
      g.strokeStyle = css(shade(l.top, 0.5));
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(44, 0);
      g.lineTo(60, 40);
      g.lineTo(64, 62);
      g.moveTo(84, 0);
      g.lineTo(68, 40);
      g.lineTo(64, 62);
      g.stroke();
      g.fillStyle = css(shade(l.top, 1.15));
      g.fillRect(63, 60, 2, S);
      for (const y of [76, 98]) dot(g, 67, y, 2, '#111');
      g.fillStyle = css(srgb(l.accent ?? '#ffffff'));
      g.fillRect(82, 30, 10, 4);
      break;
    }
    case 'labcoat':
      g.fillStyle = '#7fa6c9';
      g.beginPath();
      g.moveTo(52, 0);
      g.lineTo(64, 30);
      g.lineTo(76, 0);
      g.fill();
      g.strokeStyle = 'rgba(0,0,0,0.25)';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(46, 0);
      g.lineTo(62, 46);
      g.lineTo(62, S);
      g.moveTo(82, 0);
      g.lineTo(66, 46);
      g.stroke();
      g.strokeRect(74, 34, 14, 14);
      g.fillStyle = '#1f4e8c';
      g.fillRect(78, 28, 2, 10); // pen
      g.font = 'bold 6px sans-serif';
      g.fillStyle = '#1f4e8c';
      g.fillText('Dr.', 44, 40);
      break;
    case 'hoodie':
      g.fillStyle = dark;
      g.fillRect(44, 88, 40, 30);
      g.strokeStyle = css(shade(l.top, 0.45));
      g.lineWidth = 1.2;
      g.strokeRect(44, 88, 40, 30);
      g.strokeStyle = '#e8e8e8';
      g.lineWidth = 1.6;
      for (const x of [58, 70]) {
        g.beginPath();
        g.moveTo(x, 0);
        g.lineTo(x + (x < 64 ? -1 : 1), 34);
        g.stroke();
      }
      g.fillStyle = css(shade(l.top, 0.7));
      g.fillRect(0, 0, 28, 20);
      g.fillRect(100, 0, 28, 20);
      break;
    case 'lungi':
      // Fatua-style shirt over the lungi.
      g.fillStyle = dark;
      g.fillRect(63, 0, 1.6, 50);
      for (let y = 10; y < 50; y += 12) dot(g, 66, y, 1.4, '#eee');
      collar(g, dark);
      break;
  }
  // Fabric shading at the side seams.
  const grd = g.createLinearGradient(0, 0, S, 0);
  grd.addColorStop(0, 'rgba(0,0,0,0.18)');
  grd.addColorStop(0.5, 'rgba(0,0,0,0)');
  grd.addColorStop(1, 'rgba(0,0,0,0.18)');
  g.fillStyle = grd;
  g.fillRect(0, 0, S, S);
  g.restore();
}

function paintSkirt(g: CanvasRenderingContext2D, x0: number, y0: number, l: Look, seed: number): void {
  const S = CLOTH_PX;
  g.save();
  g.beginPath();
  g.rect(x0, y0, S, S);
  g.clip();
  g.translate(x0, y0);
  // x: 0 = back, 64 = front. y: 0 = waist, 128 = hem.
  const accent = l.accent ?? '#d4a017';
  switch (l.outfit) {
    case 'lungi': {
      // The classic checked lungi.
      g.fillStyle = css(srgb(l.bottom));
      g.fillRect(0, 0, S, S);
      const a = shade(l.bottom, 0.55);
      const b = mix(l.bottom, '#ffffff', 0.45);
      for (let k = 0; k < S; k += 16) {
        g.fillStyle = css(a, 0.55);
        g.fillRect(k, 0, 5, S);
        g.fillRect(0, k, S, 5);
        g.fillStyle = css(b, 0.45);
        g.fillRect(k + 9, 0, 1.6, S);
        g.fillRect(0, k + 9, S, 1.6);
      }
      g.fillStyle = css(shade(l.bottom, 0.5));
      g.fillRect(0, 0, S, 7); // waist fold
      g.fillStyle = 'rgba(0,0,0,0.25)';
      g.fillRect(58, 0, 2, S); // front tuck
      break;
    }
    case 'saree': {
      g.fillStyle = css(srgb(l.bottom));
      g.fillRect(0, 0, S, S);
      weave(g, S, 0.06, seed);
      // Butis (small motifs).
      const r = mulberry32(seed + 3);
      g.fillStyle = css(srgb(l.top), 0.8);
      for (let k = 0; k < 40; k++) {
        const x = r() * S;
        const y = 10 + r() * 85;
        g.beginPath();
        g.arc(x, y, 1.6, 0, Math.PI * 2);
        g.fill();
      }
      // Pleats at the front.
      for (let x = 52; x < 78; x += 5) {
        g.fillStyle = 'rgba(0,0,0,0.16)';
        g.fillRect(x, 20, 1.5, S);
        g.fillStyle = 'rgba(255,255,255,0.12)';
        g.fillRect(x + 2, 20, 1.2, S);
      }
      // Wide border (par) at the hem.
      g.fillStyle = css(srgb(l.accent ?? l.top));
      g.fillRect(0, 100, S, 28);
      g.fillStyle = css(mix(l.accent ?? l.top, '#e8c15a', 0.6));
      g.fillRect(0, 104, S, 3);
      g.fillRect(0, 120, S, 2);
      for (let x = 4; x < S; x += 9) {
        g.beginPath();
        g.moveTo(x, 117);
        g.lineTo(x + 3, 109);
        g.lineTo(x + 6, 117);
        g.fill();
      }
      break;
    }
    case 'salwar':
    case 'panjabi':
    case 'labcoat': {
      g.fillStyle = css(srgb(l.top));
      g.fillRect(0, 0, S, S);
      weave(g, S, 0.08, seed);
      if (l.outfit === 'salwar') {
        motifs(g, S, accent, seed);
        g.fillStyle = css(srgb(accent));
        g.fillRect(0, 112, S, 8);
        for (let x = 3; x < S; x += 8) dot(g, x, 108, 1.6, css(srgb(accent)));
      } else if (l.outfit === 'panjabi') {
        g.fillStyle = css(shade(l.top, 0.8));
        g.fillRect(0, 122, S, 3);
      } else {
        g.fillStyle = 'rgba(0,0,0,0.22)';
        g.fillRect(62, 0, 2, S);
        g.strokeStyle = 'rgba(0,0,0,0.2)';
        g.strokeRect(70, 24, 18, 20);
        g.strokeRect(38, 24, 18, 20);
      }
      // Side slits.
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.fillRect(31, 60, 2, S);
      g.fillRect(95, 60, 2, S);
      break;
    }
    default:
      g.fillStyle = css(srgb(l.bottom));
      g.fillRect(0, 0, S, S);
  }
  // Folds.
  const f = mulberry32(seed + 9);
  for (let k = 0; k < 9; k++) {
    const x = f() * S;
    const grd = g.createLinearGradient(x - 6, 0, x + 6, 0);
    grd.addColorStop(0, 'rgba(0,0,0,0)');
    grd.addColorStop(0.5, 'rgba(0,0,0,0.13)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd;
    g.fillRect(x - 6, 30, 12, S);
  }
  g.restore();
}

function weave(g: CanvasRenderingContext2D, S: number, a: number, seed: number): void {
  const r = mulberry32(seed + 101);
  for (let y = 0; y < S; y += 2) {
    g.fillStyle = `rgba(0,0,0,${a * (0.3 + r() * 0.7)})`;
    g.fillRect(0, y, S, 1);
  }
  for (let x = 0; x < S; x += 3) {
    g.fillStyle = `rgba(255,255,255,${a * 0.5 * r()})`;
    g.fillRect(x, 0, 1, S);
  }
}

function checks(g: CanvasRenderingContext2D, S: number, c: THREE.Color, step: number, a: number): void {
  g.fillStyle = css(c, a);
  for (let k = 0; k < S; k += step) {
    g.fillRect(k, 0, 2, S);
    g.fillRect(0, k, S, 2);
  }
}

function collar(g: CanvasRenderingContext2D, dark: string): void {
  g.fillStyle = dark;
  g.beginPath();
  g.moveTo(48, 0);
  g.lineTo(60, 12);
  g.lineTo(64, 4);
  g.lineTo(68, 12);
  g.lineTo(80, 0);
  g.fill();
}

function dot(g: CanvasRenderingContext2D, x: number, y: number, r: number, c: string): void {
  g.fillStyle = c;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
}

function embroidery(g: CanvasRenderingContext2D, cx: number, cy: number, c: string): void {
  g.strokeStyle = css(srgb(c));
  g.lineWidth = 1.4;
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    g.beginPath();
    g.ellipse(cx + Math.cos(a) * 5, cy + Math.sin(a) * 5, 4, 2, a, 0, Math.PI * 2);
    g.stroke();
  }
  dot(g, cx, cy, 2, css(srgb(c)));
}

function motifs(g: CanvasRenderingContext2D, S: number, c: string, seed: number): void {
  const r = mulberry32(seed + 17);
  g.fillStyle = css(srgb(c), 0.55);
  for (let k = 0; k < 26; k++) {
    const x = r() * S;
    const y = r() * S;
    for (let p = 0; p < 4; p++) {
      g.beginPath();
      g.arc(x + Math.cos(p * 1.57) * 2.4, y + Math.sin(p * 1.57) * 2.4, 1.5, 0, Math.PI * 2);
      g.fill();
    }
  }
}

// ------------------------------------------------------------------ materials ---

/** A standard material whose map is one tile of an atlas, chosen by the per-instance `aTile`. */
export function atlasMaterial(map: THREE.Texture, cols: number, params: THREE.MeshStandardMaterialParameters, fill = 0): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ ...params, map });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aTile;')
      .replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>\n  vMapUv = (clamp(vMapUv, 0.004, 0.996) + vec2(mod(aTile, ${cols}.0), floor(aTile / ${cols}.0 + 0.001))) / ${cols}.0;`,
      );
    if (fill) addFill(sh, fill);
  };
  m.customProgramCacheKey = () => `atlas${cols}:${fill}`;
  return m;
}

/** Skin and cloth catch some sky light even in shade, so faces never go black. */
export function withFill<T extends THREE.MeshStandardMaterial>(m: T, fill: number): T {
  m.onBeforeCompile = (sh) => addFill(sh, fill);
  m.customProgramCacheKey = () => `fill:${fill}`;
  return m;
}

function addFill(sh: THREE.WebGLProgramParametersWithUniforms, fill: number): void {
  sh.fragmentShader = sh.fragmentShader.replace(
    '#include <emissivemap_fragment>',
    `#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * ${fill.toFixed(3)};`,
  );
}

/** A fine fabric weave, tinted by the instance colour (trousers, sleeves, sash). */
export function weaveTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 64, 64);
  const r = mulberry32(4);
  for (let y = 0; y < 64; y += 2) {
    g.fillStyle = `rgba(0,0,0,${0.04 + r() * 0.07})`;
    g.fillRect(0, y, 64, 1);
  }
  for (let x = 0; x < 64; x += 2) {
    g.fillStyle = `rgba(0,0,0,${0.02 + r() * 0.05})`;
    g.fillRect(x, 0, 1, 64);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 5);
  return t;
}

// ------------------------------------------------------------------ geometry ---

/** Turn a profile [y, r][] (top to bottom) into a closed solid around y. */
function lathe(profile: [number, number][], segments = 16): THREE.BufferGeometry {
  // LatheGeometry wants bottom → top for outward normals.
  const pts = [...profile].reverse().map(([y, r]) => new THREE.Vector2(Math.max(r, 0.0001), y));
  const g = new THREE.LatheGeometry(pts, segments);
  g.computeVertexNormals();
  return g;
}

/** Limbs hang from their joint at y = 0 down to y = −1, max radius 1. */
export const thighGeo = () => lathe([[0.07, 0], [0.04, 0.72], [0, 0.95], [-0.14, 1], [-0.5, 0.86], [-0.85, 0.7], [-1, 0.64], [-1.06, 0]]);
export const calfGeo = () => lathe([[0.05, 0], [0.01, 0.8], [-0.1, 0.94], [-0.3, 1], [-0.6, 0.74], [-0.88, 0.52], [-1, 0.5], [-1.04, 0]]);
export const upperArmGeo = () => lathe([[0.07, 0], [0.03, 0.85], [-0.15, 1], [-0.5, 0.9], [-0.9, 0.74], [-1, 0.7], [-1.06, 0]]);
export const foreArmGeo = () => lathe([[0.05, 0], [0.01, 0.92], [-0.18, 1], [-0.7, 0.72], [-1, 0.6], [-1.04, 0]]);

/** Waist (y = 0) to shoulders (y = 1). */
export function torsoGeo(fem: boolean): THREE.BufferGeometry {
  const prof: [number, number][] = fem
    ? [[1.02, 0], [1, 0.32], [0.97, 0.58], [0.9, 0.82], [0.78, 0.92], [0.64, 0.97], [0.5, 0.9], [0.32, 0.79], [0.14, 0.8], [0, 0.88], [-0.03, 0]]
    : [[1.02, 0], [1, 0.34], [0.97, 0.62], [0.9, 0.88], [0.78, 1], [0.6, 0.98], [0.4, 0.9], [0.18, 0.84], [0, 0.84], [-0.03, 0]];
  const g = lathe(prof, 20);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    let z = p.getZ(i);
    if (z > 0) z *= 0.9; // flatter back
    else if (fem && y > 0.5 && y < 0.82) z *= 1 + Math.sin(((y - 0.5) / 0.32) * Math.PI) * 0.22; // bust
    else if (!fem && y > 0.55 && y < 0.9) z *= 1.06; // chest
    p.setZ(i, z);
  }
  g.computeVertexNormals();
  return g;
}

/** Head: an egg with a jaw and chin, UVs laid so the face texture covers the front half. */
export function headGeo(): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 32, 24);
  g.rotateY(Math.PI / 2); // seam to the back, u = 0.5 at the face
  const p = g.attributes.position as THREE.BufferAttribute;
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    uv.setX(i, Math.min(1, Math.max(0, uv.getX(i) * 2 - 0.5)));
    let x = p.getX(i);
    const y = p.getY(i);
    let z = p.getZ(i);
    if (y < 0) {
      const t = -y;
      x *= 1 - 0.24 * t * t; // jaw narrows to the chin
      if (z < 0) z -= 0.05 * Math.sin(t * Math.PI) * (-z); // chin and jaw forward a touch
      else z *= 1 - 0.2 * t; // back of the skull meets the neck
    }
    if (y > 0.2 && z < 0) z *= 0.96; // flatter forehead
    p.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  return g;
}

/** A hand with a thumb, hanging from the wrist. */
export function handGeo(): THREE.BufferGeometry {
  const palm = new THREE.SphereGeometry(1, 12, 10);
  palm.scale(0.36, 0.55, 0.16);
  palm.translate(0, -0.5, 0);
  const fingers = new THREE.CapsuleGeometry(0.15, 0.4, 3, 8);
  fingers.scale(2.1, 1, 0.95);
  fingers.translate(0, -0.95, 0.02);
  const thumb = new THREE.CapsuleGeometry(0.1, 0.32, 3, 8);
  thumb.rotateZ(0.6);
  thumb.translate(0.3, -0.48, -0.1);
  const g = mergeGeometries([palm, fingers, thumb])!;
  for (const x of [palm, fingers, thumb]) x.dispose();
  // Normalise: wrist at 0, fingertips at −1.25, width ±0.45.
  return g;
}

/** A shoe or sandal: rounded, narrower at the toe. */
export function shoeGeo(): THREE.BufferGeometry {
  const g = new RoundedBoxGeometry(1, 1, 1, 3, 0.3);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i);
    if (z < 0) {
      const t = -z * 2; // 0 … 1 towards the toe
      p.setX(i, p.getX(i) * (1 - 0.18 * t));
      if (p.getY(i) > 0) p.setY(i, p.getY(i) * (1 - 0.55 * t));
    }
  }
  g.computeVertexNormals();
  return g;
}

/** One round lens rim; drawn twice per face. */
export const rimGeo = () => new THREE.TorusGeometry(1, 0.12, 6, 18);

export const roundedBox = () => new RoundedBoxGeometry(1, 1, 1, 2, 0.25);

/** A shawl falling from the neck over the shoulders (hijab drape): open lathe, top radius 0.45. */
export function drapeGeo(): THREE.BufferGeometry {
  const prof: [number, number][] = [[0, 0.45], [-0.15, 0.55], [-0.4, 0.82], [-0.7, 0.97], [-1, 1.02]];
  const g = new THREE.LatheGeometry(prof.reverse().map(([y, r]) => new THREE.Vector2(r, y)), 20);
  g.computeVertexNormals();
  return g;
}

/** Fine hair strands, tinted by the instance colour. */
export function hairTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 128, 128);
  const r = mulberry32(21);
  for (let k = 0; k < 700; k++) {
    const x = r() * 128;
    g.strokeStyle = r() < 0.5 ? `rgba(0,0,0,${0.15 + r() * 0.25})` : `rgba(255,255,255,${0.1 + r() * 0.2})`;
    g.lineWidth = 0.6 + r();
    g.beginPath();
    g.moveTo(x, 0);
    g.bezierCurveTo(x + (r() - 0.5) * 8, 40, x + (r() - 0.5) * 8, 90, x + (r() - 0.5) * 6, 128);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 1);
  return t;
}
