import type { AvatarLook } from '../life/config';

export interface PlayerProfile extends AvatarLook {
  userId: string;
  displayName: string;
  isGuest: boolean;
  createdAt: string;
}

export interface LifeLedgerEntry {
  id: string;
  bucket: 'cash' | 'bank';
  amount: number;
  balanceAfter: number;
  kind: 'start' | 'deposit' | 'withdraw' | 'transfer_in' | 'transfer_out' | 'drop_cash' | 'pickup_cash';
  ref: string;
  at: string;
}

export interface LifeState {
  signedIn: boolean;
  userId: string;
  email: string | null;
  profile: PlayerProfile | null;
  cash: number;
  bank: number;
  energy: number;
  xp: number;
  earnedToday: number;
  jobId: string | null;
  jobFilled: Record<string, number>;
  ledger: LifeLedgerEntry[];
  citizens: Pick<PlayerProfile, 'userId' | 'displayName' | 'skin' | 'hair' | 'shirt' | 'build'>[];
}

export type LifeErrorCode =
  | 'offline'
  | 'bad_input'
  | 'profanity'
  | 'has_profile'
  | 'no_profile'
  | 'name_taken'
  | 'funds'
  | 'cap'
  | 'max_transfer'
  | 'not_found'
  | 'no_vacancy'
  | 'level_low'
  | 'no_job'
  | 'no_energy';

export class LifeError extends Error {
  constructor(readonly code: LifeErrorCode, message: string = code) {
    super(message);
  }
}

export interface LifeBackend {
  readonly kind: 'supabase' | 'local' | 'offline';
  readonly ready: Promise<void>;
  state(): Promise<LifeState>;
  signInWithGoogle(): Promise<void>;
  signInWithEmail(email: string): Promise<void>;
  signInAsGuest(): Promise<void>;
  signOut(): Promise<void>;
  createProfile(displayName: string, look: AvatarLook, isGuest: boolean): Promise<void>;
  setAppearance(look: AvatarLook): Promise<void>;
  deposit(amount: number): Promise<void>;
  withdraw(amount: number): Promise<void>;
  transfer(toDisplayName: string, amount: number): Promise<void>;
  dropCashBag(x: number, y: number, z: number): Promise<void>;
  applyJob?(jobId: string): Promise<void>;
  quitJob?(): Promise<void>;
  completeShift?(): Promise<{ paid: number; xpGain: number }>;
  restEnergy?(): Promise<number>;
  /** Takes rent out of the bank balance. Throws LifeError('funds') if it cannot be paid. */
  payRent?(amount: number, ref: string): Promise<void>;
  // Stage H: live Supabase RPCs for Wardrobe, Housing, Police, and Freelance Gigs.
  buyWardrobeItem?(itemId: string): Promise<void>;
  rentApartment?(unitId: string): Promise<void>;
  endLease?(): Promise<void>;
  fileComplaint?(kind: 'pickpocket' | 'stolen_car', location: string, details: string): Promise<string>;
  claimCase?(caseId: string): Promise<void>;
  closeCase?(caseId: string): Promise<void>;
  postGig?(title: string, category: string, price: number): Promise<string>;
  takeGig?(gigId: string): Promise<void>;
  releaseGigEscrow?(gigId: string): Promise<void>;
  subscribe(cb: () => void): () => void;
}
