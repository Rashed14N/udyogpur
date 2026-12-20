/**
 * The City Center's rules, in memory. Used by the tests, in development and with ?backend=local.
 * supabase/schema.sql implements the very same rules in the database; keep the two in step.
 */
import { PLOTS, plotById } from '../config/cityPlan';
import { STORES } from '../config/storesConfig';
import type { AgreementSnapshot } from '../economy/agreement';
import { LIMITS, MAX_QTY, PRICES, SERVICE_DAYS, SERVICE_SLOTS, TERMS, bookingCost, isSpace, itemById, spaceFloor, type Space } from '../economy/catalog';
import { DEFAULT_TYPE_ID, MAIN_STREET_SHELL, quoteTypeChange, typeById, type BuildingType } from '../economy/buildingTypes';
import { planFee, validatePlan, type FloorPlan, type PlanIssue, type RoomSpec } from '../economy/rooms';
import { packFloor, usableArea } from '../economy/roomPacker';
import { statementPage, type StatementFilter, type StatementPage } from '../economy/statement';
import { addDays, addMonths, dhakaToday } from '../economy/time';
import { BackendError, sameName, type Backend, type Booking, type LedgerEntry, type MyState, type OfficeLayout, type Order, type PublicState, type RegisterInput, type ServiceBooking, type Startup } from './types';

/** Plots held by the brands in STORES: never bookable. */
export const reservedPlotIds = (): string[] => PLOTS.filter((p) => p.storeId && STORES.some((s) => s.id === p.storeId)).map((p) => p.id);

interface Row extends Booking {
  owner: string;
  active: boolean;
}

interface Wallet {
  balance: number;
  lastDaily: string | null;
  ledger: LedgerEntry[];
}

/** One shared city that many LocalBackend "visitors" can use (see asUser). */
class World {
  now: () => number = () => Date.now();
  startups = new Map<string, Startup & { owner: string }>();
  wallets = new Map<string, Wallet>();
  bookings: Row[] = [];
  agreements = new Map<string, AgreementSnapshot[]>();
  orders: (Order & { owner: string })[] = [];
  services: ServiceBooking[] = [];
  /** plot id → chosen building type id. */
  designs = new Map<string, string>();
  /** `${plotId}#${floor}` → that floor's rooms. */
  plans = new Map<string, FloorPlan>();
  /** startupId → chosen Office Studio preset. */
  officeLayouts = new Map<string, OfficeLayout>();
  seq = 0;
  ids = 0;
  readonly reserved = new Set(reservedPlotIds());
  readonly listeners = new Set<() => void>();

  today(): string {
    return dhakaToday(this.now());
  }

  changed(): void {
    // Like a realtime push: after the current call returns.
    queueMicrotask(() => this.listeners.forEach((cb) => cb()));
  }

  pay(user: string, amount: number, kind: LedgerEntry['kind'], ref: string): void {
    const w = this.wallets.get(user)!;
    w.balance += amount;
    w.ledger.unshift({ amount, balanceAfter: w.balance, kind, ref, at: new Date(this.now()).toISOString() });
  }

  /** What a plot looks like: Main Street's shell, its chosen type, or the default. */
  typeOf(plot: { id: string; street: boolean }): BuildingType {
    if (plot.street) return MAIN_STREET_SHELL;
    return typeById(this.designs.get(plot.id) ?? '') ?? typeById(DEFAULT_TYPE_ID)!;
  }

  /** A plot with nobody on it goes back to the default type. */
  clearEmptyDesigns(): void {
    for (const id of [...this.designs.keys()]) if (!this.bookings.some((b) => b.active && b.plotId === id)) this.designs.delete(id);
    // A plan survives only while an active booking still covers its floor (`whole` covers every floor).
    for (const [key, p] of [...this.plans]) if (!this.bookings.some((b) => b.active && b.plotId === p.plotId && (b.space === 'whole' || spaceFloor(b.space) === p.floor))) this.plans.delete(key);
  }

  /** Ends bookings whose last day has passed and returns their deposits (once). */
  settle(): void {
    const today = this.today();
    let any = false;
    for (const b of this.bookings) {
      if (b.active && b.ends <= today) {
        b.active = false;
        this.pay(b.owner, b.deposit, 'refund', b.agreementNo);
        any = true;
      }
    }
    this.clearEmptyDesigns();
    if (any) this.changed();
  }
}

const PLAN_ISSUE_CODE: Record<PlanIssue, 'too_many' | 'too_big' | 'no_washroom' | 'bad_input'> = { count: 'too_many', area: 'too_big', washroom: 'no_washroom', kind: 'bad_input', size: 'bad_input' };

const delay = () => new Promise<void>((r) => setTimeout(r, 0));

