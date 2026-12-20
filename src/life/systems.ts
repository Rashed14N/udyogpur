/**
 * Stage 5 (Housing), Stage 8 (Police & Crime), and Stage 9 (Freelance Escrow)
 * pure rules and seeded city data. Shared by Phone UI, backends, and unit tests.
 */

import { APT_UNITS } from '../housing/aptCatalog';

// =============================================================================
// Stage 5: Apartments & Daily Rent
// =============================================================================
export interface ApartmentUnit {
  id: string;
  building: string;
  floor: number;
  dailyRent: number;
  hasGarage: boolean;
  size: 'Studio' | '1BR' | '2BR' | '3BR' | 'Penthouse';
}

const LEGACY_APARTMENTS: readonly ApartmentUnit[] = [
  { id: 'apt-r101', building: 'Riverside Flats', floor: 1, dailyRent: 45, hasGarage: false, size: 'Studio' },
  { id: 'apt-r204', building: 'Riverside Flats', floor: 2, dailyRent: 75, hasGarage: true, size: '1BR' },
  { id: 'apt-o102', building: 'Old Town Court', floor: 1, dailyRent: 40, hasGarage: false, size: 'Studio' },
  { id: 'apt-s401', building: 'Skyline Residences', floor: 4, dailyRent: 140, hasGarage: true, size: '2BR' },
  { id: 'apt-g105', building: 'Green Meadows Apt', floor: 1, dailyRent: 55, hasGarage: true, size: '1BR' },
];

/** The five classic flats first (ids and prices unchanged), then every flat of the 20 walk-in buildings. */
export const APARTMENTS: readonly ApartmentUnit[] = [
  ...LEGACY_APARTMENTS,
  ...APT_UNITS.map((u): ApartmentUnit => ({ id: u.id, building: u.building, floor: u.floor, dailyRent: u.dailyRent, hasGarage: u.hasGarage, size: u.size as ApartmentUnit['size'] })),
];

export const apartmentDeposit = (dailyRent: number): number => dailyRent * 2;

export function canRentApartment(
  unit: ApartmentUnit,
  bankBalance: number,
  currentUnitId: string | null,
): { ok: true; deposit: number; totalDue: number } | { ok: false; code: 'has_home' | 'funds' } {
  if (currentUnitId) return { ok: false, code: 'has_home' };
  const deposit = apartmentDeposit(unit.dailyRent);
  const totalDue = deposit + unit.dailyRent;
  if (bankBalance < totalDue) return { ok: false, code: 'funds' };
  return { ok: true, deposit, totalDue };
}

// =============================================================================
// Stage 8: Crime Limits, Complaints & Police Investigation
// =============================================================================
export const CRIME_LIMITS = {
  MIN_STEAL_RATIO: 0.1,
  MAX_STEAL_RATIO: 0.25,
  MAX_STEAL_UC: 400,
  VICTIM_COOLDOWN_MS: 60 * 60 * 1000, // 1 hour
  JAIL_MINUTES: 3,
} as const;

export interface PoliceCase {
  id: string;
  reporterName: string;
  kind: 'pickpocket' | 'stolen_car';
  location: string;
  details: string;
  status: 'open' | 'investigating' | 'closed';
  claimedBy: string | null;
  createdAt: number;
}

export function calcStealAmount(victimCash: number, ratio = 0.15): number {
  if (victimCash <= 0) return 0;
  const clamped = Math.max(CRIME_LIMITS.MIN_STEAL_RATIO, Math.min(CRIME_LIMITS.MAX_STEAL_RATIO, ratio));
  return Math.min(CRIME_LIMITS.MAX_STEAL_UC, Math.floor(victimCash * clamped));
}

export function canPickpocket(lastRobbedAtMs: number | null, nowMs: number, inSafeZone: boolean): boolean {
  if (inSafeZone) return false;
  if (lastRobbedAtMs === null) return true;
  return nowMs - lastRobbedAtMs >= CRIME_LIMITS.VICTIM_COOLDOWN_MS;
}

export const SEEDED_CASES: readonly PoliceCase[] = [
  {
    id: 'CASE-101',
    reporterName: 'Nadia Rahman',
    kind: 'pickpocket',
    location: 'Bazaar Quarter',
    details: 'Lost 120 UC near supermarket entrance.',
    status: 'open',
    claimedBy: null,
    createdAt: Date.now() - 180000,
  },
  {
    id: 'CASE-102',
    reporterName: 'Karim Uddin',
    kind: 'stolen_car',
    location: 'Main Street',
    details: 'Blue sedan parked unlocked near cafe.',
    status: 'open',
    claimedBy: null,
    createdAt: Date.now() - 420000,
  },
];

// =============================================================================
// Stage 9: Freelance Market & Escrow
// =============================================================================
export interface FreelanceGig {
  id: string;
  title: string;
  category: 'Design' | 'Delivery' | 'Writing' | 'Repair' | 'Translation';
  posterName: string;
  price: number;
  escrowHeld: boolean;
  takenBy: string | null;
  status: 'open' | 'in_progress' | 'completed';
}

export const SEEDED_GIGS: readonly FreelanceGig[] = [
  { id: 'gig-1', title: 'Design a shop logo', category: 'Design', posterName: 'Karim Uddin', price: 180, escrowHeld: true, takenBy: null, status: 'open' },
  { id: 'gig-2', title: 'Deliver parcel to Riverside', category: 'Delivery', posterName: 'Nadia Rahman', price: 95, escrowHeld: true, takenBy: null, status: 'open' },
  { id: 'gig-3', title: 'Translate flyer to English', category: 'Translation', posterName: 'City Daily', price: 140, escrowHeld: true, takenBy: null, status: 'open' },
  { id: 'gig-4', title: 'Tune engine at Dock Garage', category: 'Repair', posterName: 'Harbour Docks', price: 220, escrowHeld: true, takenBy: null, status: 'open' },
];

export function canPostGig(price: number, bankBalance: number): { ok: true } | { ok: false; code: 'bad_input' | 'funds' } {
  if (!Number.isInteger(price) || price < 20 || price > 5000) return { ok: false, code: 'bad_input' };
  if (bankBalance < price) return { ok: false, code: 'funds' };
  return { ok: true };
}
