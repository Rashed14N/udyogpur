/**
 * The driving model: pure arithmetic, no Three.js and no physics engine, so it is easy to test.
 *
 * It is an arcade bicycle model:
 *   - the car has a heading (yaw) and a world velocity (vx, vz);
 *   - the engine and brakes change the speed along the heading;
 *   - the front wheels turn the heading at  speed · tan(steer) / wheelbase;
 *   - the tyres pull the sideways part of the velocity back toward the heading (grip), so a car
 *     turns smoothly, understeers a little at speed, and slides when the handbrake is on.
 * The physics world (walls, people, curbs) only decides how far the car may actually move.
 *
 * Conventions (same as the walking camera): yaw 0 faces −z; heading = (−sin yaw, −cos yaw);
 * right = (cos yaw, −sin yaw). Positive yaw turns left. Steering input is positive to the right.
 */

export interface DriveSpec {
  topKmh: number;
  accel: number;
  brake: number;
  grip: number;
  steerMax: number;
  wheelbase: number;
}

export interface DriveInput {
  /** −1 (reverse / brake) … 1 (gas). */
  throttle: number;
  /** −1 (left) … 1 (right). */
  steer: number;
  handbrake: boolean;
  boost: boolean;
}

export interface VehicleState {
  yaw: number;
  vx: number;
  vz: number;
  /** Current front-wheel angle, radians (positive = right). */
  steer: number;
  /** Turn rate, rad/s (positive = left). */
  yawRate: number;
  /** Nitro left, 0…1. */
  boost: number;
}

export interface StepInfo {
  /** Sideways sliding speed, m/s. */
  slip: number;
  /** Brake lights on. */
  braking: boolean;
  boosting: boolean;
}

export const newVehicle = (yaw = 0): VehicleState => ({ yaw, vx: 0, vz: 0, steer: 0, yawRate: 0, boost: 1 });

export const headingOf = (yaw: number): { x: number; z: number } => ({ x: -Math.sin(yaw), z: -Math.cos(yaw) });
export const rightOf = (yaw: number): { x: number; z: number } => ({ x: Math.cos(yaw), z: -Math.sin(yaw) });

/** Speed along the heading, m/s (negative when reversing). */
export function forwardSpeed(s: Pick<VehicleState, 'yaw' | 'vx' | 'vz'>): number {
  const h = headingOf(s.yaw);
  return s.vx * h.x + s.vz * h.z;
}

