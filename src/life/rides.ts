/**
 * No-Teleport Transport & Auto-Rickshaw / Taxi Dispatch System.
 * Players travel using their own car (GPS) or by requesting an Auto ride.
 * Auto/Taxi drivers see the passenger's exact pickup & destination Plot Number
 * on their Phone & GPS HUD!
 */

export type RideStatus = 'waiting' | 'accepted' | 'picked_up' | 'completed';

export interface RideRequest {
  id: string;
  passengerName: string;
  pickupPlot: string;
  pickupX: number;
  pickupZ: number;
  destPlot: string;
  destLabel: string;
  destX: number;
  destZ: number;
  distanceM: number;
  fare: number;
  etaSec: number;
  status: RideStatus;
  driverName: string | null;
  createdAt: number;
}

export const AUTO_BASE_FARE = 25;
export const AUTO_PER_METER = 0.15;
export const AUTO_MIN_FARE = 30;
export const AUTO_MAX_FARE = 350;

export function calcRideDistance(ax: number, az: number, bx: number, bz: number): number {
  return Math.round(Math.hypot(bx - ax, bz - az));
}

export function calcAutoFare(distanceM: number): number {
  const raw = Math.round(AUTO_BASE_FARE + Math.max(0, distanceM) * AUTO_PER_METER);
  return Math.max(AUTO_MIN_FARE, Math.min(AUTO_MAX_FARE, raw));
}

export function calcEtaSec(distanceM: number): number {
  // Average city auto speed ~11 m/s (~40 km/h)
  return Math.max(15, Math.round(Math.max(0, distanceM) / 11));
}

export function canAcceptRide(jobId: string | null | undefined): boolean {
  return jobId === 'taxi_driver' || jobId === 'bus_driver' || jobId === 'delivery_rider';
}

export function createRideRequest(params: {
  id: string;
  passengerName: string;
  pickupPlot: string;
  pickupX: number;
  pickupZ: number;
  destPlot: string;
  destLabel: string;
  destX: number;
  destZ: number;
}): RideRequest {
  const distanceM = calcRideDistance(params.pickupX, params.pickupZ, params.destX, params.destZ);
  return {
    ...params,
    distanceM,
    fare: calcAutoFare(distanceM),
    etaSec: calcEtaSec(distanceM),
    status: 'waiting',
    driverName: null,
    createdAt: Date.now(),
  };
}

export const SEEDED_RIDES: readonly RideRequest[] = [
  createRideRequest({
    id: 'RIDE-201',
    passengerName: 'Nadia Rahman',
    pickupPlot: 'C-04',
    pickupX: -80,
    pickupZ: 0,
    destPlot: 'NE-12',
    destLabel: 'Riverside Flats (Home)',
    destX: 460,
    destZ: -540,
  }),
  createRideRequest({
    id: 'RIDE-202',
    passengerName: 'Karim Uddin',
    pickupPlot: 'W-02',
    pickupX: -480,
    pickupZ: -40,
    destPlot: 'SE-12',
    destLabel: 'Dock Garage',
    destX: 440,
    destZ: 540,
  }),
];
