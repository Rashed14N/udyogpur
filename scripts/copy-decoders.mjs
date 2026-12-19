// Copies three.js's Draco and Basis (KTX2) decoders into public/vendor so product models can be
// compressed. They are only downloaded when a product actually uses a compressed .glb.
import { cpSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const from = (p) => fileURLToPath(new URL(`../node_modules/three/examples/jsm/libs/${p}`, import.meta.url));
const to = (p) => fileURLToPath(new URL(`../public/vendor/${p}`, import.meta.url));
for (const [src, dst] of [['draco/gltf', 'draco/gltf'], ['basis', 'basis']]) {
  mkdirSync(to(dst), { recursive: true });
  cpSync(from(src), to(dst), { recursive: true });
}
console.log('decoders copied to public/vendor');
