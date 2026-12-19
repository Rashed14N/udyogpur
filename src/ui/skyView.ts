import * as THREE from 'three';
import { DISTRICTS, PLOTS, WORLD, labelSpot, occupantOf, plotAt, plotRect } from '../config/cityPlan';
import type { Graphics } from '../core/graphics';
import type { Input } from '../core/input';
import { pick, t } from '../i18n/i18n';
import type { CityLayout } from '../world/cityLayout';
import type { Pick } from './placeCard';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const FONT = '"Inter", "Segoe UI", "Nirmala UI", "Noto Sans Bengali", "Hind Siliguri", Arial, sans-serif';

const FOV = 50;
const MIN_DIST = 40;
const MAX_DIST = 6500;
const MIN_PITCH = 0.35; // 20° above the horizon
const MAX_PITCH = 1.5; // almost straight down
const START_DIST = 420;
const START_PITCH = 0.95;

interface Pose {
  x: number;
  z: number;
  dist: number;
  pitch: number;
  yaw: number;
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * A free camera high above the city: drag to move, right-drag to turn and tilt, wheel to zoom, WASD and
 * Q/E from the keyboard, pinch on a phone. Click a plot to see what it is. It flies up from the visitor's
 * eyes when opened and back down when closed.
 */
export class SkyView {
  active = false;
  leaving = false;
  private cur: Pose = { x: 0, z: 0, dist: START_DIST, pitch: START_PITCH, yaw: 0 };
  private goal: Pose = { ...this.cur };
  private leaveDone: (() => void) | null = null;
  private leaveTimer = 0;
  private readonly ui = $<HTMLDivElement>('sky-ui');
  private readonly labels = $<HTMLCanvasElement>('sky-labels');
  private readonly lctx = this.labels.getContext('2d')!;
  private labelW = 1;
  private labelH = 1;
  private readonly ray = new THREE.Raycaster();
  private readonly ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.1);
  private readonly tmp = new THREE.Vector3();
  onPick: (p: Pick) => void = () => {};

  constructor(
    private readonly gfx: Graphics,
    private readonly layout: CityLayout,
    private readonly canvas: HTMLCanvasElement,
  ) {
    this.bindPointer();
    $('sky-zin').addEventListener('click', () => this.zoom(1 / 1.5));
    $('sky-zout').addEventListener('click', () => this.zoom(1.5));
    $('sky-north').addEventListener('click', () => (this.goal.yaw = this.cur.yaw + wrap(0 - this.cur.yaw)));
    window.addEventListener('resize', () => this.active && this.resizeLabels());
  }

  /** Camera height above the ground (m), for tests and the status line. */
  get altitude(): number {
    return this.cur.dist * Math.sin(this.cur.pitch);
  }

  get distance(): number {
    return this.cur.dist;
  }

  get center(): { x: number; z: number } {
    return { x: this.cur.x, z: this.cur.z };
  }

  /** Lift off from where the visitor stands. */
  open(feet: THREE.Vector3, yaw: number): void {
    this.active = true;
    this.leaving = false;
    this.leaveDone = null;
    this.cur = { x: feet.x, z: feet.z, dist: 6, pitch: 0.12, yaw: wrap(yaw) };
    this.goal = { x: feet.x, z: feet.z, dist: START_DIST, pitch: START_PITCH, yaw: 0 };
    this.ui.classList.remove('hidden');
    this.canvas.style.cursor = 'grab';
    this.resizeLabels();
    this.apply();
  }

  /** Fly back down to a point, then call `done` (with the sky view already switched off). */
  leave(to: { x: number; z: number; yaw: number }, done: () => void): void {
    if (!this.active || this.leaving) return;
    this.leaving = true;
    this.leaveDone = done;
    this.leaveTimer = 1.4;
    this.goal = { x: to.x, z: to.z, dist: 6, pitch: 0.12, yaw: this.cur.yaw + wrap(to.yaw - this.cur.yaw) };
  }

  /** Switch off at once (the pause menu, or anything else that takes over the screen). */
  hide(): void {
    this.finish();
  }

