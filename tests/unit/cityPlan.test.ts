import { describe, expect, it, vi } from 'vitest';
import { BUILDING_LINE_Z } from '../../src/config/dimensions';
import {
  DISTRICTS,
  GATEWAYS,
  MAIN_STREET_SLOTS,
  PLOTS,
  FRONTAGES,
  PAVEMENTS,
  PAVER_SURFACES,
  onPavement,
  plotRect,
  setback,
  CITY,
  DISTRICT_EDGE,
  JUNCTIONS,
  KEEP_OUT,
  STREETS,
  DISTRICT_ROAD,
  ROADS,
  ROAD_STYLES,
  WORLD,
  roadAt,
  roadRect,
  districtAt,
  onAvenue,
  plotArrival,
  plotAt,
  plotById,
  plotCounts,
} from '../../src/config/cityPlan';
import { STORES } from '../../src/config/storesConfig';

interface Rect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}
const overlap = (a: Rect, b: Rect) => a.x0 < b.x1 && a.x1 > b.x0 && a.z0 < b.z1 && a.z1 > b.z0;

describe('districts', () => {
  it('has nine 800 m squares that cover the 2.4 km world exactly once', () => {
    expect(WORLD.SIZE).toBe(2400);
    expect(DISTRICTS).toHaveLength(9);
    let area = 0;
    for (const a of DISTRICTS) {
      area += (a.x1 - a.x0) * (a.z1 - a.z0);
      expect(a.x1 - a.x0, a.id).toBe(800);
      expect(a.z1 - a.z0, a.id).toBe(800);
      for (const b of DISTRICTS) if (a !== b) expect(overlap(a, b), `${a.id} / ${b.id}`).toBe(false);
    }
    expect(area).toBe(WORLD.SIZE * WORLD.SIZE);
  });
  it('puts Startup Square in the middle with Main Street in it', () => {
    expect(districtAt(0, 0).id).toBe('center');
    expect(DISTRICT_EDGE).toBe(400);
    expect(districtAt(0, -800).id).toBe('n'); // north is −z
    expect(districtAt(1000, 1000).id).toBe('se');
    expect(districtAt(-1200, -1200).id).toBe('nw');
    expect(districtAt(9999, 9999).id).toBe('se'); // outside is treated as the nearest district
  });
  it('gives every district a name in both languages, a tagline and its own colour', () => {
    for (const x of DISTRICTS) {
      expect(x.en.length, x.id).toBeGreaterThan(2);
      expect(/[ঀ-৿]/.test(x.bn), `${x.id} bn`).toBe(true);
      expect(/[ঀ-৿]/.test(x.tagBn), `${x.id} tag bn`).toBe(true);
      expect(x.tagEn.length, x.id).toBeGreaterThan(5);
    }
    expect(new Set(DISTRICTS.map((x) => x.color)).size).toBe(9);
    expect(new Set(DISTRICTS.map((x) => x.en)).size).toBe(9);
    expect(new Set(DISTRICTS.map((x) => x.code)).size).toBe(9);
  });
});

