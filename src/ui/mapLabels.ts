/**
 * Where the 2D map writes street names: along each street's straight run (joined across junctions),
 * only where the name fits at this zoom, repeated when zoomed in, and never on top of another name.
 * Pure maths, so it is tested on its own.
 */
import { ROADS, STREETS } from '../config/cityPlan';

export interface StreetLabel {
  key: string;
  text: string;
  /** Middle of the stretch it is written along (world metres). */
  x: number;
  z: number;
  /** North–south streets are written sideways. */
  vertical: boolean;
}

/** The map's label font size in pixels at this zoom (pixels per metre). */
export const labelFontPx = (scale: number): number => Math.min(13, 9 + scale * 3);
/** A cautious guess at a label's width, without a canvas. */
const textWidth = (text: string, scale: number) => 0.6 * labelFontPx(scale) * text.length;
/** The closest two names may sit, in pixels; and two copies of the same name. */
const MIN_GAP = 30;
const REPEAT_GAP = 400;
/** Below this zoom the map is a thumbnail: no names at all. */
const MIN_SCALE = 0.1;
/** Where in its slot a name may sit (fractions of the slot from its middle), tried in order. */
const NUDGES = [0, 0.2, -0.2, 0.35, -0.35];

/**
 * Candidates: along every stretch of road where the name fits, one every REPEAT_GAP pixels (so a
 * long street is named again when zoomed in). Longest stretches are placed first.
 */
/** A street's segments joined across the junctions that cut them (a gap ≤ JOIN_GAP m). */
const JOIN_GAP = 40;
interface Run {
  street: string;
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}
const RUNS: readonly Run[] = (() => {
  const out: Run[] = [];
  const along = (r: Run) => (r.x0 === r.x1 ? [Math.min(r.z0, r.z1), Math.max(r.z0, r.z1)] : [Math.min(r.x0, r.x1), Math.max(r.x0, r.x1)]);
  const byStreet = new Map<string, Run[]>();
  for (const r of ROADS) byStreet.set(r.street, [...(byStreet.get(r.street) ?? []), { street: r.street, x0: r.x0, z0: r.z0, x1: r.x1, z1: r.z1 }]);
  for (const segs of byStreet.values()) {
    segs.sort((a, b) => along(a)[0] - along(b)[0]);
    let cur: Run | null = null;
    for (const s of segs) {
      const [a, b] = along(s);
      if (cur && a - along(cur)[1] <= JOIN_GAP) {
        if (cur.x0 === cur.x1) cur.z1 = b;
        else cur.x1 = b;
        continue;
      }
      if (cur) out.push(cur);
      cur = s.x0 === s.x1 ? { ...s, z0: a, z1: b } : { ...s, x0: a, x1: b };
    }
    if (cur) out.push(cur);
  }
  return out;
})();

export function streetLabels(scale: number, lang: 'en' | 'bn'): StreetLabel[] {
  const out: StreetLabel[] = [];
  if (scale < MIN_SCALE) return out;
  const byKey = new Map(STREETS.map((s) => [s.key, s]));
  const segs = RUNS.map((r) => ({ r, len: Math.hypot(r.x1 - r.x0, r.z1 - r.z0) })).sort((a, b) => b.len - a.len);
  for (const { r, len } of segs) {
    const s = byKey.get(r.street)!;
    const text = lang === 'bn' ? s.bn : s.en;
    if (len * scale < textWidth(text, scale) + 40) continue;
    const step = REPEAT_GAP / scale;
    const n = Math.max(1, Math.floor(len / step));
    for (let i = 0; i < n; i++) {
      // The middle of this slot, or a little either side of it when another name is already there.
      for (const nudge of NUDGES) {
        const t = (i + 0.5 + nudge) / n;
        const x = r.x0 + (r.x1 - r.x0) * t;
        const z = r.z0 + (r.z1 - r.z0) * t;
        if (out.some((l) => Math.hypot(l.x - x, l.z - z) * scale < (l.key === s.key ? REPEAT_GAP : MIN_GAP))) continue;
        out.push({ key: s.key, text, x, z, vertical: s.axis === 'ns' });
        break;
      }
    }
  }
  return out;
}
