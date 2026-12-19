import { FLOOR_PITCH } from '../typedLayout';
import type { Ext } from './kit';

/** Bazaar House: a narrow, deep market building: striped awnings at every floor, balconies, hanging signs. */
export function bazaar(e: Ext): void {
  const { F, w, d, t } = e;
  e.block('plaster', 'timber');
  for (let f = 0; f < F; f++) {
    const y = f * FLOOR_PITCH + (f === 0 ? 2.75 : 2.6);
    // An awning over each floor, steeply sloped.
    e.deco('awning', w - 1.0, 0.1, 1.3, 0, y, 0.65 + (f === 0 ? 0.95 : 0), false, [0.35, 0, 0]);
    if (f > 0) {
      // A balcony with a rail, windows behind it.
      e.deco('timber', w - 1.5, 0.15, 0.9, 0, f * FLOOR_PITCH + 0.075, 0.45);
      e.deco('steel', w - 1.5, 0.9, 0.04, 0, f * FLOOR_PITCH + 0.6, 0.88 + 0.02);
      for (const x of [-w / 4, w / 4]) e.deco('glass', 1.4, 1.5, 0.06, x, f * FLOOR_PITCH + 1.9, 0.03);
    }
  }
  // Stalls under the first awning, either side of the entrance.
  for (const s of [-1, 1]) e.deco('timber', Math.max(1.0, w / 2 - 2.4), 0.9, 0.7, s * (w / 4 + 0.9), 0.45, 0.55, false);
  if (t.model >= 3) for (let f = 1; f < F; f++) e.deco('sign', 1.1, 0.6, 0.1, w / 2 - 1.0, f * FLOOR_PITCH + 3.0, 0.5 + 0.1);
  e.canopy('timber');
  e.blade('sign');
  void d;
}
