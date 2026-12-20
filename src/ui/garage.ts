/**
 * Garage overlay: pick one of the 10 cars and a paint colour, then drive off.
 * Each card renders a detailed showroom SVG side-view directly from carProfiles.ts
 * with metallic gloss, wheel wells, alloy rims, brake calipers, lights, mirror and stat bars.
 */
import { CARS, CAR_COLOURS, DEFAULT_CAR_ID, carById, type CarSpec } from '../config/cars';
import { num, onLang, pick, t } from '../i18n/i18n';
import { profileOf } from '../vehicle/carProfiles';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const STORAGE_KEY = 'virtual-city-car-v1';

interface SavedCar {
  id: string;
  colour: string;
}

function loadSaved(): SavedCar {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<SavedCar>;
      if (p.id && carById(p.id) && p.colour) return { id: p.id, colour: p.colour };
    }
  } catch {
    /* private mode */
  }
  const c = carById(DEFAULT_CAR_ID)!;
  return { id: c.id, colour: c.colour };
}

function saveCar(s: SavedCar): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
  } catch {
    /* ignore */
  }
}

const ENGINE_BADGE: Record<CarSpec['engine'], string> = {
  ev: 'EV',
  sport: 'SPORT',
  petrol: 'PETROL',
  diesel: 'DIESEL',
  cng: 'CNG',
};

