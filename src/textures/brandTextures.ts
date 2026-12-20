import * as THREE from 'three';
import type { ProductConfig, StoreConfig } from '../config/storesConfig';

/**
 * Crisp canvas-generated brand graphics: logos, illuminated fascia letters,
 * blade signs, window decals, wall graphics and product plaques.
 * Every sign returns a colour map plus an emissive map, so only the letters glow.
 */

let maxAnisotropy = 8;
export function setBrandAnisotropy(v: number): void {
  maxAnisotropy = v;
}

export function fontStack(store: Pick<StoreConfig, 'typeface'>): string {
  return store.typeface === 'serif'
    ? '"Didot", "Bodoni 72", "Playfair Display", Georgia, "Times New Roman", serif'
    : '"Helvetica Neue", "Segoe UI", Inter, Arial, sans-serif';
}

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2D canvas not supported');
  return [c, ctx];
}

function tex(c: HTMLCanvasElement, srgb = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = maxAnisotropy;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

/** Letter-spaced text, centred on (x, y). */
function spacedText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, spacing: number): void {
  const chars = [...text];
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const total = widths.reduce((a, b) => a + b, 0) + spacing * (chars.length - 1);
  let cx = x - total / 2;
  ctx.textAlign = 'left';
  chars.forEach((ch, i) => {
    ctx.fillText(ch, cx, y);
    cx += widths[i] + spacing;
  });
}

/** Fit a font size so `text` spans at most maxWidth. */
function fitFont(ctx: CanvasRenderingContext2D, text: string, family: string, weight: string, maxSize: number, maxWidth: number, spacingEm = 0): number {
  let size = maxSize;
  for (; size > 8; size -= 2) {
    ctx.font = `${weight} ${size}px ${family}`;
    const w = ctx.measureText(text).width + spacingEm * size * (text.length - 1);
    if (w <= maxWidth) break;
  }
  return size;
}