/** Speed across the heading, m/s (positive = sliding right). */
export function sideSpeed(s: Pick<VehicleState, 'yaw' | 'vx' | 'vz'>): number {
  const r = rightOf(s.yaw);
  return s.vx * r.x + s.vz * r.z;
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

const BOOST_DRAIN = 0.33; // per second
const BOOST_REFILL = 0.1;
const BOOST_SPEED = 1.22;
const MAX_YAW_RATE = 2.3;
const REVERSE_TOP = 9; // m/s

/** Advance the car by dt seconds. Mutates the state. */
export function stepVehicle(s: VehicleState, i: DriveInput, c: DriveSpec, dt: number): StepInfo {
  const vMax = c.topKmh / 3.6;
  const h = headingOf(s.yaw);
  const r = rightOf(s.yaw);
  let fwd = s.vx * h.x + s.vz * h.z;
  let side = s.vx * r.x + s.vz * r.z;
  const t = Math.abs(i.throttle) < 0.05 ? 0 : clamp(i.throttle, -1, 1);

  // Nitro: only while pushing forward.
  const boosting = i.boost && s.boost > 0.02 && t > 0 && fwd > -1;
  s.boost = clamp(s.boost + (boosting ? -BOOST_DRAIN : BOOST_REFILL) * dt, 0, 1);
  const vTop = vMax * (boosting ? BOOST_SPEED : 1);

  // Braking forces (always oppose the motion, never push the car backwards on their own).
  let brakeA = 0;
  if (t < 0 && fwd > 0.5) brakeA += c.brake * -t;
  if (t > 0 && fwd < -0.5) brakeA += c.brake * t;
  if (i.handbrake) brakeA += 7;
  if (t === 0) brakeA += 0.9 + 0.0045 * fwd * fwd; // engine braking and drag
  const braking = (t < 0 && fwd > 0.5) || (t > 0 && fwd < -0.5) || i.handbrake;
  const dv = Math.min(Math.abs(fwd), brakeA * dt);
  fwd -= Math.sign(fwd) * dv;

  // Driving force.
  if (t > 0 && fwd > -0.5) {
    const power = Math.max(0, 1 - Math.pow(Math.max(fwd, 0) / vTop, 2.2));
    fwd += c.accel * t * (boosting ? 1.7 : 1) * power * dt;
  } else if (t < 0 && fwd < 0.5) {
    const rev = Math.min(REVERSE_TOP, vMax * 0.3);
    fwd -= c.accel * 0.55 * -t * Math.max(0, 1 - Math.pow(Math.max(-fwd, 0) / rev, 2)) * dt;
  }

  // Steering: less lock at speed, smoothed so a tapped key never snaps the wheels.
  const frac = clamp(Math.abs(fwd) / vMax, 0, 1);
  const lock = c.steerMax * (1 - 0.74 * frac);
  const target = clamp(i.steer, -1, 1) * lock;
  const rate = Math.abs(target) > Math.abs(s.steer) ? 8 : 12; // returns to centre a little quicker
  s.steer += (target - s.steer) * (1 - Math.exp(-rate * dt));

  // Turn rate from the bicycle model (positive yaw is a left turn, so a right steer gives negative yaw).
  let yawTarget = (-fwd * Math.tan(s.steer)) / c.wheelbase;
  if (i.handbrake && Math.abs(fwd) > 6) yawTarget *= 1.45;
  yawTarget = clamp(yawTarget, -MAX_YAW_RATE, MAX_YAW_RATE);
  s.yawRate += (yawTarget - s.yawRate) * (1 - Math.exp(-14 * dt));
  if (Math.abs(fwd) < 0.05 && yawTarget === 0) s.yawRate = 0;

  // Put the velocity back together in the old heading, then turn the heading.
  const wvx = h.x * fwd + r.x * side;
  const wvz = h.z * fwd + r.z * side;
  s.yaw += s.yawRate * dt;
  const h2 = headingOf(s.yaw);
  const r2 = rightOf(s.yaw);
  fwd = wvx * h2.x + wvz * h2.z;
  side = wvx * r2.x + wvz * r2.z;

  // Grip pulls the sideways speed away; the part it removes turns into forward speed (the car keeps
  // most of its speed through a corner instead of scrubbing it all off).
  const gripRate = c.grip * (i.handbrake ? 0.13 : 1);
  const keep = Math.exp(-gripRate * dt);
  const mag = Math.hypot(fwd, side);
  const newSide = side * keep;
  const lost = Math.abs(side - newSide) / Math.max(mag, 1);
  const retain = 1 - lost * 0.25;
  const newFwd = (fwd >= 0 ? 1 : -1) * Math.sqrt(Math.max(0, (mag * retain) ** 2 - newSide ** 2));
  fwd = mag < 1e-4 ? 0 : newFwd;
  side = newSide;

  s.vx = h2.x * fwd + r2.x * side;
  s.vz = h2.z * fwd + r2.z * side;
  if (t === 0 && Math.hypot(s.vx, s.vz) < 0.08) {
    s.vx = 0;
    s.vz = 0;
  }
  return { slip: Math.abs(side), braking, boosting };
}

/** Gear and engine revs (0…1) for the sound and the speedometer. */
export function gearOf(speed: number, topSpeedMs: number, throttle = 0): { gear: number; rpm: number } {
  const a = Math.abs(speed);
  if (a < 0.4) return { gear: 0, rpm: 0.18 + Math.max(0, throttle) * 0.35 };
  const cuts = [0, 0.16, 0.32, 0.5, 0.72, 1.01];
  const f = clamp(a / topSpeedMs, 0, 1);
  let g = 1;
  while (g < 5 && f >= cuts[g]) g++;
  const within = (f - cuts[g - 1]) / (cuts[g] - cuts[g - 1]);
  return { gear: speed < 0 ? -1 : g, rpm: clamp(0.3 + within * 0.62 + Math.max(0, throttle) * 0.08, 0, 1) };
}
