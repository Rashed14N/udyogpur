import { LIFE_CONFIG, type AvatarLook } from '../life/config';
import { ENERGY_MAX, calculateShiftPay, jobById, levelFromXp } from '../life/jobs';
import { npcFilledCounts } from '../life/npcs';
import { normalizeAvatar, validateDisplayName } from '../life/profile';
import { calcDeposit, calcTransfer, calcWithdraw } from '../life/wallet';
import { LifeError, type LifeBackend, type LifeLedgerEntry, type LifeState, type PlayerProfile } from './lifeTypes';

const STORAGE_KEY = 'city-life-local.v2';

interface LocalDb {
  signedIn: boolean;
  userId: string;
  profiles: Record<string, PlayerProfile>;
  wallets: Record<string, { cash: number; bank: number }>;
  progress: Record<string, { energy: number; xp: number; earnedToday: number; jobId: string | null }>;
  ledger: Record<string, LifeLedgerEntry[]>;
  seq: number;
}

function seedDb(): LocalDb {
  const now = new Date().toISOString();
  return {
    signedIn: false,
    userId: 'local-player-1',
    profiles: {
      'npc-karim': {
        userId: 'npc-karim',
        displayName: 'Karim Uddin',
        skin: '#b4784d',
        hair: '#1c1917',
        shirt: '#2563eb',
        build: 'regular',
        isGuest: false,
        createdAt: now,
      },
      'npc-nadia': {
        userId: 'npc-nadia',
        displayName: 'Nadia Rahman',
        skin: '#e8b992',
        hair: '#3f2e21',
        shirt: '#dc2626',
        build: 'slim',
        isGuest: false,
        createdAt: now,
      },
    },
    wallets: {
      'npc-karim': { cash: 150, bank: 800 },
      'npc-nadia': { cash: 90, bank: 1200 },
    },
    progress: {},
    ledger: {},
    seq: 1,
  };
}

function loadDb(): LocalDb {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as LocalDb;
      if (parsed && parsed.profiles && parsed.wallets) return parsed;
    }
  } catch {
    /* ignore */
  }
  return seedDb();
}

export class LocalLifeBackend implements LifeBackend {
  readonly kind = 'local' as const;
  readonly ready = Promise.resolve();
  private db: LocalDb;
  private readonly listeners = new Set<() => void>();

  constructor(private readonly persist = true) {
    this.db = persist ? loadDb() : seedDb();
  }

