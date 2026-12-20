/**
 * Picks the City Center's backend:
 *   ?backend=local          → in memory (tests, development; only you see it)
 *   VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY set → the shared Supabase city
 *   neither                 → offline: the City Center says so and its counters stay closed
 * Both real implementations are loaded on demand, so the city itself starts just as fast.
 */
import { BackendError, type Backend } from './types';

class OfflineBackend implements Backend {
  readonly kind = 'offline' as const;
  readonly ready = Promise.reject(new BackendError('offline'));
  constructor() {
    this.ready.catch(() => {});
  }
  private no(): never {
    throw new BackendError('offline');
  }
  publicState = async () => this.no();
  me = async () => this.no();
  registerStartup = async () => this.no();
  claimDaily = async () => this.no();
  bookSpace = async () => this.no();
  renewBooking = async () => this.no();
  endBooking = async () => this.no();
  chooseBuildingType = async () => this.no();
  saveFloorPlan = async () => this.no();
  buyItem = async () => this.no();
  bookService = async () => this.no();
  statement = async () => this.no();
  subscribe = () => () => {};
}

export async function createBackend(search: string = window.location.search): Promise<Backend> {
  const want = new URLSearchParams(search).get('backend');
  if (want === 'local') return new (await import('./localBackend')).LocalBackend();
  const url = import.meta.env.VITE_SUPABASE_URL;
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
  if (want !== 'offline' && url && key) {
    try {
      return new (await import('./supabaseBackend')).SupabaseBackend(url, key);
    } catch (e) {
      console.warn('City Center: Supabase could not start', e);
    }
  }
  return new OfflineBackend();
}
