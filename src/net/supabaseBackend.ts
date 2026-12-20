/**
 * The shared City Center, on Supabase. Every rule runs in the database (supabase/schema.sql): this
 * class only reads tables (row-level security decides what) and calls the page functions.
 * Each visitor is an anonymous Supabase user; the session stays in this browser.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { AgreementSnapshot } from '../economy/agreement';
import type { Space } from '../economy/catalog';
import type { FloorPlan, RoomSpec } from '../economy/rooms';
import { statementPage, type StatementFilter, type StatementPage } from '../economy/statement';
import { dhakaToday } from '../economy/time';
import { BackendError, ERROR_CODES, type Backend, type Booking, type ErrorCode, type LedgerEntry, type MyState, type OfficeLayout, type PublicState, type RegisterInput, type Startup } from './types';

type Row = Record<string, unknown>;
/** The most ledger rows one statement reads. */
const STATEMENT_MAX = 1000;
const str = (v: unknown) => (v == null ? '' : String(v));

const toStartup = (r: Row): Startup => ({
  id: str(r.id),
  nameEn: str(r.name_en),
  nameBn: str(r.name_bn),
  sector: str(r.sector),
  founder: str(r.founder),
  colour: str(r.colour),
  monogram: str(r.monogram),
  createdAt: str(r.created_at),
});
const toBooking = (r: Row): Booking => ({
  id: str(r.id),
  startupId: str(r.startup_id),
  plotId: str(r.plot_id),
  space: r.space as Space,
  starts: str(r.starts_on),
  ends: str(r.ends_on),
  rent: Number(r.rent),
  deposit: Number(r.deposit),
  agreementNo: str(r.agreement_no),
});

function fail(err: { message?: string } | null | undefined): never {
  const msg = err?.message ?? 'offline';
  const code = (ERROR_CODES as readonly string[]).includes(msg) ? (msg as ErrorCode) : 'offline';
  throw new BackendError(code, msg);
}

export class SupabaseBackend implements Backend {
  readonly kind = 'supabase' as const;
  readonly ready: Promise<void>;
  private readonly db: SupabaseClient;
  private userId = '';

