import { canSendChat, validateChatText, type ChatKind } from '../life/chat';
import { getWorldClock } from '../life/clock';
import { BUILD_OPTIONS, HAIR_COLORS, LIFE_CONFIG, SHIRT_COLORS, SKIN_TONES, type AvatarLook, type BodyBuild } from '../life/config';
import { DAILY_FULL_RATE_BAND, ENERGY_MAX, JOBS, TOTAL_JOB_SLOTS, jobById, levelFromXp } from '../life/jobs';
import { aptBuildingById, aptUnitById } from '../housing/aptCatalog';
import { landmarkForApartment, landmarkForEmployer, CITY_LANDMARKS } from '../life/landmarks';
import { SEEDED_RIDES, canAcceptRide, createRideRequest, type RideRequest } from '../life/rides';
import { FREE_STARTER_IDS, WARDROBE_ITEMS, canBuyWardrobeItem, equipWardrobeItem, uniformsForJob, type EquippedOutfit } from '../life/wardrobe';
import { APARTMENTS, SEEDED_CASES, SEEDED_GIGS, canPostGig, canRentApartment, type FreelanceGig, type PoliceCase } from '../life/systems';
import { formatUc } from '../life/wallet';
import { LifeError, type LifeBackend, type LifeState } from '../net/lifeTypes';
import { LocalPresenceTransport, type PresenceTransport } from '../net/presence';

type PhoneApp = 'home' | 'bank' | 'profile' | 'jobs' | 'chat' | 'shop' | 'home_apt' | 'police' | 'gigs' | 'rides';

