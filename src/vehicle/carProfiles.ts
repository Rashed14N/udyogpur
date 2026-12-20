/**
 * Side-view outlines of the ten cars (pure data, no Three.js): the 3D builder extrudes them, and the
 * garage draws them as previews. A car is drawn facing +x (front) with y up; the origin is the
 * middle of the car on the ground.
 */
import type { CarSpec } from '../config/cars';

export type Pt = readonly [number, number];

export interface CarProfile {
  /** The lower body: bumper to bumper, from the underside up to the bonnet and boot. */
  tub: Pt[];
  /** The glass house on top of it. */
  cabin: Pt[];
  /** Height of the roof panel, and where it spans along the length. */
  roofY: number;
  roofX: [number, number];
  /** Height of the belt line where the glass starts. */
  beltY: number;
  /** Underside of the body above the ground. */
  clearance: number;
  /** Axle positions along the car, front first. */
  wheelX: number[];
}

const CLEARANCE: Record<CarSpec['style'], number> = {
  hatch: 0.2, sedan: 0.2, coupe: 0.16, super: 0.12, suv: 0.28, pickup: 0.3, van: 0.26, taxi: 0.2, cng: 0.3, pod: 0.2,
};

/** Rows of [fraction of the length from the middle, fraction of the height]. */
type Rows = [number, number][];

export function profileOf(c: CarSpec): CarProfile {
  const L = c.length;
  // The taxi is a sedan with a roof sign on top.
  const H = c.style === 'taxi' ? c.height - 0.14 : c.height;
  const g = CLEARANCE[c.style];
  const gf = g / H;
  const roof = (H - 0.03) / H; // glass tops out just under the roof panel
  const at = (rows: Rows): Pt[] => rows.map(([fx, fy]) => [fx * L, fy * H] as Pt);

  let tub: Rows;
  let cabin: Rows;
  switch (c.style) {
    case 'hatch':
      tub = [[-0.5, gf], [0.5, gf], [0.5, 0.4], [0.37, 0.56], [0.17, 0.62], [-0.47, 0.63], [-0.5, 0.57]];
      cabin = [[0.17, 0.62], [-0.04, roof], [-0.32, roof], [-0.47, 0.63]];
      break;
    case 'coupe':
      tub = [[-0.5, gf], [0.5, gf], [0.5, 0.42], [0.34, 0.57], [0.04, 0.66], [-0.4, 0.69], [-0.5, 0.65]];
      cabin = [[0.04, 0.66], [-0.16, roof], [-0.27, roof], [-0.4, 0.69]];
      break;
    case 'super':
      tub = [[-0.5, gf], [0.5, gf], [0.5, 0.395], [0.32, 0.53], [0.06, 0.63], [-0.22, 0.66], [-0.38, 0.7], [-0.5, 0.61]];
      cabin = [[0.06, 0.63], [-0.1, roof], [-0.2, roof], [-0.34, 0.69]];
      break;
    case 'suv':
      tub = [[-0.5, gf], [0.5, gf], [0.5, 0.46], [0.36, 0.57], [0.17, 0.62], [-0.485, 0.62], [-0.5, 0.57]];
      cabin = [[0.17, 0.62], [0.01, roof], [-0.4, roof], [-0.485, 0.62]];
      break;
    case 'pickup':
      tub = [[-0.5, gf], [0.5, gf], [0.5, 0.47], [0.38, 0.58], [0.17, 0.62], [-0.15, 0.62], [-0.155, 0.545], [-0.5, 0.545]];
      cabin = [[0.17, 0.62], [0.03, roof], [-0.12, roof], [-0.15, 0.62]];
      break;
    case 'van':
      tub = [[-0.5, gf], [0.5, gf], [0.5, 0.36], [0.42, 0.46], [0.34, 0.5], [-0.5, 0.5]];
      cabin = [[0.34, 0.5], [0.26, roof], [-0.495, roof], [-0.495, 0.5]];
      break;
    case 'cng':
      tub = [[-0.5, gf], [0.5, gf], [0.5, 0.33], [0.42, 0.46], [0.3, 0.5], [-0.45, 0.5], [-0.5, 0.45]];
      cabin = [[0.3, 0.5], [0.2, roof], [-0.44, roof], [-0.48, 0.5]];
      break;
    case 'pod':
      tub = [[-0.5, gf], [0.5, gf], [0.5, 0.32], [0.42, 0.44], [0.26, 0.52], [-0.3, 0.52], [-0.44, 0.42], [-0.5, 0.3]];
      cabin = [[0.26, 0.52], [0.18, 0.84], [0.08, roof], [-0.1, roof], [-0.22, 0.84], [-0.3, 0.52]];
      break;
    default: // sedan and taxi
      tub = [[-0.5, gf], [0.5, gf], [0.5, 0.42], [0.36, 0.575], [0.13, 0.64], [-0.34, 0.66], [-0.5, 0.6]];
      cabin = [[0.13, 0.64], [0, roof], [-0.2, roof], [-0.34, 0.66]];
  }

  const cab = at(cabin);
  const top = Math.max(...cab.map((p) => p[1]));
  const flat = cab.filter((p) => p[1] > top - 1e-6).map((p) => p[0]);
  return {
    tub: at(tub),
    cabin: cab,
    roofY: H,
    roofX: [Math.min(...flat), Math.max(...flat)],
    beltY: cab[0][1],
    clearance: g,
    wheelX: [c.wheelbase / 2, -c.wheelbase / 2],
  };
}