export class LocalBackend implements Backend {
  readonly kind = 'local' as const;
  readonly ready = Promise.resolve();

  constructor(
    readonly userId: string = 'local-user',
    private readonly world: World = new World(),
  ) {}

  /** Another visitor in the same city (tests: "someone else books a plot"). */
  asUser(userId: string): LocalBackend {
    return new LocalBackend(userId, this.world);
  }

  /** Tests: move the clock. */
  setClock(now: () => number): void {
    this.world.now = now;
  }

  private startupOf(user = this.userId) {
    return [...this.world.startups.values()].find((s) => s.owner === user) ?? null;
  }

  private needStartup() {
    const s = this.startupOf();
    if (!s) throw new BackendError('no_startup');
    return s;
  }

  private activeOf(user = this.userId): Row | null {
    return this.world.bookings.find((b) => b.active && b.owner === user) ?? null;
  }

  private snapshot(b: Row, kind: AgreementSnapshot['kind'], months: number, starts: string, signedName: string, total: number): AgreementSnapshot {
    const s = this.needStartup();
    const year = this.world.today().slice(0, 4);
    const no = `UCC-${year}-${String(++this.world.seq).padStart(6, '0')}`;
    const snap: AgreementSnapshot = {
      no,
      kind,
      startup: s.nameEn,
      founder: s.founder,
      plot: b.plotId,
      space: b.space,
      floors: this.world.typeOf(plotById(b.plotId)!).floors,
      months,
      starts,
      ends: b.ends,
      rent: b.rent,
      deposit: b.deposit,
      total,
      signedName: signedName.trim(),
      signedAt: new Date(this.world.now()).toISOString(),
      version: 1,
    };
    const list = this.world.agreements.get(this.userId) ?? [];
    list.unshift(snap);
    this.world.agreements.set(this.userId, list);
    return snap;
  }

  async publicState(): Promise<PublicState> {
    await delay();
    this.world.settle();
    const strip = <T extends { owner: string }>({ owner: _o, ...rest }: T) => rest;
    return {
      startups: [...this.world.startups.values()].map(strip),
      bookings: this.world.bookings.filter((b) => b.active).map(({ owner: _o, active: _a, ...rest }) => rest),
      orders: this.world.orders.map(strip),
      services: [...this.world.services],
      designs: [...this.world.designs].map(([plotId, typeId]) => ({ plotId, typeId })),
      plans: [...this.world.plans.values()].map((p) => ({ plotId: p.plotId, floor: p.floor, rooms: p.rooms.map((r) => ({ ...r })) })),
      officeLayouts: [...this.world.officeLayouts.values()].map((o) => ({ ...o })),
      today: this.world.today(),
    };
  }

  async me(): Promise<MyState> {
    await delay();
    this.world.settle();
    const s = this.startupOf();
    const w = this.world.wallets.get(this.userId);
    const b = this.activeOf();
    return {
      userId: this.userId,
      startup: s ? (({ owner: _o, ...rest }) => rest)(s) : null,
      balance: w?.balance ?? 0,
      lastDaily: w?.lastDaily ?? null,
      ledger: w ? w.ledger.slice(0, 50) : [],
      agreements: [...(this.world.agreements.get(this.userId) ?? [])],
      booking: b ? (({ owner: _o, active: _a, ...rest }) => rest)(b) : null,
    };
  }

