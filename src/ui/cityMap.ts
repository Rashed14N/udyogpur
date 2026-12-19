import { PARK } from '../config/park';
import { DISTRICTS, DISTRICT_EDGE, JUNCTIONS, PLOTS, ROADS, ROAD_HALF, ROAD_STYLES, WORLD, roadAt, roadRect, districtAt, labelSpot, occupantOf, plotAt, plotCounts, plotRect, type District, type DistrictId, type Plot } from '../config/cityPlan';
import { labelFontPx, streetLabels } from './mapLabels';
import { STREET } from '../config/dimensions';
import { lang, onLang, pick, t } from '../i18n/i18n';
import { distanceText, type Pick } from './placeCard';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const FONT = '"Inter", "Segoe UI", "Nirmala UI", "Noto Sans Bengali", "Hind Siliguri", Arial, sans-serif';

export interface PlayerPose {
  x: number;
  z: number;
  yaw: number;
}

interface View {
  cx: number;
  cz: number;
  /** Pixels per metre. */
  scale: number;
}

interface PaintOptions {
  full: boolean;
  player: PlayerPose | null;
  picked: Pick | null;
  hover: Plot | null;
  focus: DistrictId | null;
}

const brandColor = (p: Plot): string | null => occupantOf(p)?.colour ?? null;

