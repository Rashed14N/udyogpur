import { FLOOR_PITCH } from '../typedLayout';
import type { Ext } from './kit';

/** Eco Tower: timber and glass with planted balconies on every floor and a solar roof. */
export function eco(e: Ext): void {
  const { H, F, w, d, t } = e;
  e.block('glass', 'timber');
  for (let f = 1; f < F; f++) {
    const y = f * FLOOR_PITCH;
    e.deco('timber', w - 0.6, 0.18, 0.8, 0, y - 0.09, 0.4); // the balcony slab
    e.deco('green', w - 1.0, 0.55, 0.45, 0, y + 0.275, 0.55); // a planter along it
  }
  e.fins('timber', 2.5, 0.12, 0, H - 0.3, 0.14);
  // The solar roof: panels in rows, tilted, over a green roof.
  e.deco('green', w - 3, 0.2, d - 3, 0, H + 0.1, -d / 2);
  const rows = Math.max(1, Math.floor((d - 6) / 3));
  for (let i = 0; i < rows; i++) e.deco('solar', w - 7, 0.06, 1.8, 0, H + 0.9, -4 - i * 3, false, [-0.4, 0, 0]);
  if (t.model >= 3) e.deco('green', 1.5, F >= 3 ? 2.5 : 1.5, 1.5, w / 2 - 1.2, 1.25, 2.0, false); // a street tree
  e.canopy('timber');
  e.blade();
}