  private finish(): void {
    if (!this.active) return;
    this.active = false;
    this.leaving = false;
    this.ui.classList.add('hidden');
    this.canvas.style.cursor = '';
    this.layout.setSkyView(false);
    this.gfx.resetRange();
    const done = this.leaveDone;
    this.leaveDone = null;
    done?.();
  }

  /** Move the camera to look at a world point. */
  flyTo(x: number, z: number, dist = 260): void {
    if (this.leaving) return;
    this.goal.x = x;
    this.goal.z = z;
    this.goal.dist = Math.min(this.goal.dist, Math.max(MIN_DIST, dist));
  }

  private zoom(f: number): void {
    this.goal.dist = Math.min(MAX_DIST, Math.max(MIN_DIST, this.goal.dist * f));
  }

  // ------------------------------------------------------------------ frame ---
  update(dt: number, input: Input, player: THREE.Vector3, playerYaw: number): void {
    if (!this.active) return;
    if (!this.leaving) {
      const g = this.goal;
      const fast = input.isDown('ShiftLeft') || input.isDown('ShiftRight') ? 2.5 : 1;
      const k = (c: string) => (input.isDown(c) ? 1 : 0);
      const mx = k('KeyD') + k('ArrowRight') - k('KeyA') - k('ArrowLeft');
      const mz = k('KeyW') + k('ArrowUp') - k('KeyS') - k('ArrowDown');
      if (mx || mz) {
        const speed = g.dist * 0.9 * fast * dt;
        const s = Math.sin(this.cur.yaw);
        const c = Math.cos(this.cur.yaw);
        g.x += (mx * c - mz * s) * speed;
        g.z += (-mx * s - mz * c) * speed;
      }
      const turn = k('KeyE') - k('KeyQ');
      if (turn) g.yaw -= turn * 1.4 * dt;
      const zoom = k('KeyF') + k('PageDown') + k('Minus') - k('KeyR') - k('PageUp') - k('Equal');
      if (zoom) g.dist = Math.min(MAX_DIST, Math.max(MIN_DIST, g.dist * Math.exp(zoom * 1.1 * dt)));
      g.x = Math.min(WORLD.HALF, Math.max(-WORLD.HALF, g.x));
      g.z = Math.min(WORLD.HALF, Math.max(-WORLD.HALF, g.z));
    }
    const e = 1 - Math.exp(-(this.leaving ? 7 : 9) * dt);
    const c = this.cur;
    const g = this.goal;
    c.x += (g.x - c.x) * e;
    c.z += (g.z - c.z) * e;
    c.yaw += (g.yaw - c.yaw) * e;
    c.pitch += (g.pitch - c.pitch) * e;
    c.dist = Math.exp(Math.log(c.dist) + (Math.log(g.dist) - Math.log(c.dist)) * e);
    this.apply();
    this.layout.setMarker(player.x, player.z, playerYaw);
    if (this.leaving) {
      this.leaveTimer -= dt;
      if (c.dist < 9 || this.leaveTimer <= 0) this.finish();
      return;
    }
    this.drawLabels(player);
  }

  /** Put the camera where the pose says. */
  private apply(): void {
    const { x, z, dist, pitch, yaw } = this.cur;
    const cam = this.gfx.camera;
    const cp = Math.cos(pitch);
    cam.position.set(x + dist * Math.sin(yaw) * cp, dist * Math.sin(pitch), z + dist * Math.cos(yaw) * cp);
    cam.rotation.set(-pitch, yaw, 0, 'YXZ');
    const far = dist + 9000;
    // The haze is complete before the far plane, so the distant water never ends in a visible edge.
    this.gfx.setRange({ fov: FOV, near: Math.min(80, Math.max(0.1, dist * 0.02)), far, fogNear: dist * 1.3, fogFar: far * 0.92 });
    this.layout.setSkyView(true, dist);
  }