  private save(): void {
    if (!this.persist) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.db));
    } catch {
      /* ignore */
    }
  }

  private notify(): void {
    this.save();
    queueMicrotask(() => this.listeners.forEach((cb) => cb()));
  }

  private pushLedger(userId: string, entry: Omit<LifeLedgerEntry, 'id' | 'at'>): void {
    const list = this.db.ledger[userId] ?? [];
    list.unshift({ ...entry, id: `l${this.db.seq++}`, at: new Date().toISOString() });
    this.db.ledger[userId] = list.slice(0, 100);
  }

  private requireWallet(): { cash: number; bank: number } {
    const w = this.db.wallets[this.db.userId];
    if (!w) throw new LifeError('no_profile', 'Create your character first.');
    return w;
  }

  async state(): Promise<LifeState> {
    const profile = this.db.profiles[this.db.userId] ?? null;
    const w = this.db.wallets[this.db.userId] ?? { cash: 0, bank: 0 };
    if (!this.db.progress) this.db.progress = {};
    const prog = this.db.progress[this.db.userId] ?? { energy: ENERGY_MAX, xp: 0, earnedToday: 0, jobId: null };
    const filled = npcFilledCounts();
    for (const pr of Object.values(this.db.progress)) {
      if (pr.jobId) filled[pr.jobId] = (filled[pr.jobId] ?? 0) + 1;
    }
    return {
      signedIn: this.db.signedIn,
      userId: this.db.userId,
      email: this.db.signedIn ? 'local@citylife.dev' : null,
      profile: profile ? { ...profile } : null,
      cash: w.cash,
      bank: w.bank,
      energy: prog.energy,
      xp: prog.xp,
      earnedToday: prog.earnedToday,
      jobId: prog.jobId,
      jobFilled: filled,
      ledger: [...(this.db.ledger[this.db.userId] ?? [])],
      citizens: Object.values(this.db.profiles).map((p) => ({
        userId: p.userId,
        displayName: p.displayName,
        skin: p.skin,
        hair: p.hair,
        shirt: p.shirt,
        build: p.build,
      })),
    };
  }

  async signInWithGoogle(): Promise<void> {
    this.db.signedIn = true;
    this.notify();
  }

  async signInWithEmail(_email: string): Promise<void> {
    this.db.signedIn = true;
    this.notify();
  }

  async signInAsGuest(): Promise<void> {
    this.db.signedIn = true;
    this.notify();
  }

  async signOut(): Promise<void> {
    this.db.signedIn = false;
    this.notify();
  }

  async createProfile(displayName: string, look: AvatarLook, isGuest: boolean): Promise<void> {
    const v = validateDisplayName(displayName);
    if (!v.ok) throw new LifeError(v.code, v.message);
    if (this.db.profiles[this.db.userId]) throw new LifeError('has_profile', 'Profile already exists.');
    const taken = Object.values(this.db.profiles).some((p) => p.displayName.toLowerCase() === v.name.toLowerCase());
    if (taken) throw new LifeError('name_taken', 'That display name is already taken.');

    const av = normalizeAvatar(look);
    this.db.profiles[this.db.userId] = {
      userId: this.db.userId,
      displayName: v.name,
      ...av,
      isGuest,
      createdAt: new Date().toISOString(),
    };
    this.db.wallets[this.db.userId] = { cash: LIFE_CONFIG.START_CASH, bank: LIFE_CONFIG.START_BANK };
    this.pushLedger(this.db.userId, { bucket: 'cash', amount: LIFE_CONFIG.START_CASH, balanceAfter: LIFE_CONFIG.START_CASH, kind: 'start', ref: 'welcome' });
    this.pushLedger(this.db.userId, { bucket: 'bank', amount: LIFE_CONFIG.START_BANK, balanceAfter: LIFE_CONFIG.START_BANK, kind: 'start', ref: 'welcome' });
    this.db.signedIn = true;
    this.notify();
  }

  async setAppearance(look: AvatarLook): Promise<void> {
    const p = this.db.profiles[this.db.userId];
    if (!p) throw new LifeError('no_profile', 'Create your character first.');
    Object.assign(p, normalizeAvatar(look));
    this.notify();
  }

  async deposit(amount: number): Promise<void> {
    const w = this.requireWallet();
    const res = calcDeposit(w, amount);
    if (!res.ok) throw new LifeError(res.code);
    w.cash = res.next.cash;
    w.bank = res.next.bank;
    this.pushLedger(this.db.userId, { bucket: 'cash', amount: -res.amount, balanceAfter: w.cash, kind: 'deposit', ref: 'atm' });
    this.pushLedger(this.db.userId, { bucket: 'bank', amount: res.amount, balanceAfter: w.bank, kind: 'deposit', ref: 'atm' });
    this.notify();
  }

  async withdraw(amount: number): Promise<void> {
    const w = this.requireWallet();
    const res = calcWithdraw(w, amount);
    if (!res.ok) throw new LifeError(res.code);
    w.cash = res.next.cash;
    w.bank = res.next.bank;
    this.pushLedger(this.db.userId, { bucket: 'bank', amount: -res.amount, balanceAfter: w.bank, kind: 'withdraw', ref: 'atm' });
    this.pushLedger(this.db.userId, { bucket: 'cash', amount: res.amount, balanceAfter: w.cash, kind: 'withdraw', ref: 'atm' });
    this.notify();
  }

  async transfer(toDisplayName: string, amount: number): Promise<void> {
    const w = this.requireWallet();
    const sender = this.db.profiles[this.db.userId];
    const targetName = toDisplayName.trim().toLowerCase();
    const target = Object.values(this.db.profiles).find(
      (p) => p.displayName.toLowerCase() === targetName && p.userId !== this.db.userId,
    );
    if (!target) throw new LifeError('not_found', 'Player not found.');
    const res = calcTransfer(w, amount);
    if (!res.ok) throw new LifeError(res.code);
    const tw = this.db.wallets[target.userId];
    w.bank = res.next.bank;
    tw.bank += res.amount;
    this.pushLedger(this.db.userId, { bucket: 'bank', amount: -res.amount, balanceAfter: w.bank, kind: 'transfer_out', ref: target.displayName });
    this.pushLedger(target.userId, { bucket: 'bank', amount: res.amount, balanceAfter: tw.bank, kind: 'transfer_in', ref: sender?.displayName ?? 'Player' });
    this.notify();
  }

  async dropCashBag(_x: number, _y: number, _z: number): Promise<void> {
    const w = this.db.wallets[this.db.userId];
    if (!w || w.cash <= 0) return;
    const dropped = w.cash;
    w.cash = 0;
    this.pushLedger(this.db.userId, { bucket: 'cash', amount: -dropped, balanceAfter: 0, kind: 'drop_cash', ref: 'left_game' });
    this.notify();
  }

  async applyJob(jobId: string): Promise<void> {
    this.requireWallet();
    const job = jobById(jobId);
    if (!job) throw new LifeError('bad_input', 'Job not found.');
    if (!this.db.progress) this.db.progress = {};
    const prog = this.db.progress[this.db.userId] ?? { energy: ENERGY_MAX, xp: 0, earnedToday: 0, jobId: null };
    const lvl = levelFromXp(prog.xp);
    if (lvl < job.minLevel) throw new LifeError('level_low', `Requires level ${job.minLevel} (you are level ${lvl}).`);
    const filled = npcFilledCounts()[job.id] ?? 0;
    const playerHeld = Object.entries(this.db.progress).filter(([id, p]) => id !== this.db.userId && p.jobId === job.id).length;
    if (filled + playerHeld >= job.slots) throw new LifeError('no_vacancy', 'No vacancies left for this job.');
    prog.jobId = job.id;
    this.db.progress[this.db.userId] = prog;
    this.notify();
  }

  async quitJob(): Promise<void> {
    this.requireWallet();
    if (!this.db.progress) this.db.progress = {};
    const prog = this.db.progress[this.db.userId];
    if (!prog || !prog.jobId) throw new LifeError('no_job', 'You do not have a job.');
    prog.jobId = null;
    this.notify();
  }

  async completeShift(): Promise<{ paid: number; xpGain: number }> {
    const w = this.requireWallet();
    if (!this.db.progress) this.db.progress = {};
    const prog = this.db.progress[this.db.userId];
    if (!prog || !prog.jobId) throw new LifeError('no_job', 'Apply for a job first.');
    const job = jobById(prog.jobId);
    if (!job) throw new LifeError('no_job', 'Job not found.');
    if (prog.energy < job.energyCost) throw new LifeError('no_energy', `Need ${job.energyCost} energy (you have ${prog.energy}).`);
    const paid = calculateShiftPay(job.pay, prog.earnedToday);
    const xpGain = 25;
    prog.energy -= job.energyCost;
    prog.earnedToday += paid;
    prog.xp += xpGain;
    w.bank += paid;
    this.pushLedger(this.db.userId, { bucket: 'bank', amount: paid, balanceAfter: w.bank, kind: 'transfer_in', ref: `shift:${job.id}` });
    this.notify();
    return { paid, xpGain };
  }

  async payRent(amount: number, ref: string): Promise<void> {
    const w = this.requireWallet();
    const a = Math.max(0, Math.floor(amount));
    if (w.bank < a) throw new LifeError('funds', 'Not enough in the bank for rent.');
    w.bank -= a;
    this.pushLedger(this.db.userId, { bucket: 'bank', amount: -a, balanceAfter: w.bank, kind: 'withdraw', ref });
    this.notify();
  }

  async restEnergy(): Promise<number> {
    this.requireWallet();
    if (!this.db.progress) this.db.progress = {};
    const prog = this.db.progress[this.db.userId] ?? { energy: ENERGY_MAX, xp: 0, earnedToday: 0, jobId: null };
    prog.energy = Math.min(ENERGY_MAX, prog.energy + 30);
    this.db.progress[this.db.userId] = prog;
    this.notify();
    return prog.energy;
  }

  subscribe(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }
}