describe('roads', () => {
  const jRect = (c: (typeof JUNCTIONS)[number]): Rect => ({ x0: c.x - c.hx, x1: c.x + c.hx, z0: c.z - c.hz, z1: c.z + c.hz });
  const allRoads = (): Rect[] => [...ROADS.map(roadRect), ...JUNCTIONS.map(jRect)];
  const inside = (r: Rect, x: number, z: number) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1;
  it('stay inside the world and no two road or junction rectangles overlap', () => {
    const rects = allRoads();
    for (const r of rects) {
      expect(r.x0).toBeGreaterThanOrEqual(-WORLD.HALF - 1e-9);
      expect(r.x1).toBeLessThanOrEqual(WORLD.HALF + 1e-9);
      expect(r.z0).toBeGreaterThanOrEqual(-WORLD.HALF - 1e-9);
      expect(r.z1).toBeLessThanOrEqual(WORLD.HALF + 1e-9);
    }
    for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) expect(overlap(rects[i], rects[j]), `${i}/${j}`).toBe(false);
  });
  it('every road segment ends at a junction, the world edge or an end of Main Street', () => {
    for (const r of ROADS) {
      for (const [x, z] of [[r.x0, r.z0], [r.x1, r.z1]]) {
        const atEdge = Math.abs(x) === WORLD.HALF || Math.abs(z) === WORLD.HALF;
        const atStreet = z === 0 && Math.abs(x) === 60;
        const atJunction = JUNCTIONS.some((c) => Math.abs(x - c.x) <= c.hx + 1e-9 && Math.abs(z - c.z) <= c.hz + 1e-9);
        expect(atEdge || atStreet || atJunction, `${r.name.en} ${x},${z}`).toBe(true);
      }
    }
  });
  it('junction kinds match their arms', () => {
    const want = { X: 4, T: 3, L: 2 } as const;
    for (const j of JUNCTIONS) {
      expect(j.arms.length, `${j.kind} at ${j.x},${j.z}`).toBe(want[j.kind]);
      expect(new Set(j.arms).size).toBe(j.arms.length);
    }
  });
  it('every district has a T-junction inside it, and the city has at least 9 T and 9 X', () => {
    for (const d of DISTRICTS) {
      const ts = JUNCTIONS.filter((j) => j.kind === 'T' && inside(d, j.x, j.z));
      expect(ts.length, d.id).toBeGreaterThan(0);
    }
    expect(JUNCTIONS.filter((j) => j.kind === 'T').length).toBeGreaterThanOrEqual(9);
    expect(JUNCTIONS.filter((j) => j.kind === 'X').length).toBeGreaterThanOrEqual(9);
  });
  it('keeps parallel streets at least 110 m apart where they run side by side', () => {
    for (const a of STREETS) {
      for (const b of STREETS) {
        if (a === b || a.axis !== b.axis || a.at === b.at) continue;
        const sideBySide = Math.min(a.to, b.to) - Math.max(a.from, b.from) > 0;
        if (sideBySide) expect(Math.abs(a.at - b.at), `${a.en} / ${b.en}`).toBeGreaterThanOrEqual(110);
      }
    }
  });
  it('never puts two streets on top of each other on the same line', () => {
    for (const a of STREETS) for (const b of STREETS) if (a !== b && a.axis === b.axis && a.at === b.at) expect(Math.min(a.to, b.to) <= Math.max(a.from, b.from), `${a.en} / ${b.en}`).toBe(true);
  });
  it('gives every street a unique name in both languages; ring roads are boulevards, others use their district style', () => {
    expect(new Set(STREETS.map((s) => s.en)).size).toBe(STREETS.length);
    expect(new Set(STREETS.map((s) => s.bn)).size).toBe(STREETS.length);
    for (const s of STREETS) expect(s.bn, s.en).toMatch(/[\u0980-\u09FF]/);
    for (const r of ROADS) {
      const line = r.x0 === r.x1 ? r.x0 : r.z0;
      const mid = districtAt((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2);
      expect(r.style, `${r.name.en}`).toBe(Math.abs(line) === DISTRICT_EDGE ? 'ring' : DISTRICT_ROAD[mid.id]);
    }
    expect(roadAt(400, 300)?.style.id).toBe('ring');
    expect(roadAt(0, 0)?.name.en).toBe('Main Avenue');
    expect(new Set(Object.values(DISTRICT_ROAD)).size).toBe(9);
  });
  it('keeps every road out of the park, the civic zone and (except Main Avenue) the Main Street block', () => {
    for (const r of ROADS) {
      const b = roadRect(r);
      for (const k of KEEP_OUT) {
        if (k.id === 'main-street' && r.z0 === 0 && r.z1 === 0) continue;
        expect(overlap(b, k), `${r.name.en} in ${k.id}`).toBe(false);
      }
    }
  });
  it('answers roadAt all along every road and at every junction', () => {
    for (const r of ROADS) {
      const len = Math.hypot(r.x1 - r.x0, r.z1 - r.z0);
      for (let t = 0; t <= len; t += 5) {
        const x = r.x0 + ((r.x1 - r.x0) * t) / len;
        const z = r.z0 + ((r.z1 - r.z0) * t) / len;
        expect(roadAt(x, z), `${r.name.en} at ${x},${z}`).toBeDefined();
      }
    }
    for (const j of JUNCTIONS) expect(roadAt(j.x, j.z), `junction ${j.x},${j.z}`).toBeDefined();
  });
  it('is called Udyogpur', () => {
    expect(CITY.en).toBe('Udyogpur');
    expect(CITY.bn).toBe('উদ্যোগপুর');
  });
  it('leaves Main Street and the shops at x = 0 alone', () => {
    expect(onAvenue(0, 0)).toBe(true);
    expect(onAvenue(0, 10)).toBe(false);
    expect(onAvenue(0, -40)).toBe(false);
  });
});