function smoothPath(points: readonly (readonly [number, number])[], tension = 0.22): string {
  const n = points.length;
  if (n < 3) return '';
  let d = `M ${points[0][0].toFixed(1)},${points[0][1].toFixed(1)}`;
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    const c1x = p1[0] + (p2[0] - p0[0]) * tension;
    const c1y = p1[1] + (p2[1] - p0[1]) * tension;
    const c2x = p2[0] - (p3[0] - p1[0]) * tension;
    const c2y = p2[1] - (p3[1] - p1[1]) * tension;
    d += ` C ${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return d + ' Z';
}

function carSvg(spec: CarSpec, colour: string, uid: string): string {
  const p = profileOf(spec);
  const w = 188;
  const h = 84;
  const padX = 16;
  const scale = Math.min((w - padX * 2) / spec.length, (h - 22) / (spec.height + 0.08));
  const ox = w / 2;
  const oy = h - 12;
  const sx = (x: number) => +(ox + x * scale).toFixed(1);
  const sy = (y: number) => +(oy - y * scale).toFixed(1);
  const tubPath = smoothPath(p.tub.map(([x, y]) => [sx(x), sy(y)] as const), 0.16);
  const cabinPath = smoothPath(p.cabin.map(([x, y]) => [sx(x), sy(y)] as const), 0.14);

  const r = spec.wheelRadius * scale;
  const isSport = spec.style === 'super' || spec.style === 'coupe';
  const isCng = spec.style === 'cng';
  const isEv = spec.engine === 'ev';
  const noseY = p.tub[4]?.[1] ?? p.tub[2][1];
  const tailY = p.tub[p.tub.length - 3]?.[1] ?? p.tub[p.tub.length - 1][1];
  const xBase = p.cabin[0][0];
  const lastBase = p.cabin[p.cabin.length - 1][0];
  const roofTop = p.roofY;
  const roofLeft = p.roofX[0];
  const roofMid = (p.roofX[0] + p.roofX[1]) / 2;

  const glossId = `g-${uid}`;
  const stageId = `s-${uid}`;
  const glassId = `gl-${uid}`;

  // Extra style details in car coordinates.
  const extras: string[] = [];
  if (!isCng) {
    // Side character crease line (gives stamped metal volume)
    const creaseY = sy(p.beltY - 0.16);
    extras.push(`<path d="M ${sx(-spec.length * 0.42)},${(creaseY - 0.8).toFixed(1)} Q ${sx(0)},${(creaseY + 1.2).toFixed(1)} ${sx(spec.length * 0.36)},${(creaseY - 0.2).toFixed(1)}" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="0.9"/>`);
    // Side skirt
    const skirtL = spec.wheelbase - spec.wheelRadius * 1.65;
    extras.push(`<rect x="${sx(-skirtL / 2)}" y="${sy(p.clearance + 0.09)}" width="${(skirtL * scale).toFixed(1)}" height="${Math.max(2.2, 0.09 * scale).toFixed(1)}" rx="1" fill="#101318"/>`);
    // B-pillar shut line
    if (['hatch', 'sedan', 'coupe', 'suv', 'taxi', 'pickup', 'van'].includes(spec.style)) {
      const bx = sx((xBase + lastBase) / 2 - 0.04);
      extras.push(`<line x1="${bx}" y1="${sy(p.beltY + 0.01)}" x2="${bx}" y2="${sy(p.clearance + 0.06)}" stroke="rgba(0,0,0,0.42)" stroke-width="0.9"/>`);
      extras.push(`<line x1="${bx}" y1="${sy(p.roofY - 0.06)}" x2="${bx}" y2="${sy(p.beltY)}" stroke="#0b0e14" stroke-width="2.1"/>`);
    }
    // Diagonal sky reflection streak inside the cabin glass
    extras.push(`<polygon points="${sx(xBase - 0.32)},${sy(p.beltY + 0.05)} ${sx(xBase - 0.05)},${sy(p.beltY + 0.05)} ${sx(p.roofX[1] - 0.08)},${sy(p.roofY - 0.08)} ${sx(p.roofX[1] - 0.34)},${sy(p.roofY - 0.08)}" fill="rgba(255,255,255,0.12)"/>`);
    // Door handles
    extras.push(`<rect x="${sx(xBase - 0.65)}" y="${sy(p.beltY - 0.08)}" width="${(0.18 * scale).toFixed(1)}" height="2" rx="1" fill="#e1e6ee" opacity="0.9"/>`);
    if (['sedan', 'suv', 'hatch', 'taxi', 'van'].includes(spec.style)) {
      extras.push(`<rect x="${sx(xBase - 1.55)}" y="${sy(p.beltY - 0.08)}" width="${(0.18 * scale).toFixed(1)}" height="2" rx="1" fill="#e1e6ee" opacity="0.9"/>`);
    }
    // Side mirror
    extras.push(`<rect x="${sx(xBase - 0.02)}" y="${sy(p.beltY + 0.14)}" width="${(0.16 * scale).toFixed(1)}" height="${(0.1 * scale).toFixed(1)}" rx="1.6" fill="${colour}" stroke="rgba(0,0,0,0.55)" stroke-width="0.7"/>`);
    // Shark-fin antenna
    if (spec.style !== 'pickup') {
      extras.push(`<polygon points="${sx(roofLeft + 0.08)},${sy(roofTop)} ${sx(roofLeft + 0.28)},${sy(roofTop)} ${sx(roofLeft + 0.12)},${sy(roofTop + 0.12)}" fill="#181c23"/>`);
    }
    // Exhaust tip
    if (!isEv) {
      extras.push(`<rect x="${sx(-spec.length / 2 - 0.06)}" y="${sy(p.clearance + 0.13)}" width="${(0.1 * scale).toFixed(1)}" height="2.4" rx="0.8" fill="#cbd3de" stroke="#111" stroke-width="0.5"/>`);
    }
  }
  if (spec.style === 'super') {
    extras.push(`<rect x="${sx(-spec.length / 2 + 0.06)}" y="${sy(tailY + 0.28)}" width="${(0.36 * scale).toFixed(1)}" height="2.6" rx="0.6" fill="${colour}" stroke="#111" stroke-width="0.6"/>`);
    extras.push(`<rect x="${sx(-spec.length / 2 + 0.18)}" y="${sy(tailY + 0.25)}" width="2.4" height="${(0.24 * scale).toFixed(1)}" fill="#15181f"/>`);
  }
  if (spec.style === 'taxi') {
    extras.push(`<rect x="${sx(roofMid - 0.16)}" y="${sy(spec.height)}" width="${(0.32 * scale).toFixed(1)}" height="${(0.12 * scale).toFixed(1)}" rx="1.2" fill="#fff0a6" stroke="#111" stroke-width="0.7"/>`);
  }
  if (spec.style === 'suv') {
    extras.push(`<rect x="${sx(p.roofX[0] + 0.08)}" y="${sy(roofTop + 0.07)}" width="${((p.roofX[1] - p.roofX[0] - 0.16) * scale).toFixed(1)}" height="2.2" rx="1" fill="#1b1f27"/>`);
  }
  if (isEv) {
    extras.push(`<rect x="${sx(-spec.length / 2 + 0.25)}" y="${sy(p.clearance + 0.05)}" width="${((spec.length - 0.5) * scale).toFixed(1)}" height="1.8" rx="1" fill="#4ff2e4" opacity="0.85"/>`);
  }

  // Lights
  const lights = isCng
    ? `<circle cx="${sx(spec.length / 2 - 0.02)}" cy="${sy(p.clearance + 0.4)}" r="2.8" fill="#fff7dc" stroke="#222" stroke-width="0.6"/>`
      + `<rect x="${sx(-spec.length / 2)}" y="${sy(tailY - 0.08)}" width="3.2" height="3.2" rx="0.8" fill="#ff2d20"/>`
    : `<path d="M ${sx(spec.length / 2 - 0.24)},${sy(noseY + 0.03)} Q ${sx(spec.length / 2 - 0.06)},${sy(noseY + 0.05)} ${sx(spec.length / 2 - 0.02)},${sy(noseY - 0.05)} L ${sx(spec.length / 2 - 0.18)},${sy(noseY - 0.06)} Z" fill="#fff8e1" stroke="#1a1f29" stroke-width="0.5"/>`
      + `<rect x="${sx(-spec.length / 2 - 0.01)}" y="${sy(tailY - 0.02)}" width="${(0.16 * scale).toFixed(1)}" height="${Math.max(2.6, 0.095 * scale).toFixed(1)}" rx="1.2" fill="#ff2d20" stroke="#1a1f29" stroke-width="0.5"/>`;

  // Alloy wheels + wheel wells + flared arch highlight + brake calipers
  const wheels = p.wheelX
    .map((wx) => {
      const cx = sx(wx);
      const cy = sy(spec.wheelRadius);
      const archR = r + 2.1;
      const spokes = [0, 1, 2, 3, 4]
        .map((i) => {
          const a = (i / 5) * Math.PI * 2;
          const x2 = (cx + Math.cos(a) * r * 0.58).toFixed(1);
          const y2 = (cy + Math.sin(a) * r * 0.58).toFixed(1);
          return `<line x1="${cx}" y1="${cy}" x2="${x2}" y2="${y2}" stroke="#d9dfe8" stroke-width="1.25"/>`;
        })
        .join('');
      return `<path d="M ${(cx - archR).toFixed(1)},${cy} A ${archR.toFixed(1)},${archR.toFixed(1)} 0 0,1 ${(cx + archR).toFixed(1)},${cy}" fill="none" stroke="rgba(255,255,255,0.16)" stroke-width="1.2"/>`
        + `<circle cx="${cx}" cy="${(cy - 0.6).toFixed(1)}" r="${(r + 1.8).toFixed(1)}" fill="#0b0d12"/>`
        + `<circle cx="${cx}" cy="${cy}" r="${r.toFixed(1)}" fill="#14171c" stroke="#363d48" stroke-width="0.8"/>`
        + `<circle cx="${cx}" cy="${cy}" r="${(r * 0.66).toFixed(1)}" fill="#c7cdd6"/>`
        + `<circle cx="${cx}" cy="${cy}" r="${(r * 0.53).toFixed(1)}" fill="#1c2026"/>`
        + `<rect x="${(cx + r * 0.18).toFixed(1)}" y="${(cy - r * 0.16).toFixed(1)}" width="${(r * 0.22).toFixed(1)}" height="${(r * 0.32).toFixed(1)}" rx="0.8" fill="${isSport ? '#e02828' : '#6c7482'}"/>`
        + spokes
        + `<circle cx="${cx}" cy="${cy}" r="${(r * 0.16).toFixed(1)}" fill="#2a2f37"/>`;
    })
    .join('');

  return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true">`
    + `<defs>`
    + `<radialGradient id="${stageId}" cx="50%" cy="76%" r="58%"><stop offset="0%" stop-color="#2c3749" stop-opacity="0.72"/><stop offset="100%" stop-color="#0d1118" stop-opacity="0"/></radialGradient>`
    + `<linearGradient id="${glossId}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#fff" stop-opacity="0.34"/><stop offset="40%" stop-color="#fff" stop-opacity="0.04"/><stop offset="100%" stop-color="#000" stop-opacity="0.38"/></linearGradient>`
    + `<linearGradient id="${glassId}" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#5388ab"/><stop offset="48%" stop-color="#142636"/><stop offset="100%" stop-color="#09121b"/></linearGradient>`
    + `</defs>`
    + `<rect x="0" y="0" width="${w}" height="${h}" rx="9" fill="url(#${stageId})"/>`
    + `<line x1="10" y1="${oy}" x2="${w - 10}" y2="${oy}" stroke="rgba(255,255,255,0.12)" stroke-width="1"/>`
    + `<ellipse cx="${ox}" cy="${oy + 1}" rx="${(spec.length * scale * 0.49).toFixed(1)}" ry="3.2" fill="rgba(0,0,0,0.62)"/>`
    + `<path d="${cabinPath}" fill="url(#${glassId})" stroke="rgba(255,255,255,0.34)" stroke-width="0.9"/>`
    + `<path d="${tubPath}" fill="${colour}" stroke="rgba(0,0,0,0.45)" stroke-width="0.9"/>`
    + `<path d="${tubPath}" fill="url(#${glossId})"/>`
    + extras.join('')
    + lights
    + wheels
    + `</svg>`;
}

