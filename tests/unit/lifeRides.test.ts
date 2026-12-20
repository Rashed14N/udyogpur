import { describe, expect, it } from 'vitest';
import { CITY_LANDMARKS, landmarkForApartment, landmarkForEmployer } from '../../src/life/landmarks';
import { AUTO_MAX_FARE, AUTO_MIN_FARE, SEEDED_RIDES, calcAutoFare, calcEtaSec, calcRideDistance, canAcceptRide, createRideRequest } from '../../src/life/rides';
import { uniformsForJob } from '../../src/life/wardrobe';

describe('landmarks & plot numbers', () => {
  it('assigns a Plot ID to every landmark, job workplace, and apartment', () => {
    for (const lm of CITY_LANDMARKS) {
      expect(lm.plotId).toMatch(/^[A-Z]{1,2}-\d{2}$/);
    }
    expect(landmarkForEmployer('Police HQ')?.plotId).toBe('C-03');
    expect(landmarkForApartment('apt-r101')?.plotId).toBe('NE-12');
  });
});

describe('auto-rickshaw & taxi dispatch (no teleport)', () => {
  it('calculates distance-based fare and ETA with min/max clamps', () => {
    expect(calcAutoFare(0)).toBe(AUTO_MIN_FARE);
    expect(calcAutoFare(10000)).toBe(AUTO_MAX_FARE);
    expect(calcRideDistance(0, 0, 300, 400)).toBe(500);
    expect(calcEtaSec(500)).toBeGreaterThanOrEqual(15);
  });

  it('restricts accepting rides to driver jobs only', () => {
    expect(canAcceptRide('taxi_driver')).toBe(true);
    expect(canAcceptRide('bus_driver')).toBe(true);
    expect(canAcceptRide('delivery_rider')).toBe(true);
    expect(canAcceptRide('cashier')).toBe(false);
    expect(canAcceptRide(null)).toBe(false);
  });

  it('creates ride requests with pickup & destination plot numbers', () => {
    const r = createRideRequest({
      id: 'RIDE-999',
      passengerName: 'Test User',
      pickupPlot: 'C-01',
      pickupX: 0,
      pickupZ: 0,
      destPlot: 'NE-12',
      destLabel: 'Riverside Flats',
      destX: 460,
      destZ: -540,
    });
    expect(r.pickupPlot).toBe('C-01');
    expect(r.destPlot).toBe('NE-12');
    expect(r.status).toBe('waiting');
    expect(SEEDED_RIDES.length).toBeGreaterThanOrEqual(2);
  });

  it('auto-unlocks official job uniforms per role', () => {
    expect(uniformsForJob('police').length).toBe(2); // Uniform + Cap
    expect(uniformsForJob('doctor').length).toBe(1);
    expect(uniformsForJob('cook').length).toBe(2); // Jacket + Hat
    expect(uniformsForJob(null).length).toBe(0);
  });
});
