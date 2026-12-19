import { FLOOR_PITCH, layoutFor } from '../typedLayout';
import type { Ext } from './kit';

/**
 * Super Mall: like the big Dhaka malls — a glass front with coloured panel bands every few floors,
 * a wide canopy, a vertical sign blade, a roof sign, and from 10 floors a tower on a two-floor podium.
 * The atrium (see typedLayout) opens to a glass dome on the roof.
 */
export function mall(e: Ext): void {
  const { H, F, w, d, t } = e;
  const tower = F >= 10;
  const podiumH = 2 * FLOOR_PITCH;
  if (tower) {
    // Podium: two full-width floors; tower above, 2 m in from each side.
    e.box('body', 'glass', w, podiumH - 0.3, d, 0, (podiumH - 0.3) / 2, -d / 2);
    e.box('body', 'slab', w + 0.12, 0.3, d + 0.12, 0, podiumH - 0.15, -d / 2);
    e.box('body', 'glass', w - 4, H - podiumH - 0.3, d, 0, podiumH + (H - podiumH - 0.3) / 2, -d / 2);
    e.box('body', 'slab', w - 4 + 0.12, 0.3, d + 0.12, 0, H - 0.15, -d / 2);
  } else {
    e.block('glass', 'slab');
  }
  for (let f = 1; f < F; f++) e.band('slab', f * FLOOR_PITCH - 0.15, 0.3, tower && f > 2 ? w - 4 : w);
  // Coloured panel bands every third floor.
  for (let f = 3; f < F; f += 3) {
    const bw = tower && f > 2 ? w - 4 : w;
    e.deco('accent', bw - 0.4, 1.2, 0.14, 0, f * FLOOR_PITCH - 1.4, 0.09);
  }
  e.fins('steel', 2.5, 0.12, 0, Math.min(H - 0.3, tower ? podiumH - 0.3 : H - 0.3));
  // A deep entrance canopy, a vertical sign blade, a roof sign and the plant.
  e.deco('steel', 9, 0.2, 3, 0, 3.2, 1.5);
  e.deco('sign', 0.9, Math.min(H - 6, 30), 0.25, w / 2 - 1.6, 5 + Math.min(H - 6, 30) / 2, 0.2);
  e.deco('sign', Math.min(w - 8, 16), 2.2, 0.4, 0, H + 1.1, -d + 2.5); // a roof sign at the back, clear of the dome
  e.deco('steel', 2.4, 1.2, 1.6, w / 2 - 3, H + 0.6, -d + 6);
  e.deco('steel', 1.6, 1.0, 1.2, w / 2 - 6, H + 0.5, -d + 6);
  // The glass dome over the atrium: stepped layers of glass in a steel frame.
  const a = layoutFor(t).atrium;
  if (a) {
    const cx = (a.x0 + a.x1) / 2;
    const cz = (a.z0 + a.z1) / 2 - layoutFor(t).zFront;
    const aw = a.x1 - a.x0;
    const ad = a.z1 - a.z0;
    for (let i = 0; i < 3; i++) {
      const k = 1 - i * 0.28;
      e.deco('dome', aw * k, 0.9, ad * k, cx, H + 0.45 + i * 0.9, cz);
    }
    e.deco('steel', 0.2, 1.4, 0.2, cx, H + 2.7 + 0.7, cz); // the mast on top
  }
}
