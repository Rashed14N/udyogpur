import { applyDom } from './i18n/i18n';

/**
 * Installable app + offline cache. Only active in production builds: a service
 * worker during `npm run dev` would serve stale code.
 */

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let registered: Promise<ServiceWorkerRegistration | null> = Promise.resolve(null);

export function setupPwa(): void {
  // "Install app" button in the menu, shown only when the browser says it can install.
  let deferred: InstallPromptEvent | null = null;
  const btn = document.getElementById('install-btn');
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as InstallPromptEvent;
    btn?.classList.remove('hidden');
    applyDom();
  });
  btn?.addEventListener('click', async () => {
    if (!deferred) return;
    await deferred.prompt();
    await deferred.userChoice;
    deferred = null;
    btn.classList.add('hidden');
  });
  window.addEventListener('appinstalled', () => btn?.classList.add('hidden'));

  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  registered = new Promise((resolve) => {
    const register = async () => {
      try {
        const reg = await navigator.serviceWorker.register('/sw.js');
        await navigator.serviceWorker.ready;
        resolve(reg);
      } catch (err) {
        console.warn('Service worker not registered', err);
        resolve(null);
      }
    };
    if (document.readyState === 'complete') void register();
    else window.addEventListener('load', () => void register());
  });
}

/**
 * Call once the city has finished loading: hands the worker every file this visit used (including the
 * physics chunk, which downloads after the page's load event) so the next visit works with no network.
 */
export async function cacheForOffline(): Promise<void> {
  const reg = await registered;
  const worker = reg?.active ?? navigator.serviceWorker.controller;
  if (!worker) return;
  const urls = performance
    .getEntriesByType('resource')
    .map((r) => r.name)
    .filter((u) => u.startsWith(location.origin));
  worker.postMessage({ type: 'cache-urls', urls: [...urls, `${location.origin}/`, `${location.origin}/manifest.webmanifest`] });
}
