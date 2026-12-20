/**
 * Visitor analytics: what people walk past, look at, open and buy.
 *
 * Privacy: events carry no personal data (no name, phone, address, IP or
 * fingerprint). A session id is random per visit. Events are kept in this
 * browser's localStorage for the /analytics.html dashboard and, only when
 * VITE_ANALYTICS_URL is set at build time, sent in batches to that endpoint.
 */

export type EventName =
  | 'session_start'
  | 'zone_enter'
  | 'zone_time'
  | 'product_view'
  | 'product_inspect'
  | 'inspect_close'
  | 'add_to_bag'
  | 'bag_open'
  | 'checkout_start'
  | 'order_placed'
  | 'share_link'
  | 'teleport'
  | 'npc_talk'
  | 'park_sit'
  | 'register'
  | 'book'
  | 'buy'
  | 'service_book'
  | 'coins_daily'
  | 'type_chosen'
  | 'centre_open'
  | 'character'
  | 'quality_auto'
  | 'click_walk'
  | 'language'
  | 'map_open'
  | 'sky_open'
  | 'plot_select'
  | 'district_enter'
  | 'garage_open'
  | 'car_spawn'
  | 'car_drive';

export type Props = Record<string, string | number | boolean>;

export interface AnalyticsEvent {
  /** Unix ms */
  t: number;
  /** Session id */
  s: string;
  n: EventName;
  p?: Props;
}

export interface AnalyticsStore {
  v: 1;
  events: AnalyticsEvent[];
  /** Footstep samples per 1 m cell: key "level|x|z" (world metres, floored). */
  heat: Record<string, number>;
}

export const ANALYTICS_KEY = 'virtual-city-analytics-v1';
const MAX_EVENTS = 5000;
const SAVE_EVERY_MS = 5000;
const SEND_EVERY_MS = 10000;
const ENDPOINT: string = import.meta.env.VITE_ANALYTICS_URL ?? '';

export function loadStore(): AnalyticsStore {
  try {
    const raw = localStorage.getItem(ANALYTICS_KEY);
    const s = raw ? (JSON.parse(raw) as AnalyticsStore) : null;
    if (s && s.v === 1 && Array.isArray(s.events) && s.heat && typeof s.heat === 'object') return s;
  } catch {
    /* corrupt or blocked storage: start fresh */
  }
  return { v: 1, events: [], heat: {} };
}

export function clearStore(): void {
  try {
    localStorage.removeItem(ANALYTICS_KEY);
  } catch {
    /* ignore */
  }
}

const newId = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID().slice(0, 8)
    : Math.random().toString(36).slice(2, 10);

export class Analytics {
  readonly session = newId();
  private readonly store = loadStore();
  private outbox: AnalyticsEvent[] = [];
  private dirty = false;
  private readonly timers: number[] = [];

  constructor() {
    this.timers.push(window.setInterval(() => this.save(), SAVE_EVERY_MS));
    if (ENDPOINT) this.timers.push(window.setInterval(() => this.send(false), SEND_EVERY_MS));
  }

  track(n: EventName, p?: Props): void {
    const e: AnalyticsEvent = { t: Date.now(), s: this.session, n, ...(p ? { p } : {}) };
    this.store.events.push(e);
    if (this.store.events.length > MAX_EVENTS) this.store.events.splice(0, this.store.events.length - MAX_EVENTS);
    if (ENDPOINT) this.outbox.push(e);
    this.dirty = true;
    if (import.meta.env.DEV) console.debug('[analytics]', n, p ?? '');
  }

  /** One footstep sample at a world position; level 0 = ground, 1 = upper floor. */
  step(level: number, x: number, z: number): void {
    const key = `${level}|${Math.floor(x)}|${Math.floor(z)}`;
    this.store.heat[key] = (this.store.heat[key] ?? 0) + 1;
    this.dirty = true;
  }

  save(): void {
    if (!this.dirty) return;
    try {
      localStorage.setItem(ANALYTICS_KEY, JSON.stringify(this.store));
      this.dirty = false;
    } catch {
      // Quota: drop the oldest half and retry once.
      this.store.events.splice(0, Math.floor(this.store.events.length / 2));
      try {
        localStorage.setItem(ANALYTICS_KEY, JSON.stringify(this.store));
        this.dirty = false;
      } catch {
        /* give up for this visit */
      }
    }
  }

  private send(final: boolean): void {
    if (!ENDPOINT || this.outbox.length === 0) return;
    const body = JSON.stringify({ events: this.outbox });
    this.outbox = [];
    if (final && navigator.sendBeacon) {
      navigator.sendBeacon(ENDPOINT, new Blob([body], { type: 'application/json' }));
      return;
    }
    void fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => {
      /* offline: these events stay in localStorage only */
    });
  }

  /** Call on pagehide: persist and send whatever is left. */
  flush(): void {
    this.save();
    this.send(true);
  }

  dispose(): void {
    this.flush();
    this.timers.forEach((t) => window.clearInterval(t));
  }
}