const STYLE_ID = 'city-life-phone-styles';
function injectPhoneStyles(): void {
  if (document.getElementById(STYLE_ID)) return;
  const st = document.createElement('style');
  st.id = STYLE_ID;
  st.textContent = `
    #cl-phone {
      position: fixed;
      right: 18px;
      bottom: 66px;
      width: 312px;
      max-height: min(600px, calc(100vh - 96px));
      background: #0f172a;
      color: #f8fafc;
      border-radius: 30px;
      border: 6px solid #1e293b;
      box-shadow: 0 24px 60px rgba(0,0,0,0.52);
      display: flex;
      flex-direction: column;
      overflow: hidden;
      z-index: 95;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }
    #cl-phone.hidden { display: none !important; }
    .clp-status {
      display: flex; justify-content: space-between; align-items: center;
      padding: 10px 16px 8px; font-size: 11px; font-weight: 700; color: #cbd5e1;
      background: rgba(15,23,42,0.92); border-bottom: 1px solid rgba(255,255,255,0.08);
    }
    .clp-body { flex: 1; overflow-y: auto; padding: 14px; display: flex; flex-direction: column; gap: 10px; }
    .clp-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .clp-title { font-size: 16px; font-weight: 800; }
    .clp-back { background: #1e293b; border: none; color: #e2e8f0; border-radius: 8px; padding: 4px 10px; cursor: pointer; font-size: 12px; font-weight: 600; }
    .clp-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-top: 4px; }
    .clp-app {
      display: flex; flex-direction: column; align-items: center; gap: 6px;
      background: #1e293b; border: 1px solid rgba(255,255,255,0.08);
      border-radius: 16px; padding: 12px 6px; color: #f8fafc;
      font-size: 11px; font-weight: 700; cursor: pointer; transition: transform 0.1s, border-color 0.15s;
    }
    .clp-app:hover { border-color: #38bdf8; transform: translateY(-1px); }
    .clp-app.dim { opacity: 0.52; }
    .clp-ico {
      width: 34px; height: 34px; border-radius: 10px; display: grid; place-items: center;
      font-size: 15px; font-weight: 800; color: #fff;
    }
    .clp-card {
      background: linear-gradient(135deg, #0f766e, #1e3a5f);
      border-radius: 16px; padding: 14px; display: flex; flex-direction: column; gap: 6px;
    }
    .clp-row { display: flex; gap: 6px; align-items: center; }
    .clp-row between { justify-content: space-between; }
    .clp-input {
      width: 100%; padding: 8px 10px; border-radius: 10px; border: 1px solid rgba(255,255,255,0.16);
      background: #1e293b; color: #f8fafc; font-size: 12.5px; outline: none; box-sizing: border-box;
    }
    .clp-btn {
      flex: 1; padding: 8px 10px; border: none; border-radius: 10px;
      background: #14b8a6; color: #042f2e; font-size: 12px; font-weight: 800; cursor: pointer;
    }
    .clp-btn.alt { background: #334155; color: #f8fafc; }
    .clp-btn.danger { background: #7f1d1d; color: #fecaca; }
    .clp-swatches { display: flex; gap: 6px; flex-wrap: wrap; }
    .clp-sw {
      width: 24px; height: 24px; border-radius: 50%; border: 2px solid transparent; cursor: pointer; padding: 0;
    }
    .clp-sw.on { border-color: #38bdf8; box-shadow: 0 0 0 2px #0f172a inset; }
    .clp-msg { font-size: 11.5px; padding: 7px 10px; border-radius: 10px; background: #1e293b; color: #5eead4; }
    .clp-msg.err { color: #fca5a5; }
    .clp-ledger { display: flex; flex-direction: column; gap: 5px; max-height: 150px; overflow-y: auto; }
    .clp-lrow { display: flex; justify-content: space-between; font-size: 11px; padding: 5px 8px; background: rgba(255,255,255,0.04); border-radius: 8px; }
    .clp-pos { color: #4ade80; font-weight: 700; }
    .clp-neg { color: #f87171; font-weight: 700; }
    .clp-homebar { padding: 8px; display: flex; justify-content: center; border-top: 1px solid rgba(255,255,255,0.08); }
    .clp-pill { width: 96px; height: 4px; border-radius: 99px; background: #475569; cursor: pointer; border: none; }
  `;
  document.head.appendChild(st);
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export class PhoneUI {
  private readonly root: HTMLDivElement;
  private app: PhoneApp = 'home';
  private openFlag = false;
  private life: LifeState | null = null;
  private msg: { text: string; err: boolean } | null = null;
  private clockTimer: number | null = null;
  private draftLook: AvatarLook | null = null;
  private chatTab: 'nearby' | 'shout' | 'online' = 'nearby';
  private lastChatSent = 0;
  private ownedClothes: string[] = [...FREE_STARTER_IDS];
  private equipped: EquippedOutfit = { top: 'top_tee_teal', bottom: 'bot_jeans_dark', shoes: 'shoe_runner_white' };
  private rentedUnitId: string | null = null;
  private cases: PoliceCase[] = SEEDED_CASES.map((c) => ({ ...c }));
  private gigs: FreelanceGig[] = SEEDED_GIGS.map((g) => ({ ...g }));
  private rides: RideRequest[] = SEEDED_RIDES.map((r) => ({ ...r }));
  private jobFilterCat = 'All';
  private jobSearch = '';
  private readonly presence: PresenceTransport;

  onOpenMap: () => void = () => {};
  onOpenGarage: () => void = () => {};
  onOpenLogin: () => void = () => {};
  onToast: (text: string) => void = () => {};
  onAvatarChange: (look: AvatarLook) => void = () => {};
  onSetGps: (x: number, z: number, plotId: string, label: string) => void = () => {};
  onLeaseChange: (unitId: string | null) => void = () => {};
  private aptFilter = '';
  /** The unit you rent now, or null. */
  get leaseUnitId(): string | null { return this.rentedUnitId; }
  /** Puts a saved lease back after a reload (no deposit, no toast). */
  restoreLease(unitId: string | null): void {
    this.rentedUnitId = unitId;
    this.onLeaseChange(unitId);
    if (this.isOpen) this.render();
  }
  /** Ends the lease from outside (evicted for unpaid rent). */
  endLeaseNow(why: string): void {
    this.rentedUnitId = null;
    this.onLeaseChange(null);
    this.msg = { text: why, err: true };
    if (this.isOpen) this.render();
  }
  onClose: () => void = () => {};
  getPlayerPos: () => { x: number; z: number } = () => ({ x: 0, z: 0 });

  constructor(private readonly backend: LifeBackend, presence?: PresenceTransport) {
    this.presence = presence ?? new LocalPresenceTransport();
    injectPhoneStyles();
    this.root = document.createElement('div');
    this.root.id = 'cl-phone';
    this.root.className = 'hidden';
    document.body.appendChild(this.root);

    this.root.addEventListener('click', (e) => void this.handleClick(e));
    this.root.addEventListener('change', (e) => {
      const el = e.target as HTMLElement;
      if (el.id === 'clp-apt-filter' && el instanceof HTMLSelectElement) {
        this.aptFilter = el.value;
        this.render();
      }
      if (el.id === 'clp-job-cat' && el instanceof HTMLSelectElement) {
        this.jobFilterCat = el.value;
        this.render();
      }
    });
    this.root.addEventListener('input', (e) => {
      const el = e.target as HTMLElement;
      if (el.id === 'clp-job-q' && el instanceof HTMLInputElement) {
        this.jobSearch = el.value;
        this.render();
        const ref = this.root.querySelector('#clp-job-q') as HTMLInputElement | null;
        if (ref) { ref.focus(); ref.setSelectionRange(ref.value.length, ref.value.length); }
      }
    });
    this.backend.subscribe(() => void this.refresh());
    this.presence.onUpdate(() => {
      if (this.openFlag && this.app === 'chat') this.render();
    });
    if (!presence) {
      this.presence.start({
        userId: 'guest-local', displayName: 'Guest', skin: SKIN_TONES[2], hair: HAIR_COLORS[0], shirt: SHIRT_COLORS[0], build: 'regular',
        x: 0, y: 0, z: 0, yaw: 0, updatedAt: Date.now(),
      });
    }
  }

  get isOpen(): boolean {
    return this.openFlag;
  }

  async refresh(): Promise<void> {
    try {
      this.life = await this.backend.state();
      if (this.life.profile && !this.draftLook) {
        this.draftLook = {
          skin: this.life.profile.skin,
          hair: this.life.profile.hair,
          shirt: this.life.profile.shirt,
          build: this.life.profile.build,
        };
      }
      if (this.openFlag) this.render();
    } catch {
      /* ignore transient fetch errors */
    }
  }

  async toggle(force?: boolean): Promise<void> {
    const next = force !== undefined ? force : !this.openFlag;
    if (next === this.openFlag) return;
    this.openFlag = next;
    this.root.classList.toggle('hidden', !next);
    if (next) {
      this.msg = null;
      await this.refresh();
      this.render();
      this.clockTimer = window.setInterval(() => {
        const el = this.root.querySelector('.clp-clock');
        if (el) {
          const clk = getWorldClock();
          el.textContent = `Day ${clk.day} · ${clk.formatted}`;
        }
      }, 15000);
    } else {
      if (this.clockTimer !== null) {
        window.clearInterval(this.clockTimer);
        this.clockTimer = null;
      }
      this.onClose();
    }
  }

  openApp(app: PhoneApp): void {
    this.app = app;
    this.msg = null;
    void this.toggle(true).then(() => this.render());
  }

  private async handleClick(e: MouseEvent): Promise<void> {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
    if (!el) return;
    const act = el.dataset.act!;
    const arg = el.dataset.arg ?? '';

    try {
      if (act === 'home') { this.app = 'home'; this.msg = null; this.render(); }
      else if (act === 'close') { void this.toggle(false); }
      else if (act === 'app') {
        if (arg === 'map') { void this.toggle(false); this.onOpenMap(); }
        else if (arg === 'car') { void this.toggle(false); this.onOpenGarage(); }
        else if (arg === 'bank' || arg === 'profile' || arg === 'jobs' || arg === 'chat' || arg === 'shop' || arg === 'home_apt' || arg === 'police' || arg === 'gigs' || arg === 'rides') { this.app = arg; this.msg = null; this.render(); }
        else { this.onToast(`${arg} unlocks in the next City Life stage.`); }
      } else if (act === 'signin') {
        void this.toggle(false);
        this.onOpenLogin();
      } else if (act === 'deposit' || act === 'withdraw') {
        const raw = (this.root.querySelector('#clp-amount') as HTMLInputElement | null)?.value ?? '';
        const amt = arg === 'max'
          ? (act === 'deposit' ? (this.life?.cash ?? 0) : Math.min(this.life?.bank ?? 0, LIFE_CONFIG.POCKET_CASH_CAP - (this.life?.cash ?? 0)))
          : Number(arg || raw);
        if (!Number.isFinite(amt) || amt <= 0) throw new LifeError('bad_input', 'Enter a positive amount.');
        if (act === 'deposit') await this.backend.deposit(Math.floor(amt));
        else await this.backend.withdraw(Math.floor(amt));
        this.msg = { text: act === 'deposit' ? `Deposited ${formatUc(amt)} to bank.` : `Withdrew ${formatUc(amt)} to pocket.`, err: false };
        await this.refresh();
      } else if (act === 'transfer') {
        const to = (this.root.querySelector('#clp-to') as HTMLInputElement | null)?.value ?? '';
        const amt = Number((this.root.querySelector('#clp-tamt') as HTMLInputElement | null)?.value ?? '0');
        await this.backend.transfer(to, Math.floor(amt));
        this.msg = { text: `Sent ${formatUc(amt)} to ${to.trim()}.`, err: false };
        await this.refresh();
      } else if (act === 'sw' && this.draftLook) {
        const [field, value] = arg.split(':');
        if (field === 'skin' || field === 'hair' || field === 'shirt') this.draftLook[field] = value;
        else if (field === 'build') this.draftLook.build = value as BodyBuild;
        this.onAvatarChange(this.draftLook);
        this.render();
      } else if (act === 'save-look' && this.draftLook) {
        await this.backend.setAppearance(this.draftLook);
        this.msg = { text: 'Appearance saved!', err: false };
        this.onAvatarChange(this.draftLook);
        await this.refresh();
      } else if (act === 'signout') {
        await this.backend.signOut();
        this.msg = { text: 'Signed out.', err: false };
        await this.refresh();
      } else if (act === 'apply-job') {
        if (!this.backend.applyJob) throw new LifeError('offline', 'Jobs sync coming to live server in Stage 2 SQL.');
        await this.backend.applyJob(arg);
        const j = jobById(arg);
        this.msg = { text: `Hired as ${j?.title ?? arg}!`, err: false };
        await this.refresh();
      } else if (act === 'quit-job') {
        if (!this.backend.quitJob) throw new LifeError('offline', 'Jobs sync coming to live server in Stage 2 SQL.');
        await this.backend.quitJob();
        this.msg = { text: 'You left your job. Your slot is open again.', err: false };
        await this.refresh();
      } else if (act === 'work-shift') {
        if (!this.backend.completeShift) throw new LifeError('offline', 'Shifts sync coming to live server in Stage 2 SQL.');
        const res = await this.backend.completeShift();
        this.msg = { text: `Shift complete! +${formatUc(res.paid)} to bank (+${res.xpGain} XP).`, err: false };
        await this.refresh();
      } else if (act === 'rest-energy') {
        if (!this.backend.restEnergy) throw new LifeError('offline', 'Rest unavailable.');
        const nextE = await this.backend.restEnergy();
        this.msg = { text: `Rested! Energy is now ${nextE}/${ENERGY_MAX}.`, err: false };
        await this.refresh();
      } else if (act === 'chat-tab') {
        this.chatTab = arg as 'nearby' | 'shout' | 'online';
        this.render();
      } else if (act === 'chat-send') {
        const input = this.root.querySelector('#clp-chat-in') as HTMLInputElement | null;
        const now = Date.now();
        if (!canSendChat(this.lastChatSent, now)) {
          this.msg = { text: 'Slow down — wait 2 seconds between messages.', err: true };
          this.render();
          return;
        }
        const v = validateChatText(input?.value ?? '');
        if (!v.ok) {
          this.msg = { text: v.reason === 'profanity' ? 'Message blocked by chat filter.' : v.reason === 'too_long' ? 'Max 200 characters.' : 'Type a message first.', err: true };
          this.render();
          return;
        }
        this.lastChatSent = now;
        const kind: ChatKind = this.chatTab === 'shout' ? 'shout' : 'nearby';
        this.presence.sendChat(kind, v.text);
        if (input) input.value = '';
        this.msg = null;
        this.render();
      } else if (act === 'toggle-block') {
        if (this.presence.isBlocked(arg)) this.presence.unblock(arg);
        else this.presence.block(arg);
        this.render();
      } else if (act === 'buy-cloth') {
        const check = canBuyWardrobeItem(arg, this.ownedClothes, this.life?.bank ?? 0);
        if (!check.ok) {
          this.msg = { text: check.code === 'funds' ? 'Not enough bank balance.' : 'Already owned.', err: true };
          this.render();
          return;
        }
        if (this.backend.buyWardrobeItem) {
          await this.backend.buyWardrobeItem(check.item.id);
          await this.refresh();
        }
        this.ownedClothes.push(check.item.id);
        const eq = equipWardrobeItem(this.equipped, check.item.id, this.ownedClothes);
        if (eq.ok) {
          this.equipped = eq.next;
          if (check.item.slot === 'top') {
            const p = this.draftLook ?? this.life?.profile;
            const nextLook: AvatarLook = {
              skin: p?.skin ?? '#d29c70',
              hair: p?.hair ?? '#1c1917',
              shirt: check.item.color,
              build: p?.build ?? 'regular',
            };
            this.draftLook = nextLook;
            this.onAvatarChange(nextLook);
          }
        }
        this.msg = { text: `Bought & wearing ${check.item.name}!`, err: false };
        this.render();
      } else if (act === 'wear-cloth') {
        const unlockedUniforms = uniformsForJob(this.life?.jobId).map((u) => u.id);
        const effectiveOwned = [...new Set([...this.ownedClothes, ...unlockedUniforms])];
        const eq = equipWardrobeItem(this.equipped, arg, effectiveOwned);
        if (eq.ok) {
          this.equipped = eq.next;
          const item = WARDROBE_ITEMS.find((w) => w.id === arg);
          if (item && item.slot === 'top') {
            const p = this.draftLook ?? this.life?.profile;
            const nextLook: AvatarLook = {
              skin: p?.skin ?? '#d29c70',
              hair: p?.hair ?? '#1c1917',
              shirt: item.color,
              build: p?.build ?? 'regular',
            };
            this.draftLook = nextLook;
            this.onAvatarChange(nextLook);
          }
          this.msg = { text: `Now wearing ${item?.name ?? 'outfit'}!`, err: false };
          this.render();
        }
      } else if (act === 'view-apt-3d') {
        const unit = APARTMENTS.find((u) => u.id === arg);
        if (unit) {
          const gen = aptUnitById(unit.id);
          const b = gen ? aptBuildingById(gen.buildingId) : undefined;
          window.open(`/apartments.html?type=${b?.typeId ?? 'glass-3'}&floor=${unit.floor}${gen ? `&unit=${gen.planId}` : ''}`, '_blank');
        }
      } else if (act === 'rent-apt') {
        const unit = APARTMENTS.find((u) => u.id === arg);
        if (!unit) return;
        const chk = canRentApartment(unit, this.life?.bank ?? 0, this.rentedUnitId);
        if (!chk.ok) {
          this.msg = { text: chk.code === 'has_home' ? 'Leave your current apartment first.' : 'Not enough bank balance.', err: true };
        } else {
          // Prefer live Supabase rentApartment RPC; fall back to local payRent.
          if (this.backend.rentApartment) {
            await this.backend.rentApartment(unit.id);
            await this.refresh();
          } else {
            try { await this.backend.payRent?.(unit.dailyRent, `rent:${unit.id}`); } catch {
              this.msg = { text: 'Not enough bank balance for the first day.', err: true };
              this.render();
              return;
            }
          }
          this.rentedUnitId = unit.id;
          this.onLeaseChange(unit.id);
          this.msg = { text: `Booked ${unit.building} (${unit.size})! ${unit.dailyRent} UC/day, first day paid.`, err: false };
        }
        this.render();
      } else if (act === 'leave-apt') {
        if (this.backend.endLease) await this.backend.endLease();
        this.rentedUnitId = null;
        this.onLeaseChange(null);
        this.msg = { text: 'Lease ended. Unit is now open.', err: false };
        this.render();
      } else if (act === 'file-case') {
        const loc = (this.root.querySelector('#clp-case-loc') as HTMLInputElement | null)?.value.trim() || 'Main Street';
        const det = (this.root.querySelector('#clp-case-det') as HTMLInputElement | null)?.value.trim() || 'Reported theft.';
        let id = `CASE-${101 + this.cases.length}`;
        if (this.backend.fileComplaint) {
          id = await this.backend.fileComplaint('pickpocket', loc, det);
        }
        this.cases.unshift({ id, reporterName: this.life?.profile?.displayName ?? 'Citizen', kind: 'pickpocket', location: loc, details: det, status: 'open', claimedBy: null, createdAt: Date.now() });
        this.msg = { text: `Complaint ${id} filed with Police HQ.`, err: false };
        this.render();
      } else if (act === 'gps-landmark') {
        const [lx, lz, plotId, ...rest] = arg.split('|');
        const label = rest.join('|') || 'Destination';
        this.onSetGps(Number(lx), Number(lz), plotId || '—', label);
        this.msg = { text: `GPS pinned: ${plotId} · ${label}. Drive your car or call Auto!`, err: false };
        this.render();
      } else if (act === 'call-auto') {
        const [lx, lz, plotId, ...rest] = arg.split('|');
        const label = rest.join('|') || 'Destination';
        const pos = this.getPlayerPos();
        const ride = createRideRequest({
          id: `RIDE-${201 + this.rides.length}`,
          passengerName: this.life?.profile?.displayName ?? 'Citizen',
          pickupPlot: 'C-01',
          pickupX: Math.round(pos.x),
          pickupZ: Math.round(pos.z),
          destPlot: plotId || '—',
          destLabel: label,
          destX: Number(lx),
          destZ: Number(lz),
        });
        this.rides.unshift(ride);
        this.app = 'rides';
        this.msg = { text: `Auto called to ${plotId} (${label})! Fare: ${ride.fare} UC · ETA ~${ride.etaSec}s`, err: false };
        this.render();
      } else if (act === 'accept-ride') {
        if (!canAcceptRide(this.life?.jobId)) {
          this.msg = { text: 'Only Taxi/Bus Drivers or Delivery Riders can accept rides!', err: true };
          this.render();
          return;
        }
        const r = this.rides.find((x) => x.id === arg);
        if (r && r.status === 'waiting') {
          r.status = 'accepted';
          r.driverName = this.life?.profile?.displayName ?? 'Driver';
          this.onSetGps(r.pickupX, r.pickupZ, r.pickupPlot, `Pickup: ${r.passengerName}`);
          this.msg = { text: `Ride accepted! GPS set to Pickup Plot ${r.pickupPlot}.`, err: false };
        }
        this.render();
      } else if (act === 'pickup-ride') {
        const r = this.rides.find((x) => x.id === arg);
        if (r && r.status === 'accepted') {
          r.status = 'picked_up';
          this.onSetGps(r.destX, r.destZ, r.destPlot, r.destLabel);
          this.msg = { text: `Passenger aboard! GPS set to ${r.destPlot} · ${r.destLabel}.`, err: false };
        }
        this.render();
      } else if (act === 'finish-ride') {
        const r = this.rides.find((x) => x.id === arg);
        if (r && r.status === 'picked_up') {
          r.status = 'completed';
          this.msg = { text: `Dropped off at ${r.destPlot}! Fare: ${r.fare} UC.`, err: false };
        }
        this.render();
      } else if (act === 'wear-job-uniform') {
        const uniforms = uniformsForJob(this.life?.jobId);
        if (uniforms.length === 0) {
          this.msg = { text: 'No official uniform for your current job.', err: true };
        } else {
          const next = { ...this.equipped };
          for (const u of uniforms) next[u.slot] = u.id;
          this.equipped = next;
          const top = uniforms.find((u) => u.slot === 'top');
          if (top) {
            const p = this.draftLook ?? this.life?.profile;
            const nextLook: AvatarLook = {
              skin: p?.skin ?? '#d29c70',
              hair: p?.hair ?? '#1c1917',
              shirt: top.color,
              build: p?.build ?? 'regular',
            };
            this.draftLook = nextLook;
            this.onAvatarChange(nextLook);
          }
          this.msg = { text: `Equipped ${uniforms.map((u) => u.name).join(' + ')}!`, err: false };
        }
        this.render();
      } else if (act === 'claim-case') {
        if (this.life?.jobId !== 'police') {
          this.msg = { text: 'Only hired Police Officers can investigate or close cases!', err: true };
          this.render();
          return;
        }
        const c = this.cases.find((x) => x.id === arg);
        if (c) {
          if (c.status === 'open' && this.backend.claimCase) await this.backend.claimCase(c.id);
          else if (c.status !== 'open' && this.backend.closeCase) await this.backend.closeCase(c.id);
          c.status = c.status === 'open' ? 'investigating' : 'closed';
          c.claimedBy = this.life?.profile?.displayName ?? 'Officer';
          this.msg = { text: `${c.id} marked ${c.status}.`, err: false };
          this.render();
        }
      } else if (act === 'take-gig') {
        const g = this.gigs.find((x) => x.id === arg);
        if (g && g.status === 'open') {
          if (this.backend.takeGig) await this.backend.takeGig(g.id);
          g.status = 'in_progress';
          g.takenBy = this.life?.profile?.displayName ?? 'Player';
          this.msg = { text: `Accepted gig: ${g.title} (${g.price} UC escrow).`, err: false };
          this.render();
        }
      } else if (act === 'post-gig') {
        const title = (this.root.querySelector('#clp-gig-title') as HTMLInputElement | null)?.value.trim() || '';
        const price = Math.floor(Number((this.root.querySelector('#clp-gig-price') as HTMLInputElement | null)?.value || 0));
        const chk = canPostGig(price, this.life?.bank ?? 0);
        if (!title) {
          this.msg = { text: 'Enter a gig title.', err: true };
        } else if (!chk.ok) {
          this.msg = { text: chk.code === 'funds' ? 'Not enough bank balance for escrow.' : 'Price must be 20–5,000 UC.', err: true };
        } else {
          let id = `gig-${this.gigs.length + 1}`;
          if (this.backend.postGig) {
            id = await this.backend.postGig(title, 'Design', price);
            await this.refresh();
          }
          this.gigs.unshift({ id, title, category: 'Design', posterName: this.life?.profile?.displayName ?? 'Citizen', price, escrowHeld: true, takenBy: null, status: 'open' });
          this.msg = { text: `Posted gig (${price} UC in escrow).`, err: false };
        }
        this.render();
      }
    } catch (err) {
      const m = err instanceof LifeError ? err.message : 'Action failed.';
      this.msg = { text: m, err: true };
      this.render();
    }
  }

  private render(): void {
    const clk = getWorldClock();
    const s = this.life;
    const status = `<div class="clp-status"><span class="clp-clock">Day ${clk.day} · ${clk.formatted}</span><span>${s?.profile ? esc(s.profile.displayName) : 'Offline'}</span></div>`;

    let body = '';
    if (this.app === 'home') {
      const apps = [
        { id: 'bank', label: 'Bank', color: '#0f766e', ico: '$', live: true },
        { id: 'profile', label: 'Profile', color: '#2563eb', ico: 'P', live: true },
        { id: 'map', label: 'Map / GPS', color: '#0284c7', ico: 'M', live: true },
        { id: 'car', label: 'Car', color: '#d97706', ico: 'C', live: true },
        { id: 'rides', label: 'Auto', color: '#eab308', ico: 'A', live: true },
        { id: 'jobs', label: 'Jobs', color: '#7c3aed', ico: 'J', live: true },
        { id: 'chat', label: 'Chat', color: '#0891b2', ico: 'T', live: true },
        { id: 'shop', label: 'Wardrobe', color: '#be185d', ico: 'W', live: true },
        { id: 'home_apt', label: 'Home', color: '#059669', ico: 'H', live: true },
        { id: 'police', label: 'Police', color: '#1d4ed8', ico: '!', live: true },
        { id: 'gigs', label: 'Gigs', color: '#9333ea', ico: 'G', live: true },
      ];
      body = `
        <div class="clp-card">
          <div style="font-size:11px;opacity:0.85">CITY LIFE · ${esc(clk.period.toUpperCase())}</div>
          <div style="font-size:19px;font-weight:800">${s?.profile ? formatUc(s.cash + s.bank) : 'Create Character'}</div>
          <div style="font-size:11.5px;opacity:0.9">${s?.profile ? `Cash: ${formatUc(s.cash)} · Bank: ${formatUc(s.bank)}` : 'Sign in to get 500 UC start balance'}</div>
        </div>
        ${!s?.profile ? `<button class="clp-btn" data-act="signin">Sign In / Create Character</button>` : ''}
        <div class="clp-grid">
          ${apps.map((a) => `<button class="clp-app ${a.live ? '' : 'dim'}" data-act="app" data-arg="${a.id}"><span class="clp-ico" style="background:${a.color}">${a.ico}</span><span>${a.label}</span></button>`).join('')}
        </div>`;
    } else if (this.app === 'bank') {
      body = `
        <div class="clp-head"><span class="clp-title">City Bank</span><button class="clp-back" data-act="home">Home</button></div>
        ${!s?.profile ? `<button class="clp-btn" data-act="signin">Sign In First</button>` : `
          <div class="clp-card">
            <div style="display:flex;justify-content:space-between;font-size:12px"><span>Pocket Cash</span><b>${formatUc(s.cash)}</b></div>
            <div style="display:flex;justify-content:space-between;font-size:12px"><span>Bank (Safe)</span><b>${formatUc(s.bank)}</b></div>
          </div>
          <input id="clp-amount" class="clp-input" type="number" min="1" placeholder="Amount (UC)" value="50" />
          <div class="clp-row">
            <button class="clp-btn" data-act="deposit">Deposit</button>
            <button class="clp-btn alt" data-act="withdraw">Withdraw</button>
            <button class="clp-btn alt" data-act="deposit" data-arg="max">Dep Max</button>
          </div>
          <div style="font-size:11px;font-weight:700;color:#94a3b8;margin-top:4px">TRANSFER TO PLAYER</div>
          <input id="clp-to" class="clp-input" type="text" placeholder="Display name (e.g. Karim Uddin)" />
          <div class="clp-row">
            <input id="clp-tamt" class="clp-input" type="number" min="1" placeholder="Amount" />
            <button class="clp-btn" data-act="transfer" style="flex:0 0 80px">Send</button>
          </div>
          <div style="font-size:11px;font-weight:700;color:#94a3b8;margin-top:4px">STATEMENT</div>
          <div class="clp-ledger">
            ${s.ledger.length === 0 ? '<div style="font-size:11px;color:#64748b">No transactions yet.</div>' : s.ledger.slice(0, 15).map((l) => `
              <div class="clp-lrow">
                <span>${esc(l.kind)} (${l.bucket})</span>
                <span class="${l.amount >= 0 ? 'clp-pos' : 'clp-neg'}">${l.amount >= 0 ? '+' : ''}${l.amount}</span>
              </div>`).join('')}
          </div>`}`;
    } else if (this.app === 'profile') {
      const look = this.draftLook ?? { skin: SKIN_TONES[2], hair: HAIR_COLORS[0], shirt: SHIRT_COLORS[0], build: 'regular' as BodyBuild };
      body = `
        <div class="clp-head"><span class="clp-title">Profile &amp; Avatar</span><button class="clp-back" data-act="home">Home</button></div>
        ${!s?.profile ? `<button class="clp-btn" data-act="signin">Sign In / Create Character</button>` : `
          <div style="font-size:12px;color:#cbd5e1"><b>${esc(s.profile.displayName)}</b> ${s.profile.isGuest ? '(Guest)' : ''}</div>
          <div style="font-size:11px;color:#94a3b8;font-weight:700">SKIN</div>
          <div class="clp-swatches">${SKIN_TONES.map((c) => `<button class="clp-sw ${look.skin === c ? 'on' : ''}" style="background:${c}" data-act="sw" data-arg="skin:${c}"></button>`).join('')}</div>
          <div style="font-size:11px;color:#94a3b8;font-weight:700">HAIR</div>
          <div class="clp-swatches">${HAIR_COLORS.map((c) => `<button class="clp-sw ${look.hair === c ? 'on' : ''}" style="background:${c}" data-act="sw" data-arg="hair:${c}"></button>`).join('')}</div>
          <div style="font-size:11px;color:#94a3b8;font-weight:700">SHIRT</div>
          <div class="clp-swatches">${SHIRT_COLORS.map((c) => `<button class="clp-sw ${look.shirt === c ? 'on' : ''}" style="background:${c}" data-act="sw" data-arg="shirt:${c}"></button>`).join('')}</div>
          <div style="font-size:11px;color:#94a3b8;font-weight:700">BUILD</div>
          <div class="clp-row">${BUILD_OPTIONS.map((b) => `<button class="clp-btn ${look.build === b ? '' : 'alt'}" data-act="sw" data-arg="build:${b}">${b}</button>`).join('')}</div>
          <button class="clp-btn" data-act="save-look">Save Appearance</button>
          <button class="clp-btn danger" data-act="signout">Sign Out</button>`}`;
    } else if (this.app === 'jobs') {
      const lvl = levelFromXp(s?.xp ?? 0);
      const curJob = s?.jobId ? jobById(s.jobId) : undefined;
      const filledMap = s?.jobFilled ?? {};
      const totalFilled = Object.values(filledMap).reduce((a, b) => a + b, 0);
      const cats = ['All', 'Retail', 'Food', 'Transport', 'Services', 'Trades', 'Health', 'Office', 'Tech', 'Public'];
      const q = this.jobSearch.trim().toLowerCase();
      const filtered = JOBS.filter((j) =>
        (this.jobFilterCat === 'All' || j.category === this.jobFilterCat) &&
        (!q || j.title.toLowerCase().includes(q) || j.employer.toLowerCase().includes(q)),
      );
      body = `
        <div class="clp-head"><span class="clp-title">Jobs (${JOBS.length})</span><button class="clp-back" data-act="home">Home</button></div>
        <div class="clp-card">
          <div style="display:flex;justify-content:space-between;font-size:11.5px"><span>Level ${lvl} (${s?.xp ?? 0} XP)</span><span>Energy ${s?.energy ?? ENERGY_MAX}/${ENERGY_MAX}</span></div>
          <div style="display:flex;justify-content:space-between;font-size:11px;opacity:0.9"><span>Daily band: ${s?.earnedToday ?? 0}/${DAILY_FULL_RATE_BAND} UC</span><span>${TOTAL_JOB_SLOTS - totalFilled}/${TOTAL_JOB_SLOTS} open</span></div>
          ${(s?.energy ?? ENERGY_MAX) < ENERGY_MAX ? `<button class="clp-btn alt" data-act="rest-energy" style="margin-top:4px;padding:5px 8px;font-size:11px">Take a Break (+30 Energy)</button>` : ''}
        </div>
        ${curJob ? `
          <div style="background:#1e293b;border:1px solid #14b8a6;border-radius:12px;padding:10px;display:flex;flex-direction:column;gap:6px">
            <div style="font-size:12.5px;font-weight:800">Current: ${esc(curJob.title)}</div>
            <div style="font-size:11px;color:#94a3b8">${esc(curJob.employer)} · ${curJob.pay} UC/shift · -${curJob.energyCost} energy</div>
            <div class="clp-row">
              <button class="clp-btn" data-act="work-shift">Complete Shift</button>
              ${(() => { const lm = landmarkForEmployer(curJob.employer); return lm ? `<button class="clp-btn alt" data-act="gps-landmark" data-arg="${lm.x}|${lm.z}|${lm.plotId}|${esc(lm.name)}" style="flex:0 0 46px;padding:6px 4px;font-size:10px">GPS</button><button class="clp-btn alt" data-act="call-auto" data-arg="${lm.x}|${lm.z}|${lm.plotId}|${esc(lm.name)}" style="flex:0 0 48px;padding:6px 4px;font-size:10px">Auto</button>` : ''; })()}
              <button class="clp-btn danger" data-act="quit-job" style="flex:0 0 46px;padding:6px 4px;font-size:10px">Quit</button>
            </div>
          </div>` : ''}
        <div class="clp-row">
          <input id="clp-job-q" class="clp-input" type="search" placeholder="Search job..." value="${esc(this.jobSearch)}" style="flex:1" />
          <select id="clp-job-cat" class="clp-input" style="flex:0 0 98px;padding:7px 6px">
            ${cats.map((c) => `<option value="${c}" ${c === this.jobFilterCat ? 'selected' : ''}>${c}</option>`).join('')}
          </select>
        </div>
        <div class="clp-ledger" style="max-height:220px">
          ${filtered.length === 0 ? '<div style="font-size:11px;color:#64748b">No matching jobs.</div>' : filtered.map((j) => {
            const f = filledMap[j.id] ?? 0;
            const open = Math.max(0, j.slots - f);
            const isMine = s?.jobId === j.id;
            const locked = lvl < j.minLevel;
            return `<div class="clp-lrow" style="align-items:center;gap:6px">
              <div style="flex:1;min-width:0">
                <div style="font-weight:700;font-size:11.5px;color:#f8fafc">${esc(j.title)}${j.isPolice ? ' ★' : ''}</div>
                <div style="font-size:10px;color:#94a3b8">${esc(j.employer)} · ${j.pay} UC · ${open}/${j.slots} open${j.minLevel > 1 ? ` · Lv${j.minLevel}` : ''}</div>
              </div>
              <button class="clp-btn ${isMine || locked || open === 0 ? 'alt' : ''}" data-act="apply-job" data-arg="${j.id}" style="flex:0 0 58px;padding:5px 6px;font-size:10.5px" ${isMine || locked || open === 0 ? 'disabled' : ''}>${isMine ? 'Hired' : locked ? `Lv${j.minLevel}` : open === 0 ? 'Full' : 'Apply'}</button>
            </div>`;
          }).join('')}
        </div>`;
    } else if (this.app === 'chat') {
      const online = this.presence.getPlayers();
      const msgs = this.presence.getMessages().filter((m) => this.chatTab === 'shout' ? m.kind === 'shout' : m.kind !== 'shout');
      body = `
        <div class="clp-head"><span class="clp-title">City Chat</span><button class="clp-back" data-act="home">Home</button></div>
        <div class="clp-row">
          <button class="clp-btn ${this.chatTab === 'nearby' ? '' : 'alt'}" data-act="chat-tab" data-arg="nearby">Nearby</button>
          <button class="clp-btn ${this.chatTab === 'shout' ? '' : 'alt'}" data-act="chat-tab" data-arg="shout">Shout</button>
          <button class="clp-btn ${this.chatTab === 'online' ? '' : 'alt'}" data-act="chat-tab" data-arg="online">Online (${online.length})</button>
        </div>
        ${this.chatTab === 'online' ? `
          <div class="clp-ledger" style="max-height:290px">
            ${online.length === 0 ? '<div style="font-size:11px;color:#64748b">No other players online yet.</div>' : online.map((p) => {
              const blk = this.presence.isBlocked(p.userId);
              return `<div class="clp-lrow" style="align-items:center">
                <span style="font-weight:700">${esc(p.displayName)}</span>
                <button class="clp-btn ${blk ? 'alt' : 'danger'}" data-act="toggle-block" data-arg="${p.userId}" style="flex:0 0 70px;padding:4px 6px;font-size:10px">${blk ? 'Unblock' : 'Block'}</button>
              </div>`;
            }).join('')}
          </div>` : `
          <div class="clp-ledger" style="max-height:230px">
            ${msgs.length === 0 ? '<div style="font-size:11px;color:#64748b">No messages yet. Say hi!</div>' : msgs.slice(0, 20).map((m) => `
              <div class="clp-lrow" style="flex-direction:column;gap:2px">
                <span style="font-weight:700;color:#5eead4;font-size:10.5px">${esc(m.fromName)} <span style="opacity:0.6">· ${m.kind}</span></span>
                <span style="color:#f8fafc;font-size:11.5px;word-break:break-word">${esc(m.text)}</span>
              </div>`).join('')}
          </div>
          <div class="clp-row">
            <input id="clp-chat-in" class="clp-input" type="text" maxlength="200" placeholder="Say something (max 200)..." />
            <button class="clp-btn" data-act="chat-send" style="flex:0 0 64px">Send</button>
          </div>`}`;
    } else if (this.app === 'shop') {
      const jobUniforms = uniformsForJob(s?.jobId);
      const effectiveOwned = new Set([...this.ownedClothes, ...jobUniforms.map((u) => u.id)]);
      body = `
        <div class="clp-head"><span class="clp-title">Changing Room</span><button class="clp-back" data-act="home">Home</button></div>
        <div style="font-size:11px;color:#94a3b8">Bank: <b>${formatUc(s?.bank ?? 0)}</b> · ${effectiveOwned.size}/${WARDROBE_ITEMS.length} unlocked</div>
        ${jobUniforms.length > 0 ? `<button class="clp-btn" data-act="wear-job-uniform">Wear Job Uniform (${esc(jobUniforms.map((u) => u.name).join(' + '))})</button>` : ''}
        <div class="clp-ledger" style="max-height:280px">
          ${WARDROBE_ITEMS.map((item) => {
            const lockedByJob = Boolean(item.uniformFor && item.uniformFor !== s?.jobId);
            const owned = effectiveOwned.has(item.id);
            const worn = this.equipped[item.slot] === item.id;
            return `<div class="clp-lrow" style="align-items:center;gap:6px">
              <span style="width:14px;height:14px;border-radius:4px;background:${item.color};border:1px solid rgba(255,255,255,0.25);flex-shrink:0"></span>
              <div style="flex:1;min-width:0">
                <div style="font-weight:700;font-size:11.5px">${esc(item.name)}${item.uniformFor ? ' ★' : ''}</div>
                <div style="font-size:10px;color:#94a3b8">${item.slot} · ${lockedByJob ? `Job: ${item.uniformFor}` : item.uniformFor ? 'Job uniform (Free)' : item.price === 0 ? 'Starter' : formatUc(item.price)}</div>
              </div>
              <button class="clp-btn ${worn || lockedByJob ? 'alt' : ''}" data-act="${owned ? 'wear-cloth' : 'buy-cloth'}" data-arg="${item.id}" style="flex:0 0 60px;padding:5px 6px;font-size:10px" ${worn || lockedByJob ? 'disabled' : ''}>${lockedByJob ? 'Locked' : worn ? 'Worn' : owned ? 'Wear' : 'Buy'}</button>
            </div>`;
          }).join('')}
        </div>`;
    } else if (this.app === 'home_apt') {
      const cur = this.rentedUnitId ? APARTMENTS.find((u) => u.id === this.rentedUnitId) : null;
      const curLm = cur ? landmarkForApartment(cur.id) : undefined;
      const jobUniforms = uniformsForJob(s?.jobId);
      body = `
        <div class="clp-head"><span class="clp-title">Home &amp; Changing Room</span><button class="clp-back" data-act="home">Home</button></div>
        ${cur ? `<div class="clp-card">
          <div style="font-weight:800">${esc(cur.building)} · ${cur.size}</div>
          <div style="font-size:11px">${cur.dailyRent} UC/day · ${cur.hasGarage ? 'Garage included' : 'No garage'}</div>
          <div class="clp-row">
            ${curLm ? `<button class="clp-btn" data-act="gps-landmark" data-arg="${curLm.x}|${curLm.z}|${curLm.plotId}|${esc(curLm.name)}">GPS (${curLm.plotId})</button><button class="clp-btn alt" data-act="call-auto" data-arg="${curLm.x}|${curLm.z}|${curLm.plotId}|${esc(curLm.name)}">Call Auto</button>` : ''}
            <button class="clp-btn alt" data-act="app" data-arg="shop">Closet</button>
          </div>
          ${jobUniforms.length > 0 ? `<button class="clp-btn alt" data-act="wear-job-uniform" style="font-size:11px;padding:6px">Wear Job Uniform (${esc(jobUniforms[0].name)})</button>` : ''}
          <button class="clp-btn danger" data-act="leave-apt">End Lease</button>
        </div>` : ''}
        <div class="clp-ledger" style="max-height:220px">
          <select id="clp-apt-filter" class="clp-input" style="margin-bottom:4px">
            <option value="">All buildings (${APARTMENTS.length} flats)</option>
            ${[...new Set(APARTMENTS.map((u) => u.building))].map((n) => `<option value="${esc(n)}" ${this.aptFilter === n ? 'selected' : ''}>${esc(n)}</option>`).join('')}
          </select>
          ${APARTMENTS.filter((u) => !this.aptFilter || u.building === this.aptFilter || u.id === this.rentedUnitId).map((u) => {
            const lm = landmarkForApartment(u.id);
            return `<div class="clp-lrow" style="align-items:center;gap:6px">
              <div style="flex:1"><div style="font-weight:700">${esc(u.building)} (${u.size})</div><div style="font-size:10px;color:#94a3b8">${lm ? `Plot ${lm.plotId} · ` : ''}${u.dailyRent} UC/day${u.hasGarage ? ' · Garage' : ''}</div></div>
              ${lm ? `<button class="clp-btn alt" data-act="gps-landmark" data-arg="${lm.x}|${lm.z}|${lm.plotId}|${esc(lm.name)}" style="flex:0 0 38px;padding:5px 3px;font-size:9.5px">GPS</button><button class="clp-btn alt" data-act="call-auto" data-arg="${lm.x}|${lm.z}|${lm.plotId}|${esc(lm.name)}" style="flex:0 0 38px;padding:5px 3px;font-size:9.5px">Auto</button>` : ''}
              <button class="clp-btn alt" data-act="view-apt-3d" data-arg="${u.id}" style="flex:0 0 34px;padding:5px 3px;font-size:9.5px">3D</button>
              <button class="clp-btn ${this.rentedUnitId === u.id ? 'alt' : ''}" data-act="rent-apt" data-arg="${u.id}" style="flex:0 0 46px;padding:5px 4px;font-size:9.5px" ${this.rentedUnitId ? 'disabled' : ''}>${this.rentedUnitId === u.id ? 'Yours' : 'Rent'}</button>
            </div>`;
          }).join('')}
        </div>`;
    } else if (this.app === 'police') {
      const isOfficer = s?.jobId === 'police';
      const hq = CITY_LANDMARKS.find((l) => l.id === 'police_hq');
      body = `
        <div class="clp-head"><span class="clp-title">Police Desk</span><button class="clp-back" data-act="home">Home</button></div>
        <div style="font-size:10.5px;color:${isOfficer ? '#5eead4' : '#94a3b8'}">${isOfficer ? 'On-duty Police Officer ★ — you can investigate & close cases.' : 'Report a stolen item or car. (Only Police Officers can investigate.)'}</div>
        ${hq ? `<div class="clp-row"><button class="clp-btn alt" data-act="gps-landmark" data-arg="${hq.x}|${hq.z}|${hq.plotId}|Police HQ" style="padding:6px;font-size:11px">GPS to Police HQ (${hq.plotId})</button><button class="clp-btn alt" data-act="call-auto" data-arg="${hq.x}|${hq.z}|${hq.plotId}|Police HQ" style="flex:0 0 74px;padding:6px;font-size:11px">Auto</button></div>` : ''}
        <input id="clp-case-loc" class="clp-input" type="text" placeholder="Location (e.g. Main Street)" />
        <div class="clp-row"><input id="clp-case-det" class="clp-input" type="text" placeholder="What was stolen?" /><button class="clp-btn" data-act="file-case" style="flex:0 0 62px">Report</button></div>
        <div class="clp-ledger" style="max-height:190px">
          ${this.cases.map((c) => `<div class="clp-lrow" style="flex-direction:column;gap:4px">
            <div style="display:flex;justify-content:space-between"><b>${esc(c.id)} · ${esc(c.location)}</b><span style="color:#38bdf8;font-size:10px">${c.status}</span></div>
            <div style="font-size:10.5px;color:#cbd5e1">${esc(c.details)}</div>
            ${c.status !== 'closed' ? (isOfficer
              ? `<button class="clp-btn alt" data-act="claim-case" data-arg="${c.id}" style="padding:4px 8px;font-size:10px">${c.status === 'open' ? 'Investigate' : 'Close Case'}</button>`
              : `<div style="font-size:9.5px;color:#64748b">Police Officers only</div>`) : ''}
          </div>`).join('')}
        </div>`;
    } else if (this.app === 'gigs') {
      body = `
        <div class="clp-head"><span class="clp-title">Freelance Gigs</span><button class="clp-back" data-act="home">Home</button></div>
        <div class="clp-row"><input id="clp-gig-title" class="clp-input" type="text" placeholder="Post gig title..." /><input id="clp-gig-price" class="clp-input" type="number" placeholder="UC" style="flex:0 0 66px" /><button class="clp-btn" data-act="post-gig" style="flex:0 0 54px">Post</button></div>
        <div class="clp-ledger" style="max-height:250px">
          ${this.gigs.map((g) => `<div class="clp-lrow" style="align-items:center;gap:6px">
            <div style="flex:1"><div style="font-weight:700">${esc(g.title)}</div><div style="font-size:10px;color:#94a3b8">${esc(g.category)} · ${g.price} UC escrow · ${g.status}</div></div>
            <button class="clp-btn ${g.status === 'open' ? '' : 'alt'}" data-act="take-gig" data-arg="${g.id}" style="flex:0 0 56px;padding:5px 6px;font-size:10px" ${g.status !== 'open' ? 'disabled' : ''}>${g.status === 'open' ? 'Take' : 'Taken'}</button>
          </div>`).join('')}
        </div>`;
    } else if (this.app === 'rides') {
      const isDriver = canAcceptRide(s?.jobId);
      body = `
        <div class="clp-head"><span class="clp-title">Auto &amp; Taxi Dispatch</span><button class="clp-back" data-act="home">Home</button></div>
        <div style="font-size:10.5px;color:${isDriver ? '#facc15' : '#94a3b8'}">${isDriver ? 'Driver Mode ON ★ — accept rides to see Plot # on your GPS.' : 'No teleport! Drive your car (GPS) or call an Auto from Home/Jobs.'}</div>
        <div class="clp-ledger" style="max-height:280px">
          ${this.rides.map((r) => `<div class="clp-lrow" style="flex-direction:column;gap:4px">
            <div style="display:flex;justify-content:space-between;font-size:11px"><b>${esc(r.id)} · ${esc(r.passengerName)}</b><span style="color:#facc15;font-weight:700">${r.fare} UC</span></div>
            <div style="font-size:10.5px;color:#cbd5e1">Pickup <b>Plot ${esc(r.pickupPlot)}</b> → Dest <b>Plot ${esc(r.destPlot)}</b> (${esc(r.destLabel)})</div>
            <div style="font-size:10px;color:#94a3b8">${r.distanceM} m · ETA ~${r.etaSec}s · ${r.status}</div>
            ${isDriver && r.status === 'waiting' ? `<button class="clp-btn" data-act="accept-ride" data-arg="${r.id}" style="padding:4px 8px;font-size:10px">Accept &amp; GPS to ${esc(r.pickupPlot)}</button>` : ''}
            ${isDriver && r.status === 'accepted' ? `<button class="clp-btn" data-act="pickup-ride" data-arg="${r.id}" style="padding:4px 8px;font-size:10px">Picked Up → GPS to ${esc(r.destPlot)}</button>` : ''}
            ${isDriver && r.status === 'picked_up' ? `<button class="clp-btn alt" data-act="finish-ride" data-arg="${r.id}" style="padding:4px 8px;font-size:10px">Drop Off (${r.fare} UC)</button>` : ''}
          </div>`).join('')}
        </div>`;
    }

    if (this.msg) body += `<div class="clp-msg ${this.msg.err ? 'err' : ''}">${esc(this.msg.text)}</div>`;
    this.root.innerHTML = `${status}<div class="clp-body">${body}</div><div class="clp-homebar"><button class="clp-pill" data-act="close" title="Close phone (P)"></button></div>`;
  }
}
