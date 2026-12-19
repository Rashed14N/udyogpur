import { describe, expect, it } from 'vitest';
import { CENTRE, FORECOURT } from '../../src/config/centre';
import { PARK } from '../../src/config/park';
import { BUILDING, STREET } from '../../src/config/dimensions';
import { PLOTS, ROADS, mainStreetSlot, roadRect, MAIN_STREET_SLOTS } from '../../src/config/cityPlan';

const overlap = (a: { x0: number; x1: number; z0: number; z1: number }, b: { x0: number; x1: number; z0: number; z1: number }) => a.x0 < b.x1 && a.x1 > b.x0 && a.z0 < b.z1 && a.z1 > b.z0;

describe('Udyogpur City Center', () => {
  const box = { x0: CENTRE.x0, x1: CENTRE.x1, z0: CENTRE.z0, z1: FORECOURT.z1 };
  it('stands north of Main Street, clear of roads, plots and the park', () => {
    expect(CENTRE.z1).toBeLessThan(FORECOURT.z1);
    for (const r of ROADS) expect(overlap(box, roadRect(r)), r.name.en).toBe(false);
    for (const p of PLOTS) expect(overlap(box, { x0: p.x - p.w / 2, x1: p.x + p.w / 2, z0: p.z - p.d / 2, z1: p.z + p.d / 2 }), p.id).toBe(false);
    expect(overlap(box, PARK)).toBe(false);
  });

  it('has its gate in a lane between two Main Street places, so no shop can block it', () => {
    const g0 = CENTRE.gate.x - CENTRE.gate.w / 2;
    const g1 = CENTRE.gate.x + CENTRE.gate.w / 2;
    expect(Math.abs(CENTRE.gate.x) + CENTRE.gate.w / 2).toBeLessThan(STREET.LENGTH / 2);
    for (let i = 0; i < MAIN_STREET_SLOTS; i++) {
      const s = mainStreetSlot(i);
      if (!s.north) continue;
      const b0 = s.x - BUILDING.WIDTH / 2;
      const b1 = s.x + BUILDING.WIDTH / 2;
      expect(g1 <= b0 || g0 >= b1, `slot ${i}`).toBe(true);
    }
  });
});
