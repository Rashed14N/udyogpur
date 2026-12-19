/* Service worker: makes the city open instantly on repeat visits and work offline.
 *
 *  - /assets/*  (content-hashed, never change)  → cache first
 *  - pages, manifest, icons                      → network first, cache as the offline fallback
 *  - after the first load the page sends the list of files it used so the whole app is cached
 *    even though the very first load happened before this worker was active.
 */
const ASSETS = 'city-assets-v1';
const PAGES = 'city-pages-v1';
const MAX_ASSETS = 80;

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) if (name !== ASSETS && name !== PAGES) await caches.delete(name);
      await self.clients.claim();
    })(),
  );
});

async function trim(cache) {
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - MAX_ASSETS; i++) await cache.delete(keys[i]); // oldest first
}

self.addEventListener('message', (event) => {
  if (event.data?.type !== 'cache-urls') return;
  event.waitUntil(
    (async () => {
      const assets = await caches.open(ASSETS);
      const pages = await caches.open(PAGES);
      for (const url of event.data.urls) {
        const u = new URL(url, self.location.origin);
        if (u.origin !== self.location.origin) continue;
        const cache = u.pathname.startsWith('/assets/') ? assets : pages;
        if (await cache.match(u.pathname + u.search)) continue;
        try {
          const res = await fetch(u.pathname + u.search);
          if (res.ok) await cache.put(u.pathname + u.search, res);
        } catch (err) {
          // offline right now, or the file is too big for the cache: it will be fetched normally next time
          console.warn('[sw] could not cache', u.pathname, err);
        }
      }
      await trim(assets);
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(ASSETS);
        const hit = await cache.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) {
          cache.put(req, res.clone());
          trim(cache);
        }
        return res;
      })(),
    );
    return;
  }

  // Pages and everything else: fresh when online, cached when not.
  event.respondWith(
    (async () => {
      const cache = await caches.open(PAGES);
      try {
        const res = await fetch(req);
        if (res.ok) cache.put(req, res.clone());
        return res;
      } catch {
        const hit = (await cache.match(req)) || (await cache.match(url.pathname)) || (req.mode === 'navigate' ? await cache.match('/') : undefined);
        if (hit) return hit;
        throw new Error('offline and not cached');
      }
    })(),
  );
});
