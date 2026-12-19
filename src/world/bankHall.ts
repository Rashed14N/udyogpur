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
    // A gold band under the parapet, and two plants by the door.
    this.box(x1 - x0, 0.16, 0.06, cx, this.y(1) - 0.4, this.b.z1 + 0.02, brass, false);
    for (const sx of [-1, 1]) {
      const p = itemModel('plant', '#3f8a3f');
      p.position.set(this.b.door.x + sx * 4, y, this.b.z1 - 2);
      this.root.add(p);
    }
  }
}
