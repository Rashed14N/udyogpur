/**
 * The ten cars a visitor can drive around Udyogpur. Pure data: the garage, the 3D builder, the driving
 * model and the tests all read this one list. Cars are a way to travel; they cost nothing (no coins).
 *
 * Axes: a car is described facing +x in its side view (x forward, y up) and built facing −z in the world,
 * the same way the walking camera looks. Lengths are metres, speeds km/h, accelerations m/s².
 */

export type CarStyle = 'hatch' | 'sedan' | 'coupe' | 'super' | 'suv' | 'pickup' | 'van' | 'taxi' | 'cng' | 'pod';
export type EngineKind = 'petrol' | 'diesel' | 'sport' | 'ev' | 'cng';

export interface CarSpec {
  id: string;
  en: string;
  bn: string;
  tagEn: string;
  tagBn: string;
  style: CarStyle;
  engine: EngineKind;
  /** Factory paint. */
  colour: string;
  length: number;
  width: number;
  height: number;
  wheelbase: number;
  wheelRadius: number;
  /** Top speed, km/h. */
  topKmh: number;
  /** Pull from a standstill, m/s². */
  accel: number;
  /** Braking, m/s². */
  brake: number;
  /** How hard the tyres hold the road, 1/s (higher = less sliding). */
  grip: number;
  /** Front-wheel lock at a standstill, radians. */
  steerMax: number;
  /** Three wheels (the CNG auto-rickshaw) or four. */
  wheels: 3 | 4;
}

