import * as THREE from 'three';

export const HOME_ZONE_RADIUS = 6.5;

/**
 * Stage C: Physical 3D Home / Apartment room pad with a mini changing-room closet,
 * bed/rest area, and optional garage parking spot at the player's rented apartment plot.
 */
export class HomeZone3D {
  private readonly group = new THREE.Group();
  private readonly ring: THREE.Mesh;
  private readonly garagePad: THREE.Mesh;
  private readonly hudEl: HTMLDivElement;
  private active = false;
  private targetX = 0;
  private targetZ = 0;
  private label = '';
  private inside = false;

  constructor(scene: THREE.Scene, groundY = 0.17) {
    // Subtle emerald floor ring inside the real 3D apartment room
    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(HOME_ZONE_RADIUS - 0.32, HOME_ZONE_RADIUS, 44),
      new THREE.MeshBasicMaterial({ color: '#10b981', side: THREE.DoubleSide, transparent: true, opacity: 0.55 }),
    );
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = groundY + 0.09;
    this.group.add(this.ring);

    // Optional garage parking highlight pad beside the apartment building
    this.garagePad = new THREE.Mesh(
      new THREE.PlaneGeometry(3.8, 6.2),
      new THREE.MeshBasicMaterial({ color: '#facc15', side: THREE.DoubleSide, transparent: true, opacity: 0.16 }),
    );
    this.garagePad.rotation.x = -Math.PI / 2;
    this.garagePad.position.set(13.8, groundY + 0.09, 0);
    this.group.add(this.garagePad);

    this.group.visible = false;
    scene.add(this.group);

    this.hudEl = document.createElement('div');
    this.hudEl.style.cssText =
      'position:fixed;bottom:140px;left:50%;transform:translateX(-50%);min-width:270px;max-width:92vw;background:rgba(15,23,42,0.92);color:#f8fafc;border:1px solid #10b981;border-radius:14px;padding:10px 14px;font:600 12px/1.35 -apple-system,Segoe UI,sans-serif;z-index:84;display:none;box-shadow:0 10px 28px rgba(0,0,0,0.4)';
    document.body.appendChild(this.hudEl);
  }

  setHome(x: number, z: number, label: string, hasGarage: boolean): void {
    this.targetX = x;
    this.targetZ = z;
    this.label = label;
    this.active = true;
    this.group.position.set(x, 0, z);
    this.garagePad.visible = hasGarage;
    this.group.visible = true;
  }

  clear(): void {
    this.active = false;
    this.inside = false;
    this.group.visible = false;
    this.hudEl.style.display = 'none';
  }

  isInside(px: number, pz: number): boolean {
    if (!this.active) return false;
    const dx = px - this.targetX;
    const dz = pz - this.targetZ;
    return dx * dx + dz * dz <= HOME_ZONE_RADIUS * HOME_ZONE_RADIUS;
  }

  update(elapsed: number, px: number, pz: number): void {
    if (!this.active) return;
    (this.ring.material as THREE.MeshBasicMaterial).opacity = 0.54 + Math.sin(elapsed * 2.8) * 0.18;
    const nowIn = this.isInside(px, pz);
    if (nowIn !== this.inside) {
      this.inside = nowIn;
      if (this.inside) {
        this.hudEl.style.display = 'block';
        this.hudEl.innerHTML = `<div style="color:#34d399;font-weight:800">AT HOME · ${this.label}</div><div style="font-size:11px;color:#cbd5e1;margin-top:3px">Press <b>R</b> to Rest (+30 Energy) · Press <b>C</b> for Changing Room</div>`;
      } else {
        this.hudEl.style.display = 'none';
      }
    }
  }
}
