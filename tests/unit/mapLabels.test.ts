import { describe, expect, it } from 'vitest';
import { STREETS } from '../../src/config/cityPlan';
import { streetLabels } from '../../src/ui/mapLabels';

describe('street names on the map', () => {
  it('labels every street at least once when zoomed in', () => {
    const labels = streetLabels(2, 'en');
    expect(new Set(labels.map((l) => l.key))).toEqual(new Set(STREETS.map((s) => s.key)));
  });
  it('repeats a long street\'s name along it when zoomed far in, but never closer than 400 px', () => {
    const labels = streetLabels(6, 'en');
    const main = labels.filter((l) => l.text === 'Main Avenue');
    expect(main.length).toBeGreaterThan(1);
    for (const scale of [0.3, 1, 2, 6]) {
      const ls = streetLabels(scale, 'en');
      for (let i = 0; i < ls.length; i++) for (let j = i + 1; j < ls.length; j++) if (ls[i].key === ls[j].key) expect(Math.hypot(ls[i].x - ls[j].x, ls[i].z - ls[j].z) * scale).toBeGreaterThanOrEqual(400);
    }
  });
  it('names every ring and avenue on the opening (zoomed-out) map, in both languages', () => {
    const big = STREETS.filter((s) => s.avenue || s.pavement === false).map((s) => s.key);
    expect(big.length).toBe(11);
    for (const lang of ['en', 'bn'] as const) {
      const named = new Set(streetLabels(0.3, lang).map((l) => l.key));
      expect(big.filter((k) => !named.has(k)), lang).toEqual([]);
    }
  });
  it('shows no names when zoomed right out', () => {
    expect(streetLabels(0.05, 'en')).toHaveLength(0);
  });
  it('never puts two names on top of each other', () => {
    for (const scale of [0.12, 0.3, 0.6, 1, 2]) {
      const labels = streetLabels(scale, 'en');
      for (let i = 0; i < labels.length; i++) {
        for (let j = i + 1; j < labels.length; j++) {
          const d = Math.hypot(labels[i].x - labels[j].x, labels[i].z - labels[j].z) * scale;
          expect(d, `${labels[i].key} / ${labels[j].key} at ${scale}`).toBeGreaterThanOrEqual(30);
        }
      }
    }
  });
  it('writes north–south names sideways and sits each one on its street', () => {
    for (const l of streetLabels(2, 'en')) {
      const s = STREETS.find((x) => x.key === l.key)!;
      expect(l.vertical).toBe(s.axis === 'ns');
      if (s.axis === 'ew') expect(l.z).toBe(s.at);
      else expect(l.x).toBe(s.at);
    }
  });
});
