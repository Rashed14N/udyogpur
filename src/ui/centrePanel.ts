/**
 * The City Center's counters as one overlay: register a startup, the wallet, the market (furniture,
 * tech, services), booking a space with its agreement, your agreements, and the lift.
 * Every action goes to the backend; the database decides, this only shows and asks.
 */
import { civicById, type CivicId, type StationId } from '../config/civic';
import { DISTRICTS, PLOTS, districtById, plotById, type DistrictId, type Plot } from '../config/cityPlan';
import { agreementBodyHtml, agreementPage, bnDigits, spaceText, type AgreementSnapshot } from '../economy/agreement';
import { CATALOG, COIN, LIMITS, MAX_QTY, PRICES, SECTORS, SERVICE_DAYS, SERVICE_SLOTS, TERMS, bookingCost, itemById, rentFor, spaceFloor, spacesOf, type ItemKind, type Space } from '../economy/catalog';
import { FAMILIES, BUILDING_TYPES, pickerState, typeById, typeForPlot, type FamilyId } from '../economy/buildingTypes';
import { OFFICE_CATEGORIES, officePresetById, officePresetsForCategory } from '../economy/officePresets';
import { firstFree, isFree, type Occupancy } from '../economy/occupancy';
import { statementPage, type StatementFilter, type StatementPage } from '../economy/statement';
import { addDays, addMonths, dhakaToday } from '../economy/time';
import { lang, onLang, pick, t, type StrKey } from '../i18n/i18n';
import { BackendError, type Backend, type MyState } from '../net/types';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export type CentreView = StationId | 'offline';

/** The building a counter belongs to (null: the lift, which is in every building with floors). */
const HOME: Partial<Record<CentreView, CivicId>> = {
  register: 'centre', furniture: 'centre', tech: 'centre', services: 'centre', booking: 'centre', agreements: 'centre',
  'choose-type': 'admin', 'design-rooms': 'admin', 'type-card': 'admin',
  balance: 'bank', statement: 'bank', daily: 'bank',
};
const dateText = (iso: string) => new Date(iso).toLocaleDateString(lang() === 'bn' ? 'bn-BD' : 'en-GB');