describe('plots', () => {
  const jRect = (c: (typeof JUNCTIONS)[number]): Rect => ({ x0: c.x - c.hx, x1: c.x + c.hx, z0: c.z - c.hz, z1: c.z + c.hz });
  const pavement = (f: (typeof FRONTAGES)[number]): Rect => {
    const a = f.line + f.side * f.half;
    const b = f.line + f.side * f.setback;
    const across = { lo: Math.min(a, b), hi: Math.max(a, b) };
    return f.axis === 'ew' ? { x0: f.a, x1: f.b, z0: across.lo, z1: across.hi } : { x0: across.lo, x1: across.hi, z0: f.a, z1: f.b };
  };
  it('has unique CODE-NN ids, 24–36 in every district but the centre, and N-01, N-02 exist', () => {
    const ids = PLOTS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^(C|N|NE|E|SE|S|SW|W|NW)-\d\d$/);
    for (const d of DISTRICTS) {
      if (d.id === 'center') continue;
      const n = PLOTS.filter((p) => p.district === d.id).length;
      expect(n, d.id).toBeGreaterThanOrEqual(24);
      expect(n, d.id).toBeLessThanOrEqual(36);
    }
    expect(plotById('N-01')).toBeDefined();
    expect(plotById('N-02')).toBeDefined();
    expect(plotById('N-07')).toBeDefined();
  });
  it('lie inside the district their id says', () => {
    for (const p of PLOTS) {
      const r = plotRect(p);
      const dist = DISTRICTS.find((x) => x.id === p.district)!;
      expect(p.id.startsWith(`${dist.code}-`), p.id).toBe(true);
      expect(r.x0, p.id).toBeGreaterThanOrEqual(dist.x0);
      expect(r.x1, p.id).toBeLessThanOrEqual(dist.x1);
      expect(r.z0, p.id).toBeGreaterThanOrEqual(dist.z0);
      expect(r.z1, p.id).toBeLessThanOrEqual(dist.z1);
    }
  });
  it('keep their ids pinned to the same lots (bookings point at ids — renumbering would move every tenant)', () => {
    // If this fails because a street was added, number the new plots after the old ones instead.
    expect(Object.fromEntries(PLOTS.map((p) => [p.id, [p.x, p.z, Math.round(p.yaw * 1e6) / 1e6]]))).toMatchSnapshot();
  });
  it('never overlap each other, a road, a junction or a keep-out zone (Main Street places excepted)', () => {
    const rects = PLOTS.map(plotRect);
    for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) expect(overlap(rects[i], rects[j]), `${PLOTS[i].id}/${PLOTS[j].id}`).toBe(false);
    for (const rr of [...ROADS.map(roadRect), ...JUNCTIONS.map(jRect)]) for (const p of PLOTS) expect(overlap(plotRect(p), rr), p.id).toBe(false);
    for (const p of PLOTS) {
      if (p.street) continue;
      for (const k of KEEP_OUT) expect(overlap(plotRect(p), k), `${p.id} in ${k.id}`).toBe(false);
    }
  });
  it('have a pavement at least 2.5 m deep in front of them, clear of every road', () => {
    for (const f of FRONTAGES) {
      expect(f.setback - f.half, f.district).toBeGreaterThanOrEqual(2.5);
      expect(f.setback).toBe(setback(f.half));
      const walk = pavement(f);
      for (const rr of [...ROADS.map(roadRect), ...JUNCTIONS.map(jRect)]) expect(overlap(walk, rr), `${f.district} ${f.axis} ${f.line}`).toBe(false);
    }
  });
  it('fills the pavement round every junction where both streets have pavements, and no pavement covers a road', () => {
    const roads = [...ROADS.map(roadRect), ...JUNCTIONS.map(jRect)];
    // Pavements are coplanar: any overlap would flicker. Checked as built too, with the 0.5 m reach
    // to the pads (PAVER_SURFACES). Only clashes are reported, so the check stays fast.
    for (const S of [PAVEMENTS, PAVER_SURFACES]) {
      const bad: string[] = [];
      for (let i = 0; i < S.length; i++) {
        for (let k = i + 1; k < S.length; k++) if (overlap(S[i], S[k])) bad.push(`${JSON.stringify(S[i])} / ${JSON.stringify(S[k])}`);
        for (const rr of roads) if (overlap(S[i], rr)) bad.push(`${JSON.stringify(S[i])} on a road`);
      }
      expect(bad).toEqual([]);
    }
    const paved = new Set(STREETS.filter((s) => s.pavement !== false).map((s) => s.key));
    let corners = 0;
    for (const j of JUNCTIONS) {
      if (!paved.has(j.ew.key) || !paved.has(j.ns.key)) continue;
      // A step diagonally off each corner of the junction stays on pavement.
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        expect(onPavement(j.x + sx * (j.hx + 1), j.z + sz * (j.hz + 1)), `${j.kind} ${j.x},${j.z} ${sx},${sz}`).toBe(true);
        corners++;
      }
      // At a T the through street's pavement carries on across the missing arm.
      for (const arm of ['n', 's', 'e', 'w'] as const) {
        if (j.arms.includes(arm)) continue;
        const [x, z] = arm === 'n' ? [j.x, j.z - j.hz - 1] : arm === 's' ? [j.x, j.z + j.hz + 1] : arm === 'e' ? [j.x + j.hx + 1, j.z] : [j.x - j.hx - 1, j.z];
        expect(onPavement(x, z), `${j.kind} ${j.x},${j.z} no ${arm}`).toBe(true);
      }
    }
    expect(corners).toBeGreaterThan(40);
  });
  it('face their street: building line at the setback, yaw by side, the lot behind the front edge', () => {
    const yawOf = { n: 0, s: Math.PI, w: Math.PI / 2, e: -Math.PI / 2 } as const;
    for (const p of PLOTS) {
      if (p.street) continue;
      const f = FRONTAGES.find((x) => (x.axis === 'ew' ? Math.abs(p.frontZ - (x.line + x.side * x.setback)) < 1e-9 && p.frontX >= x.a && p.frontX <= x.b : Math.abs(p.frontX - (x.line + x.side * x.setback)) < 1e-9 && p.frontZ >= x.a && p.frontZ <= x.b));
      expect(f, p.id).toBeDefined();
      const side = f!.axis === 'ew' ? (f!.side < 0 ? 'n' : 's') : f!.side < 0 ? 'w' : 'e';
      expect(p.yaw, p.id).toBeCloseTo(yawOf[side]);
      // The lot lies behind the front edge, away from the street, local −z.
      expect(p.x, p.id).toBeCloseTo(p.frontX - Math.sin(p.yaw) * (p.d / 2));
      expect(p.z, p.id).toBeCloseTo(p.frontZ - Math.cos(p.yaw) * (p.d / 2));
    }
  });
  it('has plots facing all four ways', () => {
    for (const yaw of [0, Math.PI, Math.PI / 2, -Math.PI / 2]) expect(PLOTS.some((p) => !p.street && Math.abs(p.yaw - yaw) < 1e-9), `yaw ${yaw}`).toBe(true);
  });
  it('keeps Main Street exactly where the first two shops already stand', () => {
    expect(MAIN_STREET_SLOTS).toBe(10);
    const a = plotById('C-01')!;
    const b = plotById('C-02')!;
    expect([a.frontX, a.frontZ, a.yaw]).toEqual([0, -10, 0]);
    expect([b.frontX, b.frontZ]).toEqual([0, 10]);
    expect(b.yaw).toBeCloseTo(Math.PI);
    expect(plotById('C-03')!.frontX).toBe(24);
    expect(plotById('C-05')!.frontX).toBe(-24);
    expect(PLOTS.filter((p) => p.street).map((p) => p.id)).toEqual(['C-01', 'C-02', 'C-03', 'C-04', 'C-05', 'C-06', 'C-07', 'C-08', 'C-09', 'C-10']);
  });
  it('marks the stores that exist as occupied and everything else as available', () => {
    expect(plotById('C-01')).toMatchObject({ status: 'occupied', storeId: STORES[0].id });
    expect(plotById('C-02')).toMatchObject({ status: 'occupied', storeId: STORES[1].id });
    const counts = plotCounts();
    expect(counts.total - counts.available).toBe(STORES.length);
    expect(plotCounts('n').available).toBe(plotCounts('n').total);
  });
  it('finds every plot from its centre; the arrival spot is on the pavement looking at the plot', () => {
    expect(plotAt(0, -20)?.id).toBe('C-01');
    expect(plotAt(0, 0)).toBeUndefined();
    for (const p of PLOTS) {
      expect(plotAt(p.x, p.z)?.id, p.id).toBe(p.id);
      const a = plotArrival(p);
      expect(plotAt(a.x, a.z), p.id).toBeUndefined();
      expect(roadAt(a.x, a.z), p.id).toBeUndefined();
      if (!p.street) expect(onPavement(a.x, a.z), p.id).toBe(true);
      // Looking along −z rotated by yaw points into the plot.
      const lx = -Math.sin(a.yaw);
      const lz = -Math.cos(a.yaw);
      expect((p.x - a.x) * lx + (p.z - a.z) * lz, p.id).toBeGreaterThan(0);
    }
  });
  it('has a banner gateway for every district, over a road and clear of every plot', () => {
    expect(new Set(GATEWAYS.map((g) => g.district)).size).toBe(9);
    for (const g of GATEWAYS) {
      expect(onAvenue(g.x, g.z), g.district).toBe(true);
      const r = { x0: g.x - (g.axis === 'ns' ? g.half + 3 : 3), x1: g.x + (g.axis === 'ns' ? g.half + 3 : 3), z0: g.z - (g.axis === 'ew' ? g.half + 3 : 3), z1: g.z + (g.axis === 'ew' ? g.half + 3 : 3) };
      for (const p of PLOTS) expect(overlap(plotRect(p), r), `${g.district} / ${p.id}`).toBe(false);
    }
  });
});

