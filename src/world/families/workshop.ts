import type { Ext } from './kit';

/** Workshop: a concrete shed with roller shutters, high clerestory monitors and a stack; bigger models add a loading dock. */
export function workshop(e: Ext): void {
  const { H, w, d, t } = e;
  e.block('concrete', 'corrugated');
  // Roller shutters either side of the entrance.
  const bays = Math.max(2, Math.floor((w - 8) / 5));
  for (let i = 0; i < bays; i++) {
    const x = (i % 2 === 0 ? -1 : 1) * (3.5 + Math.floor(i / 2) * 5);
    if (Math.abs(x) + 1.8 > w / 2 - 0.5) continue;
    e.deco('corrugated', 3.4, 2.8, 0.08, x, 1.4, 0.04);
    e.deco('accent', 3.6, 0.18, 0.12, x, 2.9, 0.06 + 0.02);
  }
  // Clerestory monitors along the ridge: a row of glass-and-steel boxes on the roof.
  const n = Math.floor((d - 4) / 5);
  for (let i = 0; i < n; i++) {
    const z = -3 - i * 5;
    e.deco('steel', w - 8, 1.6, 2.6, 0, H + 0.8, z - 1.3);
    e.deco('glass', w - 8.4, 0.9, 0.06, 0, H + 0.9, z + 0.03);
  }
  e.deco('concrete', 1.2, 5.5, 1.2, w / 2 - 3, H + 2.75, -d + 3); // chimney
  if (t.model >= 3) e.deco('concrete', 1.0, 1.0, 6, w / 2 + 0.5, 0.5, -d / 2); // a loading dock on the side
  if (t.model >= 5) e.deco('accent', w - 6, 0.9, 0.14, 0, H - 1.2, 0.07); // a painted band over the doors
  e.canopy('steel');
  e.blade();
}
