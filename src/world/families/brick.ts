import { FLOOR_PITCH } from '../typedLayout';
import type { Ext } from './kit';

/** Brick Block: red brick, punched windows, a stone cornice and quoins; the biggest has an arcade. */
export function brick(e: Ext): void {
  const { H, F, w, d, t } = e;
  e.block('brick', 'stone');
  e.deco('stone', w + 0.5, 0.45, 0.5, 0, H - 0.1 + 0.225 - 0.225 + 0.2, 0.25 - 0.06); // the cornice, overhanging
  // Punched windows, three metres apart on every floor.
  for (let f = 0; f < F; f++) {
    const y = f * FLOOR_PITCH + (f === 0 ? 1.7 : 1.9);
    for (let x = -w / 2 + 2.2; x < w / 2 - 1; x += 3) {
      if (f === 0 && Math.abs(x) < 2.2) continue; // the entrance
      e.deco('glass', 1.2, 1.6, 0.06, x, y, 0.03);
      e.deco('stone', 1.5, 0.12, 0.12, x, y + 0.9, 0.06); // lintel
    }
  }
  // A stone surround to the door.
  for (const s of [-1, 1]) e.deco('stone', 0.4, 2.9, 0.2, s * 1.55, 1.47, 0.08);
  e.deco('stone', 3.5, 0.4, 0.2, 0, 3.05, 0.08);
  if (t.model >= 3) for (const s of [-1, 1]) e.deco('stone', 0.4, H - 0.5, 0.1, s * (w / 2 - 0.2), (H - 0.5) / 2, 0.05 + 0.02); // quoins
  if (t.model >= 5) {
    // An arcade: pillars under a deep first-floor overhang.
    e.deco('stone', w - 4, 0.35, 1.8, 0, FLOOR_PITCH - 0.2, 0.9 + 0.3);
    for (let x = -w / 2 + 2.5; x < w / 2 - 1; x += 4) if (Math.abs(x) > 2.4) e.deco('stone', 0.4, FLOOR_PITCH - 0.4, 0.4, x, (FLOOR_PITCH - 0.4) / 2, 2.4, true);
  }
  e.deco('steel', 2.0, 1.1, 1.4, w / 5, H + 0.55, -d * 0.7); // chimney stack
  e.canopy('steel');
  e.blade();
  void d;
}
