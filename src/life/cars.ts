/**
 * Stage F: Showroom pricing & owned-car helpers (play coin UC only).
 */
import { CARS, type CarSpec } from '../config/cars';

export const SHOWROOM_PRICES: Record<string, number> = {
  cng: 600,
  hatch: 1200,
  sedan: 1850,
  taxi: 2100,
  van: 2600,
  pickup: 3200,
  suv: 3800,
  pod: 4400,
  coupe: 5800,
  super: 9500,
};

export interface OwnedCar {
  carId: string;
  plate: string;
  colour: string;
  boughtAt: number;
}

export function carPrice(carId: string): number {
  return SHOWROOM_PRICES[carId] ?? 2000;
}

export function generatePlate(seed?: string): string {
  const prefixes = ['DHK', 'CTY', 'UDP', 'RVS', 'SKL'];
  const p = seed
    ? prefixes[Math.abs(seed.split('').reduce((a, c) => a + c.charCodeAt(0), 0)) % prefixes.length]
    : prefixes[Math.floor(Math.random() * prefixes.length)];
  const num = seed
    ? 1000 + (Math.abs(seed.split('').reduce((a, c) => a * 31 + c.charCodeAt(0), 7)) % 8999)
    : 1000 + Math.floor(Math.random() * 8999);
  return `${p}-${num}`;
}

export function showroomCatalog(): { spec: CarSpec; price: number }[] {
  return CARS.map((spec) => ({ spec, price: carPrice(spec.id) }));
}
