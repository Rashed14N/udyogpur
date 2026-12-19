/**
 * The 30 building types a rented plot can have (six families of five models), the default type,
 * and what changing a plot's type costs. Pure data and arithmetic: the page, the local backend and
 * the SQL (generated into supabase/schema.sql by npm run db:sql) all use these numbers.
 *
 * Families 1–5 are the city's styles (one to four floors). The Super Mall is a tall shopping mall
 * in the style of Bangladesh's, from 6 to 15 floors.
 */
import type { Plot } from '../config/cityPlan';
import { rentFor, type Space } from './catalog';
import { monthsLeft } from './time';

export type FamilyId = 'glass' | 'brick' | 'workshop' | 'bazaar' | 'eco' | 'mall';

export interface BuildingType {
  id: string;
  family: FamilyId;
  model: 1 | 2 | 3 | 4 | 5;
  en: string;
  bn: string;
  /** 1–4 for the five styles, 6–15 for the Super Mall. */
  floors: number;
  /** Metres: w along the street, d into the plot. */
  footprint: { w: number; d: number };
  /** One-off construction fee, in UC. */
  fee: number;
  rentMultiplier: number;
}

export const FAMILIES: readonly { id: FamilyId; en: string; bn: string }[] = [
  { id: 'glass', en: 'Glass Office', bn: 'গ্লাস অফিস' },
  { id: 'brick', en: 'Brick Heritage', bn: 'ইটের ঐতিহ্য' },
  { id: 'workshop', en: 'Workshop', bn: 'কারখানা' },
  { id: 'bazaar', en: 'Bazaar Shophouse', bn: 'বাজার দোকানবাড়ি' },
  { id: 'eco', en: 'Green Eco', bn: 'সবুজ ইকো' },
  { id: 'mall', en: 'Super Mall', bn: 'সুপার মল' },
];

/** [floors, w, d] for models 1 to 5, small to large. */
const SHAPES: Record<FamilyId, [number, number, number][]> = {
  glass: [[1, 16, 14], [2, 20, 16], [2, 24, 18], [3, 28, 20], [4, 32, 24]],
  brick: [[1, 18, 14], [2, 20, 16], [2, 24, 18], [3, 28, 20], [3, 32, 24]],
  workshop: [[1, 24, 16], [1, 28, 18], [1, 32, 20], [2, 36, 22], [2, 40, 24]],
  bazaar: [[2, 12, 20], [2, 14, 22], [3, 16, 24], [3, 18, 26], [4, 20, 30]],
  eco: [[1, 16, 14], [2, 20, 16], [2, 24, 18], [3, 28, 20], [4, 32, 24]],
  mall: [[6, 28, 22], [8, 32, 24], [10, 34, 26], [12, 36, 28], [15, 40, 32]],
};

/** The model number sets the price, in every family. */
const MULTIPLIERS = [0.8, 1.0, 1.2, 1.4, 1.6] as const;
const FEES = [0, 500, 1200, 2000, 3000] as const;
const BN_DIGITS = '০১২৩৪৫৬৭৮৯';

export const BUILDING_TYPES: readonly BuildingType[] = FAMILIES.flatMap((f) =>
  SHAPES[f.id].map(([floors, w, d], i): BuildingType => {
    const model = (i + 1) as BuildingType['model'];
    return {
      id: `${f.id}-${model}`,
      family: f.id,
      model,
      en: `${f.en} ${model}`,
      bn: `${f.bn} ${BN_DIGITS[model]}`,
      floors,
      footprint: { w, d },
      fee: FEES[i],
      rentMultiplier: MULTIPLIERS[i],
    };
  }),
);

export const DEFAULT_TYPE_ID = 'glass-2';

/** Main Street's places keep the old two-storey shell: not one of the 30, and never chosen. */
export const MAIN_STREET_SHELL: BuildingType = {
  id: 'main-street-shell',
  family: 'glass',
  model: 2,
  en: 'Main Street shop',
  bn: 'মেইন স্ট্রিটের দোকান',
  floors: 2,
  footprint: { w: 20, d: 16 },
  fee: 0,
  rentMultiplier: 1,
};

