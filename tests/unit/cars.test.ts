import { describe, expect, it } from 'vitest';
import { CARS, CAR_COLOURS, DEFAULT_CAR_ID, carById, topSpeed } from '../../src/config/cars';
import { profileOf } from '../../src/vehicle/carProfiles';
import { forwardSpeed, gearOf, newVehicle, sideSpeed, stepVehicle } from '../../src/vehicle/vehicleModel';

describe('car catalog', () => {
  it('has 10 unique car types with EN and BN names', () => {
    expect(CARS).toHaveLength(10);
    expect(new Set(CARS.map((c) => c.id)).size).toBe(10);
    expect(carById(DEFAULT_CAR_ID)).toBeDefined();
    expect(CAR_COLOURS.length).toBeGreaterThanOrEqual(6);
    for (const c of CARS) {
      expect(c.en.length).toBeGreaterThan(0);
      expect(/[\u0980-\u09FF]/.test(c.bn), c.id).toBe(true);
      expect(c.topKmh).toBeGreaterThan(40);
      expect(c.wheelbase).toBeLessThan(c.length);
      expect(c.wheels === 3 || c.wheels === 4).toBe(true);
    }
  });

  it('produces valid side profiles for every car', () => {
    for (const c of CARS) {
      const p = profileOf(c);
      expect(p.tub.length, c.id).toBeGreaterThanOrEqual(5);
      expect(p.cabin.length, c.id).toBeGreaterThanOrEqual(4);
      expect(p.wheelX).toHaveLength(2);
      expect(p.wheelX[0]).toBeGreaterThan(0);
      expect(p.wheelX[1]).toBeLessThan(0);
      expect(p.roofY).toBeGreaterThan(p.beltY);
      expect(p.beltY).toBeGreaterThan(p.clearance);
    }
  });
});

describe('driving model', () => {
  const sedan = carById('sedan')!;
  const dt = 1 / 60;

  it('accelerates smoothly forward and stops near top speed', () => {
    const s = newVehicle(0);
    for (let i = 0; i < 60 * 15; i++) {
      stepVehicle(s, { throttle: 1, steer: 0, handbrake: false, boost: false }, sedan, dt);
    }
    const spd = forwardSpeed(s);
    expect(spd).toBeGreaterThan(topSpeed(sedan) * 0.85);
    expect(spd).toBeLessThanOrEqual(topSpeed(sedan) * 1.02);
    expect(Math.abs(sideSpeed(s))).toBeLessThan(0.05);
  });

  it('turns left when steering left and right when steering right', () => {
    const left = newVehicle(0);
    const right = newVehicle(0);
    for (let i = 0; i < 90; i++) {
      stepVehicle(left, { throttle: 1, steer: -1, handbrake: false, boost: false }, sedan, dt);
      stepVehicle(right, { throttle: 1, steer: 1, handbrake: false, boost: false }, sedan, dt);
    }
    expect(left.yaw).toBeGreaterThan(0.1);
    expect(right.yaw).toBeLessThan(-0.1);
  });

  it('brakes to a stop without reversing on its own when releasing gas', () => {
    const s = newVehicle(0);
    for (let i = 0; i < 120; i++) stepVehicle(s, { throttle: 1, steer: 0, handbrake: false, boost: false }, sedan, dt);
    const peak = forwardSpeed(s);
    expect(peak).toBeGreaterThan(5);
    for (let i = 0; i < 60 * 12; i++) stepVehicle(s, { throttle: 0, steer: 0, handbrake: false, boost: false }, sedan, dt);
    expect(Math.abs(forwardSpeed(s))).toBeLessThan(0.1);
  });

  it('allows boost to temporarily exceed normal top speed', () => {
    const s = newVehicle(0);
    for (let i = 0; i < 60 * 12; i++) stepVehicle(s, { throttle: 1, steer: 0, handbrake: false, boost: false }, sedan, dt);
    const normal = forwardSpeed(s);
    const info = stepVehicle(s, { throttle: 1, steer: 0, handbrake: false, boost: true }, sedan, dt);
    expect(info.boosting).toBe(true);
    expect(s.boost).toBeLessThan(1);
    for (let i = 0; i < 90; i++) stepVehicle(s, { throttle: 1, steer: 0, handbrake: false, boost: true }, sedan, dt);
    expect(forwardSpeed(s)).toBeGreaterThan(normal);
  });

  it('computes neutral, reverse and forward gears', () => {
    const vTop = topSpeed(sedan);
    expect(gearOf(0, vTop).gear).toBe(0);
    expect(gearOf(-3, vTop).gear).toBe(-1);
    expect(gearOf(vTop * 0.2, vTop).gear).toBe(2);
    expect(gearOf(vTop * 0.9, vTop).gear).toBe(5);
  });
});
