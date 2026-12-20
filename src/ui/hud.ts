import type { Input } from '../core/input';
import { lang, setLang, type Lang, type StrKey } from '../i18n/i18n';
import type { Quality } from '../world/materials';
import { PLAYER_LOOKS } from '../config/people';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export interface TeleportTarget {
  key: string; // '1'…'5'
  label: StrKey;
}

export interface Settings {
  quality: Quality;
  postFx: boolean;
  headBob: boolean;
  thirdPerson: boolean;
  sensitivity: number;
  sound: boolean;
  /** 0…1 */
  volume: number;
  clickWalk: boolean;
  /** Which look the visitor's own character wears (config/people.ts PLAYER_LOOKS). */
  character: string;
}

const STORAGE_KEY = 'virtual-city-settings-v2'; // v2: lighter defaults

/** Saved settings, or defaults built around the detected GPU tier. `saved` tells the caller which. */
export function loadSettings(suggested: Quality): Settings & { saved: boolean } {
  const defaults: Settings = {
    quality: suggested,
    postFx: false,
    headBob: true,
    thirdPerson: false,
    sensitivity: 1,
    sound: true,
    volume: 0.7,
    clickWalk: true,
    character: 'rafi',
  };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return { ...defaults, ...(JSON.parse(raw) as Partial<Settings>), saved: true };
  } catch {
    /* private mode */
  }
  return { ...defaults, saved: false };
}

export function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
  } catch {
    /* ignore */
  }
}

/** HUD (crosshair, prompt, location, hints, teleports), pause menu and touch controls. */
export class Hud {
  private readonly hud = $('hud');
  private readonly menu = $('menu');
  private readonly prompt = $('prompt');
  private readonly crosshair = $('crosshair');
  private readonly location = $('location-text');
  private readonly stats = $('stats');
  private readonly toast = $('toast');
  private toastTimer = 0;
  private lastLocation = '';
  private lastPrompt = '';

  onEnter: () => void = () => {};
  onTeleport: (key: string) => void = () => {};
  onSettings: (s: Settings) => void = () => {};
  onTouchInteract: () => void = () => {};
  onTouchMenu: () => void = () => {};
  onMap: () => void = () => {};
  onSky: () => void = () => {};
  onGarage: () => void = () => {};
  /** Short tap on the look pad (touch): screen coordinates. */
  onTouchTap: (x: number, y: number) => void = () => {};