describe('giving a plot to a startup', () => {
  const withStores = async (extra: Array<Record<string, unknown>>) => {
    vi.resetModules();
    const cfg = await import('../../src/config/storesConfig');
    for (const e of extra) cfg.STORES.push({ ...cfg.STORES[0], products: [], ...e } as never);
    return import('../../src/config/cityPlan');
  };
  it('puts a store on the plot it names', async () => {
    const plan = await withStores([{ id: 'new', brandName: 'NEW CO', plot: 'N-07' }]);
    expect(plan.plotById('N-07')).toMatchObject({ status: 'occupied', storeId: 'new' });
    expect(plan.plotCounts('n').available).toBe(plan.plotCounts('n').total - 1);
  });
  it('gives a store with no plot the next free place on Main Street', async () => {
    const plan = await withStores([{ id: 'new', brandName: 'NEW CO', plot: undefined }]);
    expect(plan.plotById('C-03')).toMatchObject({ status: 'occupied', storeId: 'new' });
  });
  it('explains a mistake instead of putting a shop in the wrong place', async () => {
    await expect(withStores([{ id: 'a', brandName: 'A', plot: 'Z-99' }])).rejects.toThrow(/no plot "Z-99"/);
    await expect(withStores([{ id: 'a', brandName: 'A', plot: 'N-01' }, { id: 'b', brandName: 'B', plot: 'N-01' }])).rejects.toThrow(/already given/);
  });
});
