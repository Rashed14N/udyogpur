// Writes .br (Brotli) and .gz copies next to every compressible file in dist/.
// Static hosts and CDNs that serve precompressed files then skip on-the-fly compression.
import { brotliCompressSync, gzipSync, constants } from 'node:zlib';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = fileURLToPath(new URL('../dist', import.meta.url));
const EXT = new Set(['.js', '.css', '.html', '.json', '.svg', '.webmanifest', '.wasm', '.glb']);
let raw = 0;
let br = 0;
const walk = (d) => {
  for (const name of readdirSync(d)) {
    const p = join(d, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (EXT.has(extname(p)) && !p.endsWith('.br') && !p.endsWith('.gz')) {
      const buf = readFileSync(p);
      if (buf.length < 1024) continue;
      const b = brotliCompressSync(buf, { params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_SIZE_HINT]: buf.length } });
      writeFileSync(p + '.br', b);
      writeFileSync(p + '.gz', gzipSync(buf, { level: 9 }));
      raw += buf.length;
      br += b.length;
      console.log(`${p.slice(DIR.length + 1).padEnd(44)} ${(buf.length / 1024).toFixed(0).padStart(6)} kB → ${(b.length / 1024).toFixed(0).padStart(6)} kB br`);
    }
  }
};
walk(DIR);
console.log(`total ${(raw / 1024).toFixed(0)} kB → ${(br / 1024).toFixed(0)} kB brotli`);