  // ----------------------------------------------------------------- picking ---
  /** The ground point under a screen position, or null when it points at the sky. */
  groundAt(clientX: number, clientY: number): THREE.Vector3 | null {
    const r = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(ndc, this.gfx.camera);
    const hit = this.ray.ray.intersectPlane(this.ground, this.tmp);
    return hit ? hit.clone() : null;
  }

  /** What is on the ground at a screen position. */
  pickAt(clientX: number, clientY: number): Pick | null {
    const at = this.groundAt(clientX, clientY);
    if (!at || Math.abs(at.x) > WORLD.HALF || Math.abs(at.z) > WORLD.HALF) return null;
    const plot = plotAt(at.x, at.z);
    return plot ? { kind: 'plot', plot } : { kind: 'spot', x: at.x, z: at.z };
  }

  /** Test hook: where a world point is on screen (client pixels). */
  toScreen(x: number, y: number, z: number): { x: number; y: number } {
    const r = this.canvas.getBoundingClientRect();
    const v = new THREE.Vector3(x, y, z).project(this.gfx.camera);
    return { x: r.left + (v.x * 0.5 + 0.5) * r.width, y: r.top + (-v.y * 0.5 + 0.5) * r.height };
  }

  private bindPointer(): void {
    const c = this.canvas;
    const pointers = new Map<number, { x: number; y: number }>();
    let mode: 'pan' | 'turn' = 'pan';
    let moved = 0;
    let downAt = 0;
    let pinch = 0;
    let twist = 0;
    const two = () => {
      const [a, b] = [...pointers.values()];
      return { d: Math.hypot(a.x - b.x, a.y - b.y), a: Math.atan2(b.y - a.y, b.x - a.x) };
    };
    c.addEventListener('contextmenu', (e) => this.active && e.preventDefault());
    c.addEventListener('pointerdown', (e) => {
      if (!this.active || this.leaving) return;
      c.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) {
        mode = e.button === 2 || e.button === 1 || e.shiftKey ? 'turn' : 'pan';
        moved = 0;
        downAt = performance.now();
        c.style.cursor = mode === 'turn' ? 'move' : 'grabbing';
      } else if (pointers.size === 2) {
        const s = two();
        pinch = s.d;
        twist = s.a;
        moved = 99;
      }
    });
    c.addEventListener('pointermove', (e) => {
      const prev = pointers.get(e.pointerId);
      if (!this.active || !prev || this.leaving) return;
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size >= 2) {
        const s = two();
        if (pinch > 0 && s.d > 0) this.zoom(pinch / s.d);
        this.goal.yaw -= wrap(s.a - twist);
        this.cur.yaw = this.goal.yaw;
        pinch = s.d;
        twist = s.a;
        return;
      }
      moved += Math.abs(dx) + Math.abs(dy);
      if (mode === 'turn') {
        this.goal.yaw -= dx * 0.006;
        this.goal.pitch = Math.min(MAX_PITCH, Math.max(MIN_PITCH, this.goal.pitch + dy * 0.005));
        return;
      }
      if (moved < 5) return;
      // Grab the ground: it follows the finger.
      const wpp = (2 * Math.tan((FOV * Math.PI) / 360) * this.cur.dist) / c.clientHeight;
      const sinP = Math.max(0.3, Math.sin(this.cur.pitch));
      const s = Math.sin(this.cur.yaw);
      const co = Math.cos(this.cur.yaw);
      const mx = -dx * wpp;
      const mz = dy * (wpp / sinP);
      const wx = mx * co - mz * s;
      const wz = -mx * s - mz * co;
      for (const p of [this.cur, this.goal]) {
        p.x = Math.min(WORLD.HALF, Math.max(-WORLD.HALF, p.x + wx));
        p.z = Math.min(WORLD.HALF, Math.max(-WORLD.HALF, p.z + wz));
      }
    });
    const end = (e: PointerEvent) => {
      if (!pointers.delete(e.pointerId)) return;
      c.style.cursor = this.active ? 'grab' : '';
      if (this.active && e.type === 'pointerup' && pointers.size === 0 && moved < 5 && performance.now() - downAt < 600) {
        const picked = this.pickAt(e.clientX, e.clientY);
        if (picked) this.onPick(picked);
      }
      pinch = 0;
    };
    c.addEventListener('pointerup', end);
    c.addEventListener('pointercancel', end);
    c.addEventListener(
      'wheel',
      (e) => {
        if (!this.active || this.leaving) return;
        e.preventDefault();
        this.zoom(Math.exp(e.deltaY * 0.0013));
      },
      { passive: false },
    );
  }

  // ------------------------------------------------------------------ labels ---
  private resizeLabels(): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.labelW = window.innerWidth;
    this.labelH = window.innerHeight;
    this.labels.width = Math.round(this.labelW * dpr);
    this.labels.height = Math.round(this.labelH * dpr);
    this.lctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private project(x: number, y: number, z: number): { x: number; y: number } | null {
    this.tmp.set(x, y, z).project(this.gfx.camera);
    if (this.tmp.z > 1 || this.tmp.z < -1) return null;
    return { x: (this.tmp.x * 0.5 + 0.5) * this.labelW, y: (-this.tmp.y * 0.5 + 0.5) * this.labelH };
  }

  private text(s: string, x: number, y: number, size: number, color: string, weight = 700): void {
    const ctx = this.lctx;
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.lineWidth = Math.max(3, size / 4);
    ctx.strokeStyle = 'rgba(10,12,16,0.85)';
    ctx.lineJoin = 'round';
    ctx.strokeText(s, x, y);
    ctx.fillStyle = color;
    ctx.fillText(s, x, y);
  }

  private drawLabels(player: THREE.Vector3): void {
    const ctx = this.lctx;
    ctx.clearRect(0, 0, this.labelW, this.labelH);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const dist = this.cur.dist;
    const margin = 120;
    const on = (p: { x: number; y: number } | null) => p && p.x > -margin && p.x < this.labelW + margin && p.y > -margin && p.y < this.labelH + margin;

    // District names: big from far away, quiet when you are down among the plots.
    ctx.globalAlpha = Math.min(1, Math.max(0.25, (dist - 120) / 500));
    const size = Math.min(34, Math.max(15, 2400 / Math.sqrt(dist) / 2.4));
    for (const d of DISTRICTS) {
      const spot = labelSpot(d);
      const p = this.project(spot.x, 0.5, spot.z);
      if (!on(p)) continue;
      this.text(pick(d.en, d.bn), p!.x, p!.y, size, '#ffffff');
      if (dist > 700) this.text(pick(d.tagEn, d.tagBn), p!.x, p!.y + size * 0.95, Math.max(11, size * 0.5), d.color, 600);
    }
    ctx.globalAlpha = 1;

    if (dist < 1800) {
      const p = this.project(0, 6, 0);
      if (on(p)) this.text(t('map.mainStreet'), p!.x, p!.y, 14, '#e8b931');
    }

    // Plot names when close enough to read.
    if (dist < 480) {
      let n = 0;
      for (const plot of PLOTS) {
        const p = this.project(plot.x, 1, plot.z);
        if (!on(p)) continue;
        const pr = plotRect(plot);
        const a = this.project(pr.x0, 1, plot.z);
        const b = this.project(pr.x1, 1, plot.z);
        const px = a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
        if (px < 46 || ++n > 90) continue;
        const occ = occupantOf(plot);
        const fs = Math.min(18, Math.max(11, px / 7));
        if (occ) {
          this.text(occ.name, p!.x, p!.y - fs * 0.6, fs, '#ffffff');
          this.text(plot.id, p!.x, p!.y + fs * 0.7, fs * 0.8, occ.colour, 600);
        } else this.text(plot.id, p!.x, p!.y, fs, '#ffffff', 600);
      }
    }

    // You.
    const me = this.project(player.x, 0, player.z);
    if (on(me) && dist > 90) this.text(t('map.you'), me!.x, me!.y - (this.labelH * 0.03 + 12), 13, '#38c6f4');
  }
}