/** "1,200 UC" / "১,২০০ ইউসি". */
export function coinText(v: number): string {
  return lang() === 'bn' ? `${bnDigits(v.toLocaleString('en-IN'))} ${COIN.bn}` : `${v.toLocaleString('en-US')} ${COIN.en}`;
}
const n = (v: number | string) => (lang() === 'bn' ? bnDigits(String(v)) : String(v));
const dayText = (day: string) => {
  const d = new Date(`${day}T00:00:00Z`);
  return d.toLocaleDateString(lang() === 'bn' ? 'bn-BD' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
};

export class CentrePanel {
  private readonly root = $<HTMLDivElement>('centre');
  private readonly body = $<HTMLDivElement>('centre-body');
  private view: CentreView = 'register';
  private openFlag = false;
  private busy = false;
  private message: { text: string; tone: 'ok' | 'err' } | null = null;
  /** Booking form state. */
  private district: DistrictId = 'n';
  private plotId: string | null = null;
  private space: Space = 'whole';
  private months: number = 1;
  private step: 'choose' | 'sign' | 'done' = 'choose';
  private signed: AgreementSnapshot | null = null;
  private showing: AgreementSnapshot | null = null;
  private marketTab: ItemKind = 'furniture';
  private serviceId = 'internet';
  private serviceDay = dhakaToday();
  /** The Bank's statement: filter, page and the last page loaded. */
  private filter: StatementFilter = 'all';
  private page = 0;
  private statementData: StatementPage | null = null;
  private loadingStatement = false;
  /** Which statement request is the latest: older replies are dropped. */
  private statementSeq = 0;
  /** Which civic building the overlay belongs to (its title, floors and lift). */
  building: CivicId = 'centre';
  /** The gallery model whose card is open. */
  private cardType = '';
  /** The picker: the family tab shown and the type selected. */
  private pickFamily: FamilyId = 'glass';
  private pickType = '';
  /** Office preset browser (28 categories × 5 presets = 140) inside design-rooms. */
  private officeCatId = 'saas';
  private selectedOfficePreset = '';
  /** The tenant building a `lift` view belongs to (null: the civic building's own lift). */
  private liftPlot: string | null = null;
  /** Called with a floor of a tenant building (and whether to go to the stair foot). */
  onPlotLift: (plotId: string, floor: number, stairs: boolean) => void = () => {};
  me: MyState | null = null;
  offlineReason = '';

  onClose: (viaEscape: boolean) => void = () => {};
  onLift: (floor: number) => void = () => {};
  /** After every successful action: the page refreshes the city and the wallet. */
  onChanged: () => Promise<void> = async () => {};
  onTrack: (event: 'register' | 'book' | 'buy' | 'service_book' | 'coins_daily' | 'type_chosen', data: Record<string, string | number>) => void = () => {};
  onToast: (text: string) => void = () => {};
  /** Which floor the visitor is on (the lift highlights it). */
  floor = 0;

  constructor(
    private readonly backend: Backend,
    private readonly occ: Occupancy,
  ) {
    $('centre-close').addEventListener('click', () => this.close(false));
    window.addEventListener('keydown', (e) => {
      if (this.openFlag && e.code === 'Escape') this.close(true);
    });
    this.body.addEventListener('click', (e) => void this.onClick(e));
    this.body.addEventListener('change', (e) => this.onInput(e));
    this.body.addEventListener('submit', (e) => {
      e.preventDefault();
      void this.onSubmit(e.target as HTMLFormElement);
    });
    onLang(() => this.openFlag && this.render());
  }

  get isOpen(): boolean {
    return this.openFlag;
  }

  get currentView(): CentreView {
    return this.view;
  }

  open(view: CentreView, opts: { plotId?: string; building?: CivicId; typeId?: string } = {}): void {
    this.building = HOME[view] ?? opts.building ?? this.building;
    if (view === 'lift') this.liftPlot = opts.plotId ?? null;
    if (opts.typeId) this.cardType = opts.typeId;
    this.view = this.backend.kind === 'offline' && view !== 'lift' && view !== 'design-rooms' ? 'offline' : view;
    if (view === 'statement') {
      this.filter = 'all';
      this.page = 0;
      this.statementData = null;
      this.statementSeq++; // a reply still on its way from an earlier visit is stale
    }
    this.message = null;
    if (opts.plotId) this.pickPlot(opts.plotId);
    if (view === 'booking' && this.step === 'done') this.step = 'choose';
    if (view === 'agreements') this.showing = null;
    if (view === 'furniture' || view === 'tech') this.marketTab = view;
    if (view === 'services') this.marketTab = 'service';
    this.openFlag = true;
    this.root.classList.remove('hidden');
    this.render();
    if (this.view === 'statement') void this.loadStatement();
  }

  /** Fetch the current statement page, then redraw. */
  private async loadStatement(): Promise<void> {
    if (!this.me?.startup) return;
    const seq = ++this.statementSeq;
    this.loadingStatement = true;
    this.render();
    try {
      const data = await this.backend.statement(this.filter, this.page);
      if (seq !== this.statementSeq) return;
      this.statementData = data;
      this.page = data.page;
    } catch (e) {
      if (seq !== this.statementSeq) return;
      this.statementData = statementPage([], this.filter, 0);
      const code = e instanceof BackendError ? e.code : 'offline';
      this.message = { text: t(`cc.err.${code}` as StrKey), tone: 'err' };
    }
    // Only the latest request gets here: it ends the loading state.
    this.loadingStatement = false;
    if (this.openFlag) this.render();
  }

  close(viaEscape: boolean): void {
    if (!this.openFlag) return;
    this.openFlag = false;
    this.root.classList.add('hidden');
    this.onClose(viaEscape);
  }

  /** The page got new state (any visitor): redraw what is open. */
  refresh(): void {
    if (!this.openFlag || this.busy) return;
    if (this.view === 'statement' && !this.loadingStatement) void this.loadStatement();
    else this.render();
  }

  pickPlot(id: string): void {
    const p = plotById(id);
    if (!p || p.storeId) return;
    this.plotId = id;
    this.district = p.district;
    const free = this.occ.freeSpaces(p);
    if (!isFree(free, this.space)) this.space = firstFree(free);
    this.step = 'choose';
  }

  // ------------------------------------------------------------------ events ---
  private async run(fn: () => Promise<string | void>): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.message = null;
    this.render();
    try {
      const ok = await fn();
      await this.onChanged();
      if (ok) this.message = { text: ok, tone: 'ok' };
    } catch (e) {
      const code = e instanceof BackendError ? e.code : 'offline';
      this.message = { text: t(`cc.err.${code}` as StrKey), tone: 'err' };
      if (!(e instanceof BackendError)) console.warn(e);
      await this.onChanged().catch(() => {});
    } finally {
      this.busy = false;
      this.render();
    }
  }

  private onInput(e: Event): void {
    const el = e.target as HTMLInputElement | HTMLSelectElement;
    const name = el.name;
    if (name === 'district') {
      this.district = el.value as DistrictId;
      this.plotId = null;
    } else if (name === 'space') this.space = el.value as Space;
    else if (name === 'months') this.months = Number(el.value);
    else if (name === 'service') this.serviceId = el.value;
    else if (name === 'day') this.serviceDay = el.value;
    else if (name === 'officeCat') this.officeCatId = el.value;
    else return;
    this.message = null;
    this.render();
  }

  private async onClick(e: MouseEvent): Promise<void> {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
    if (!el || this.busy) return;
    const act = el.dataset.act!;
    const arg = el.dataset.arg ?? '';
    switch (act) {
      case 'view':
        this.open(arg as CentreView);
        break;
      case 'filter':
        this.filter = arg as StatementFilter;
        this.page = 0;
        void this.loadStatement();
        break;
      case 'page':
        this.page = Math.max(0, this.page + Number(arg));
        void this.loadStatement();
        break;
      case 'lift':
        this.close(false);
        if (this.liftPlot) this.onPlotLift(this.liftPlot, Number(arg), false);
        else this.onLift(Number(arg));
        break;
      case 'stairs':
        this.close(false);
        if (this.liftPlot) this.onPlotLift(this.liftPlot, Number(arg), true);
        break;
      case 'fam':
        this.pickFamily = arg as FamilyId;
        this.render();
        break;
      case 'pick':
        this.pickType = arg;
        this.message = null;
        this.render();
        break;
      case 'office-preset': {
        const preset = officePresetById(arg);
        if (!preset) break;
        this.selectedOfficePreset = preset.id;
        this.officeCatId = preset.catId;
        try {
          const key = `udyogpur.officePreset.${this.me?.startup?.id ?? 'default'}`;
          localStorage.setItem(key, preset.id);
        } catch { /* ignore storage errors */ }
        const fullName = `${pick(preset.catEn, preset.catBn)} — ${pick(preset.en, preset.bn)}`;
        if (this.me?.startup && this.backend.saveOfficeLayout && this.backend.kind !== 'offline') {
          try {
            await this.backend.saveOfficeLayout(preset.id, preset.floor, preset.wall, true);
            await this.onChanged().catch(() => {});
          } catch {
            // Keep localStorage copy cleanly if DB function is not yet deployed
          }
        }
        this.onToast(t('op.applied', { name: fullName }));
        this.message = { text: t('op.applied', { name: fullName }), tone: 'ok' };
        this.render();
        break;
      }
      case 'build': {
        const plotId = this.me?.booking?.plotId;
        const ty = typeById(arg);
        if (!plotId || !ty) break;
        await this.run(async () => {
          await this.backend.chooseBuildingType(plotId, arg);
          this.onTrack('type_chosen', { plot: plotId, type: arg });
          this.pickType = '';
          return t('ty.done', { name: pick(ty.en, ty.bn) });
        });
        break;
      }
      case 'plot':
        this.pickPlot(arg);
        this.message = null;
        this.render();
        break;
      case 'to-sign':
        this.step = 'sign';
        this.message = null;
        this.render();
        break;
      case 'back':
        this.step = 'choose';
        this.message = null;
        this.render();
        break;
      case 'tab':
        this.marketTab = arg as ItemKind;
        this.message = null;
        this.render();
        break;
      case 'buy': {
        const qty = Number((this.body.querySelector<HTMLSelectElement>(`select[data-qty="${arg}"]`)?.value ?? '1'));
        const item = itemById(arg)!;
        await this.run(async () => {
          await this.backend.buyItem(arg, qty);
          this.onTrack('buy', { item: arg, qty, price: item.price * qty });
          return t('cc.bought', { name: pick(item.en, item.bn), n: n(qty) });
        });
        break;
      }
      case 'slot': {
        const slot = Number(arg);
        const item = itemById(this.serviceId)!;
        await this.run(async () => {
          await this.backend.bookService(this.serviceId, this.serviceDay, slot);
          this.onTrack('service_book', { service: this.serviceId, day: this.serviceDay, slot });
          return t('cc.serviceBooked', { name: pick(item.en, item.bn), day: dayText(this.serviceDay), time: SERVICE_SLOTS[slot] });
        });
        break;
      }
      case 'daily':
        await this.run(async () => {
          await this.backend.claimDaily();
          this.onTrack('coins_daily', {});
          return t('cc.dailyDone', { n: coinText(PRICES.DAILY) });
        });
        break;
      case 'end':
        if (!window.confirm(t('cc.endConfirm'))) return;
        await this.run(async () => {
          await this.backend.endBooking();
          return t('cc.ended');
        });
        break;
      case 'show': {
        this.showing = this.me?.agreements.find((a) => a.no === arg) ?? this.signed;
        this.view = 'agreements';
        this.render();
        break;
      }
      case 'print':
      case 'download': {
        const a = this.me?.agreements.find((x) => x.no === arg) ?? this.signed;
        if (!a) return;
        const html = agreementPage(a, lang());
        if (act === 'download') {
          const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
          const link = Object.assign(document.createElement('a'), { href: url, download: `${a.no}.html` });
          link.click();
          setTimeout(() => URL.revokeObjectURL(url), 2000);
        } else {
          const w = window.open('', '_blank');
          if (w) {
            w.document.write(html);
            w.document.close();
            w.focus();
            w.print();
          }
        }
        break;
      }
    }
  }

  private async onSubmit(form: HTMLFormElement): Promise<void> {
    const data = new FormData(form);
    const val = (k: string) => String(data.get(k) ?? '').trim();
    if (form.dataset.form === 'register') {
      const nameEn = val('nameEn');
      await this.run(async () => {
        await this.backend.registerStartup({ nameEn, nameBn: val('nameBn'), founder: val('founder'), sector: val('sector'), colour: val('colour'), monogram: val('monogram') || nameEn.slice(0, 1) });
        this.onTrack('register', { sector: val('sector') });
        return t('cc.registered', { name: nameEn, n: coinText(PRICES.WELCOME) });
      });
    } else if (form.dataset.form === 'sign') {
      if (!data.get('agree')) {
        this.message = { text: t('cc.mustAgree'), tone: 'err' };
        return this.render();
      }
      const renewing = !!this.me?.booking;
      await this.run(async () => {
        const snap = renewing
          ? await this.backend.renewBooking(this.months, val('signature'))
          : await this.backend.bookSpace({ plotId: this.plotId!, space: this.space, months: this.months, signedName: val('signature') });
        this.signed = snap;
        this.step = 'done';
        this.onTrack('book', { plot: snap.plot, space: snap.space, months: snap.months, total: snap.total, kind: snap.kind });
        this.onToast(t('cc.bookedToast', { no: snap.no, plot: snap.plot }));
        return t('cc.signed', { no: snap.no });
      });
    }
  }

  // ------------------------------------------------------------------ render ---
  private render(): void {
    const parts: string[] = [];
    const head = (title: string, sub: string) => parts.push(`<div class="cc-head"><h2>${esc(title)}</h2><p class="muted">${esc(sub)}</p></div>`);
    const me = this.me;
    const view = this.view;
    const hall = civicById(this.building);
    const fl = hall.floorNames[Math.min(hall.floorNames.length - 1, this.floor)];
    $('centre-title').textContent = pick(hall.en, hall.bn);
    $('centre-floor').textContent = pick(fl.en, fl.bn);
    const needStartup = () => {
      if (me?.startup) return false;
      parts.push(`<p class="cc-note">${esc(t('cc.registerFirst'))}</p>`);
      return true;
    };

    if (view === 'offline') {
      head(t('cc.offline'), t('cc.offlineSub'));
      if (this.offlineReason) parts.push(`<p class="muted small">${esc(this.offlineReason)}</p>`);
    } else if (view === 'lift') {
      head(t('cc.lift'), t('cc.liftSub'));
      const lp = this.liftPlot ? plotById(this.liftPlot) : null;
      if (lp) {
        // A tenant building: every floor, with the startup that has it. 6 floors and up: a numbered grid.
        const ty = typeForPlot(lp);
        const tv = this.occ.tenants.get(lp.id);
        const nameOf = (f: number) => tv?.tenants.whole?.name ?? tv?.tenants.floors[f]?.name ?? '';
        parts.push(`<div class="cc-lift ${ty.floors >= 6 ? 'grid' : ''}">`);
        for (let f = ty.floors - 1; f >= 0; f--) parts.push(`<button class="${f === this.floor ? 'primary' : 'secondary'}" data-act="lift" data-arg="${f}"><b>${f === 0 ? 'G' : n(f)}</b> ${esc(nameOf(f))}</button>`);
        parts.push('</div>');
        parts.push(`<div class="cc-row"><button class="ghost" data-act="stairs" data-arg="${this.floor}">${esc(t('ty.stairs'))}</button></div>`);
      } else {
        parts.push('<div class="cc-lift">');
        hall.floorNames.forEach((f, i) => parts.push(`<button class="${i === this.floor ? 'primary' : 'secondary'}" data-act="lift" data-arg="${i}"><b>${i === 0 ? 'G' : n(i)}</b> ${esc(pick(f.en, f.bn))}</button>`));
        parts.push('</div>');
      }
    } else if (view === 'register') {
      head(t('cc.register'), t('cc.registerSub'));
      if (me?.startup) {
        const s = me.startup;
        parts.push(`<div class="cc-startup"><span class="cc-mono" style="background:${esc(s.colour)}">${esc(s.monogram)}</span><div><b>${esc(s.nameEn)}</b>${s.nameBn ? ` · ${esc(s.nameBn)}` : ''}<div class="muted">${esc(t('cc.founder'))}: ${esc(s.founder)} · ${esc(pick(SECTORS.find((x) => x.id === s.sector)?.en ?? s.sector, SECTORS.find((x) => x.id === s.sector)?.bn))}</div></div></div>`);
        parts.push(`<p>${esc(t('cc.balance'))}: <b>${coinText(me.balance)}</b></p>`);
        parts.push(`<p class="muted">${esc(me.booking ? t('cc.hasSpace', { plot: me.booking.plotId, space: this.spaceName(me.booking.plotId, me.booking.space) }) : t('cc.nextBook'))}</p>`);
      } else {
        parts.push(`<form data-form="register" class="cc-form">
          <label>${esc(t('cc.nameEn'))}<input name="nameEn" required maxlength="${LIMITS.NAME}" autocomplete="off" /></label>
          <label>${esc(t('cc.nameBn'))}<input name="nameBn" maxlength="${LIMITS.NAME}" autocomplete="off" /></label>
          <label>${esc(t('cc.founderName'))}<input name="founder" required maxlength="${LIMITS.FOUNDER}" autocomplete="name" /></label>
          <label>${esc(t('cc.sector'))}<select name="sector">${SECTORS.map((s) => `<option value="${s.id}">${esc(pick(s.en, s.bn))}</option>`).join('')}</select></label>
          <div class="cc-row"><label>${esc(t('cc.colour'))}<input type="color" name="colour" value="#3f8fd8" /></label>
          <label>${esc(t('cc.monogram'))}<input name="monogram" maxlength="${LIMITS.MONOGRAM}" placeholder="A" /></label></div>
          <p class="muted small">${esc(t('cc.browserNote'))}</p>
          <button class="primary" type="submit">${esc(t('cc.registerBtn', { n: coinText(PRICES.WELCOME) }))}</button>
        </form>`);
      }
    } else if (view === 'balance') {
      head(t('bank.balance'), t('bank.balanceSub'));
      if (!needStartup() && me) {
        parts.push(`<div class="cc-balance">${coinText(me.balance)}</div>`);
        const b = me.booking;
        if (b) {
          parts.push(`<table class="cc-sum">
            <tr><td>${esc(t('bank.deposit'))}</td><td>${coinText(b.deposit)}</td></tr>
            <tr><td>${esc(t('bank.paidUntil'))}</td><td>${esc(dayText(b.ends))}</td></tr>
            <tr><td>${esc(t('bank.nextRenewal'))}</td><td>${coinText(b.rent)}</td></tr>
          </table>`);
        } else parts.push(`<p class="muted">${esc(t('bank.noSpace'))}</p>`);
        parts.push(`<div class="cc-tabs"><button class="secondary" data-act="view" data-arg="statement">${esc(t('bank.statement'))}</button><button class="secondary" data-act="view" data-arg="daily">${esc(t('bank.daily'))}</button></div>`);
        parts.push(`<p class="muted small">${esc(t('cc.playCoin'))}</p>`);
      }
    } else if (view === 'statement') {
      head(t('bank.statement'), t('bank.statementSub'));
      if (!needStartup() && me) {
        parts.push(`<div class="cc-tabs">${(['all', 'in', 'out'] as const).map((f) => `<button class="${f === this.filter ? 'primary' : 'secondary'}" data-act="filter" data-arg="${f}">${esc(t(`bank.${f}`))}</button>`).join('')}</div>`);
        const st = this.statementData;
        if (!st) parts.push(`<p class="muted">${esc(t('bank.loading'))}</p>`);
        else {
          parts.push(`<p class="muted">${esc(t('bank.totals', { in: coinText(st.sumIn), out: coinText(st.sumOut) }))}</p>`);
          parts.push(`<div class="cc-pager"><button class="secondary" data-act="page" data-arg="-1" ${st.page <= 0 || this.loadingStatement ? 'disabled' : ''}>${esc(t('bank.prev'))}</button><span class="cc-page">${esc(t('bank.page', { n: n(st.page + 1), m: n(st.pages) }))}</span><button class="secondary" data-act="page" data-arg="1" ${st.page >= st.pages - 1 || this.loadingStatement ? 'disabled' : ''}>${esc(t('bank.next'))}</button></div>`);
          parts.push(`<table class="cc-ledger"><tr><th>${esc(t('cc.when'))}</th><th>${esc(t('cc.what'))}</th><th>±</th><th>${esc(t('cc.after'))}</th></tr>${st.rows
            .map((l) => `<tr><td>${esc(dateText(l.at))}</td><td>${esc(t(`cc.kind.${l.kind}` as StrKey))} <span class="muted">${esc(l.ref.length > 24 ? '' : l.ref)}</span></td><td class="${l.amount < 0 ? 'neg' : 'pos'}">${l.amount > 0 ? '+' : '−'}${coinText(Math.abs(l.amount))}</td><td>${coinText(l.balanceAfter)}</td></tr>`)
            .join('')}</table>`);
        }
      }
    } else if (view === 'daily') {
      head(t('bank.daily'), t('bank.dailySub'));
      if (!needStartup() && me) {
        const claimed = me.lastDaily === dhakaToday();
        parts.push(`<div class="cc-balance">${coinText(me.balance)}</div>`);
        parts.push(`<button class="${claimed ? 'secondary' : 'primary'}" data-act="daily" ${claimed ? 'disabled' : ''}>${esc(claimed ? t('cc.dailyClaimed') : t('cc.dailyBtn', { n: coinText(PRICES.DAILY) }))}</button>`);
      }
    } else if (view === 'type-card') {
      const ty = typeById(this.cardType);
      if (ty) {
        const fam = FAMILIES.find((f) => f.id === ty.family)!;
        head(pick(ty.en, ty.bn), pick(fam.en, fam.bn));
        const row = (k: StrKey, v: string) => `<tr><th>${esc(t(k))}</th><td>${esc(v)}</td></tr>`;
        const plot = { street: false };
        parts.push(`<table class="cc-ledger">${[
          row('tc.floors', n(ty.floors)),
          row('tc.footprint', `${n(ty.footprint.w)} × ${n(ty.footprint.d)} m`),
          row('tc.fee', ty.fee ? coinText(ty.fee) : t('tc.free')),
          row('tc.mult', `× ${n(ty.rentMultiplier)}`),
          row('tc.floorRent', coinText(rentFor(plot, ty, 'floor:0'))),
          row('tc.wholeRent', coinText(rentFor(plot, ty, 'whole'))),
        ].join('')}</table>`);
        parts.push(`<p class="muted">${esc(t('tc.note'))}</p>`);
      }
    } else if (view === 'choose-type') {
      head(t('admin.choose'), t('admin.chooseSub'));
      this.renderPicker(parts);
    } else if (view === 'design-rooms') {
      head(t('admin.rooms'), t('admin.roomsSub'));
      this.renderOfficePresets(parts);
    } else if (view === 'furniture' || view === 'tech' || view === 'services') {
      const tab = this.marketTab;
      head(t('cc.market'), t('cc.marketSub'));
      parts.push(`<div class="cc-tabs">${(['furniture', 'tech', 'service'] as const).map((k) => `<button class="${k === tab ? 'primary' : 'secondary'}" data-act="tab" data-arg="${k}">${esc(t(`cc.tab.${k}` as StrKey))}</button>`).join('')}</div>`);
      if (me) parts.push(`<p class="muted">${esc(t('cc.balance'))}: <b>${coinText(me.balance)}</b>${me.booking ? ` · ${esc(t('cc.deliverTo', { plot: me.booking.plotId }))}` : ''}</p>`);
      if (!needStartup()) {
        if (tab !== 'service') {
          if (!me?.booking) parts.push(`<p class="cc-note">${esc(t('cc.needSpace'))}</p>`);
          parts.push('<div class="cc-items">');
          for (const i of CATALOG.filter((x) => x.kind === tab)) {
            parts.push(`<div class="cc-item"><b>${esc(pick(i.en, i.bn))}</b><span class="muted">${esc(pick(i.vendorEn, i.vendorBn))}</span><span class="cc-price">${coinText(i.price)}</span>
              <div class="cc-row"><select data-qty="${i.id}">${Array.from({ length: MAX_QTY }, (_, k) => `<option value="${k + 1}">${n(k + 1)}</option>`).join('')}</select>
              <button class="primary" data-act="buy" data-arg="${i.id}" ${me?.booking ? '' : 'disabled'}>${esc(t('cc.buy'))}</button></div></div>`);
          }
          parts.push('</div>');
        } else {
          const services = CATALOG.filter((x) => x.kind === 'service');
          const today = dhakaToday();
          if (this.serviceDay < today) this.serviceDay = today;
          const item = itemById(this.serviceId)!;
          parts.push(`<div class="cc-row"><label>${esc(t('cc.service'))}<select name="service">${services.map((s) => `<option value="${s.id}" ${s.id === this.serviceId ? 'selected' : ''}>${esc(pick(s.en, s.bn))} — ${coinText(s.price)}</option>`).join('')}</select></label>
            <label>${esc(t('cc.day'))}<select name="day">${Array.from({ length: SERVICE_DAYS }, (_, k) => addDays(today, k)).map((d) => `<option value="${d}" ${d === this.serviceDay ? 'selected' : ''}>${esc(dayText(d))}</option>`).join('')}</select></label></div>`);
          parts.push(`<p class="muted">${esc(pick(item.vendorEn, item.vendorBn))}</p><div class="cc-slots">`);
          const taken = this.occ.state?.services ?? [];
          SERVICE_SLOTS.forEach((time, slot) => {
            const who = taken.find((x) => x.serviceId === this.serviceId && x.day === this.serviceDay && x.slot === slot);
            const mine = who && who.startupId === me?.startup?.id;
            parts.push(`<button class="${who ? 'secondary taken' : 'primary'}" data-act="slot" data-arg="${slot}" ${who ? 'disabled' : ''}><b>${esc(n(time))}</b><span>${esc(who ? (mine ? t('cc.slotMine') : t('cc.slotTaken', { name: this.occ.startupName(who.startupId) })) : t('cc.slotFree'))}</span></button>`);
          });
          parts.push('</div>');
        }
      }
    } else if (view === 'booking') {
      this.renderBooking(parts, head);
    } else if (view === 'agreements') {
      head(t('cc.agreements'), t('cc.agreementsSub'));
      if (!needStartup() && me) {
        if (this.showing) {
          const a = this.showing;
          parts.push(`<div class="cc-agreement">${agreementBodyHtml(a, lang())}</div>`);
          parts.push(`<div class="cc-row"><button class="secondary" data-act="print" data-arg="${esc(a.no)}">${esc(t('cc.print'))}</button><button class="secondary" data-act="download" data-arg="${esc(a.no)}">${esc(t('cc.download'))}</button><button class="ghost" data-act="view" data-arg="agreements">${esc(t('cc.allAgreements'))}</button></div>`);
        } else if (!me.agreements.length) parts.push(`<p class="muted">${esc(t('cc.noAgreements'))}</p>`);
        else {
          parts.push('<ul class="cc-list">');
          for (const a of me.agreements) {
            const active = !!me.booking && a.plot === me.booking.plotId && a.ends === me.booking.ends;
            parts.push(`<li><button class="secondary" data-act="show" data-arg="${esc(a.no)}"><b>${esc(a.no)}</b> · ${esc(t('place.plot', { id: a.plot }))} · ${esc(spaceText(a.space, a.floors ?? 2, lang()))}<span class="muted">${esc(`${a.starts} → ${a.ends}`)}${active ? ` · ${esc(t('cc.active'))}` : ''}</span></button></li>`);
          }
          parts.push('</ul>');
        }
      }
    }

    if (this.message) parts.push(`<p class="cc-msg ${this.message.tone}" role="status">${esc(this.message.text)}</p>`);
    if (this.busy) parts.push(`<p class="muted cc-busy">${esc(t('cc.working'))}</p>`);
    // Shortcuts to the other counters on this floor.
    this.body.innerHTML = parts.join('');
    this.body.querySelectorAll<HTMLButtonElement>('button').forEach((b) => {
      if (this.busy) b.disabled = true;
    });
  }

  private renderBooking(parts: string[], head: (a: string, b: string) => void): void {
    const me = this.me;
    head(t('cc.booking'), t('cc.bookingSub'));
    if (!me?.startup) {
      parts.push(`<p class="cc-note">${esc(t('cc.registerFirst'))}</p>`);
      return;
    }
    if (this.step === 'done' && this.signed) {
      parts.push(`<div class="cc-agreement">${agreementBodyHtml(this.signed, lang())}</div>`);
      parts.push(`<div class="cc-row"><button class="secondary" data-act="print" data-arg="${esc(this.signed.no)}">${esc(t('cc.print'))}</button><button class="secondary" data-act="download" data-arg="${esc(this.signed.no)}">${esc(t('cc.download'))}</button></div>`);
      return;
    }
    const b = me.booking;
    if (b) {
      // Already has a space: renew or end it.
      parts.push(`<p>${esc(t('cc.hasSpace', { plot: b.plotId, space: this.spaceName(b.plotId, b.space) }))}<br><span class="muted">${esc(t('cc.until', { day: b.ends }))}</span></p>`);
      const total = b.rent * this.months;
      if (this.step === 'sign') return this.renderSign(parts, { no: '—', kind: 'renewal', startup: me.startup.nameEn, founder: me.startup.founder, plot: b.plotId, space: b.space, months: this.months, starts: b.ends, ends: addMonths(b.ends, this.months), rent: b.rent, deposit: b.deposit, total, signedName: '', signedAt: new Date().toISOString(), version: 1 });
      parts.push(`<div class="cc-row"><label>${esc(t('cc.renewFor'))}<select name="months">${TERMS.map((m) => `<option value="${m}" ${m === this.months ? 'selected' : ''}>${esc(m === 1 ? t('cc.month1') : t('cc.months', { n: n(m) }))}</option>`).join('')}</select></label></div>`);
      parts.push(`<p>${esc(t('cc.renewCost', { total: coinText(total) }))} · ${esc(t('cc.balance'))}: <b>${coinText(me.balance)}</b></p>`);
      parts.push(`<div class="cc-row"><button class="primary" data-act="to-sign" ${me.balance < total ? 'disabled' : ''}>${esc(t('cc.renew'))}</button><button class="secondary" data-act="end">${esc(t('cc.end'))}</button></div>`);
      return;
    }
    const plot = this.plotId ? plotById(this.plotId) ?? null : null;
    if (this.step === 'sign' && plot) {
      const c = bookingCost(plot, typeForPlot(plot), this.space, this.months);
      const today = dhakaToday();
      return this.renderSign(parts, { no: '—', kind: 'new', startup: me.startup.nameEn, founder: me.startup.founder, plot: plot.id, space: this.space, floors: typeForPlot(plot).floors, months: this.months, starts: today, ends: addMonths(today, this.months), rent: c.rent, deposit: c.deposit, total: c.total, signedName: '', signedAt: new Date().toISOString(), version: 1 });
    }
    // 1. Where.
    parts.push(`<div class="cc-row"><label>${esc(t('cc.district'))}<select name="district">${DISTRICTS.map((d) => `<option value="${d.id}" ${d.id === this.district ? 'selected' : ''}>${esc(pick(d.en, d.bn))}</option>`).join('')}</select></label></div>`);
    const list = PLOTS.filter((p) => p.district === this.district && !p.storeId);
    parts.push('<div class="cc-plots">');
    for (const p of list) {
      const free = this.occ.freeSpaces(p);
      const state = free.whole ? 'free' : free.floors.some(Boolean) ? 'part' : 'full';
      parts.push(`<button class="cc-plot ${state}${p.id === this.plotId ? ' on' : ''}" data-act="plot" data-arg="${p.id}" ${state === 'full' ? 'disabled' : ''} title="${esc(this.plotTitle(p))}">${esc(p.id)}</button>`);
    }
    parts.push(`</div><p class="muted small">${esc(t('cc.plotLegend'))}</p>`);
    if (!plot) {
      parts.push(`<p class="cc-note">${esc(t('cc.pickPlot'))}</p>`);
      return;
    }
    // 2. Which space, how long.
    const free = this.occ.freeSpaces(plot);
    const type = typeForPlot(plot);
    if (!isFree(free, this.space)) this.space = firstFree(free);
    parts.push(`<h3>${esc(t('place.plot', { id: plot.id }))} · ${esc(pick(districtById(plot.district).en, districtById(plot.district).bn))}${plot.street ? ` · ${esc(t('cc.mainStreet'))}` : ''}</h3>`);
    parts.push('<div class="cc-spaces">');
    for (const s of spacesOf(type)) {
      const c = bookingCost(plot, type, s, 1);
      const floor = spaceFloor(s);
      const holder = floor === null ? this.occ.tenants.get(plot.id)?.tenants.whole : this.occ.tenants.get(plot.id)?.tenants.floors[floor];
      const open = isFree(free, s);
      parts.push(`<label class="cc-space ${open ? '' : 'off'}"><input type="radio" name="space" value="${s}" ${s === this.space ? 'checked' : ''} ${open ? '' : 'disabled'} /><b>${esc(spaceText(s, type.floors, lang()))}</b><span>${esc(t('cc.perMonth', { n: coinText(c.rent) }))}</span>${holder ? `<span class="muted">${esc(holder.name)}</span>` : ''}</label>`);
    }
    parts.push('</div>');
    parts.push(`<div class="cc-row"><label>${esc(t('cc.term'))}<select name="months">${TERMS.map((m) => `<option value="${m}" ${m === this.months ? 'selected' : ''}>${esc(m === 1 ? t('cc.month1') : t('cc.months', { n: n(m) }))}</option>`).join('')}</select></label></div>`);
    const c = bookingCost(plot, type, this.space, this.months);
    parts.push(`<table class="cc-sum"><tr><td>${esc(t('cc.rentLine', { n: n(this.months), rent: coinText(c.rent) }))}</td><td>${coinText(c.rent * this.months)}</td></tr><tr><td>${esc(t('cc.depositLine'))}</td><td>${coinText(c.deposit)}</td></tr><tr class="total"><td>${esc(t('cc.total'))}</td><td>${coinText(c.total)}</td></tr><tr><td>${esc(t('cc.balance'))}</td><td>${coinText(me.balance)}</td></tr></table>`);
    const short = me.balance < c.total;
    if (short) parts.push(`<p class="cc-note">${esc(t('cc.err.funds'))}</p>`);
    parts.push(`<button class="primary" data-act="to-sign" ${short || !isFree(free, this.space) ? 'disabled' : ''}>${esc(t('cc.readAgreement'))}</button>`);
  }

  private renderSign(parts: string[], draft: AgreementSnapshot): void {
    parts.push(`<div class="cc-agreement draft">${agreementBodyHtml(draft, lang())}</div>`);
    parts.push(`<form data-form="sign" class="cc-form">
      <label>${esc(t('cc.signHere', { name: draft.founder }))}<input name="signature" required autocomplete="off" maxlength="60" /></label>
      <label class="check"><input type="checkbox" name="agree" /> ${esc(t('cc.agree'))}</label>
      <div class="cc-row"><button class="primary" type="submit">${esc(t('cc.signPay', { n: coinText(draft.total) }))}</button><button class="ghost" type="button" data-act="back">${esc(t('cc.back'))}</button></div>
    </form>`);
  }

  /** Render the 28 B-type office categories × 5 presets (140 layouts) inside Admin Hall. */
  private renderOfficePresets(parts: string[]): void {
    if (!this.selectedOfficePreset && this.me?.startup) {
      const savedDb = this.occ.state?.officeLayouts?.find((o) => o.startupId === this.me?.startup?.id);
      if (savedDb) this.selectedOfficePreset = savedDb.presetId;
    }
    if (!this.selectedOfficePreset) {
      try {
        const key = `udyogpur.officePreset.${this.me?.startup?.id ?? 'default'}`;
        this.selectedOfficePreset = localStorage.getItem(key) || '';
      } catch { /* ignore */ }
    }
    if (this.me?.booking) {
      parts.push(`<p class="muted">${esc(t('cc.hasSpace', { plot: this.me.booking.plotId, space: this.spaceName(this.me.booking.plotId, this.me.booking.space) }))}</p>`);
    }
    const current = this.selectedOfficePreset ? officePresetById(this.selectedOfficePreset) : undefined;
    if (current) {
      const fullName = `${pick(current.catEn, current.catBn)} — ${pick(current.en, current.bn)}`;
      parts.push(`<p class="cc-note">${esc(t('op.current', { name: fullName }))}</p>`);
    }
    parts.push(`<div class="cc-row"><label>${esc(t('op.category'))}<select name="officeCat">${OFFICE_CATEGORIES.map((c) => `<option value="${c.id}" ${c.id === this.officeCatId ? 'selected' : ''}>${esc(pick(c.en, c.bn))}</option>`).join('')}</select></label></div>`);
    parts.push('<div class="cc-items">');
    for (const p of officePresetsForCategory(this.officeCatId)) {
      const active = p.id === this.selectedOfficePreset;
      const floorText = t(p.floor === 'tile' ? 'op.floor.tile' : 'op.floor.wood');
      parts.push(`<button class="cc-item cc-type ${active ? 'on' : ''}" data-act="office-preset" data-arg="${p.id}"><b><span style="display:inline-block;width:10px;height:10px;border-radius:3px;background:${esc(p.accent)};margin-right:6px;vertical-align:middle"></span>${esc(pick(p.en, p.bn))} (${esc(p.badge)})</b><span class="muted">${esc(floorText)} · ${esc(t('op.stands', { n: n(p.stands) }))}</span><span class="muted">${esc(t('op.divided'))}</span><span class="cc-price">${esc(active ? t('op.selected') : t('op.apply'))}</span></button>`);
    }
    parts.push('</div>');
    const studioHref = current ? `./office-studio.html?preset=${encodeURIComponent(current.id)}` : './office-studio.html';
    parts.push(`<p class="muted small">${esc(t('op.studioNote'))}</p>`);
    parts.push(`<div class="cc-row"><a class="primary" href="${studioHref}" target="_blank" rel="noopener" style="text-decoration:none;display:inline-block;padding:8px 14px;border-radius:8px">${esc(t('op.openStudio'))}</a>${this.me?.booking ? '' : `<button class="secondary" data-act="view" data-arg="booking">${esc(t('admin.toBooking'))}</button>`}</div>`);
  }

  /** The "Choose your building" counter, drawn from pickerState. */
  private renderPicker(parts: string[]): void {
    const me = this.me;
    const bk = me?.booking ?? null;
    const plot = bk ? plotById(bk.plotId) ?? null : null;
    const tv = bk ? this.occ.tenants.get(bk.plotId) : undefined;
    const others = !!tv && [tv.tenants.whole, ...tv.tenants.floors].some((x) => x && x.startupId !== me?.startup?.id);
    const st = pickerState({ startup: !!me?.startup, booking: bk, plot, others, today: dhakaToday(), balance: me?.balance ?? 0, typeId: this.pickType || undefined });
    if (st.kind === 'no_startup') {
      parts.push(`<p class="cc-note">${esc(t('ty.noStartup'))}</p>`);
      return;
    }
    if (st.kind === 'no_space') {
      parts.push(`<p class="cc-note">${esc(t('ty.noSpace'))}</p>`);
      parts.push(`<button class="primary" data-act="view" data-arg="booking">${esc(t('admin.toBooking'))}</button>`);
      return;
    }
    const cur = st.current!;
    parts.push(`<p class="muted">${esc(t('ty.current', { name: pick(cur.en, cur.bn) }))} · ${esc(t('cc.hasSpace', { plot: bk!.plotId, space: this.spaceName(bk!.plotId, bk!.space) }))}</p>`);
    if (st.kind === 'locked') {
      parts.push(`<p class="cc-note">${esc(t('ty.locked'))}</p>`);
      return;
    }
    parts.push(`<div class="cc-tabs">${FAMILIES.map((f) => `<button class="${f.id === this.pickFamily ? 'primary' : 'secondary'}" data-act="fam" data-arg="${f.id}">${esc(pick(f.en, f.bn))}</button>`).join('')}</div>`);
    parts.push('<div class="cc-items">');
    for (const ty of BUILDING_TYPES.filter((x) => x.family === this.pickFamily)) {
      const why = st.disabled[ty.id];
      parts.push(`<button class="cc-item cc-type ${ty.id === this.pickType ? 'on' : ''}" data-act="pick" data-arg="${ty.id}" ${why ? 'disabled' : ''}><b>${esc(pick(ty.en, ty.bn))}</b><span class="muted">${esc(t('place.type', { name: `${n(ty.footprint.w)}×${n(ty.footprint.d)} m`, n: n(ty.floors) }))}</span><span class="cc-price">${ty.fee ? esc(coinText(ty.fee)) : esc(t('tc.free'))} · × ${esc(n(ty.rentMultiplier))}</span>${why ? `<span class="muted">${esc(t(`ty.dis.${why}` as StrKey))}</span>` : ''}</button>`);
    }
    parts.push('</div>');
    const q = st.quote;
    if (!q || !q.ok) {
      parts.push(`<p class="muted">${esc(t('ty.pick'))}</p>`);
      return;
    }
    const signed = (v: number) => (v < 0 ? `−${coinText(-v)}` : coinText(v));
    parts.push(`<table class="cc-sum"><tr><td>${esc(t('ty.fee'))}</td><td>${coinText(q.fee)}</td></tr><tr><td>${esc(t('ty.depositDiff'))}</td><td>${signed(q.depositDiff)}</td></tr><tr><td>${esc(t('ty.rentDiff', { n: n(q.monthsLeft) }))}</td><td>${signed(q.rentDiff)}</td></tr><tr class="total"><td>${esc(t('ty.total'))}</td><td>${signed(q.total)}</td></tr><tr><td>${esc(t('cc.balance'))}</td><td>${coinText(me?.balance ?? 0)}</td></tr></table>`);
    parts.push(`<p class="cc-note">${esc(t('ty.warn'))}</p>`);
    if (st.short) parts.push(`<p class="cc-note">${esc(t('ty.short', { n: coinText(st.short) }))}</p>`);
    parts.push(`<button class="primary" data-act="build" data-arg="${this.pickType}" ${st.short ? 'disabled' : ''}>${esc(q.total > 0 ? t('ty.confirm', { n: coinText(q.total) }) : t('ty.confirmFree'))}</button>`);
  }

  /** A booked space in words ("the first floor", "the whole building (2 floors)"). */
  private spaceName(plotId: string, space: Space): string {
    const plot = plotById(plotId);
    return spaceText(space, plot ? typeForPlot(plot).floors : 2, lang());
  }

  private plotTitle(p: Plot): string {
    const v = this.occ.tenants.get(p.id);
    if (!v) return t('place.available');
    return [v.tenants.whole, ...v.tenants.floors].filter(Boolean).map((x) => x!.name).join(' · ');
  }
}
