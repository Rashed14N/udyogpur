/**
 * Data-driven catalog of 28 City Life jobs (~247 total slots).
 * 100 NPC citizens occupy 100 slots at launch, leaving ~147 open vacancies.
 * Pure rules and math — shared by LocalLifeBackend, UI, and unit tests.
 */

export type JobCategory =
  | 'Retail'
  | 'Food'
  | 'Transport'
  | 'Services'
  | 'Trades'
  | 'Health'
  | 'Office'
  | 'Tech'
  | 'Public';

export interface JobDef {
  id: string;
  title: string;
  category: JobCategory;
  employer: string;
  /** Pay per completed shift (before daily-band scaling), in UC. */
  pay: number;
  /** Shift length in real seconds (shorter in demo/local, tunable from config). */
  shiftSec: number;
  /** Energy spent per shift. */
  energyCost: number;
  /** Total shared vacancies across all players + NPCs. */
  slots: number;
  /** Minimum city standing level required to apply. */
  minLevel: number;
  /** Whether a driving licence is required. */
  needsLicence?: boolean;
  /** Whether this is the special police role. */
  isPolice?: boolean;
  /** Accent colour for job cards. */
  color: string;
}

export const ENERGY_MAX = 100;
export const DAILY_FULL_RATE_BAND = 1200;
export const OVER_BAND_RATE = 0.5;
export const SHIFTS_PER_HOUR_CAP = 6;

