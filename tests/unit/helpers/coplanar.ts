/** Boxes as the exterior modules describe them: centre, size, a material key, and an optional rotation (skipped here). */
export interface TestBox {
  m: string;
  size: [number, number, number];
  pos: [number, number, number];
  rot?: [number, number, number];
}

const EPS = 1e-3;

/**
 * Pairs of boxes of different materials with a face on the same plane, pointing the same way, whose face
 * rectangles overlap by area: the pairs the renderer cannot decide between (z-fighting). Faces that touch
 * back to back (opposite directions) are fine and not reported. Rotated boxes are not axis-aligned and are skipped.
 */
export function findCoplanarOverlaps(boxes: readonly TestBox[]): [TestBox, TestBox, string][] {
  const out: [TestBox, TestBox, string][] = [];
  const flat = boxes.filter((b) => !b.rot);
  for (let i = 0; i < flat.length; i++) {
    for (let j = i + 1; j < flat.length; j++) {
      const a = flat[i];
      const b = flat[j];
      if (a.m === b.m) continue;
      for (let axis = 0; axis < 3; axis++) {
        for (const side of [-1, 1]) {
          const pa = a.pos[axis] + (side * a.size[axis]) / 2;
          const pb = b.pos[axis] + (side * b.size[axis]) / 2;
          if (Math.abs(pa - pb) > EPS) continue;
          let area = 1;
          for (let o = 0; o < 3; o++) {
            if (o === axis) continue;
            const lo = Math.max(a.pos[o] - a.size[o] / 2, b.pos[o] - b.size[o] / 2);
            const hi = Math.min(a.pos[o] + a.size[o] / 2, b.pos[o] + b.size[o] / 2);
            area *= Math.max(0, hi - lo);
          }
          if (area > EPS * EPS) out.push([a, b, `axis ${'xyz'[axis]} ${side > 0 ? '+' : '-'} at ${pa.toFixed(3)}`]);
        }
      }
    }
  }
  return out;
}
