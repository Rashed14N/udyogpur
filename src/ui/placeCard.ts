import { districtAt, districtById, occupantOf, plotCounts, type Plot } from '../config/cityPlan';
import { typeForPlot } from '../economy/buildingTypes';
import { STORES } from '../config/storesConfig';
import { num, onLang, pick, t } from '../i18n/i18n';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** What a visitor picked on the map or in the sky view: a plot, or just a spot on the ground. */
export type Pick = { kind: 'plot'; plot: Plot } | { kind: 'spot'; x: number; z: number };

/** "850 m" / "1.9 km" in the current language's digits. */
export function distanceText(m: number): string {
  if (m < 1000) return `${num(Math.max(10, Math.round(m / 10) * 10))} ${t('unit.m')}`;
  return `${num((m / 1000).toFixed(1))} ${t('unit.km')}`;
}

export const pickPlace = (p: Pick): { x: number; z: number } => (p.kind === 'plot' ? { x: p.plot.x, z: p.plot.z } : { x: p.x, z: p.z });

/** A short name for a pick, used in the "Teleported to …" message. */
export function pickName(p: Pick): string {
  if (p.kind === 'spot') return pick(districtAt(p.x, p.z).en, districtAt(p.x, p.z).bn);
  return occupantOf(p.plot)?.name ?? t('place.plot', { id: p.plot.id });
}

/** The small card that describes the selected plot or spot and offers "Go here". */
export class PlaceCard {
  private current: Pick | null = null;
  private from = { x: 0, z: 0 };
  onGo: (p: Pick) => void = () => {};
  onClose: () => void = () => {};
  private readonly root = $<HTMLDivElement>('place-card');

  constructor() {
    $('pc-go').addEventListener('click', () => this.current && this.onGo(this.current));
    $('pc-close').addEventListener('click', () => {
      this.hide();
      this.onClose();
    });
    onLang(() => this.render());
  }

  get isOpen(): boolean {
    return !this.root.classList.contains('hidden');
  }

  get picked(): Pick | null {
    return this.current;
  }

  show(p: Pick, from: { x: number; z: number }): void {
    this.current = p;
    this.from = from;
    this.render();
    this.root.classList.remove('hidden');
  }

  hide(): void {
    this.current = null;
    this.root.classList.add('hidden');
  }

  /** The visitor moved: refresh the "how far" line. */
  setFrom(from: { x: number; z: number }): void {
    this.from = from;
    if (this.current) this.render();
  }

  private render(): void {
    const p = this.current;
    if (!p) return;
    const at = pickPlace(p);
    const dist = districtAt(at.x, at.z);
    const away = distanceText(Math.hypot(at.x - this.from.x, at.z - this.from.z));
    const facts: string[] = [];
    let title: string;
    let sub: string;
    let badge = '';
    let tone: 'free' | 'taken' | '' = '';
    let go = t('place.go');
    if (p.kind === 'plot') {
      const store = STORES.find((s) => s.id === p.plot.storeId);
      sub = `${t('place.plot', { id: p.plot.id })} · ${pick(dist.en, dist.bn)}`;
      if (store) {
        title = store.brandName;
        badge = t('place.open');
        tone = 'taken';
        facts.push(pick(store.category, store.bn?.category));
        go = t('place.goStore');
      } else if (occupantOf(p.plot)) {
        const occ = occupantOf(p.plot)!;
        title = occ.name;
        badge = t(occ.freeFloor ? 'place.floorFree' : 'place.rented');
        tone = occ.freeFloor ? 'free' : 'taken';
        facts.push(t('place.rentedNote'));
        if (!p.plot.street) facts.push(t('place.type', { name: pick(typeForPlot(p.plot).en, typeForPlot(p.plot).bn), n: num(typeForPlot(p.plot).floors) }));
        if (occ.freeFloor) facts.push(t('place.bookAt'));
      } else {
        title = t('place.plot', { id: p.plot.id });
        sub = `${pick(dist.en, dist.bn)}`;
        badge = t('place.available');
        tone = 'free';
        facts.push(t('place.size', { w: p.plot.w, d: p.plot.d }), t('place.type', { name: pick(typeForPlot(p.plot).en, typeForPlot(p.plot).bn), n: num(typeForPlot(p.plot).floors) }), t('place.free'), t('place.bookAt'));
      }
    } else {
      title = pick(dist.en, dist.bn);
      sub = pick(dist.tagEn, dist.tagBn);
      const c = plotCounts(dist.id);
      facts.push(t('place.freeCount', { n: c.available, total: c.total }));
    }
    facts.push(t('place.away', { dist: away }));
    $('pc-title').textContent = title;
    $('pc-sub').textContent = sub;
    const pill = $('pc-badge');
    pill.textContent = badge;
    pill.className = `pill ${tone}`;
    $('pc-facts').replaceChildren(...facts.map((f) => Object.assign(document.createElement('li'), { textContent: f })));
    $('pc-go').textContent = go;
    $('pc-dot').style.background = districtById(dist.id).color;
  }
}