export const JOBS: readonly JobDef[] = [
  // Retail (3) — 30 slots
  { id: 'cashier', title: 'Cashier', category: 'Retail', employer: 'Bazaar Supermarket', pay: 120, shiftSec: 600, energyCost: 15, slots: 12, minLevel: 1, color: '#0f766e' },
  { id: 'shop_assistant', title: 'Shop Assistant', category: 'Retail', employer: 'Super Mall', pay: 130, shiftSec: 600, energyCost: 15, slots: 10, minLevel: 1, color: '#14b8a6' },
  { id: 'market_vendor', title: 'Market Vendor', category: 'Retail', employer: 'Bazaar Quarter', pay: 115, shiftSec: 600, energyCost: 15, slots: 8, minLevel: 1, color: '#f59e0b' },

  // Food (3) — 28 slots
  { id: 'barista', title: 'Barista', category: 'Food', employer: 'Riverside Cafe', pay: 135, shiftSec: 600, energyCost: 15, slots: 10, minLevel: 1, color: '#b45309' },
  { id: 'cook', title: 'Cook', category: 'Food', employer: 'City Food Court', pay: 160, shiftSec: 600, energyCost: 15, slots: 8, minLevel: 1, color: '#ea580c' },
  { id: 'waiter', title: 'Waiter', category: 'Food', employer: 'Riverside Bistro', pay: 125, shiftSec: 600, energyCost: 15, slots: 10, minLevel: 1, color: '#d97706' },

  // Transport (4) — 36 slots
  { id: 'delivery_rider', title: 'Delivery Rider', category: 'Transport', employer: 'Harbour Docks', pay: 150, shiftSec: 600, energyCost: 15, slots: 12, minLevel: 1, color: '#0284c7' },
  { id: 'courier', title: 'Parcel Courier', category: 'Transport', employer: 'City Courier Hub', pay: 155, shiftSec: 600, energyCost: 15, slots: 10, minLevel: 1, color: '#0ea5e9' },
  { id: 'taxi_driver', title: 'Taxi Driver', category: 'Transport', employer: 'Main Taxi Stand', pay: 190, shiftSec: 600, energyCost: 15, slots: 8, minLevel: 2, needsLicence: true, color: '#eab308' },
  { id: 'bus_driver', title: 'Bus Driver', category: 'Transport', employer: 'Central Transit', pay: 210, shiftSec: 600, energyCost: 15, slots: 6, minLevel: 2, needsLicence: true, color: '#ca8a04' },

  // Services (4) — 30 slots
  { id: 'security_guard', title: 'Security Guard', category: 'Services', employer: 'City Security', pay: 140, shiftSec: 600, energyCost: 15, slots: 10, minLevel: 1, color: '#334155' },
  { id: 'cleaner', title: 'Cleaner', category: 'Services', employer: 'Town Hall', pay: 110, shiftSec: 600, energyCost: 15, slots: 10, minLevel: 1, color: '#64748b' },
  { id: 'barber', title: 'Barber', category: 'Services', employer: 'Main Street Salon', pay: 145, shiftSec: 600, energyCost: 15, slots: 5, minLevel: 1, color: '#be185d' },
  { id: 'tailor', title: 'Tailor', category: 'Services', employer: 'Old Town Atelier', pay: 155, shiftSec: 600, energyCost: 15, slots: 5, minLevel: 1, color: '#9d174d' },

  // Trades (4) — 34 slots
  { id: 'construction', title: 'Construction Worker', category: 'Trades', employer: 'City Builders', pay: 175, shiftSec: 600, energyCost: 15, slots: 12, minLevel: 1, color: '#c2410c' },
  { id: 'mechanic', title: 'Mechanic', category: 'Trades', employer: 'Dock Garage', pay: 195, shiftSec: 600, energyCost: 15, slots: 8, minLevel: 1, color: '#475569' },
  { id: 'electrician', title: 'Electrician', category: 'Trades', employer: 'Power Works', pay: 200, shiftSec: 600, energyCost: 15, slots: 7, minLevel: 2, color: '#facc15' },
  { id: 'plumber', title: 'Plumber', category: 'Trades', employer: 'Water Works', pay: 185, shiftSec: 600, energyCost: 15, slots: 7, minLevel: 1, color: '#0369a1' },

  // Health (3) — 21 slots
  { id: 'nurse', title: 'Nurse', category: 'Health', employer: 'City Hospital', pay: 220, shiftSec: 600, energyCost: 15, slots: 9, minLevel: 2, color: '#06b6d4' },
  { id: 'pharmacist', title: 'Pharmacist', category: 'Health', employer: 'Central Pharmacy', pay: 215, shiftSec: 600, energyCost: 15, slots: 6, minLevel: 2, color: '#0891b2' },
  { id: 'doctor', title: 'Doctor', category: 'Health', employer: 'City Hospital', pay: 300, shiftSec: 600, energyCost: 15, slots: 6, minLevel: 4, color: '#0e7490' },

  // Office (4) — 32 slots
  { id: 'bank_teller', title: 'Bank Teller', category: 'Office', employer: 'City Bank', pay: 195, shiftSec: 600, energyCost: 15, slots: 8, minLevel: 2, color: '#1d4ed8' },
  { id: 'office_clerk', title: 'Office Clerk', category: 'Office', employer: 'Skyline Tower', pay: 165, shiftSec: 600, energyCost: 15, slots: 12, minLevel: 1, color: '#3b82f6' },
  { id: 'journalist', title: 'Journalist', category: 'Office', employer: 'City Daily', pay: 205, shiftSec: 600, energyCost: 15, slots: 6, minLevel: 2, color: '#6366f1' },
  { id: 'architect', title: 'Architect', category: 'Office', employer: 'Town Hall Studio', pay: 260, shiftSec: 600, energyCost: 15, slots: 6, minLevel: 3, color: '#8b5cf6' },

  // Tech (1) — 12 slots
  { id: 'developer', title: 'Software Developer', category: 'Tech', employer: 'Innovation Park', pay: 280, shiftSec: 600, energyCost: 15, slots: 12, minLevel: 2, color: '#7c3aed' },

  // Public (2) — 24 slots (including Police!)
  { id: 'teacher', title: 'Teacher', category: 'Public', employer: 'Scholars School', pay: 210, shiftSec: 600, energyCost: 15, slots: 10, minLevel: 2, color: '#16a34a' },
  { id: 'police', title: 'Police Officer', category: 'Public', employer: 'Police HQ', pay: 260, shiftSec: 600, energyCost: 15, slots: 14, minLevel: 2, isPolice: true, color: '#1e3a8a' },
];

export const TOTAL_JOB_SLOTS = JOBS.reduce((sum, j) => sum + j.slots, 0);

export const jobById = (id: string): JobDef | undefined => JOBS.find((j) => j.id === id);

/** Compute shift pay respecting the daily full-rate earning band (1,200 UC/day). */
export function calculateShiftPay(basePay: number, earnedToday: number): number {
  if (earnedToday >= DAILY_FULL_RATE_BAND) {
    return Math.round(basePay * OVER_BAND_RATE);
  }
  const fullLeft = DAILY_FULL_RATE_BAND - earnedToday;
  if (basePay <= fullLeft) return basePay;
  const over = basePay - fullLeft;
  return Math.round(fullLeft + over * OVER_BAND_RATE);
}

/** Standing level from total XP (100 XP per level, starts at level 1). */
export const levelFromXp = (xp: number): number => Math.max(1, Math.floor(Math.max(0, xp) / 100) + 1);
