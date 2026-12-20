import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { AvatarLook } from '../life/config';
import { ENERGY_MAX, jobById } from '../life/jobs';
import { npcFilledCounts } from '../life/npcs';
import { validateDisplayName } from '../life/profile';
import { LocalLifeBackend } from './localLifeBackend';
import { LifeError, type LifeBackend, type LifeErrorCode, type LifeLedgerEntry, type LifeState, type PlayerProfile } from './lifeTypes';

const CODES: readonly LifeErrorCode[] = [
  'offline', 'bad_input', 'profanity', 'has_profile', 'no_profile', 'name_taken', 'funds', 'cap', 'max_transfer', 'not_found',
  'no_vacancy', 'level_low', 'no_job', 'no_energy',
];

type Row = Record<string, unknown>;
const str = (v: unknown) => (v == null ? '' : String(v));

function fail(err: { message?: string } | null | undefined): never {
  const msg = err?.message ?? 'offline';
  const code = (CODES as readonly string[]).includes(msg) ? (msg as LifeErrorCode) : 'offline';
  throw new LifeError(code, msg);
}

export class SupabaseLifeBackend implements LifeBackend {
  readonly kind = 'supabase' as const;
  readonly ready: Promise<void>;
  private readonly db: SupabaseClient;
  private readonly listeners = new Set<() => void>();

  constructor(url: string, anonKey: string) {
    this.db = createClient(url, anonKey, {
      auth: { persistSession: true, autoRefreshToken: true, storageKey: 'city-life-auth' },
    });
    this.ready = this.db.auth.getSession().then(() => undefined);
    this.db.auth.onAuthStateChange(() => this.listeners.forEach((cb) => cb()));
  }

  async state(): Promise<LifeState> {
    await this.ready;
    const { data } = await this.db.auth.getSession();
    const user = data.session?.user ?? null;
    const citizensRes = await this.db.from('life_profiles').select('user_id, display_name, skin, hair, shirt, build').limit(200);
    const citizens = !citizensRes.error && Array.isArray(citizensRes.data)
      ? (citizensRes.data as Row[]).map((r) => ({
          userId: str(r.user_id),
          displayName: str(r.display_name),
          skin: str(r.skin),
          hair: str(r.hair),
          shirt: str(r.shirt),
          build: r.build as AvatarLook['build'],
        }))
      : [];

    if (!user) {
      return { signedIn: false, userId: '', email: null, profile: null, cash: 0, bank: 0, energy: ENERGY_MAX, xp: 0, earnedToday: 0, jobId: null, jobFilled: npcFilledCounts(), ledger: [], citizens };
    }

    const [pRes, wRes, lRes, prRes, allProgRes] = await Promise.all([
      this.db.from('life_profiles').select('*').eq('user_id', user.id).maybeSingle(),
      this.db.from('life_wallets').select('*').eq('user_id', user.id).maybeSingle(),
      this.db.from('life_ledger').select('*').eq('user_id', user.id).order('id', { ascending: false }).limit(50),
      this.db.from('life_progress').select('*').eq('user_id', user.id).maybeSingle(),
      this.db.from('life_progress').select('job_id').not('job_id', 'is', null).limit(5000),
    ]);
    const pr = pRes.data as Row | null;
    const wr = wRes.data as Row | null;
    const prog = prRes.data as Row | null;
    const jobFilled = npcFilledCounts();
    if (!allProgRes.error && Array.isArray(allProgRes.data)) {
      for (const row of allProgRes.data as Row[]) {
        const jid = str(row.job_id);
        if (jid) jobFilled[jid] = (jobFilled[jid] ?? 0) + 1;
      }
    }
    const profile: PlayerProfile | null = pr
      ? {
          userId: str(pr.user_id),
          displayName: str(pr.display_name),
          skin: str(pr.skin),
          hair: str(pr.hair),
          shirt: str(pr.shirt),
          build: pr.build as AvatarLook['build'],
          isGuest: Boolean(pr.is_guest),
          createdAt: str(pr.created_at),
        }
      : null;

    const ledger: LifeLedgerEntry[] = Array.isArray(lRes.data)
      ? (lRes.data as Row[]).map((r) => ({
          id: str(r.id),
          bucket: r.bucket === 'cash' ? 'cash' : 'bank',
          amount: Number(r.amount),
          balanceAfter: Number(r.balance_after),
          kind: r.kind as LifeLedgerEntry['kind'],
          ref: str(r.ref),
          at: str(r.created_at),
        }))
      : [];

    return {
      signedIn: true,
      userId: user.id,
      email: user.email ?? null,
      profile,
      cash: wr ? Number(wr.cash) : 0,
      bank: wr ? Number(wr.bank) : 0,
      energy: prog ? Number(prog.energy) : ENERGY_MAX,
      xp: prog ? Number(prog.xp) : 0,
      earnedToday: prog ? Number(prog.earned_today) : 0,
      jobId: prog?.job_id ? str(prog.job_id) : null,
      jobFilled,
      ledger,
      citizens,
    };
  }

