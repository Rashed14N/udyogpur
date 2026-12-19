import { describe, expect, it } from 'vitest';
import { BENCHES, BENCH_LEN, PARK, PARK_PATHS, PLAZA_EDGE_Z, SEATS, inPark, onParkPath } from '../../src/config/park';
import { PLOTS, ROADS, roadRect } from '../../src/config/cityPlan';
import { STREET } from '../../src/config/dimensions';

describe('Kodomtola Park', () => {
  it('sits on open land just south of Main Street, clear of roads and plots', () => {
    expect(PARK.z0).toBeGreaterThan(PLAZA_EDGE_Z);
    expect(PARK.x1 - PARK.x0).toBeGreaterThan(80);
    for (const r of ROADS) {
      const b = roadRect(r);
      const overlap = b.x0 < PARK.x1 && b.x1 > PARK.x0 && b.z0 < PARK.z1 && b.z1 > PARK.z0;
      expect(overlap, `${r.name.en}`).toBe(false);
    }
    for (const p of PLOTS) {
      const overlap = p.x - p.w / 2 < PARK.x1 && p.x + p.w / 2 > PARK.x0 && p.z - p.d / 2 < PARK.z1 && p.z + p.d / 2 > PARK.z0;
      expect(overlap, p.id).toBe(false);
    }
  });

  it('has its gate in the stretch of hedge along Main Street', () => {
    expect(Math.abs(PARK.gate.x) + PARK.gate.w / 2).toBeLessThan(STREET.LENGTH / 2);
    const gatePath = PARK_PATHS[0];
    expect(gatePath.z0).toBe(PLAZA_EDGE_Z);
    expect(gatePath.x0).toBeGreaterThanOrEqual(PARK.gate.x - PARK.gate.w / 2);
  });

  it('keeps paths inside the park (or through the gate)', () => {
    for (const p of PARK_PATHS.slice(1)) {
      expect(inPark(p.x0, p.z0) && inPark(p.x1, p.z1)).toBe(true);
    }
  });

  it('puts every bench on the lawn: not on a path, not in the pond, not on another bench', () => {
    expect(BENCHES.length).toBeGreaterThanOrEqual(12);
    BENCHES.forEach((b, i) => {
      expect(inPark(b.x, b.z)).toBe(true);
      expect(onParkPath(b.x, b.z), `bench ${i}`).toBe(false);
      expect(Math.hypot(b.x - PARK.pond.x, b.z - PARK.pond.z)).toBeGreaterThan(PARK.pond.r + 2);
      BENCHES.forEach((o, j) => {
        if (j > i) expect(Math.hypot(b.x - o.x, b.z - o.z), `${i}/${j}`).toBeGreaterThan(BENCH_LEN + 0.5);
      });
    });
    expect(SEATS).toHaveLength(BENCHES.length * 2);
  });
});
