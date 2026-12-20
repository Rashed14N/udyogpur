/**
 * Garage overlay: pick one of the 10 cars and a paint colour, then drive off.
 * Each card draws an SVG side-view directly from carProfiles.ts so it matches the 3D car.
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

function carSvg(spec: CarSpec, colour: string): string {
  const p = profileOf(spec);
  const w = 160;
  const h = 68;
  const padX = 12;
  const scale = Math.min((w - padX * 2) / spec.length, (h - 14) / (spec.height + 0.05));
  const ox = w / 2;
  const oy = h - 8;
  const pts = (list: readonly (readonly [number, number])[]) =>
    list.map(([x, y]) => `${(ox + x * scale).toFixed(1)},${(oy - y * scale).toFixed(1)}`).join(' ');
  const r = spec.wheelRadius * scale;
  const wheels = p.wheelX
    .map((wx) => {
      const cx = (ox + wx * scale).toFixed(1);
      const cy = (oy - r).toFixed(1);
      return `<circle cx="${cx}" cy="${cy}" r="${r.toFixed(1)}" fill="#14161a" stroke="#30343c" stroke-width="1"/>`
        + `<circle cx="${cx}" cy="${cy}" r="${(r * 0.56).toFixed(1)}" fill="#b9bec6"/>`;
    })
    .join('');
  return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true">`
    + `<polygon points="${pts(p.cabin)}" fill="#7db3cc" fill-opacity="0.55" stroke="rgba(255,255,255,0.28)" stroke-width="1"/>`
    + `<polygon points="${pts(p.tub)}" fill="${colour}" stroke="rgba(0,0,0,0.3)" stroke-width="1"/>`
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
      btn.innerHTML = `<div class="car-svg">${carSvg(spec, colour)}</div>`
        + `<div class="car-name">${pick(spec.en, spec.bn)}</div>`
        + `<div class="car-tag">${pick(spec.tagEn, spec.tagBn)}</div>`
        + `<div class="car-stats"><span>${num(spec.topKmh)} ${t('car.kmh')}</span><span>${t('car.wheels', { n: spec.wheels })}</span></div>`;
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