  constructor(url: string, anonKey: string) {
    this.db = createClient(url, anonKey, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'udyogpur-auth' } });
    this.ready = this.signIn();
    this.ready.catch(() => {}); // callers see the failure through their own awaits
  }

  private async signIn(): Promise<void> {
    const { data } = await this.db.auth.getSession();
    let user = data.session?.user ?? null;
    if (!user) {
      const res = await this.db.auth.signInAnonymously();
      if (res.error || !res.data.user) throw new BackendError('offline', res.error?.message ?? 'anonymous sign-in failed');
      user = res.data.user;
    }
    this.userId = user.id;
  }

  private async rpc<T>(fn: string, args: Row = {}): Promise<T> {
    await this.ready.catch(() => fail(null));
    const { data, error } = await this.db.rpc(fn, args);
    if (error) fail(error);
    return data as T;
  }

  async publicState(): Promise<PublicState> {
    // Settle expired bookings first (works before sign-in too), then read the city.
    const settled = await this.db.rpc('refresh');
    const today = settled.error ? dhakaToday() : str(settled.data);
    const [startups, bookings, orders, services, designs, plans, officeLayoutsRes] = await Promise.all([
      this.db.from('startups').select('*').limit(5000),
      this.db.from('bookings').select('*').eq('status', 'active').gt('ends_on', today).limit(5000),
      this.db.from('orders').select('*').limit(20000),
      this.db.from('service_slots').select('service_id, day, slot, startup_id').gte('day', today).limit(5000),
      this.db.from('plot_designs').select('plot_id, type_id').limit(5000),
      this.db.from('floor_plans').select('plot_id, floor, rooms').limit(20000),
      this.db.from('office_layouts').select('startup_id, preset_id, floor_kind, wall_color, divider_enabled, updated_at').limit(5000),
    ]);
    for (const r of [startups, bookings, orders, services, designs, plans]) if (r.error) fail(r.error);
    const officeLayouts: OfficeLayout[] = !officeLayoutsRes.error && Array.isArray(officeLayoutsRes.data)
      ? (officeLayoutsRes.data as Row[]).map((r) => ({
          startupId: str(r.startup_id),
          presetId: str(r.preset_id),
          floor: r.floor_kind === 'tile' ? 'tile' : 'wood',
          wallColor: str(r.wall_color),
          dividerEnabled: Boolean(r.divider_enabled),
          updatedAt: str(r.updated_at),
        }))
      : [];
    return {
      startups: (startups.data as Row[]).map(toStartup),
      bookings: (bookings.data as Row[]).map(toBooking),
      orders: (orders.data as Row[]).map((r) => ({ id: str(r.id), startupId: str(r.startup_id), itemId: str(r.item_id), qty: Number(r.qty), price: Number(r.price), createdAt: str(r.created_at) })),
      services: (services.data as Row[]).map((r) => ({ serviceId: str(r.service_id), day: str(r.day), slot: Number(r.slot), startupId: str(r.startup_id) })),
      designs: (designs.data as Row[]).map((r) => ({ plotId: str(r.plot_id), typeId: str(r.type_id) })),
      plans: (plans.data as Row[]).map((r): FloorPlan => ({ plotId: str(r.plot_id), floor: Number(r.floor), rooms: Array.isArray(r.rooms) ? (r.rooms as RoomSpec[]).map((x) => ({ kind: x.kind, size: x.size })) : [] })),
      officeLayouts,
      today,
    };
  }

  async me(): Promise<MyState> {
    await this.ready.catch(() => fail(null));
    const uid = this.userId;
    const today = dhakaToday();
    const [startup, wallet, ledger, agreements, booking] = await Promise.all([
      this.db.from('startups').select('*').eq('owner', uid).maybeSingle(),
      this.db.from('wallets').select('*').eq('user_id', uid).maybeSingle(),
      this.db.from('ledger').select('*').eq('user_id', uid).order('id', { ascending: false }).limit(50),
      this.db.from('agreements').select('snapshot').eq('owner', uid).order('created_at', { ascending: false }).limit(50),
      this.db.from('bookings').select('*').eq('owner', uid).eq('status', 'active').gt('ends_on', today).maybeSingle(),
    ]);
    for (const r of [startup, wallet, ledger, agreements, booking]) if (r.error) fail(r.error);
    const w = wallet.data as Row | null;
    return {
      userId: uid,
      startup: startup.data ? toStartup(startup.data as Row) : null,
      balance: w ? Number(w.balance) : 0,
      lastDaily: w?.last_daily ? str(w.last_daily) : null,
      ledger: (ledger.data as Row[]).map((r): LedgerEntry => ({ amount: Number(r.amount), balanceAfter: Number(r.balance_after), kind: r.kind as LedgerEntry['kind'], ref: str(r.ref), at: str(r.created_at) })),
      agreements: (agreements.data as Row[]).map((r) => r.snapshot as AgreementSnapshot),
      booking: booking.data ? toBooking(booking.data as Row) : null,
    };
  }

  async registerStartup(r: RegisterInput): Promise<void> {
    await this.rpc('register_startup', { p_name_en: r.nameEn, p_name_bn: r.nameBn, p_sector: r.sector, p_founder: r.founder, p_colour: r.colour, p_monogram: r.monogram });
  }

  claimDaily(): Promise<number> {
    return this.rpc<number>('claim_daily');
  }

  bookSpace(b: { plotId: string; space: Space; months: number; signedName: string }): Promise<AgreementSnapshot> {
    return this.rpc<AgreementSnapshot>('book_space', { p_plot: b.plotId, p_space: b.space, p_months: b.months, p_signed: b.signedName });
  }

  renewBooking(months: number, signedName: string): Promise<AgreementSnapshot> {
    return this.rpc<AgreementSnapshot>('renew_booking', { p_months: months, p_signed: signedName });
  }

  async endBooking(): Promise<void> {
    await this.rpc('end_booking');
  }

  async chooseBuildingType(plotId: string, typeId: string): Promise<void> {
    await this.rpc('choose_building_type', { p_plot: plotId, p_type: typeId });
  }

  async saveFloorPlan(plotId: string, floor: number, rooms: RoomSpec[]): Promise<void> {
    await this.rpc('save_floor_plan', { p_plot: plotId, p_floor: floor, p_rooms: rooms.map((r) => ({ kind: r.kind, size: r.size })) });
  }

  async saveOfficeLayout(presetId: string, floor: 'wood' | 'tile', wallColor: string, dividerEnabled: boolean): Promise<void> {
    await this.rpc('save_office_layout', { p_preset_id: presetId, p_floor_kind: floor, p_wall_color: wallColor, p_divider: dividerEnabled });
  }

  async buyItem(itemId: string, qty: number): Promise<void> {
    await this.rpc('buy_item', { p_item: itemId, p_qty: qty });
  }

  async bookService(serviceId: string, day: string, slot: number): Promise<void> {
    await this.rpc('book_service', { p_service: serviceId, p_day: day, p_slot: slot });
  }

  /**
   * The visitor's own ledger rows (RLS: own rows only), newest first, paged here with the same code
   * as LocalBackend. One visitor's ledger is small; the newest STATEMENT_MAX rows are read.
   */
  async statement(filter: StatementFilter, page: number): Promise<StatementPage> {
    await this.ready.catch(() => fail(null));
    let q = this.db.from('ledger').select('amount, balance_after, kind, ref, created_at').eq('user_id', this.userId);
    if (filter === 'in') q = q.gt('amount', 0);
    else if (filter === 'out') q = q.lt('amount', 0);
    const { data, error } = await q.order('id', { ascending: false }).limit(STATEMENT_MAX);
    if (error) fail(error);
    const rows = (data as Row[]).map((r): LedgerEntry => ({ amount: Number(r.amount), balanceAfter: Number(r.balance_after), kind: r.kind as LedgerEntry['kind'], ref: str(r.ref), at: str(r.created_at) }));
    return statementPage(rows, filter, page);
  }

  subscribe(cb: () => void): () => void {
    const ch = this.db.channel('udyogpur-city');
    for (const table of ['startups', 'bookings', 'orders', 'service_slots', 'plot_designs', 'floor_plans', 'office_layouts']) ch.on('postgres_changes', { event: '*', schema: 'public', table }, () => cb());
    ch.subscribe();
    return () => void this.db.removeChannel(ch);
  }
}
