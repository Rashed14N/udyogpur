// Minimal production server: serves dist/ with Brotli/gzip precompressed files and long-lived caching.
// Usage: node scripts/serve.mjs [port]   (default 4173)   — also fine behind nginx / any CDN.
import { createServer } from 'node:http';
import { existsSync, createReadStream, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../dist', import.meta.url));
const PORT = Number(process.argv[2] ?? process.env.PORT ?? 4173);
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.ico': 'image/x-icon',
};

export function start(port = PORT) {
  const server = createServer((req, res) => {
    let path = decodeURIComponent((req.url ?? '/').split('?')[0]);
    if (path.endsWith('/')) path += 'index.html';
    const file = normalize(join(ROOT, path));
    if (!file.startsWith(ROOT) || !existsSync(file) || statSync(file).isDirectory()) {
      res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
      return;
    }
    const ext = extname(file);
    const accept = String(req.headers['accept-encoding'] ?? '');
    const headers = { 'Content-Type': TYPES[ext] ?? 'application/octet-stream', Vary: 'Accept-Encoding' };
    // Hashed files never change; HTML, the service worker and the manifest must always be rechecked.
    headers['Cache-Control'] = path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache';
    let send = file;
    if (accept.includes('br') && existsSync(file + '.br')) (send = file + '.br'), (headers['Content-Encoding'] = 'br');
    else if (accept.includes('gzip') && existsSync(file + '.gz')) (send = file + '.gz'), (headers['Content-Encoding'] = 'gzip');
    headers['Content-Length'] = statSync(send).size;
    res.writeHead(200, headers);
    createReadStream(send).pipe(res);
  });
  return new Promise((resolve) => server.listen(port, () => resolve(server)));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === normalize(process.argv[1])) {
  await start();
  console.log(`Serving dist/ on http://localhost:${PORT} (Brotli + immutable cache)`);
}