  async signInWithGoogle(): Promise<void> {
    const { error } = await this.db.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin + window.location.pathname },
    });
    if (error) fail(error);
  }

  async signInWithEmail(email: string): Promise<void> {
    const { error } = await this.db.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: window.location.origin + window.location.pathname },
    });
    if (error) fail(error);
  }

  async signInAsGuest(): Promise<void> {
    const { error } = await this.db.auth.signInAnonymously();
    if (error) fail(error);
  }

  async signOut(): Promise<void> {
    await this.db.auth.signOut();
  }

  async createProfile(displayName: string, look: AvatarLook, isGuest: boolean): Promise<void> {
    const v = validateDisplayName(displayName);
    if (!v.ok) throw new LifeError(v.code, v.message);
    const { error } = await this.db.rpc('life_create_profile', {
      p_display_name: v.name,
      p_skin: look.skin,
      p_hair: look.hair,
      p_shirt: look.shirt,
      p_build: look.build,
      p_is_guest: isGuest,
    });
    if (error) fail(error);
    this.listeners.forEach((cb) => cb());
  }

  async setAppearance(look: AvatarLook): Promise<void> {
    const { error } = await this.db.rpc('life_set_appearance', {
      p_skin: look.skin,
      p_hair: look.hair,
      p_shirt: look.shirt,
      p_build: look.build,
    });
    if (error) fail(error);
    this.listeners.forEach((cb) => cb());
  }

  async deposit(amount: number): Promise<void> {
    const { error } = await this.db.rpc('life_deposit', { p_amount: Math.floor(amount) });
    if (error) fail(error);
    this.listeners.forEach((cb) => cb());
  }

  async withdraw(amount: number): Promise<void> {
    const { error } = await this.db.rpc('life_withdraw', { p_amount: Math.floor(amount) });
    if (error) fail(error);
    this.listeners.forEach((cb) => cb());
  }

  async transfer(toDisplayName: string, amount: number): Promise<void> {
    const { error } = await this.db.rpc('life_transfer', {
      p_to_name: toDisplayName.trim(),
      p_amount: Math.floor(amount),
    });
    if (error) fail(error);
    this.listeners.forEach((cb) => cb());
  }

  async dropCashBag(x: number, y: number, z: number): Promise<void> {
    await this.db.rpc('life_drop_cash_bag', { p_x: x, p_y: y, p_z: z });
  }

  async applyJob(jobId: string): Promise<void> {
    const job = jobById(jobId);
    if (!job) throw new LifeError('bad_input', 'Job not found.');
    const npcHeld = npcFilledCounts()[job.id] ?? 0;
    const { error } = await this.db.rpc('life_apply_job', {
      p_job_id: job.id,
      p_min_level: job.minLevel,
      p_slots: job.slots,
      p_npc_filled: npcHeld,
    });
    if (error) fail(error);
    this.listeners.forEach((cb) => cb());
  }

  async quitJob(): Promise<void> {
    const { error } = await this.db.rpc('life_quit_job');
    if (error) fail(error);
    this.listeners.forEach((cb) => cb());
  }

  async completeShift(): Promise<{ paid: number; xpGain: number }> {
    const { data, error } = await this.db.rpc('life_complete_shift_v2');
    if (error) fail(error);
    this.listeners.forEach((cb) => cb());
    const out = (data ?? {}) as { paid?: number; xpGain?: number };
    return { paid: Number(out.paid ?? 0), xpGain: Number(out.xpGain ?? 25) };
  }

  async restEnergy(): Promise<number> {
    const { data, error } = await this.db.rpc('life_rest_energy', { p_gain: 30 });
    if (error) fail(error);
    this.listeners.forEach((cb) => cb());
    return Number(data ?? ENERGY_MAX);
  }

  async buyWardrobeItem(itemId: string): Promise<void> {
    const { error } = await this.db.rpc('life_buy_wardrobe_item', { p_item_id: itemId });
    if (error) fail(error);
    this.listeners.forEach((cb) => cb());
  }

  async rentApartment(unitId: string): Promise<void> {
    const { error } = await this.db.rpc('life_rent_apartment', { p_unit_id: unitId });
    if (error) fail(error);
    this.listeners.forEach((cb) => cb());
  }

  async endLease(): Promise<void> {
    const { error } = await this.db.rpc('life_end_lease');
    if (error) fail(error);
    this.listeners.forEach((cb) => cb());
  }

  async fileComplaint(kind: 'pickpocket' | 'stolen_car', location: string, details: string): Promise<string> {
    const { data, error } = await this.db.rpc('life_file_complaint', { p_kind: kind, p_location: location, p_details: details });
    if (error) fail(error);
    return str(data);
  }

  async claimCase(caseId: string): Promise<void> {
    const { error } = await this.db.rpc('life_claim_case', { p_case_id: caseId });
    if (error) fail(error);
  }

  async closeCase(caseId: string): Promise<void> {
    const { error } = await this.db.rpc('life_close_case', { p_case_id: caseId });
    if (error) fail(error);
  }

  async postGig(title: string, category: string, price: number): Promise<string> {
    const { data, error } = await this.db.rpc('life_post_gig', { p_title: title, p_category: category, p_price: Math.floor(price) });
    if (error) fail(error);
    this.listeners.forEach((cb) => cb());
    return str(data);
  }

  async takeGig(gigId: string): Promise<void> {
    const { error } = await this.db.rpc('life_take_gig', { p_gig_id: gigId });
    if (error) fail(error);
  }

  async releaseGigEscrow(gigId: string): Promise<void> {
    const { error } = await this.db.rpc('life_release_gig_escrow', { p_gig_id: gigId });
    if (error) fail(error);
    this.listeners.forEach((cb) => cb());
  }

  subscribe(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }
}

export function createLifeBackend(): LifeBackend {
  const mode = new URLSearchParams(window.location.search).get('backend');
  if (mode === 'local') return new LocalLifeBackend();
  const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
  const key = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();
  if (url && key && mode !== 'offline') return new SupabaseLifeBackend(url, key);
  return new LocalLifeBackend();
}