export class GaragePanel {
  private readonly root = $<HTMLDivElement>('garage');
  private readonly grid = $<HTMLDivElement>('garage-grid');
  private readonly swatches = $<HTMLDivElement>('garage-colours');
  private readonly driveBtn = $<HTMLButtonElement>('garage-drive');
  private readonly removeBtn = $<HTMLButtonElement>('garage-remove');
  private openFlag = false;
  private selectedId: string;
  private selectedColour: string;
  private hasCar = false;

  onClose: (viaEscape: boolean) => void = () => {};
  onDrive: (spec: CarSpec, colour: string) => void = () => {};
  onRemove: () => void = () => {};

  constructor() {
    const saved = loadSaved();
    this.selectedId = saved.id;
    this.selectedColour = saved.colour;

    $('garage-close').addEventListener('click', () => this.close(false));
    this.driveBtn.addEventListener('click', () => {
      const spec = carById(this.selectedId) ?? CARS[0];
      saveCar({ id: spec.id, colour: this.selectedColour });
      this.openFlag = false;
      this.root.classList.add('hidden');
      this.onDrive(spec, this.selectedColour);
    });
    this.removeBtn.addEventListener('click', () => {
      this.onRemove();
      this.hasCar = false;
      this.removeBtn.classList.add('hidden');
    });
    window.addEventListener('keydown', (e) => {
      if (this.openFlag && e.code === 'Escape') this.close(true);
    });
    onLang(() => {
      if (this.openFlag) this.render();
    });
  }

