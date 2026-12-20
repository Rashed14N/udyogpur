import * as THREE from 'three';

export const WORK_ZONE_RADIUS = 6.5;
export const AUTO_SHIFT_SECONDS = 30;
export const BONUS_TASK_BOOST = 0.2;
export const BONUS_TASK_COOLDOWN_SEC = 5;

/**
 * Stage B: Glowing 3D Work Zone floor pad placed at the player's active job workplace.
 * Stepping onto the pad runs the shift automatically; leaving pauses it.
 * Pressing E inside the pad triggers a hands-on bonus boost.
 */
export class WorkZone3D {
  private readonly ring: THREE.Mesh;
  private readonly fill: THREE.Mesh;
  private active = false;
  private targetX = 0;
  private targetZ = 0;
  private label = '';
  private progress = 0;
  private bonusCooldown = 0;
  private hudEl: HTMLDivElement;

  constructor(scene: THREE.Scene, groundY = 0.17) {
    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(WORK_ZONE_RADIUS - 0.35, WORK_ZONE_RADIUS, 48),
      new THREE.MeshBasicMaterial({
        color: '#22c55e',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.78,
      }),
    );
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = groundY + 0.04;
    this.ring.visible = false;
    scene.add(this.ring);

    this.fill = new THREE.Mesh(
      new THREE.CircleGeometry(WORK_ZONE_RADIUS - 0.35, 48),
      new THREE.MeshBasicMaterial({
        color: '#22c55e',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.14,
      }),
    );
    this.fill.rotation.x = -Math.PI / 2;
    this.fill.position.y = groundY + 0.025;
    this.fill.visible = false;
    scene.add(this.fill);

    this.hudEl = document.createElement('div');
    this.hudEl.style.cssText =
      'position:fixed;bottom:76px;left:50%;transform:translateX(-50%);min-width:280px;max-width:92vw;background:rgba(15,23,42,0.92);color:#f8fafc;border:1px solid #22c55e;border-radius:14px;padding:10px 14px;font:600 12px/1.35 -apple-system,Segoe UI,sans-serif;z-index:84;display:none;box-shadow:0 10px 28px rgba(0,0,0,0.4)';
    document.body.appendChild(this.hudEl);
  }

  setJobZone(x: number, z: number, label: string): void {
    const changed = Math.abs(this.targetX - x) > 0.5 || Math.abs(this.targetZ - z) > 0.5 || this.label !== label;
    this.targetX = x;
    this.targetZ = z;
    this.label = label;
    this.active = true;
    this.ring.position.x = x;
    this.ring.position.z = z;
    this.fill.position.x = x;
    this.fill.position.z = z;
    this.ring.visible = true;
    this.fill.visible = true;
    if (changed) this.progress = 0;
  }

  clear(): void {
    this.active = false;
    this.progress = 0;
    this.ring.visible = false;
    this.fill.visible = false;
    this.hudEl.style.display = 'none';
  }

  isInside(px: number, pz: number): boolean {
    if (!this.active) return false;
    const dx = px - this.targetX;
    const dz = pz - this.targetZ;
    return dx * dx + dz * dz <= WORK_ZONE_RADIUS * WORK_ZONE_RADIUS;
  }

  triggerBonusTask(px: number, pz: number): boolean {
    if (!this.isInside(px, pz) || this.bonusCooldown > 0) return false;
    this.progress = Math.min(1, this.progress + BONUS_TASK_BOOST);
    this.bonusCooldown = BONUS_TASK_COOLDOWN_SEC;
    return true;
  }

  /**
   * Advances shift progress when standing inside the glowing work pad.
   * Returns true on the frame the shift completes (100%).
   */
  update(dt: number, elapsed: number, px: number, pz: number): boolean {
    if (!this.active) return false;
    if (this.bonusCooldown > 0) this.bonusCooldown = Math.max(0, this.bonusCooldown - dt);

    const pulse = 0.58 + Math.sin(elapsed * 3.5) * 0.2;
    (this.ring.material as THREE.MeshBasicMaterial).opacity = pulse;

    const inside = this.isInside(px, pz);
    if (!inside) {
      if (this.progress > 0) {
        this.hudEl.style.display = 'block';
        this.hudEl.innerHTML = `<div style="display:flex;justify-content:space-between"><span>PAUSED · ${this.label}</span><span>${Math.round(this.progress * 100)}%</span></div><div style="font-size:10.5px;color:#94a3b8;margin-top:2px">Return to the green work zone to continue.</div>`;
      } else {
        this.hudEl.style.display = 'none';
      }
      return false;
    }

    this.progress = Math.min(1, this.progress + dt / AUTO_SHIFT_SECONDS);
    const pct = Math.round(this.progress * 100);
    const bonusReady = this.bonusCooldown <= 0 ? 'Press <b>E</b> for +20% task boost' : `Next task in ${Math.ceil(this.bonusCooldown)}s`;
    this.hudEl.style.display = 'block';
    this.hudEl.innerHTML = `
      <div style="display:flex;justify-content:space-between;margin-bottom:5px">
        <span style="color:#4ade80;font-weight:800">ON DUTY · ${this.label}</span>
        <span>${pct}%</span>
      </div>
      <div style="height:7px;background:rgba(255,255,255,0.12);border-radius:99px;overflow:hidden">
        <div style="height:100%;width:${pct}%;background:#22c55e;transition:width 0.1s linear"></div>
      </div>
      <div style="font-size:10.5px;color:#cbd5e1;margin-top:4px">${bonusReady}</div>`;

    if (this.progress >= 1) {
      this.progress = 0;
      return true;
    }
    return false;
  }
}