  constructor(
    private readonly input: Input,
    private settings: Settings,
    targets: TeleportTarget[],
  ) {
    for (const container of [$('teleport-bar'), $('menu-teleports')]) {
      for (const t of targets) {
        const b = document.createElement('button');
        const kbd = document.createElement('kbd');
        kbd.textContent = t.key;
        const label = document.createElement('span');
        label.dataset.i18n = t.label;
        b.append(kbd, ' ', label);
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          this.onTeleport(t.key);
        });
        container.appendChild(b);
      }
    }
    $('enter-btn').addEventListener('click', () => this.onEnter());
    for (const id of ['map-btn', 'menu-map', 't-map']) $(id).addEventListener('click', () => this.onMap());
    for (const id of ['sky-btn', 'menu-sky', 't-sky']) $(id).addEventListener('click', () => this.onSky());
    for (const id of ['garage-btn', 'menu-garage', 't-garage']) $(id).addEventListener('click', () => this.onGarage());
    if (input.touch) $('enter-btn').dataset.i18n = 'menu.enterTouch';
    for (const b of document.querySelectorAll<HTMLButtonElement>('[data-lang]')) {
      b.addEventListener('click', () => setLang(b.dataset.lang as Lang));
    }

    const q = $<HTMLSelectElement>('opt-quality');
    const post = $<HTMLInputElement>('opt-post');
    const bob = $<HTMLInputElement>('opt-bob');
    const third = $<HTMLInputElement>('opt-third');
    const sens = $<HTMLInputElement>('opt-sens');
    const sound = $<HTMLInputElement>('opt-sound');
    const volume = $<HTMLInputElement>('opt-volume');
    const click = $<HTMLInputElement>('opt-click');
    const character = $<HTMLSelectElement>('opt-character');
    for (const c of PLAYER_LOOKS) character.add(new Option(`${c.en} / ${c.bn}`, c.id));
    character.value = settings.character;
    q.value = settings.quality;
    sound.checked = settings.sound;
    volume.value = String(settings.volume);
    click.checked = settings.clickWalk;
    post.checked = settings.postFx;
    bob.checked = settings.headBob;
    third.checked = settings.thirdPerson;
    sens.value = String(settings.sensitivity);
    const emit = () => {
      this.settings = {
        quality: q.value as Quality,
        postFx: post.checked,
        headBob: bob.checked,
        thirdPerson: third.checked,
        sensitivity: Number(sens.value),
        sound: sound.checked,
        volume: Number(volume.value),
        clickWalk: click.checked,
        character: character.value,
      };
      saveSettings(this.settings);
      this.onSettings(this.settings);
    };
    for (const el of [q, post, bob, third, sens, sound, volume, click, character]) el.addEventListener('input', emit);

    if (input.touch) this.setupTouch();
  }

  get current(): Settings {
    return this.settings;
  }

  /** Programmatic quality change (auto-downgrade) keeps the menu in sync. */
  setQuality(q: Quality): void {
    $<HTMLSelectElement>('opt-quality').value = q;
    this.settings = { ...this.settings, quality: q };
    saveSettings(this.settings);
  }

  /** Programmatic mute (M key) keeps the checkbox in sync. */
  setSound(on: boolean): void {
    $<HTMLInputElement>('opt-sound').checked = on;
    this.settings = { ...this.settings, sound: on };
    saveSettings(this.settings);
  }

  /** Re-show the current location after a language switch. */
  refreshLocation(): void {
    this.lastLocation = '';
  }

  get language(): Lang {
    return lang();
  }

  /** Programmatic toggle (V key) keeps the checkbox in sync. */
  setThirdPerson(on: boolean): void {
    $<HTMLInputElement>('opt-third').checked = on;
    this.settings = { ...this.settings, thirdPerson: on };
    saveSettings(this.settings);
  }

  showMenu(show: boolean): void {
    this.menu.classList.toggle('hidden', !show);
    this.hud.classList.toggle('hidden', show);
    $('touch-ui').classList.toggle('hidden', show || !this.input.touch);
  }

  showHud(show: boolean): void {
    this.hud.classList.toggle('hidden', !show);
    $('touch-ui').classList.toggle('hidden', !show || !this.input.touch);
  }

  setPrompt(text: string | null): void {
    const t = text ?? '';
    if (t === this.lastPrompt) return;
    this.lastPrompt = t;
    this.prompt.textContent = t;
    this.prompt.classList.toggle('hidden', !t);
    this.crosshair.classList.toggle('active', !!t);
  }

  setLocation(text: string, accent: string): void {
    if (text === this.lastLocation) return;
    this.lastLocation = text;
    this.location.textContent = text;
    document.documentElement.style.setProperty('--accent', accent);
  }

  setStats(text: string): void {
    this.stats.textContent = text;
  }

  showToast(text: string): void {
    this.toast.textContent = text;
    this.toast.classList.remove('hidden');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toast.classList.add('hidden'), 2600);
  }

  private setupTouch(): void {
    $('hints').classList.add('hidden');
    const zone = $('stick-zone');
    const base = $('stick-base');
    const knob = $('stick-knob');
    let stickId: number | null = null;
    let cx = 0;
    let cy = 0;
    zone.addEventListener('pointerdown', (e) => {
      stickId = e.pointerId;
      const r = base.getBoundingClientRect();
      cx = r.left + r.width / 2;
      cy = r.top + r.height / 2;
      zone.setPointerCapture(e.pointerId);
    });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== stickId) return;
      let dx = e.clientX - cx;
      let dy = e.clientY - cy;
      const len = Math.hypot(dx, dy);
      const max = 50;
      if (len > max) {
        dx = (dx / len) * max;
        dy = (dy / len) * max;
      }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.input.stick.x = dx / max;
      this.input.stick.y = -dy / max;
    });
    const release = (e: PointerEvent) => {
      if (e.pointerId !== stickId) return;
      stickId = null;
      knob.style.transform = '';
      this.input.stick.x = 0;
      this.input.stick.y = 0;
    };
    zone.addEventListener('pointerup', release);
    zone.addEventListener('pointercancel', release);

    const look = $('look-zone');
    let lookId: number | null = null;
    let lx = 0;
    let ly = 0;
    // A short tap without dragging is a "walk there / interact" tap.
    let downX = 0;
    let downY = 0;
    let downT = 0;
    let dragged = 0;
    look.addEventListener('pointerdown', (e) => {
      lookId = e.pointerId;
      lx = downX = e.clientX;
      ly = downY = e.clientY;
      downT = performance.now();
      dragged = 0;
      look.setPointerCapture(e.pointerId);
    });
    look.addEventListener('pointermove', (e) => {
      if (e.pointerId !== lookId) return;
      this.input.addLook((e.clientX - lx) * 1.6, (e.clientY - ly) * 1.6);
      dragged = Math.max(dragged, Math.hypot(e.clientX - downX, e.clientY - downY));
      lx = e.clientX;
      ly = e.clientY;
    });
    const lookEnd = (e: PointerEvent) => {
      if (e.pointerId !== lookId) return;
      lookId = null;
      if (e.type === 'pointerup' && dragged < 12 && performance.now() - downT < 300) this.onTouchTap(e.clientX, e.clientY);
    };
    look.addEventListener('pointerup', lookEnd);
    look.addEventListener('pointercancel', lookEnd);

    $('t-interact').addEventListener('click', () => this.onTouchInteract());
    const sprint = $('t-sprint');
    sprint.addEventListener('click', () => {
      this.input.touchSprint = !this.input.touchSprint;
      sprint.classList.toggle('on', this.input.touchSprint);
    });
    $('t-menu').addEventListener('click', () => this.onTouchMenu());
  }
}

/** Loading screen helpers. */
export function setLoading(progress: number, step: string): void {
  $('load-progress').style.width = `${Math.round(progress * 100)}%`;
  $('load-step').textContent = step;
}

export function hideLoading(): void {
  $('loading').classList.add('hidden');
}