/** Paints the whole city plan (north is up). Used by the big map and the little locator. */
export function paintCity(ctx: CanvasRenderingContext2D, w: number, h: number, v: View, o: PaintOptions): void {
  const X = (x: number) => w / 2 + (x - v.cx) * v.scale;
  const Z = (z: number) => h / 2 + (z - v.cz) * v.scale;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#0c0f14';
  ctx.fillRect(0, 0, w, h);

  // The land.
  ctx.fillStyle = '#151b23';
  ctx.fillRect(X(-WORLD.HALF), Z(-WORLD.HALF), WORLD.SIZE * v.scale, WORLD.SIZE * v.scale);
  for (const d of DISTRICTS) {
    ctx.globalAlpha = o.focus === d.id ? 0.3 : 0.16;
    ctx.fillStyle = d.color;
    ctx.fillRect(X(d.x0), Z(d.z0), (d.x1 - d.x0) * v.scale, (d.z1 - d.z0) * v.scale);
  }
  ctx.globalAlpha = 1;

  // Kodomtola Park, with its pond and name.
  ctx.fillStyle = PARK.colour;
  ctx.fillRect(X(PARK.x0), Z(PARK.z0), (PARK.x1 - PARK.x0) * v.scale, (PARK.z1 - PARK.z0) * v.scale);
  ctx.fillStyle = '#4fa3c7';
  ctx.beginPath();
  ctx.arc(X(PARK.pond.x), Z(PARK.pond.z), Math.max(1, PARK.pond.r * v.scale), 0, Math.PI * 2);
  ctx.fill();
  if (o.full && v.scale > 0.6) {
    ctx.fillStyle = '#eaffea';
    ctx.font = `600 ${Math.min(16, 6 + v.scale * 3)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(pick(PARK.en, PARK.bn), X((PARK.x0 + PARK.x1) / 2), Z(PARK.z0 + 14));
  }

  // Roads, each in its district's style colour and at its own width.
  const minW = o.full ? 1 : 0.8;
  for (const r of ROADS) {
    const b = roadRect(r);
    ctx.fillStyle = ROAD_STYLES[r.style].map;
    const ns = r.x0 === r.x1;
    const rw = Math.max(ns ? minW : 0, (b.x1 - b.x0) * v.scale);
    const rh = Math.max(ns ? 0 : minW, (b.z1 - b.z0) * v.scale);
    ctx.fillRect(ns ? X(r.x0) - rw / 2 : X(b.x0), ns ? Z(b.z0) : Z(r.z0) - rh / 2, rw, rh);
    if (ROAD_STYLES[r.style].median && v.scale > 0.4) {
      ctx.fillStyle = '#3f7a3c';
      const m = ROAD_STYLES[r.style].median * v.scale;
      if (ns) ctx.fillRect(X(r.x0) - m / 2, Z(b.z0), m, rh);
      else ctx.fillRect(X(b.x0), Z(r.z0) - m / 2, rw, m);
    }
  }
  for (const c of JUNCTIONS) {
    ctx.fillStyle = ROAD_STYLES[c.style].map;
    const cw = Math.max(minW, c.hx * 2 * v.scale);
    const ch = Math.max(minW, c.hz * 2 * v.scale);
    ctx.fillRect(X(c.x) - cw / 2, Z(c.z) - ch / 2, cw, ch);
  }
  // Street names: once per street, where they fit, never on top of each other (see mapLabels.ts).
  if (o.full && v.scale > 0.12) {
    ctx.font = `600 ${labelFontPx(v.scale)}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const l of streetLabels(v.scale, lang() === 'bn' ? 'bn' : 'en')) {
      const mx = X(l.x);
      const mz = Z(l.z);
      if (mx < -100 || mz < -100 || mx > w + 100 || mz > h + 100) continue;
      const half = (roadAt(l.x, l.z)?.style.half ?? ROAD_HALF) * v.scale;
      ctx.save();
      ctx.translate(mx, mz);
      if (l.vertical) ctx.rotate(-Math.PI / 2);
      ctx.translate(0, -(half + 8));
      ctx.fillStyle = 'rgba(12,15,20,0.75)';
      const tw = ctx.measureText(l.text).width;
      ctx.fillRect(-tw / 2 - 4, -8, tw + 8, 16);
      ctx.fillStyle = '#e9edf2';
      ctx.fillText(l.text, 0, 0);
      ctx.restore();
    }
  }
  // Main Street.
  ctx.strokeStyle = '#e8b931';
  ctx.lineWidth = Math.max(1.5, ROAD_HALF * 2 * v.scale);
  ctx.beginPath();
  ctx.moveTo(X(-STREET.LENGTH / 2), Z(0));
  ctx.lineTo(X(STREET.LENGTH / 2), Z(0));
  ctx.stroke();

  // District borders.
  ctx.strokeStyle = 'rgba(255,255,255,0.4)';
  ctx.lineWidth = o.full ? 1.5 : 1;
  ctx.setLineDash(o.full ? [8, 6] : [3, 3]);
  ctx.beginPath();
  for (const k of [-DISTRICT_EDGE, DISTRICT_EDGE]) {
    ctx.moveTo(X(k), Z(-WORLD.HALF));
    ctx.lineTo(X(k), Z(WORLD.HALF));
    ctx.moveTo(X(-WORLD.HALF), Z(k));
    ctx.lineTo(X(WORLD.HALF), Z(k));
  }
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.strokeRect(X(-WORLD.HALF), Z(-WORLD.HALF), WORLD.SIZE * v.scale, WORLD.SIZE * v.scale);

  // Plots.
  const showPlots = o.full ? v.scale >= 0.045 : false;
  for (const p of PLOTS) {
    const brand = brandColor(p);
    if (!showPlots && !(brand && !o.full)) continue;
    const dist = DISTRICTS.find((d) => d.id === p.district)!;
    const pr = plotRect(p);
    const x = X(pr.x0);
    const z = Z(pr.z0);
    const pw = (pr.x1 - pr.x0) * v.scale;
    const pd = (pr.z1 - pr.z0) * v.scale;
    if (x > w || z > h || x + pw < 0 || z + pd < 0) continue;
    if (!o.full) {
      ctx.fillStyle = brand ?? dist.color;
      ctx.beginPath();
      ctx.arc(X(p.x), Z(p.z), 3, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    ctx.fillStyle = brand ?? dist.color;
    ctx.globalAlpha = brand ? 0.95 : 0.78;
    ctx.fillRect(x, z, Math.max(1.5, pw - 0.5), Math.max(1.5, pd - 0.5));
    ctx.globalAlpha = 1;
    if (v.scale > 0.3) {
      ctx.strokeStyle = 'rgba(10,12,16,0.7)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, z + 0.5, pw - 1, pd - 1);
    }
    if (v.scale > 0.85) {
      ctx.fillStyle = '#0c0f14';
      ctx.font = `700 ${Math.min(16, 10 + v.scale * 2)}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.id, x + pw / 2, z + pd / 2 - (brand ? 7 : 0));
      if (brand) {
        const name = occupantOf(p)!.name;
        ctx.font = `600 ${Math.min(12, 8 + v.scale)}px ${FONT}`;
        ctx.fillText(name, x + pw / 2, z + pd / 2 + 8);
      }
    }
  }
  if (o.hover) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    const hr = plotRect(o.hover);
    ctx.strokeRect(X(hr.x0), Z(hr.z0), (hr.x1 - hr.x0) * v.scale, (hr.z1 - hr.z0) * v.scale);
  }
  const picked = o.picked;
  if (picked) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.shadowColor = '#000';
    ctx.shadowBlur = 6;
    if (picked.kind === 'plot') {
      const p = picked.plot;
      const pad = 3;
      const pr = plotRect(p);
      ctx.strokeRect(X(pr.x0) - pad, Z(pr.z0) - pad, (pr.x1 - pr.x0) * v.scale + pad * 2, (pr.z1 - pr.z0) * v.scale + pad * 2);
    } else {
      ctx.beginPath();
      ctx.arc(X(picked.x), Z(picked.z), 9, 0, Math.PI * 2);
      ctx.moveTo(X(picked.x) - 14, Z(picked.z));
      ctx.lineTo(X(picked.x) + 14, Z(picked.z));
      ctx.moveTo(X(picked.x), Z(picked.z) - 14);
      ctx.lineTo(X(picked.x), Z(picked.z) + 14);
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
  }

  // Names.
  if (o.full) {
    const fade = Math.min(1, Math.max(0.12, 1.15 - v.scale * 1.6));
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const d of DISTRICTS) {
      const spot = labelSpot(d);
      const x = X(spot.x);
      const z = Z(spot.z);
      if (x < -200 || z < -100 || x > w + 200 || z > h + 100) continue;
      ctx.globalAlpha = fade;
      const size = Math.min(26, 15 + v.scale * 14);
      ctx.font = `700 ${size}px ${FONT}`;
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(10,12,16,0.85)';
      ctx.strokeText(pick(d.en, d.bn), x, z - 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(pick(d.en, d.bn), x, z - 2);
      if (v.scale < 0.5) {
        ctx.font = `500 ${Math.max(11, size * 0.6)}px ${FONT}`;
        ctx.strokeText(pick(d.tagEn, d.tagBn), x, z + size * 0.8);
        ctx.fillStyle = d.color;
        ctx.fillText(pick(d.tagEn, d.tagBn), x, z + size * 0.8);
      }
    }
    ctx.globalAlpha = 1;
    if (v.scale > 0.2) {
      ctx.font = `600 12px ${FONT}`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(10,12,16,0.85)';
      ctx.fillStyle = '#e8b931';
      ctx.strokeText(t('map.mainStreet'), X(0), Z(0) - 14);
      ctx.fillText(t('map.mainStreet'), X(0), Z(0) - 14);
    }
  }

  // You are here.
  if (o.player) {
    const px = X(o.player.x);
    const pz = Z(o.player.z);
    ctx.save();
    ctx.translate(px, pz);
    const r = o.full ? 1 : 0.8;
    ctx.beginPath();
    ctx.arc(0, 0, 13 * r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(56,198,244,0.28)';
    ctx.fill();
    ctx.rotate(-o.player.yaw);
    ctx.beginPath();
    ctx.moveTo(0, -9 * r);
    ctx.lineTo(6.5 * r, 7 * r);
    ctx.lineTo(0, 3.5 * r);
    ctx.lineTo(-6.5 * r, 7 * r);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#0c0f14';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fill();
    ctx.restore();
  }

  if (!o.full) return;
  // Compass and scale bar.
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.font = `700 13px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.beginPath();
  ctx.moveTo(w - 30, 18);
  ctx.lineTo(w - 24, 34);
  ctx.lineTo(w - 36, 34);
  ctx.closePath();
  ctx.fill();
  ctx.fillText(lang() === 'bn' ? 'উ' : 'N', w - 30, 48);
  const steps = [50, 100, 250, 500, 1000, 2000];
  let step = steps[0];
  for (const s of steps) if (s * v.scale <= 150) step = s;
  const len = step * v.scale;
  const bx = 18;
  const by = h - 22;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(bx, by - 5);
  ctx.lineTo(bx, by);
  ctx.lineTo(bx + len, by);
  ctx.lineTo(bx + len, by - 5);
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.font = `600 12px ${FONT}`;
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(10,12,16,0.85)';
  ctx.strokeText(distanceText(step), bx, by - 12);
  ctx.fillText(distanceText(step), bx, by - 12);
}

/** The big map: pan, zoom, hover, click a plot or any spot. */
export class CityMap {
  private readonly root = $<HTMLDivElement>('map');
  private readonly canvas = $<HTMLCanvasElement>('map-canvas');
  private readonly ctx = this.canvas.getContext('2d')!;
  private readonly tip = $<HTMLDivElement>('map-tip');
  private readonly list = $<HTMLUListElement>('map-districts');
  private view: View = { cx: 0, cz: 0, scale: 0.1 };
  private player: PlayerPose | null = null;
  private picked: Pick | null = null;
  private hover: Plot | null = null;
  private focus: DistrictId | null = null;
  private openFlag = false;
  private tween = 0;
  private w = 1;
  private h = 1;

  onClose: (viaEscape: boolean) => void = () => {};
  onPick: (p: Pick) => void = () => {};
  onSky: () => void = () => {};

  constructor() {
    $('map-close').addEventListener('click', () => this.close(false));
    $('map-sky').addEventListener('click', () => this.onSky());
    $('map-zin').addEventListener('click', () => this.zoomBy(1.6));
    $('map-zout').addEventListener('click', () => this.zoomBy(1 / 1.6));
    $('map-me').addEventListener('click', () => this.center(this.player));
    this.buildList();
    this.bindPointer();
    window.addEventListener('keydown', (e) => {
      if (!this.openFlag) return;
      if (e.code === 'Escape') this.close(true);
      else if (e.key === '+' || e.key === '=') this.zoomBy(1.4);
      else if (e.key === '-' || e.key === '_') this.zoomBy(1 / 1.4);
    });
    window.addEventListener('resize', () => this.openFlag && this.resize());
    onLang(() => {
      this.buildList();
      this.draw();
    });
  }

  get isOpen(): boolean {
    return this.openFlag;
  }

  get zoom(): number {
    return this.view.scale;
  }

  open(player: PlayerPose, picked: Pick | null): void {
    this.openFlag = true;
    this.player = player;
    this.picked = picked;
    this.root.classList.remove('hidden');
    this.resize();
    this.view.scale = this.fitScale();
    this.view.cx = 0;
    this.view.cz = 0;
    this.focus = null;
    this.draw();
  }

  close(viaEscape: boolean): void {
    if (!this.openFlag) return;
    this.openFlag = false;
    cancelAnimationFrame(this.tween);
    this.root.classList.add('hidden');
    this.tip.classList.add('hidden');
    this.onClose(viaEscape);
  }

  setPicked(p: Pick | null): void {
    this.picked = p;
    if (this.openFlag) this.draw();
  }

  /** Move the view to a world point (animated). */
  center(at: { x: number; z: number } | null, scale = Math.max(this.view.scale, 0.35)): void {
    if (at) this.animateTo({ cx: at.x, cz: at.z, scale });
  }

  /** Test hook: where a world point lands on the canvas (CSS pixels). */
  toScreen(x: number, z: number): { x: number; y: number } {
    return { x: this.w / 2 + (x - this.view.cx) * this.view.scale, y: this.h / 2 + (z - this.view.cz) * this.view.scale };
  }

  // ----------------------------------------------------------------- layout ---
  private fitScale(): number {
    return Math.min(this.w, this.h) / (WORLD.SIZE * 1.04);
  }

  private resize(): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const r = this.canvas.getBoundingClientRect();
    this.w = Math.max(100, r.width);
    this.h = Math.max(100, r.height);
    this.canvas.width = Math.round(this.w * dpr);
    this.canvas.height = Math.round(this.h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private draw(): void {
    if (!this.openFlag) return;
    paintCity(this.ctx, this.w, this.h, this.view, { full: true, player: this.player, picked: this.picked, hover: this.hover, focus: this.focus });
  }

  private clampView(): void {
    this.view.scale = Math.min(6, Math.max(this.fitScale() * 0.9, this.view.scale));
    this.view.cx = Math.min(WORLD.HALF, Math.max(-WORLD.HALF, this.view.cx));
    this.view.cz = Math.min(WORLD.HALF, Math.max(-WORLD.HALF, this.view.cz));
  }

  private animateTo(goal: View): void {
    cancelAnimationFrame(this.tween);
    const from = { ...this.view };
    const t0 = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / 350);
      const e = 1 - Math.pow(1 - k, 3);
      // Zoom in log space so it feels even.
      this.view.scale = Math.exp(Math.log(from.scale) + (Math.log(goal.scale) - Math.log(from.scale)) * e);
      this.view.cx = from.cx + (goal.cx - from.cx) * e;
      this.view.cz = from.cz + (goal.cz - from.cz) * e;
      this.clampView();
      this.draw();
      if (k < 1) this.tween = requestAnimationFrame(step);
    };
    this.tween = requestAnimationFrame(step);
  }

  private zoomBy(f: number, mx = this.w / 2, my = this.h / 2): void {
    cancelAnimationFrame(this.tween);
    const before = this.toWorld(mx, my);
    this.view.scale *= f;
    this.clampView();
    const after = this.toWorld(mx, my);
    this.view.cx += before.x - after.x;
    this.view.cz += before.z - after.z;
    this.clampView();
    this.draw();
  }

  private toWorld(px: number, py: number): { x: number; z: number } {
    return { x: this.view.cx + (px - this.w / 2) / this.view.scale, z: this.view.cz + (py - this.h / 2) / this.view.scale };
  }

  // ----------------------------------------------------------- interactions ---
  private bindPointer(): void {
    const c = this.canvas;
    const pointers = new Map<number, { x: number; y: number }>();
    let moved = 0;
    let pinch = 0;
    const local = (e: MouseEvent) => {
      const r = c.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    c.addEventListener('pointerdown', (e) => {
      c.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, local(e));
      moved = 0;
      pinch = pointers.size === 2 ? this.pinchDistance(pointers) : 0;
      cancelAnimationFrame(this.tween);
    });
    c.addEventListener('pointermove', (e) => {
      const p = local(e);
      const prev = pointers.get(e.pointerId);
      if (!prev) {
        this.hoverAt(p.x, p.y, e.clientX, e.clientY);
        return;
      }
      pointers.set(e.pointerId, p);
      if (pointers.size === 2) {
        const d = this.pinchDistance(pointers);
        const mid = [...pointers.values()].reduce((a, b) => ({ x: a.x + b.x / 2, y: a.y + b.y / 2 }), { x: 0, y: 0 });
        if (pinch > 0 && d > 0) this.zoomBy(d / pinch, mid.x, mid.y);
        pinch = d;
        moved = 99;
        return;
      }
      moved += Math.abs(p.x - prev.x) + Math.abs(p.y - prev.y);
      if (moved > 4) {
        this.view.cx -= (p.x - prev.x) / this.view.scale;
        this.view.cz -= (p.y - prev.y) / this.view.scale;
        this.clampView();
        this.tip.classList.add('hidden');
        this.draw();
      }
    });
    const end = (e: PointerEvent) => {
      const p = local(e);
      const had = pointers.delete(e.pointerId);
      if (had && e.type === 'pointerup' && moved <= 4 && pointers.size === 0) this.click(p.x, p.y);
      pinch = 0;
    };
    c.addEventListener('pointerup', end);
    c.addEventListener('pointercancel', end);
    c.addEventListener('pointerleave', () => {
      this.hover = null;
      this.tip.classList.add('hidden');
      this.draw();
    });
    c.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const p = local(e);
        this.zoomBy(Math.exp(-e.deltaY * 0.0016), p.x, p.y);
      },
      { passive: false },
    );
  }

  private pinchDistance(pointers: Map<number, { x: number; y: number }>): number {
    const [a, b] = [...pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  private pickAt(px: number, py: number): Pick {
    const at = this.toWorld(px, py);
    const plot = this.view.scale >= 0.045 ? plotAt(at.x, at.z) : undefined;
    return plot ? { kind: 'plot', plot } : { kind: 'spot', x: Math.max(-WORLD.HALF + 5, Math.min(WORLD.HALF - 5, at.x)), z: Math.max(-WORLD.HALF + 5, Math.min(WORLD.HALF - 5, at.z)) };
  }

  private click(px: number, py: number): void {
    const p = this.pickAt(px, py);
    this.picked = p;
    this.draw();
    this.onPick(p);
  }

  private hoverAt(px: number, py: number, clientX: number, clientY: number): void {
    const p = this.pickAt(px, py);
    const plot = p.kind === 'plot' ? p.plot : null;
    const at = this.toWorld(px, py);
    const dist = districtAt(at.x, at.z);
    let text = pick(dist.en, dist.bn);
    const road = roadAt(at.x, at.z);
    if (road) text = `${pick(road.name.en, road.name.bn)} · ${pick(road.style.en, road.style.bn)} · ${text}`;
    if (plot) {
      const occ = occupantOf(plot);
      text = `${occ ? occ.name : t('place.plot', { id: plot.id })} · ${t(occ ? (occ.freeFloor ? 'place.floorFree' : 'place.open') : 'place.available')}`;
    }
    this.tip.textContent = text;
    this.tip.classList.remove('hidden');
    const stage = this.canvas.parentElement!.getBoundingClientRect();
    this.tip.style.left = `${Math.min(stage.width - 180, clientX - stage.left + 14)}px`;
    this.tip.style.top = `${Math.max(4, clientY - stage.top - 34)}px`;
    if (plot !== this.hover) {
      this.hover = plot;
      this.draw();
    }
  }

  private buildList(): void {
    this.list.replaceChildren(
      ...DISTRICTS.map((d: District) => {
        const li = document.createElement('li');
        const b = document.createElement('button');
        const dot = Object.assign(document.createElement('span'), { className: 'dot' });
        dot.style.background = d.color;
        const name = Object.assign(document.createElement('span'), { className: 'nm', textContent: pick(d.en, d.bn) });
        const c = plotCounts(d.id);
        const sub = Object.assign(document.createElement('span'), { className: 'sub', textContent: `${pick(d.tagEn, d.tagBn)} · ${t('place.freeCount', { n: c.available, total: c.total })}` });
        b.append(dot, name, sub);
        b.dataset.district = d.id;
        b.addEventListener('click', () => {
          this.focus = d.id;
          this.animateTo({ cx: d.cx, cz: d.cz, scale: Math.min(this.w, this.h) / ((d.x1 - d.x0) * 1.08) });
        });
        li.appendChild(b);
        return li;
      }),
    );
  }
}

/** The little locator in the corner of the screen: the whole city and a dot for you. */
export class MiniMap {
  private readonly canvas = $<HTMLCanvasElement>('minimap');
  private readonly ctx = this.canvas.getContext('2d')!;
  private clock = 0;
  onClick: () => void = () => {};

  constructor() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const size = this.canvas.clientWidth || 132;
    this.canvas.width = Math.round(size * dpr);
    this.canvas.height = Math.round(size * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.canvas.addEventListener('click', () => this.onClick());
    this.size = size;
  }
  private readonly size: number;

  /** Redraws a few times a second. */
  update(dt: number, player: PlayerPose, force = false): void {
    this.clock -= dt;
    if (this.clock > 0 && !force) return;
    this.clock = 0.25;
    paintCity(this.ctx, this.size, this.size, { cx: 0, cz: 0, scale: this.size / (WORLD.SIZE * 1.04) }, { full: false, player, picked: null, hover: null, focus: null });
  }
}
