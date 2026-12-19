import { describe, expect, it, vi } from 'vitest';

// The map module reads the saved language at import time.
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
vi.stubGlobal('navigator', { language: 'en' });

/** A canvas context that records every strokeRect and ignores everything else. */
function fakeCtx() {
  const strokes: number[][] = [];
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: (t, k) => (k === 'strokeRect' ? (...a: number[]) => strokes.push(a) : k in t ? t[k as string] : k === 'measureText' ? () => ({ width: 10 }) : () => {}),
    set: (t, k, v) => ((t[k as string] = v), true),
  });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, strokes };
}

describe('the big map', () => {
  it('outlines a hovered east/west-facing plot along its real (turned) shape', async () => {
    const { PLOTS, plotRect } = await import('../../src/config/cityPlan');
    const { paintCity } = await import('../../src/ui/cityMap');
    const p = PLOTS.find((q) => Math.abs(Math.sin(q.yaw)) > 0.5 && q.w !== q.d)!;
    const { ctx, strokes } = fakeCtx();
    const v = { cx: p.x, cz: p.z, scale: 2 };
    paintCity(ctx, 800, 600, v, { full: true, player: null, picked: null, hover: p, focus: null });
    const r = plotRect(p);
    const want = [400 + (r.x0 - p.x) * 2, 300 + (r.z0 - p.z) * 2, (r.x1 - r.x0) * 2, (r.z1 - r.z0) * 2];
    const close = (a: number[]) => a.every((n, i) => Math.abs(n - want[i]) < 1e-6);
    expect(strokes.some(close), JSON.stringify({ want, strokes })).toBe(true);
  });
});
