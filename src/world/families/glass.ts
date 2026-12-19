import { FLOOR_PITCH } from '../typedLayout';
import type { Ext } from './kit';

/** Glass Office: a curtain wall, slab edges, steel fins; bigger models grow a crown and a rooftop sign. */
export function glass(e: Ext): void {
  const { H, F, w, d, t } = e;
  e.block('glass', 'slab');
  for (let f = 1; f < F; f++) e.band('slab', f * FLOOR_PITCH - 0.15);
  e.fins('steel', t.model >= 3 ? 1.25 : 2.5);
  e.deco('accent', w - 0.4, 0.5, 0.1, 0, H - 1.0, 0.05 + 0.05); // an accent line under the roof, standing proud of the fins
  e.canopy();
  e.plant();
  e.blade();
  if (t.model >= 4) e.deco('steel', w - 6, 1.4, d - 8, 0, H + 0.7, -d / 2 - 1); // a plant crown
  if (t.model >= 5) e.deco('accent', Math.min(12, w - 10), 1.6, 0.3, 0, H + 2.2, -d / 2 - 1); // a rooftop sign
}