export const CARS: readonly CarSpec[] = [
  {
    id: 'hatch', en: 'City Hatch', bn: 'সিটি হ্যাচ', tagEn: 'Small, nimble, easy to park', tagBn: 'ছোট, চটপটে, পার্ক করা সহজ',
    style: 'hatch', engine: 'petrol', colour: '#e8553d',
    length: 3.7, width: 1.67, height: 1.5, wheelbase: 2.35, wheelRadius: 0.29,
    topKmh: 105, accel: 6.2, brake: 12, grip: 9.5, steerMax: 0.62, wheels: 4,
  },
  {
    id: 'sedan', en: 'Family Sedan', bn: 'ফ্যামিলি সেডান', tagEn: 'Comfortable all-rounder', tagBn: 'আরামদায়ক, সব কাজের গাড়ি',
    style: 'sedan', engine: 'petrol', colour: '#d9dde2',
    length: 4.6, width: 1.78, height: 1.46, wheelbase: 2.7, wheelRadius: 0.32,
    topKmh: 125, accel: 6.8, brake: 12.5, grip: 9, steerMax: 0.55, wheels: 4,
  },
  {
    id: 'coupe', en: 'Sport Coupe', bn: 'স্পোর্ট কুপে', tagEn: 'Quick and sharp in corners', tagBn: 'দ্রুত, বাঁকে ধারালো',
    style: 'coupe', engine: 'sport', colour: '#2d6fd6',
    length: 4.3, width: 1.8, height: 1.3, wheelbase: 2.6, wheelRadius: 0.33,
    topKmh: 160, accel: 9.5, brake: 14, grip: 10.5, steerMax: 0.5, wheels: 4,
  },
  {
    id: 'super', en: 'Super Car', bn: 'সুপার কার', tagEn: 'The fastest thing in the city', tagBn: 'শহরের সবচেয়ে দ্রুত গাড়ি',
    style: 'super', engine: 'sport', colour: '#f2b705',
    length: 4.5, width: 1.95, height: 1.14, wheelbase: 2.65, wheelRadius: 0.34,
    topKmh: 190, accel: 12.5, brake: 16, grip: 12, steerMax: 0.46, wheels: 4,
  },
  {
    id: 'suv', en: 'Family SUV', bn: 'ফ্যামিলি এসইউভি', tagEn: 'Tall, solid and steady', tagBn: 'উঁচু, মজবুত, স্থির',
    style: 'suv', engine: 'diesel', colour: '#2f3b32',
    length: 4.5, width: 1.86, height: 1.75, wheelbase: 2.7, wheelRadius: 0.37,
    topKmh: 120, accel: 6, brake: 11.5, grip: 8.5, steerMax: 0.55, wheels: 4,
  },
  {
    id: 'pickup', en: 'Pickup Truck', bn: 'পিকআপ ট্রাক', tagEn: 'Hauls anything, goes anywhere', tagBn: 'সব বইতে পারে, সব জায়গায় যায়',
    style: 'pickup', engine: 'diesel', colour: '#c9372c',
    length: 5.2, width: 1.9, height: 1.8, wheelbase: 3.2, wheelRadius: 0.38,
    topKmh: 115, accel: 5.4, brake: 11, grip: 8, steerMax: 0.5, wheels: 4,
  },
  {
    id: 'van', en: 'Microbus', bn: 'মাইক্রোবাস', tagEn: 'Seats the whole team', tagBn: 'পুরো টিম একসাথে',
    style: 'van', engine: 'diesel', colour: '#f1f1ee',
    length: 4.9, width: 1.9, height: 2.0, wheelbase: 2.95, wheelRadius: 0.33,
    topKmh: 100, accel: 4.6, brake: 10.5, grip: 7.5, steerMax: 0.5, wheels: 4,
  },
  {
    id: 'taxi', en: 'City Cab', bn: 'সিটি ক্যাব', tagEn: 'Yellow cab, always on duty', tagBn: 'হলুদ ক্যাব, সবসময় প্রস্তুত',
    style: 'taxi', engine: 'petrol', colour: '#f7c81c',
    length: 4.6, width: 1.78, height: 1.6, wheelbase: 2.7, wheelRadius: 0.32,
    topKmh: 110, accel: 6, brake: 12, grip: 9, steerMax: 0.56, wheels: 4,
  },
  {
    id: 'cng', en: 'CNG Auto-rickshaw', bn: 'সিএনজি অটোরিকশা', tagEn: 'Three wheels, tight turns', tagBn: 'তিন চাকা, ছোট বাঁক',
    style: 'cng', engine: 'cng', colour: '#2e9a57',
    length: 2.6, width: 1.35, height: 1.75, wheelbase: 1.85, wheelRadius: 0.27,
    topKmh: 62, accel: 4.2, brake: 9.5, grip: 6.5, steerMax: 0.85, wheels: 3,
  },
  {
    id: 'pod', en: 'Electric Pod', bn: 'ইলেকট্রিক পড', tagEn: 'Silent and instantly quick', tagBn: 'নিঃশব্দ, মুহূর্তেই দ্রুত',
    style: 'pod', engine: 'ev', colour: '#4fd1c5',
    length: 3.4, width: 1.75, height: 1.42, wheelbase: 2.3, wheelRadius: 0.31,
    topKmh: 140, accel: 10.5, brake: 13, grip: 10, steerMax: 0.6, wheels: 4,
  },
];

export const carById = (id: string): CarSpec | undefined => CARS.find((c) => c.id === id);

export const DEFAULT_CAR_ID = 'sedan';

/** Paint choices in the garage. */
export const CAR_COLOURS: readonly { id: string; en: string; bn: string; hex: string }[] = [
  { id: 'red', en: 'Red', bn: 'লাল', hex: '#d63a2f' },
  { id: 'blue', en: 'Blue', bn: 'নীল', hex: '#2d6fd6' },
  { id: 'white', en: 'White', bn: 'সাদা', hex: '#eceff1' },
  { id: 'black', en: 'Black', bn: 'কালো', hex: '#1b1d22' },
  { id: 'silver', en: 'Silver', bn: 'রুপালি', hex: '#aab2bb' },
  { id: 'green', en: 'Green', bn: 'সবুজ', hex: '#2e9a57' },
  { id: 'yellow', en: 'Yellow', bn: 'হলুদ', hex: '#f7c81c' },
  { id: 'orange', en: 'Orange', bn: 'কমলা', hex: '#ef7d22' },
];

/** What a spec means in m/s. */
export const topSpeed = (c: Pick<CarSpec, 'topKmh'>): number => c.topKmh / 3.6;