export function drawLogoMark(ctx: CanvasRenderingContext2D, store: StoreConfig, cx: number, cy: number, r: number, fg: string, bg: string): void {
  ctx.save();
  ctx.lineWidth = r * 0.09;
  ctx.strokeStyle = fg;
  ctx.fillStyle = bg;
  ctx.beginPath();
  const shape = store.logo.shape;
  if (shape === 'circle') {
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
  } else {
    const sides = shape === 'hex' ? 6 : 4;
    const rot = shape === 'hex' ? Math.PI / 6 : 0;
    for (let i = 0; i < sides; i++) {
      const a = rot + (i / sides) * Math.PI * 2 - Math.PI / 2;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `${store.typeface === 'serif' ? '400' : '700'} ${r * 1.05}px ${fontStack(store)}`;
  ctx.fillText(store.logo.monogram, cx, cy + r * 0.06);
  ctx.restore();
}

export function logoTexture(store: StoreConfig, size = 512): THREE.CanvasTexture {
  const [c, ctx] = canvas(size, size);
  drawLogoMark(ctx, store, size / 2, size / 2, size * 0.4, store.accentColor, store.primaryColor);
  return tex(c);
}

/** Data URL of the logo for the HTML overlays. */
export function logoDataUrl(store: StoreConfig, size = 128): string {
  const [c, ctx] = canvas(size, size);
  drawLogoMark(ctx, store, size / 2, size / 2, size * 0.42, store.accentColor, store.primaryColor);
  return c.toDataURL('image/png');
}

export interface SignTextures {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
  aspect: number;
}

/** Illuminated fascia: logo mark + letter-spaced wordmark on a dark backer panel. */
export function fasciaSign(store: StoreConfig, w = 2048, h = 256): SignTextures {
  const family = fontStack(store);
  const text = store.exteriorSignage.fasciaText;
  const draw = (emissive: boolean): HTMLCanvasElement => {
    const [c, ctx] = canvas(w, h);
    ctx.fillStyle = emissive ? '#000' : store.primaryColor;
    ctx.fillRect(0, 0, w, h);
    const weight = store.typeface === 'serif' ? '400' : '600';
    const size = fitFont(ctx, text, family, weight, h * 0.56, w * 0.7, 0.25);
    ctx.font = `${weight} ${size}px ${family}`;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = emissive ? '#fff' : '#f7f5f0';
    spacedText(ctx, text, w / 2 + h * 0.35, h / 2 + 4, size * 0.25);
    if (emissive) {
      ctx.fillStyle = store.accentColor;
      ctx.beginPath();
      ctx.arc(w / 2 - ctx.measureText(text).width / 2 - size * 1.2, h / 2, h * 0.3, 0, Math.PI * 2);
      ctx.fill();
    } else {
      drawLogoMark(ctx, store, w / 2 - ctx.measureText(text).width / 2 - size * 1.2, h / 2, h * 0.3, store.accentColor, store.primaryColor);
    }
    return c;
  };
  return { map: tex(draw(false)), emissiveMap: tex(draw(true)), aspect: w / h };
}

/** Double-sided hanging blade sign. */
export function bladeSign(store: StoreConfig, size = 512): SignTextures {
  const family = fontStack(store);
  const draw = (emissive: boolean): HTMLCanvasElement => {
    const [c, ctx] = canvas(size, size);
    ctx.fillStyle = emissive ? '#000' : store.primaryColor;
    ctx.fillRect(0, 0, size, size);
    if (!emissive) {
      ctx.strokeStyle = store.accentColor;
      ctx.lineWidth = 10;
      ctx.strokeRect(18, 18, size - 36, size - 36);
    }
    drawLogoMark(ctx, store, size / 2, size * 0.4, size * 0.2, emissive ? '#ffffff' : store.accentColor, emissive ? '#000' : store.primaryColor);
    ctx.fillStyle = emissive ? '#ffffff' : '#f5f2ea';
    const weight = store.typeface === 'serif' ? '400' : '700';
    const fs = fitFont(ctx, store.exteriorSignage.bladeText, family, weight, size * 0.16, size * 0.78, 0.2);
    ctx.font = `${weight} ${fs}px ${family}`;
    ctx.textBaseline = 'middle';
    spacedText(ctx, store.exteriorSignage.bladeText, size / 2, size * 0.78, fs * 0.2);
    return c;
  };
  return { map: tex(draw(false)), emissiveMap: tex(draw(true)), aspect: 1 };
}

/** Transparent vinyl window decal. */
export function windowDecal(store: StoreConfig, w = 2048, h = 256): THREE.CanvasTexture {
  const [c, ctx] = canvas(w, h);
  ctx.clearRect(0, 0, w, h);
  const family = fontStack(store);
  const weight = store.typeface === 'serif' ? 'italic 400' : '500';
  const fs = fitFont(ctx, store.exteriorSignage.windowDecal, family, weight, h * 0.42, w * 0.92, 0.3);
  ctx.font = `${weight} ${fs}px ${family}`;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  spacedText(ctx, store.exteriorSignage.windowDecal, w / 2, h / 2, fs * 0.3);
  ctx.fillStyle = store.accentColor;
  ctx.fillRect(w * 0.3, h * 0.82, w * 0.4, 5);
  return tex(c);
}

/** Large interior feature-wall graphic. */
export function wallGraphic(store: StoreConfig, floorName: string, w = 2048, h = 1024): THREE.CanvasTexture {
  const [c, ctx] = canvas(w, h);
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, store.interiorTheme.accentWallColor);
  g.addColorStop(1, store.primaryColor);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const family = fontStack(store);
  drawLogoMark(ctx, store, w * 0.2, h * 0.5, h * 0.2, store.accentColor, 'rgba(0,0,0,0)');
  ctx.fillStyle = '#f4f1ea';
  ctx.textBaseline = 'middle';
  const weight = store.typeface === 'serif' ? '400' : '700';
  const fs = fitFont(ctx, store.brandName, family, weight, h * 0.16, w * 0.6, 0.18);
  ctx.font = `${weight} ${fs}px ${family}`;
  ctx.textAlign = 'left';
  ctx.fillText(store.brandName, w * 0.34, h * 0.42);
  ctx.font = `${store.typeface === 'serif' ? 'italic 400' : '400'} ${h * 0.06}px ${family}`;
  ctx.fillStyle = store.accentColor;
  ctx.fillText(store.tagline, w * 0.34, h * 0.58);
  ctx.font = `500 ${h * 0.045}px ${fontStack({ typeface: 'sans' })}`;
  ctx.fillStyle = 'rgba(244,241,234,0.7)';
  ctx.fillText(floorName.toUpperCase(), w * 0.34, h * 0.7);
  return tex(c);
}

/** Small plaque on the front of each product pedestal. */
export function productPlaque(store: StoreConfig, product: ProductConfig, w = 512, h = 192): THREE.CanvasTexture {
  const [c, ctx] = canvas(w, h);
  ctx.fillStyle = '#f6f5f2';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = store.accentColor;
  ctx.fillRect(0, 0, 10, h);
  ctx.fillStyle = '#16181c';
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  const family = fontStack(store);
  const fs = fitFont(ctx, product.name, family, '600', 54, w - 60);
  ctx.font = `600 ${fs}px ${family}`;
  ctx.fillText(product.name, 36, 80);
  ctx.font = `400 36px ${fontStack({ typeface: 'sans' })}`;
  ctx.fillStyle = '#4b4f56';
  ctx.fillText(`${product.price}  ·  ${product.cta}`, 36, 140);
  return tex(c);
}

/** Street name sign. */
export function streetSign(text: string, w = 512, h = 128): THREE.CanvasTexture {
  const [c, ctx] = canvas(w, h);
  ctx.fillStyle = '#1f5f3a';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, w - 16, h - 16);
  ctx.fillStyle = '#fff';
  ctx.font = `700 64px ${fontStack({ typeface: 'sans' })}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, h / 2 + 3);
  return tex(c);
}

/** Room name signs, one row each (English over Bangla), stacked in one sheet: row i is the i-th from the top. */
export function roomSignSheet(rows: { en: string; bn: string }[], w = 512, rowH = 192): THREE.CanvasTexture {
  const [c, ctx] = canvas(w, rowH * Math.max(1, rows.length));
  const sans = fontStack({ typeface: 'sans' });
  const bangla = `"Noto Sans Bengali", "Nirmala UI", Vrinda, ${sans}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  rows.forEach((r, i) => {
    const y0 = i * rowH;
    ctx.fillStyle = '#1c2530';
    ctx.fillRect(0, y0, w, rowH);
    ctx.strokeStyle = '#d8c48a';
    ctx.lineWidth = 4;
    ctx.strokeRect(6, y0 + 6, w - 12, rowH - 12);
    ctx.fillStyle = '#ffffff';
    fitFont(ctx, r.en, sans, '600', 62, w - 48);
    ctx.fillText(r.en, w / 2, y0 + rowH * 0.34);
    ctx.fillStyle = '#e9dcb4';
    fitFont(ctx, r.bn, bangla, '500', 56, w - 48);
    ctx.fillText(r.bn, w / 2, y0 + rowH * 0.7);
  });
  return tex(c);
}