/** The yard left free on every side of a building, in a 48 × 40 plot. */
export const YARD = 4;
export const MAX_FOOTPRINT = { w: 48 - 2 * YARD, d: 40 - 2 * YARD } as const;

export const typeById = (id: string): BuildingType | undefined => BUILDING_TYPES.find((t) => t.id === id);

/** What a plot looks like: the shell on Main Street, else its chosen type, else the default. */
export function typeForPlot(plot: Pick<Plot, 'street' | 'typeId'>): BuildingType {
  if (plot.street) return MAIN_STREET_SHELL;
  return (plot.typeId ? typeById(plot.typeId) : undefined) ?? typeById(DEFAULT_TYPE_ID)!;
}

export type TypeChange =
  | { ok: true; fee: number; newRent: number; newDeposit: number; depositDiff: number; rentDiff: number; monthsLeft: number; total: number }
  | { ok: false; code: 'floors' | 'bad_input' };

/**
 * What changing a plot's type costs the startup that holds it: the construction fee, plus the
 * difference in deposit, plus the difference in rent for the whole months left (a part month counts
 * as a whole one). A negative total is a refund. The same rule runs in the database.
 */
export function quoteTypeChange(a: { street: boolean; space: Space; from: BuildingType; to: BuildingType; rent: number; deposit: number; ends: string; today: string }): TypeChange {
  if (a.to.id === a.from.id) return { ok: false, code: 'bad_input' };
  if (a.space !== 'whole' && Number(a.space.slice(6)) >= a.to.floors) return { ok: false, code: 'floors' };
  const newRent = rentFor({ street: a.street }, a.to, a.space);
  const left = monthsLeft(a.today, a.ends);
  const depositDiff = newRent - a.deposit;
  const rentDiff = (newRent - a.rent) * left;
  return { ok: true, fee: a.to.fee, newRent, newDeposit: newRent, depositDiff, rentDiff, monthsLeft: left, total: a.to.fee + depositDiff + rentDiff };
}

export interface PickerInput {
  startup: boolean;
  /** The visitor's booking (null: none). */
  booking: { space: Space; rent: number; deposit: number; ends: string } | null;
  /** The booked plot (null with no booking). */
  plot: Pick<Plot, 'street' | 'typeId'> | null;
  /** Another startup also has a space on the plot. */
  others: boolean;
  today: string;
  balance: number;
  /** The type the visitor has selected, if any. */
  typeId?: string;
}

export interface PickerState {
  kind: 'no_startup' | 'no_space' | 'locked' | 'ok';
  /** The plot's type right now. */
  current?: BuildingType;
  quote?: TypeChange;
  /** Types that cannot be chosen, with the reason. */
  disabled: Record<string, 'current' | 'floors'>;
  /** Coins missing for the quote's total (only when positive). */
  short?: number;
}

/** What the "Choose your building" counter shows, as data (the panel only draws it). */
export function pickerState(a: PickerInput): PickerState {
  const none: PickerState = { kind: 'ok', disabled: {} };
  if (!a.startup) return { ...none, kind: 'no_startup' };
  if (!a.booking || !a.plot || a.plot.street) return { ...none, kind: 'no_space' };
  const current = typeForPlot(a.plot);
  if (a.others) return { ...none, kind: 'locked', current };
  const disabled: PickerState['disabled'] = {};
  const floor = a.booking.space === 'whole' ? 0 : Number(a.booking.space.slice(6));
  for (const t of BUILDING_TYPES) {
    if (t.id === current.id) disabled[t.id] = 'current';
    else if (floor >= t.floors) disabled[t.id] = 'floors';
  }
  const state: PickerState = { kind: 'ok', current, disabled };
  const to = a.typeId ? typeById(a.typeId) : undefined;
  if (to && !disabled[to.id]) {
    state.quote = quoteTypeChange({ street: false, space: a.booking.space, from: current, to, rent: a.booking.rent, deposit: a.booking.deposit, ends: a.booking.ends, today: a.today });
    if (state.quote.ok && state.quote.total > a.balance) state.short = state.quote.total - a.balance;
  }
  return state;
}