  async registerStartup(r: RegisterInput): Promise<void> {
    await delay();
    if (this.startupOf()) throw new BackendError('has_startup');
    const name = r.nameEn.trim();
    const founder = r.founder.trim();
    const mono = r.monogram.trim().toUpperCase();
    if (!name || name.length > LIMITS.NAME || !founder || founder.length > LIMITS.FOUNDER || r.nameBn.trim().length > LIMITS.NAME) throw new BackendError('bad_input');
    if (!mono || [...mono].length > LIMITS.MONOGRAM || !r.sector || r.sector.length > LIMITS.SECTOR || !/^#[0-9a-fA-F]{6}$/.test(r.colour)) throw new BackendError('bad_input');
    const id = `s${++this.world.ids}`;
    this.world.startups.set(id, { id, owner: this.userId, nameEn: name, nameBn: r.nameBn.trim(), sector: r.sector, founder, colour: r.colour.toLowerCase(), monogram: mono, createdAt: new Date(this.world.now()).toISOString() });
    this.world.wallets.set(this.userId, { balance: 0, lastDaily: null, ledger: [] });
    this.world.pay(this.userId, PRICES.WELCOME, 'welcome', id);
    this.world.changed();
  }

  async claimDaily(): Promise<number> {
    await delay();
    this.needStartup();
    const w = this.world.wallets.get(this.userId)!;
    const today = this.world.today();
    if (w.lastDaily === today) throw new BackendError('already_claimed');
    w.lastDaily = today;
    this.world.pay(this.userId, PRICES.DAILY, 'daily', today);
    return w.balance;
  }

  async bookSpace(req: { plotId: string; space: Space; months: number; signedName: string }): Promise<AgreementSnapshot> {
    await delay();
    this.world.settle();
    const s = this.needStartup();
    const plot = plotById(req.plotId);
    if (!plot || !(TERMS as readonly number[]).includes(req.months) || !isSpace(req.space)) throw new BackendError('bad_input');
    const type = this.world.typeOf(plot);
    const floor = spaceFloor(req.space);
    if (floor !== null && floor >= type.floors) throw new BackendError('bad_input');
    if (this.world.reserved.has(plot.id)) throw new BackendError('reserved');
    if (!sameName(req.signedName, s.founder)) throw new BackendError('signature');
    if (this.activeOf()) throw new BackendError('has_space');
    const clash = this.world.bookings.some((b) => b.active && b.plotId === plot.id && (b.space === req.space || b.space === 'whole' || req.space === 'whole'));
    if (clash) throw new BackendError('taken');
    const cost = bookingCost(plot, type, req.space, req.months);
    const w = this.world.wallets.get(this.userId)!;
    if (w.balance < cost.total) throw new BackendError('funds');
    const starts = this.world.today();
    const row: Row = { id: `b${++this.world.ids}`, owner: this.userId, active: true, startupId: s.id, plotId: plot.id, space: req.space, starts, ends: addMonths(starts, req.months), rent: cost.rent, deposit: cost.deposit, agreementNo: '' };
    const snap = this.snapshot(row, 'new', req.months, starts, req.signedName, cost.total);
    row.agreementNo = snap.no;
    this.world.bookings.push(row);
    this.world.pay(this.userId, -cost.rent * req.months, 'rent', snap.no);
    this.world.pay(this.userId, -cost.deposit, 'deposit', snap.no);
    this.world.changed();
    return snap;
  }

  async renewBooking(months: number, signedName: string): Promise<AgreementSnapshot> {
    await delay();
    this.world.settle();
    const s = this.needStartup();
    const b = this.activeOf();
    if (!b) throw new BackendError('no_space');
    if (!(TERMS as readonly number[]).includes(months)) throw new BackendError('bad_input');
    if (!sameName(signedName, s.founder)) throw new BackendError('signature');
    const total = b.rent * months;
    const w = this.world.wallets.get(this.userId)!;
    if (w.balance < total) throw new BackendError('funds');
    const from = b.ends;
    b.ends = addMonths(b.ends, months);
    const snap = this.snapshot(b, 'renewal', months, from, signedName, total);
    this.world.pay(this.userId, -total, 'rent', snap.no);
    this.world.changed();
    return snap;
  }

  async endBooking(): Promise<void> {
    await delay();
    this.world.settle();
    const b = this.activeOf();
    if (!b) throw new BackendError('no_space');
    b.active = false;
    b.ends = this.world.today();
    this.world.pay(this.userId, b.deposit, 'refund', b.agreementNo);
    this.world.clearEmptyDesigns();
    this.world.changed();
  }

  async chooseBuildingType(plotId: string, typeId: string): Promise<void> {
    await delay();
    this.world.settle();
    const s = this.needStartup();
    const b = this.activeOf();
    const plot = plotById(plotId);
    if (!plot || !b || b.plotId !== plot.id) throw new BackendError('no_space');
    if (this.world.bookings.some((x) => x.active && x.plotId === plot.id && x.startupId !== s.id)) throw new BackendError('locked');
    const to = typeById(typeId);
    if (!to || plot.street) throw new BackendError('bad_input');
    const q = quoteTypeChange({ street: plot.street, space: b.space, from: this.world.typeOf(plot), to, rent: b.rent, deposit: b.deposit, ends: b.ends, today: this.world.today() });
    if (!q.ok) throw new BackendError(q.code);
    const w = this.world.wallets.get(this.userId)!;
    if (q.total > 0 && w.balance < q.total) throw new BackendError('funds');
    // Coins coming back first, so the balance never dips below what it will end at.
    const moves: [number, LedgerEntry['kind']][] = [
      [-q.fee, 'build'],
      [-q.depositDiff, q.depositDiff > 0 ? 'deposit' : 'refund'],
      [-q.rentDiff, q.rentDiff > 0 ? 'rent' : 'refund'],
    ];
    for (const [amount, kind] of moves.filter(([a]) => a !== 0).sort((x, y) => y[0] - x[0])) this.world.pay(this.userId, amount, kind, b.agreementNo);
    b.rent = q.newRent;
    b.deposit = q.newDeposit;
    this.world.designs.set(plot.id, to.id);
    for (const [key, p] of [...this.world.plans]) if (p.plotId === plot.id) this.world.plans.delete(key);
    this.world.changed();
  }

  async saveFloorPlan(plotId: string, floor: number, rooms: RoomSpec[]): Promise<void> {
    await delay();
    this.world.settle();
    this.needStartup();
    const plot = plotById(plotId);
    const mine = this.world.bookings.find((x) => x.active && x.owner === this.userId && x.plotId === plotId);
    if (!plot || plot.street || !mine || !Number.isInteger(floor) || floor < 0) throw new BackendError('no_space');
    const type = this.world.typeOf(plot);
    if (floor >= type.floors || (mine.space !== 'whole' && spaceFloor(mine.space) !== floor)) throw new BackendError('no_space');
    if (!Array.isArray(rooms)) throw new BackendError('bad_input');
    const list = rooms.map((r) => ({ kind: r.kind, size: r.size }));
    const issue = validatePlan(list, usableArea(type));
    if (issue) throw new BackendError(PLAN_ISSUE_CODE[issue]);
    if (!packFloor(type, floor, list).ok) throw new BackendError('no_fit');
    const key = `${plot.id}#${floor}`;
    const fee = planFee(this.world.plans.get(key)?.rooms ?? [], list);
    const w = this.world.wallets.get(this.userId)!;
    if (w.balance < fee) throw new BackendError('funds');
    if (fee > 0) this.world.pay(this.userId, -fee, 'build', `fitout:${plot.id}:${floor}`);
    if (list.length === 0) this.world.plans.delete(key);
    else this.world.plans.set(key, { plotId: plot.id, floor, rooms: list });
    this.world.changed();
  }

  async saveOfficeLayout(presetId: string, floor: 'wood' | 'tile', wallColor: string, dividerEnabled: boolean): Promise<void> {
    await delay();
    const s = this.needStartup();
    const id = presetId.trim();
    if (!id || id.length > 80) throw new BackendError('bad_input');
    if (floor !== 'wood' && floor !== 'tile') throw new BackendError('bad_input');
    this.world.officeLayouts.set(s.id, {
      startupId: s.id,
      presetId: id,
      floor,
      wallColor: wallColor.trim() || '#1f4e5f',
      dividerEnabled: Boolean(dividerEnabled),
      updatedAt: new Date(this.world.now()).toISOString(),
    });
    this.world.changed();
  }

  async buyItem(itemId: string, qty: number): Promise<void> {
    await delay();
    this.world.settle();
    const s = this.needStartup();
    const item = itemById(itemId);
    if (!item || item.kind === 'service' || !Number.isInteger(qty) || qty < 1 || qty > MAX_QTY) throw new BackendError('bad_input');
    if (!this.activeOf()) throw new BackendError('no_space');
    const total = item.price * qty;
    const w = this.world.wallets.get(this.userId)!;
    if (w.balance < total) throw new BackendError('funds');
    const id = `o${++this.world.ids}`;
    this.world.orders.push({ id, owner: this.userId, startupId: s.id, itemId, qty, price: item.price, createdAt: new Date(this.world.now()).toISOString() });
    this.world.pay(this.userId, -total, 'buy', `${itemId}×${qty}`);
    this.world.changed();
  }

  async statement(filter: StatementFilter, page: number): Promise<StatementPage> {
    await delay();
    this.needStartup();
    return statementPage(this.world.wallets.get(this.userId)?.ledger ?? [], filter, page);
  }

  async bookService(serviceId: string, day: string, slot: number): Promise<void> {
    await delay();
    const s = this.needStartup();
    const item = itemById(serviceId);
    const today = this.world.today();
    if (!item || item.kind !== 'service' || !Number.isInteger(slot) || slot < 0 || slot >= SERVICE_SLOTS.length) throw new BackendError('bad_input');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day < today || day > addDays(today, SERVICE_DAYS - 1)) throw new BackendError('bad_input');
    if (this.world.services.some((x) => x.serviceId === serviceId && x.day === day && x.slot === slot)) throw new BackendError('taken');
    const w = this.world.wallets.get(this.userId)!;
    if (w.balance < item.price) throw new BackendError('funds');
    this.world.services.push({ serviceId, day, slot, startupId: s.id });
    this.world.pay(this.userId, -item.price, 'service', `${serviceId}@${day}#${slot}`);
    this.world.changed();
  }

  subscribe(cb: () => void): () => void {
    this.world.listeners.add(cb);
    return () => this.world.listeners.delete(cb);
  }
}