  get isOpen(): boolean {
    return this.openFlag;
  }

  open(hasCar: boolean): void {
    this.hasCar = hasCar;
    this.openFlag = true;
    this.render();
    this.root.classList.remove('hidden');
  }

  close(viaEscape: boolean): void {
    if (!this.openFlag) return;
    this.openFlag = false;
    this.root.classList.add('hidden');
    this.onClose(viaEscape);
  }

  private render(): void {
    this.grid.replaceChildren();
    for (const spec of CARS) {
      const active = spec.id === this.selectedId;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = active ? 'car-card on' : 'car-card';
      const colour = active ? this.selectedColour : spec.colour;
      const spdPct = Math.min(100, Math.round((spec.topKmh / 195) * 100));
      const accPct = Math.min(100, Math.round((spec.accel / 13) * 100));
      btn.innerHTML =
        `<div class="car-stage">`
        + `<span class="car-badge">${ENGINE_BADGE[spec.engine]}</span>`
        + `<div class="car-svg">${carSvg(spec, colour, spec.id)}</div>`
        + `</div>`
        + `<div class="car-head"><div class="car-name">${pick(spec.en, spec.bn)}</div><span class="car-wheels">${t('car.wheels', { n: spec.wheels })}</span></div>`
        + `<div class="car-tag">${pick(spec.tagEn, spec.tagBn)}</div>`
        + `<div class="car-bars">`
        + `<div class="cb-row"><span>${num(spec.topKmh)} ${t('car.kmh')}</span><i><b style="width:${spdPct}%"></b></i></div>`
        + `<div class="cb-row"><span>${num(spec.accel.toFixed(1))}</span><i><b class="acc" style="width:${accPct}%"></b></i></div>`
        + `</div>`;
      btn.addEventListener('click', () => {
        this.selectedId = spec.id;
        this.selectedColour = spec.colour;
        this.render();
      });
      this.grid.appendChild(btn);
    }

    this.swatches.replaceChildren();
    for (const col of CAR_COLOURS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = col.hex.toLowerCase() === this.selectedColour.toLowerCase() ? 'car-swatch on' : 'car-swatch';
      b.style.background = col.hex;
      b.title = pick(col.en, col.bn);
      b.setAttribute('aria-label', pick(col.en, col.bn));
      b.addEventListener('click', () => {
        this.selectedColour = col.hex;
        this.render();
      });
      this.swatches.appendChild(b);
    }

    this.removeBtn.classList.toggle('hidden', !this.hasCar);
  }
}
