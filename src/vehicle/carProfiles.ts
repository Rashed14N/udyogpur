/**
 * High-resolution curved side-view outlines of the ten cars (pure data, no Three.js).
 * The 3D builder extrudes them with smooth bevels, and the garage draws them as smooth
 * Bézier showroom illustrations.
 *
 * A car is drawn facing +x (front) with y up; the origin is the middle of the car on the ground.
 * Every car uses 16–24 sculpted points for rounded bumpers, aerodynamic windshields, arched
 * rooflines, curved rear decks, and authentic vehicle proportions.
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
  hatch: 0.18, sedan: 0.18, coupe: 0.14, super: 0.11, suv: 0.27, pickup: 0.29, van: 0.24, taxi: 0.18, cng: 0.28, pod: 0.18,
};

/** Rows of [fraction of the length from the middle, fraction of the height]. */
type Rows = [number, number][];

export function profileOf(c: CarSpec): CarProfile {
  const L = c.length;
  // The taxi is a sedan with a roof sign on top.
  const H = c.style === 'taxi' ? c.height - 0.14 : c.height;
  const g = CLEARANCE[c.style];
  const gf = g / H;
  const roof = (H - 0.025) / H;
  const at = (rows: Rows): Pt[] => rows.map(([fx, fy]) => [fx * L, fy * H] as Pt);

  let tub: Rows;
  let cabin: Rows;
  switch (c.style) {
    case 'hatch':
      // Compact European/Japanese hatchback (curved nose, raked windshield, rounded hatch tail).
      tub = [
        [-0.47, gf], [0.46, gf], [0.495, gf + 0.04], [0.505, 0.28], [0.492, 0.42],
        [0.445, 0.51], [0.35, 0.575], [0.23, 0.615], [0.16, 0.628],
        [-0.28, 0.64], [-0.43, 0.64], [-0.485, 0.59], [-0.505, 0.45], [-0.495, 0.26],
      ];
      cabin = [
        [0.165, 0.625], [0.065, 0.84], [-0.03, 0.96], [-0.14, roof],
        [-0.28, roof], [-0.365, 0.93], [-0.44, 0.78], [-0.47, 0.635],
      ];
      break;
    case 'coupe':
      // Low, muscular fastback GT coupe (long sculpted hood, sweeping rear deck).
      tub = [
        [-0.475, gf], [0.47, gf], [0.502, gf + 0.035], [0.508, 0.27], [0.485, 0.41],
        [0.42, 0.5], [0.31, 0.57], [0.16, 0.625], [0.045, 0.65],
        [-0.36, 0.68], [-0.455, 0.66], [-0.495, 0.59], [-0.506, 0.42], [-0.492, 0.24],
      ];
      cabin = [
        [0.055, 0.645], [-0.045, 0.86], [-0.14, 0.965], [-0.21, roof],
        [-0.295, 0.95], [-0.39, 0.82], [-0.455, 0.665],
      ];
      break;
    case 'super':
      // Low mid-engine exotic wedge (sharp splitter nose, teardrop canopy, high rear deck).
      tub = [
        [-0.485, gf], [0.485, gf], [0.512, gf + 0.03], [0.498, 0.26], [0.452, 0.39],
        [0.36, 0.49], [0.22, 0.565], [0.08, 0.615], [-0.08, 0.63],
        [-0.26, 0.65], [-0.39, 0.685], [-0.475, 0.67], [-0.504, 0.58], [-0.5, 0.36],
      ];
      cabin = [
        [0.095, 0.61], [-0.015, 0.85], [-0.11, 0.965], [-0.185, roof],
        [-0.26, 0.94], [-0.355, 0.8], [-0.42, 0.68],
      ];
      break;
    case 'suv':
      // Modern sculpted SUV (bold upright grille, muscular hood, long airy greenhouse).
      tub = [
        [-0.47, gf], [0.465, gf], [0.498, gf + 0.045], [0.506, 0.32], [0.495, 0.47],
        [0.455, 0.555], [0.35, 0.595], [0.19, 0.615],
        [-0.46, 0.62], [-0.492, 0.58], [-0.506, 0.42], [-0.495, 0.27],
      ];
      cabin = [
        [0.19, 0.61], [0.09, 0.84], [0.01, roof], [-0.38, roof],
        [-0.44, 0.94], [-0.475, 0.78], [-0.488, 0.62],
      ];
      break;
    case 'pickup':
      // Double-cab utility pickup (strong nose, upright cab, clean cargo bed).
      tub = [
        [-0.485, gf], [0.47, gf], [0.498, gf + 0.045], [0.505, 0.33], [0.492, 0.48],
        [0.45, 0.56], [0.34, 0.598], [0.175, 0.618],
        [-0.14, 0.618], [-0.15, 0.545], [-0.478, 0.545], [-0.502, 0.51], [-0.502, 0.32],
      ];
      cabin = [
        [0.175, 0.615], [0.085, 0.84], [0.025, roof], [-0.11, roof],
        [-0.14, 0.86], [-0.145, 0.618],
      ];
      break;
    case 'van':
      // Authentic rounded HiAce / Noah microbus (short sloped nose, tall flat cabin).
      tub = [
        [-0.48, gf], [0.465, gf], [0.498, gf + 0.04], [0.505, 0.26], [0.488, 0.38],
        [0.435, 0.455], [0.355, 0.495], [-0.485, 0.5], [-0.502, 0.44], [-0.498, 0.26],
      ];
      cabin = [
        [0.355, 0.49], [0.305, 0.74], [0.25, roof], [-0.455, roof],
        [-0.492, 0.92], [-0.498, 0.5],
      ];
      break;
    case 'cng':
      // Iconic Bangladeshi Bajaj RE CNG auto-rickshaw (rounded front apron, arched canopy).
      tub = [
        [-0.46, gf], [0.42, gf], [0.48, gf + 0.05], [0.5, 0.28], [0.47, 0.4],
        [0.39, 0.47], [0.3, 0.5], [-0.45, 0.5], [-0.495, 0.44], [-0.49, 0.28],
      ];
      cabin = [
        [0.3, 0.495], [0.25, 0.78], [0.18, roof], [-0.4, roof],
        [-0.455, 0.9], [-0.48, 0.5],
      ];
      break;
    case 'pod':
      // Futuristic aerodynamic teardrop EV bubble.
      tub = [
        [-0.44, gf], [0.44, gf], [0.49, gf + 0.05], [0.508, 0.28], [0.48, 0.4],
        [0.4, 0.485], [0.27, 0.52], [-0.29, 0.52], [-0.42, 0.46],
        [-0.495, 0.36], [-0.495, 0.24],
      ];
      cabin = [
        [0.27, 0.515], [0.205, 0.74], [0.11, 0.92], [0.02, roof],
        [-0.12, roof], [-0.22, 0.9], [-0.29, 0.72], [-0.33, 0.515],
      ];
      break;
    default:
      // Classic sculpted 3-box sedan & City Cab (rounded bumper, sleek greenhouse, balanced trunk).
      tub = [
        [-0.47, gf], [0.465, gf], [0.498, gf + 0.04], [0.506, 0.28], [0.49, 0.42],
        [0.438, 0.52], [0.33, 0.585], [0.19, 0.625], [0.135, 0.635],
        [-0.31, 0.655], [-0.43, 0.65], [-0.488, 0.595], [-0.506, 0.44], [-0.494, 0.26],
      ];
      cabin = [
        [0.14, 0.63], [0.055, 0.855], [-0.025, 0.965], [-0.14, roof],
        [-0.22, roof], [-0.305, 0.865], [-0.38, 0.66],
      ];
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
