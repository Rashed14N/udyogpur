/**
 * Udyogpur City Center (উদ্যোগপুর সিটি সেন্টার): the civic tower just north of Main Street, across
 * from Kodomtola Park. You walk in through a gate in the north plaza hedge (between two Main Street
 * places, so a shop never blocks it) and a lift takes you between its three floors:
 *   ground — Registration Hall · first — Business Market · second — Booking & Agreement Office.
 * Pure data, shared by the 3D building, the map, interaction and the tests.
 */
import { PLAZA_EDGE_Z } from './park';

export const CENTRE = {
  en: 'Udyogpur City Center',
  bn: 'উদ্যোগপুর সিটি সেন্টার',
  x0: -22,
  x1: 22,
  /** North (back) and south (front) walls. */
  z0: -72,
  z1: -44,
  /** Ground floor finish (one curb-high step at the door). */
  y0: 0.15,
  /** Floor to floor. */
  floorH: 4.6,
  floors: 3,
  /** The gap in the north hedge, in the 4 m lane between Main Street places C-01 (x 0) and C-05 (x −24). */
  gate: { x: -12, w: 3.4 },
  /** The front door in the middle of the south face. */
  door: { x: 0, w: 4.4, h: 3.2 },
  colour: '#3f8fd8',
  wall: 0.3,
} as const;

/** Floor finish height of floor 0, 1 or 2. */
export const floorY = (f: number): number => CENTRE.y0 + f * CENTRE.floorH;

export const FLOOR_NAMES = [
  { en: 'Registration Hall', bn: 'নিবন্ধন হল' },
  { en: 'Business Market', bn: 'বিজনেস মার্কেট' },
  { en: 'Booking & Agreement Office', bn: 'বুকিং ও চুক্তি অফিস' },
] as const;

/** The lift: a shaft in the back-left corner; its call panel faces into the hall on every floor. */
export const LIFT = { x: -17.5, z: -68.5, w: 4, d: 4 } as const;
export const LIFT_FRONT = { x: LIFT.x, z: LIFT.z + LIFT.d / 2 + 1.4 } as const;

/** The counter's depth: you stand this far in front (south) of a station's x, z. */
export const COUNTER_D = 0.9;

/** The forecourt between the hedge and the front door. */
export const FORECOURT = { x0: -20, x1: 20, z0: CENTRE.z1, z1: -PLAZA_EDGE_Z } as const;
