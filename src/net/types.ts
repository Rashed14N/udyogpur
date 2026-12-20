/**
 * What the City Center talks to. Two implementations follow the same rules:
 *  - SupabaseBackend: the real, shared one (rules run in the database, supabase/schema.sql);
 *  - LocalBackend: in memory, for tests and development (?backend=local).
 */
import type { AgreementSnapshot } from '../economy/agreement';
import type { Space } from '../economy/catalog';
import type { FloorPlan, RoomSpec } from '../economy/rooms';
import type { StatementFilter, StatementPage } from '../economy/statement';

export type { FloorPlan, RoomSpec };

export interface Startup {
  id: string;
  nameEn: string;
  nameBn: string;
  sector: string;
  founder: string;
  colour: string;
  monogram: string;
  createdAt: string;
}

export interface Booking {
  id: string;
  startupId: string;
  plotId: string;
  space: Space;
  starts: string;
  ends: string;
  rent: number;
  deposit: number;
  agreementNo: string;
}

export interface Order {
  id: string;
  startupId: string;
  itemId: string;
  qty: number;
  price: number;
  createdAt: string;
}

export interface ServiceBooking {
  serviceId: string;
  day: string;
  slot: number;
  startupId: string;
}

export interface LedgerEntry {
  amount: number;
  balanceAfter: number;
  kind: 'welcome' | 'daily' | 'rent' | 'deposit' | 'refund' | 'buy' | 'service' | 'build';
  ref: string;
  at: string;
}

/** The building type chosen for a plot at the Admin Building. */
export interface PlotDesign {
  plotId: string;
  typeId: string;
}

/** The saved Office Studio preset for a startup (auto-saved to DB). */
export interface OfficeLayout {
  startupId: string;
  presetId: string;
  floor: 'wood' | 'tile';
  wallColor: string;
  dividerEnabled: boolean;
  updatedAt: string;
}

/** What everyone can see. */
export interface PublicState {
  startups: Startup[];
  /** Only bookings that are active today. */
  bookings: Booking[];
  orders: Order[];
  services: ServiceBooking[];
  /** Plots whose type was chosen; every other plot shows the default type. */
  designs: PlotDesign[];
  /** Saved room plans, one per planned floor. */
  plans: FloorPlan[];
  /** Saved Office Studio presets, one per startup. */
  officeLayouts?: OfficeLayout[];
  today: string;
}

/** What only this visitor can see. */
export interface MyState {
  userId: string;
  startup: Startup | null;
  balance: number;
  lastDaily: string | null;
  ledger: LedgerEntry[];
  agreements: AgreementSnapshot[];
  booking: Booking | null;
}

export interface RegisterInput {
  nameEn: string;
  nameBn: string;
  sector: string;
  founder: string;
  colour: string;
  monogram: string;
}

export type ErrorCode =
  | 'no_startup'
  | 'has_startup'
  | 'taken'
  | 'has_space'
  | 'no_space'
  | 'funds'
  | 'signature'
  | 'bad_input'
  | 'reserved'
  | 'already_claimed'
  | 'locked'
  | 'floors'
  | 'too_many'
  | 'too_big'
  | 'no_fit'
  | 'no_washroom'
  | 'offline';

export const ERROR_CODES: readonly ErrorCode[] = ['no_startup', 'has_startup', 'taken', 'has_space', 'no_space', 'funds', 'signature', 'bad_input', 'reserved', 'already_claimed', 'locked', 'floors', 'too_many', 'too_big', 'no_fit', 'no_washroom', 'offline'];

export class BackendError extends Error {
  constructor(readonly code: ErrorCode, message: string = code) {
    super(message);
  }
}

export interface Backend {
  readonly kind: 'supabase' | 'local' | 'offline';
  /** Resolves once signed in (or rejects with BackendError('offline')). */
  readonly ready: Promise<void>;
  publicState(): Promise<PublicState>;
  me(): Promise<MyState>;
  registerStartup(r: RegisterInput): Promise<void>;
  claimDaily(): Promise<number>;
  bookSpace(b: { plotId: string; space: Space; months: number; signedName: string }): Promise<AgreementSnapshot>;
  renewBooking(months: number, signedName: string): Promise<AgreementSnapshot>;
  endBooking(): Promise<void>;
  /** The only tenant of a plot picks its building type, paying (or getting back) the difference. */
  chooseBuildingType(plotId: string, typeId: string): Promise<void>;
  /** A tenant of that floor designs its rooms, paying for rooms new or changed in kind or size. */
  saveFloorPlan(plotId: string, floor: number, rooms: RoomSpec[]): Promise<void>;
  /** Saves the startup's chosen 3D Office Studio preset automatically (optional for offline stubs). */
  saveOfficeLayout?(presetId: string, floor: 'wood' | 'tile', wallColor: string, dividerEnabled: boolean): Promise<void>;
  buyItem(itemId: string, qty: number): Promise<void>;
  bookService(serviceId: string, day: string, slot: number): Promise<void>;
  /** The visitor's whole ledger, filtered and paged (the Bank's statement). */
  statement(filter: StatementFilter, page: number): Promise<StatementPage>;
  /** Called whenever the public state may have changed (any visitor). Returns an unsubscribe. */
  subscribe(cb: () => void): () => void;
}

/** Names must match after trimming, squeezing spaces and ignoring case. */
export const sameName = (a: string, b: string): boolean => {
  const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLocaleLowerCase();
  return norm(a) !== '' && norm(a) === norm(b);
};
