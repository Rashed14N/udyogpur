import { BUILDING, BUILDING_LINE_Z, STREET } from '../config/dimensions';
import { DISPLAY_SLOTS, STORES, type ProductConfig, type StoreConfig } from '../config/storesConfig';
import { ANALYTICS_KEY, clearStore, loadStore, type AnalyticsEvent, type AnalyticsStore } from './analytics';

/**
 * Analytics dashboard: reads the events the city writes to localStorage and
 * turns them into a funnel, store and product tables and a walking heatmap.
 * Refreshes by itself while the city is open in another tab.
 */

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const tip = $<HTMLDivElement>('tip');
const SAMPLE_SECONDS = 0.5; // one heat sample every 0.5 s of walking

// ------------------------------------------------------------ formatting ---
const int = (n: number) => Math.round(n).toLocaleString('en-US');
const pct = (n: number, d: number) => (d > 0 ? `${Math.round((n / d) * 100)}%` : '—');
const money = (n: number) => `$${n.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
const duration = (s: number) => {
  if (!isFinite(s) || s <= 0) return '0 s';
  if (s < 60) return `${Math.round(s)} s`;
  const m = Math.floor(s / 60);
  const r = Math.round(s % 60);
  return m < 60 ? `${m} min ${r ? `${r} s` : ''}`.trim() : `${Math.floor(m / 60)} h ${m % 60} min`;
};
const items = (n: unknown) => `${n} item${Number(n) === 1 ? '' : 's'}`;
const price = (p: ProductConfig) => Number(p.price.replace(/[^0-9.]/g, '')) || 0;

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};

// -------------------------------------------------------------- tooltip ---
function showTip(x: number, y: number, html: [string, string][]): void {
  tip.replaceChildren(
    ...html.map(([k, v], i) => {
      const line = el('div');
      if (i === 0) line.append(el('b', '', k));
      else {
        line.append(el('span', 'muted', `${k} `), document.createTextNode(v));
      }
      return line;
    }),
  );
  tip.classList.remove('hidden');
  const r = tip.getBoundingClientRect();
  tip.style.left = `${Math.min(x + 14, window.innerWidth - r.width - 8)}px`;
  tip.style.top = `${Math.min(y + 14, window.innerHeight - r.height - 8)}px`;
}
const hideTip = () => tip.classList.add('hidden');

// ------------------------------------------------------------- metrics ---
interface Metrics {
  sessions: Set<string>;
  byName: Map<string, AnalyticsEvent[]>;
  avgVisit: number;
  orders: AnalyticsEvent[];
  revenue: number;
}

function compute(events: AnalyticsEvent[]): Metrics {
  const sessions = new Set<string>();
  const byName = new Map<string, AnalyticsEvent[]>();
  const span = new Map<string, [number, number]>();
  for (const e of events) {
    sessions.add(e.s);
    const list = byName.get(e.n) ?? [];
    list.push(e);
    byName.set(e.n, list);
    const sp = span.get(e.s);
    if (!sp) span.set(e.s, [e.t, e.t]);
    else {
      sp[0] = Math.min(sp[0], e.t);
      sp[1] = Math.max(sp[1], e.t);
    }
  }
  const spans = [...span.values()].map(([a, b]) => (b - a) / 1000);
  const orders = byName.get('order_placed') ?? [];
  return {
    sessions,
    byName,
    avgVisit: spans.length ? spans.reduce((a, b) => a + b, 0) / spans.length : 0,
    orders,
    revenue: orders.reduce((s, e) => s + Number(e.p?.value ?? 0), 0),
  };
}

const of = (m: Metrics, name: string) => m.byName.get(name) ?? [];
const sessionsWith = (m: Metrics, name: string, filter: (e: AnalyticsEvent) => boolean = () => true) =>
  new Set(of(m, name).filter(filter).map((e) => e.s)).size;

/** Ordered quantity per product id, from order_placed "id:qty,id:qty". */
function orderedQty(m: Metrics): Map<string, number> {
  const out = new Map<string, number>();
  for (const o of m.orders) {
    for (const part of String(o.p?.products ?? '').split(',')) {
      const [id, q] = part.split(':');
      if (id) out.set(id, (out.get(id) ?? 0) + (Number(q) || 0));
    }
  }
  return out;
}

// -------------------------------------------------------------- render ---
function tiles(m: Metrics): void {
  const n = m.sessions.size;
  const entered = sessionsWith(m, 'zone_enter', (e) => !!e.p?.store);
  const added = sessionsWith(m, 'add_to_bag');
  const items: [string, string, string][] = [
    ['Visits', int(n), `avg ${duration(m.avgVisit)} each`],
    ['Went into a store', pct(entered, n), `${int(entered)} of ${int(n)} visits`],
    ['Products opened', int(of(m, 'product_inspect').length), `${int(of(m, 'product_view').length)} looked at`],
    ['Added to bag', pct(added, n), `${int(of(m, 'add_to_bag').length)} items added`],
    ['Orders', int(m.orders.length), `${pct(sessionsWith(m, 'order_placed'), n)} of visits ordered`],
    ['Order value', money(m.revenue), m.orders.length ? `avg ${money(m.revenue / m.orders.length)} per order` : 'no orders yet'],
  ];
  $('tiles').replaceChildren(
    ...items.map(([label, value, sub]) => {
      const t = el('div', 'tile');
      t.append(el('div', 'label', label), el('div', 'value', value), el('div', 'sub', sub));
      return t;
    }),
  );
}

/** Sessions with at least one matching event. */
const sessionSet = (m: Metrics, name: string, filter: (e: AnalyticsEvent) => boolean = () => true) =>
  new Set(of(m, name).filter(filter).map((e) => e.s));

function funnel(m: Metrics): void {
  const raw: [string, Set<string>][] = [
    ['Visited', new Set(m.sessions)],
    ['Entered a store', sessionSet(m, 'zone_enter', (e) => !!e.p?.store)],
    ['Looked at a product', sessionSet(m, 'product_view')],
    ['Opened a product', sessionSet(m, 'product_inspect')],
    ['Added to bag', sessionSet(m, 'add_to_bag')],
    ['Started checkout', sessionSet(m, 'checkout_start')],
    ['Placed an order', sessionSet(m, 'order_placed')],
  ];
  // A visit that reached a later step also passed the earlier ones (e.g. a
  // shared link opens a product without "looking" at it first).
  for (let i = raw.length - 2; i >= 0; i--) for (const s of raw[i + 1][1]) raw[i][1].add(s);
  const steps: [string, number][] = raw.map(([label, set]) => [label, set.size]);
  const top = Math.max(1, steps[0][1]);
  const root = $('funnel');
  root.replaceChildren();
  steps.forEach(([label, n], i) => {
    const track = el('div', 'track');
    const bar = el('div', 'bar');
    bar.style.width = `${(n / top) * 100}%`;
    track.append(bar);
    const num = el('div', 'num');
    num.append(el('b', '', int(n)), el('span', '', `  ${pct(n, top)}`));
    const prev = i > 0 ? steps[i - 1] : null;
    track.addEventListener('mousemove', (ev) =>
      showTip(ev.clientX, ev.clientY, [
        [label, ''],
        ['Visits:', int(n)],
        ['Of all visits:', pct(n, top)],
        ...(prev ? ([[`From "${prev[0]}":`, pct(n, prev[1])]] as [string, string][]) : []),
      ]),
    );
    track.addEventListener('mouseleave', hideTip);
    root.append(el('div', 'step', label), track, num);
  });
}

/** Number with a small bar scaled to the column maximum. */
function barCell(value: number, max: number, text: string): HTMLTableCellElement {
  const td = el('td', 'n');
  const wrap = el('div', 'cell-bar');
  const bar = el('i', value > 0 ? '' : 'zero');
  bar.style.width = `${max > 0 ? Math.max(1, (value / max) * 64) : 0}px`;
  wrap.append(bar, el('span', '', text));
  td.append(wrap);
  return td;
}

function header(table: HTMLTableElement, cols: [string, boolean][]): void {
  const tr = el('tr');
  for (const [name, numeric] of cols) tr.append(el('th', numeric ? 'n' : '', name));
  const thead = el('thead');
  thead.append(tr);
  table.replaceChildren(thead);
}

function who(store: StoreConfig, title: string, sub: string): HTMLTableCellElement {
  const td = el('td');
  const w = el('div', 'who');
  const dot = el('span', 'dot');
  dot.style.background = store.accentColor;
  const text = el('div');
  text.append(el('div', '', title), el('div', 'sub', sub));
  w.append(dot, text);
  td.append(w);
  return td;
}

function stores(m: Metrics): void {
  const table = $<HTMLTableElement>('stores');
  header(table, [
    ['Store', false],
    ['Visits', true],
    ['Time inside', true],
    ['Went upstairs', true],
    ['Products opened', true],
    ['Added to bag', true],
    ['Ordered value', true],
  ]);
  const qty = orderedQty(m);
  const rows = STORES.map((s) => {
    const visits = sessionsWith(m, 'zone_enter', (e) => e.p?.store === s.id);
    const time = of(m, 'zone_time')
      .filter((e) => String(e.p?.zone ?? '').startsWith(`${s.id}:`))
      .reduce((a, e) => a + Number(e.p?.seconds ?? 0), 0);
    const up = sessionsWith(m, 'zone_enter', (e) => e.p?.zone === `${s.id}:1`);
    const opened = of(m, 'product_inspect').filter((e) => e.p?.store === s.id).length;
    const added = of(m, 'add_to_bag').filter((e) => e.p?.store === s.id).length;
    const value = s.products.reduce((a, p) => a + (qty.get(p.id) ?? 0) * price(p), 0);
    return { s, visits, time, up, opened, added, value };
  });
  const max = (k: 'visits' | 'time' | 'opened' | 'added' | 'value') => Math.max(...rows.map((r) => r[k]));
  const tbody = el('tbody');
  for (const r of rows) {
    const tr = el('tr');
    tr.append(
      who(r.s, r.s.brandName, r.s.category),
      barCell(r.visits, max('visits'), int(r.visits)),
      barCell(r.time, max('time'), duration(r.time)),
      el('td', 'n', r.visits ? `${pct(r.up, r.visits)}` : '—'),
      barCell(r.opened, max('opened'), int(r.opened)),
      barCell(r.added, max('added'), int(r.added)),
      barCell(r.value, max('value'), money(r.value)),
    );
    tbody.append(tr);
  }
  table.append(tbody);
}

function products(m: Metrics): void {
  const table = $<HTMLTableElement>('products');
  header(table, [
    ['Product', false],
    ['Looked at', true],
    ['Opened', true],
    ['Avg time open', true],
    ['Added to bag', true],
    ['Ordered', true],
    ['Opened → added', true],
  ]);
  const qty = orderedQty(m);
  const rows = STORES.flatMap((s) =>
    s.products.map((p) => {
      const views = of(m, 'product_view').filter((e) => e.p?.product === p.id).length;
      const opened = of(m, 'product_inspect').filter((e) => e.p?.product === p.id).length;
      const closes = of(m, 'inspect_close').filter((e) => e.p?.product === p.id);
      const avgOpen = closes.length ? closes.reduce((a, e) => a + Number(e.p?.seconds ?? 0), 0) / closes.length : 0;
      const added = of(m, 'add_to_bag').filter((e) => e.p?.product === p.id).length;
      return { s, p, views, opened, avgOpen, added, ordered: qty.get(p.id) ?? 0 };
    }),
  ).sort((a, b) => b.opened + b.views - (a.opened + a.views) || b.added - a.added);
  const max = (k: 'views' | 'opened' | 'avgOpen' | 'added' | 'ordered') => Math.max(...rows.map((r) => r[k]));
  const tbody = el('tbody');
  for (const r of rows) {
    const tr = el('tr');
    tr.append(
      who(r.s, r.p.name, `${r.s.brandName} · ${r.p.price}`),
      barCell(r.views, max('views'), int(r.views)),
      barCell(r.opened, max('opened'), int(r.opened)),
      el('td', 'n', r.avgOpen ? duration(r.avgOpen) : '—'),
      barCell(r.added, max('added'), int(r.added)),
      barCell(r.ordered, max('ordered'), int(r.ordered)),
      el('td', 'n', r.opened ? pct(Math.min(r.added, r.opened), r.opened) : '—'),
    );
    tbody.append(tr);
  }
  table.append(tbody);
}

const EVENT_LABEL: Record<string, string> = {
  session_start: 'Visit started',
  zone_enter: 'Entered',
  zone_time: 'Time in',
  product_view: 'Looked at',
  product_inspect: 'Opened',
  inspect_close: 'Closed',
  add_to_bag: 'Added to bag',
  bag_open: 'Opened bag',
  checkout_start: 'Started checkout',
  order_placed: 'Order placed',
  share_link: 'Copied link',
  teleport: 'Teleported',
  quality_auto: 'Graphics lowered',
  click_walk: 'Clicked to walk',
  language: 'Changed language',
  npc_talk: 'Talked to',
  park_sit: 'Sat on a park bench',
  register: 'Registered a startup',
  book: 'Booked a space',
  buy: 'Bought at the market',
  service_book: 'Booked a service',
  coins_daily: 'Collected daily coins',
  centre_open: 'Used a City Center counter',
  character: 'Changed character',
};

const productName = (id: unknown) => STORES.flatMap((s) => s.products).find((p) => p.id === id)?.name ?? String(id);
const zoneName = (z: unknown) => {
  const [id, f] = String(z).split(':');
  const s = STORES.find((x) => x.id === id);
  return s ? `${s.brandName} · Floor ${Number(f) + 1}` : 'Street';
};

function describe(e: AnalyticsEvent): string {
  const p = e.p ?? {};
  switch (e.n) {
    case 'zone_enter':
      return zoneName(p.zone);
    case 'zone_time':
      return `${zoneName(p.zone)} · ${duration(Number(p.seconds))}`;
    case 'product_view':
    case 'add_to_bag':
    case 'share_link':
      return productName(p.product);
    case 'product_inspect':
      return `${productName(p.product)}${p.source === 'link' ? ' · from a shared link' : ''}`;
    case 'inspect_close':
      return `${productName(p.product)} · after ${duration(Number(p.seconds))}`;
    case 'order_placed':
      return `${p.order} · ${items(p.items)} · ${money(Number(p.value))}`;
    case 'checkout_start':
      return `${items(p.items)} · ${money(Number(p.value))}`;
    case 'bag_open':
      return items(p.items);
    case 'teleport':
      return ({ 'tp.street': 'Street', 'tp.storeA': 'Store A', 'tp.a2': 'A · Floor 2', 'tp.storeB': 'Store B', 'tp.b2': 'B · Floor 2' } as Record<string, string>)[String(p.to)] ?? String(p.to);
    case 'quality_auto':
      return `to ${p.to}`;
    case 'npc_talk':
      return `${p.person} · ${p.category}`;
    case 'character':
      return String(p.look);
    case 'click_walk':
      return `${p.distance} m`;
    case 'language':
      return p.to === 'bn' ? 'to Bangla' : 'to English';
    case 'session_start':
      return `${p.touch ? 'Touch' : 'Desktop'} · ${p.quality} graphics${p.language === 'bn' ? ' · Bangla' : ''}${p.link ? ' · came from a shared link' : ''}${p.referrer ? ` · from ${p.referrer}` : ''}`;
    default:
      return '';
  }
}

function events(all: AnalyticsEvent[]): void {
  const table = $<HTMLTableElement>('events');
  header(table, [
    ['Time', false],
    ['Visit', false],
    ['Event', false],
    ['Details', false],
  ]);
  const tbody = el('tbody');
  for (const e of all.slice(-40).reverse()) {
    const tr = el('tr');
    const d = new Date(e.t);
    tr.append(
      el('td', '', `${d.toLocaleDateString()} ${d.toLocaleTimeString()}`),
      el('td', 'sub', e.s),
      el('td', '', EVENT_LABEL[e.n] ?? e.n),
      el('td', '', describe(e)),
    );
    tbody.append(tr);
  }
  table.append(tbody);
}

// -------------------------------------------------------------- heatmap ---
const canvas = $<HTMLCanvasElement>('heat');
const ctx = canvas.getContext('2d')!;
let level = 0;
let heatView: { scale: number; ox: number; oz: number; cells: Map<string, number> } | null = null;
/** Product spots drawn on the current level, in canvas pixels (for hover). */
let spots: { x: number; y: number; store: StoreConfig; product: ProductConfig }[] = [];
let metrics: Metrics | null = null;

// Sequential blue, dark surface: low values recede toward the surface.
const RAMP = ['#0e3d7e', '#1757ac', '#2370cd', '#338ced', '#519ced', '#84b9f3', '#b6d5f8', '#cce3fd'];
const rampAt = (t: number) => RAMP[Math.min(RAMP.length - 1, Math.max(0, Math.floor(t * RAMP.length)))];

interface Footprint {
  store: StoreConfig;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  /** building-local → world */
  toWorld: (x: number, z: number) => [number, number];
}
const footprints: Footprint[] = STORES.slice(0, 2).map((store, i) => {
  const hw = BUILDING.WIDTH / 2;
  const north = i === 0; // A faces +z at z = -10, B is rotated 180° at z = +10
  return {
    store,
    x0: -hw,
    x1: hw,
    z0: north ? -BUILDING_LINE_Z - BUILDING.DEPTH : BUILDING_LINE_Z,
    z1: north ? -BUILDING_LINE_Z : BUILDING_LINE_Z + BUILDING.DEPTH,
    toWorld: north ? (x, z) => [x, -BUILDING_LINE_Z + z] : (x, z) => [-x, BUILDING_LINE_Z - z],
  };
});

function heatmap(store: AnalyticsStore): void {
  const cells = new Map<string, number>();
  let minX = -14;
  let maxX = 14;
  for (const [key, n] of Object.entries(store.heat)) {
    const [l, x, z] = key.split('|').map(Number);
    if (l !== level) continue;
    cells.set(`${x}|${z}`, n);
    minX = Math.min(minX, x - 3);
    maxX = Math.max(maxX, x + 4);
  }
  const half = STREET.LENGTH / 2;
  minX = Math.max(-half, minX);
  maxX = Math.min(half, maxX);
  const minZ = -BUILDING_LINE_Z - BUILDING.DEPTH - 3;
  const maxZ = BUILDING_LINE_Z + BUILDING.DEPTH + 3;
  const W = canvas.width;
  const H = canvas.height;
  const scale = Math.min(W / (maxX - minX), H / (maxZ - minZ));
  const ox = W / 2 - ((minX + maxX) / 2) * scale;
  const oz = H / 2 - ((minZ + maxZ) / 2) * scale;
  const X = (x: number) => ox + x * scale;
  const Z = (z: number) => oz + z * scale;
  heatView = { scale, ox, oz, cells };

  ctx.fillStyle = '#121315';
  ctx.fillRect(0, 0, W, H);
  if (level === 0) {
    // Road and sidewalks for orientation.
    ctx.fillStyle = '#1b1c1f';
    ctx.fillRect(X(-half), Z(-BUILDING_LINE_Z), (2 * half) * scale, 2 * BUILDING_LINE_Z * scale);
    ctx.fillStyle = '#16171a';
    ctx.fillRect(X(-half), Z(-STREET.ROAD_HALF_WIDTH), 2 * half * scale, 2 * STREET.ROAD_HALF_WIDTH * scale);
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.setLineDash([10, 10]);
    ctx.beginPath();
    ctx.moveTo(X(-half), Z(0));
    ctx.lineTo(X(half), Z(0));
    ctx.stroke();
    ctx.setLineDash([]);
  }
  for (const f of footprints) {
    ctx.fillStyle = '#1e1f23';
    ctx.fillRect(X(f.x0), Z(f.z0), (f.x1 - f.x0) * scale, (f.z1 - f.z0) * scale);
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1;
    ctx.strokeRect(X(f.x0) + 0.5, Z(f.z0) + 0.5, (f.x1 - f.x0) * scale - 1, (f.z1 - f.z0) * scale - 1);
  }

  // Cells: log scale so a few long pauses don't flatten everything else.
  const max = Math.max(1, ...cells.values());
  const lmax = Math.log1p(max);
  const gap = scale > 8 ? 1 : 0;
  for (const [key, n] of cells) {
    const [x, z] = key.split('|').map(Number);
    ctx.fillStyle = rampAt(Math.log1p(n) / lmax);
    ctx.fillRect(X(x) + gap, Z(z) + gap, scale - gap * 2, scale - gap * 2);
  }

  // Labels: store names; product spots are named on hover.
  ctx.textBaseline = 'middle';
  spots = [];
  for (const f of footprints) {
    ctx.font = '600 13px Inter, Segoe UI, Arial, sans-serif';
    ctx.fillStyle = '#efefef';
    ctx.textAlign = 'center';
    const farZ = f.z0 < 0 ? f.z0 + 1.6 : f.z1 - 1.6;
    ctx.fillText(`${f.store.brandName} · Floor ${level + 1}`, X(0), Z(farZ));
    for (const p of f.store.products) {
      const slot = DISPLAY_SLOTS[p.slot];
      if (slot.floor !== level) continue;
      const [wx, wz] = f.toWorld(slot.x, slot.z);
      ctx.beginPath();
      ctx.arc(X(wx), Z(wz), 4, 0, Math.PI * 2);
      ctx.fillStyle = '#121315';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = f.store.accentColor;
      ctx.stroke();
      spots.push({ x: X(wx), y: Z(wz), store: f.store, product: p });
    }
  }
  if (level === 0) {
    ctx.font = '600 11px Inter, Segoe UI, Arial, sans-serif';
    ctx.fillStyle = '#9c9c9c';
    ctx.textAlign = 'left';
    ctx.fillText('MAIN STREET', X(minX) + 10, Z(0) - 10);
  }
  if (cells.size === 0) {
    ctx.font = '13px Inter, Segoe UI, Arial, sans-serif';
    ctx.fillStyle = '#9c9c9c';
    ctx.textAlign = 'center';
    ctx.fillText(level === 1 ? 'Nobody has walked upstairs yet' : 'No walking recorded yet', W / 2, H - 24);
  }
}

canvas.addEventListener('mousemove', (ev) => {
  if (!heatView) return;
  const r = canvas.getBoundingClientRect();
  const px = ((ev.clientX - r.left) / r.width) * canvas.width;
  const pz = ((ev.clientY - r.top) / r.height) * canvas.height;
  const x = Math.floor((px - heatView.ox) / heatView.scale);
  const z = Math.floor((pz - heatView.oz) / heatView.scale);
  const spot = spots.find((s) => Math.hypot(s.x - px, s.y - pz) < 9);
  if (spot) {
    const id = spot.product.id;
    const count = (name: string) => (metrics ? of(metrics, name).filter((e) => e.p?.product === id).length : 0);
    return showTip(ev.clientX, ev.clientY, [
      [spot.product.name, ''],
      ['Store:', spot.store.brandName],
      ['Looked at:', int(count('product_view'))],
      ['Opened:', int(count('product_inspect'))],
      ['Added to bag:', int(count('add_to_bag'))],
    ]);
  }
  const n = heatView.cells.get(`${x}|${z}`);
  if (!n) return hideTip();
  const place = footprints.find((f) => x >= f.x0 && x < f.x1 && z >= f.z0 && z < f.z1);
  showTip(ev.clientX, ev.clientY, [
    [place ? `${place.store.brandName} · Floor ${level + 1}` : 'Main Street', ''],
    ['Time here:', duration(n * SAMPLE_SECONDS)],
    ['Square:', `x ${x} m, z ${z} m`],
  ]);
});
canvas.addEventListener('mouseleave', hideTip);
for (const b of document.querySelectorAll<HTMLButtonElement>('.seg button')) {
  b.addEventListener('click', () => {
    level = Number(b.dataset.level);
    document.querySelectorAll('.seg button').forEach((x) => x.classList.toggle('on', x === b));
    heatmap(loadStore());
  });
}

// ----------------------------------------------------------------- page ---
function render(): void {
  const store = loadStore();
  const m = compute(store.events);
  metrics = m;
  const empty = store.events.length === 0;
  $('content').classList.toggle('hidden', empty);
  $('empty').classList.toggle('hidden', !empty);
  const first = store.events[0];
  $('scope').textContent = empty
    ? 'Data recorded in this browser.'
    : `${int(store.events.length)} events from ${int(m.sessions.size)} visits since ${new Date(first.t).toLocaleDateString()} · recorded in this browser`;
  if (empty) return;
  tiles(m);
  funnel(m);
  stores(m);
  products(m);
  heatmap(store);
  events(store.events);
}

$('export').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(loadStore(), null, 2)], { type: 'application/json' });
  const a = el('a');
  a.href = URL.createObjectURL(blob);
  a.download = `main-street-analytics-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
});
$('clear').addEventListener('click', () => {
  if (!window.confirm('Delete all recorded visits in this browser? This cannot be undone.')) return;
  clearStore();
  render();
});
// The city saves every few seconds; refresh when it does (other tab).
window.addEventListener('storage', (e) => {
  if (e.key === ANALYTICS_KEY || e.key === null) render();
});
render();
