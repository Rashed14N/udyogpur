import * as THREE from 'three';
import { BANK } from '../config/civic';
import type { Physics } from '../core/physics';
import { CivicHall } from './civicHall';
import type { Materials } from './materials';
import { itemModel } from './tenantBuilding';

/**
 * The Bank, east of the City Center: one tall banking hall with three teller counters (balance,
 * statement, daily coins) behind low glass screens, and a vault door on the back wall.
 */
export class BankHall extends CivicHall {
  constructor(scene: THREE.Scene, physics: Physics, mats: Materials) {
    super(scene, physics, mats, BANK, 'bank');
  }

  protected override nameAccent(): string {
    return '#f3d27a';
  }

  protected override extras(): void {
    const { x0, x1, z0, wall } = this.b;
    const y = this.y(0);
    const glass = this.mats.glassPane('#dff0f7');
    const brass = this.mat(new THREE.MeshStandardMaterial({ color: '#c9a24a', metalness: 0.8, roughness: 0.35 }));
    // Teller screens: a glass pane on a brass rail over each counter, open at the bottom.
    for (const s of this.stations) {
      this.box(3.4, 0.7, 0.03, s.x, y + 1.75, s.z + 0.05, glass, false);
      this.box(3.5, 0.06, 0.08, s.x, y + 2.13, s.z + 0.05, brass, false);
    }
    // The vault door: a round-looking steel door in a deep frame, centred on the back wall.
    const cx = (x0 + x1) / 2;
    const steel = this.mats.stainless();
    const frame = this.mats.cladding('#2c3440');
    const zw = z0 + wall;
    this.box(3.6, 3.6, 0.3, cx + 8, y + 1.8, zw + 0.15, frame, false);
    this.box(3.0, 3.0, 0.1, cx + 8, y + 1.8, zw + 0.35, steel, false);
    this.box(0.9, 0.12, 0.12, cx + 8, y + 1.8, zw + 0.46, brass, false);
    this.box(0.12, 0.9, 0.12, cx + 8, y + 1.8, zw + 0.46, brass, false);
    // A gold band under the parapet, two plants, and 2 glowing 24/7 ATM kiosks by the door.
    this.box(x1 - x0, 0.16, 0.06, cx, this.y(1) - 0.4, this.b.z1 + 0.02, brass, false);
    const atmBody = this.mats.cladding('#1e293b');
    const atmScreen = this.mats.emissive('#22d3ee', 1.4);
    const atmSlot = this.mats.darkMetal();
    for (const sx of [-1, 1]) {
      const p = itemModel('plant', '#3f8a3f');
      p.position.set(this.b.door.x + sx * 4, y, this.b.z1 - 2);
      this.root.add(p);

      // Outdoor ATM kiosk flanking the main entrance.
      const ax = this.b.door.x + sx * 7.2;
      const az = this.b.z1 + 0.55;
      this.box(1.1, 2.0, 0.65, ax, y + 1.0, az, atmBody, true);
      this.box(0.75, 0.48, 0.04, ax, y + 1.38, az + 0.34, atmScreen, false);
      this.box(0.45, 0.06, 0.06, ax, y + 0.98, az + 0.34, atmSlot, false);
      const atmSign = this.sign(1.05, 0.32, '24/7 ATM', '', '#d97706', 0.8);
      atmSign.position.set(ax, y + 1.82, az + 0.34);
    }
  }
}
