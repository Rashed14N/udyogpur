import { t } from '../i18n/i18n';
import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import { BUILDING } from '../config/dimensions';
import type { Builder } from './geometry';
import type { Materials } from './materials';

export interface Interactable {
  kind: 'door' | 'product' | 'home';
  prompt: () => string;
  activate: () => void;
}

/**
 * Bi-parting automatic sliding door (2 × 1.0 m leaves, 2.3 m clear height).
 * Opens on proximity like a real retail entrance; [E] toggles "hold open".
 */
export class SlidingDoor {
  readonly interactable: Interactable;
  readonly meshes: THREE.Object3D[] = [];
  private openness = 0; // 0 closed … 1 fully open (eased)
  private progress = 0; // linear 0..1
  private holdOpen = false;
  /** A locked door stays shut (apartment lobbies for non-residents); `lockedText` is its prompt. */
  locked = false;
  lockedText = '';
  private lastTarget = 0;
  /** Fires when the door starts opening (true) or closing (false). */
  onMove: ((opening: boolean, at: THREE.Vector3) => void) | null = null;
  private readonly leaves: Array<{ group: THREE.Group; body: RAPIER.RigidBody; closedX: number; dir: number }> = [];
  private readonly centerWorld: THREE.Vector3;
  private readonly indicator: THREE.MeshStandardMaterial;
  private readonly leafZ: number;
  private readonly leafY: number;

  constructor(
    private readonly b: Builder,
    mats: Materials,
    centerX: number,
    facadeZ: number,
    readonly label: string,
  ) {
    const W = BUILDING.DOOR_WIDTH;
    const H = BUILDING.DOOR_HEIGHT;
    const leafW = W / 2 + 0.03; // small meeting-stile overlap
    const leafT = 0.04;
    this.leafZ = facadeZ - 0.16; // runs on the interior side of the fixed glass
    this.leafY = H / 2;

    const glass = mats.glassPane('#e6f2f0');
    const frame = mats.aluminium();
    this.indicator = new THREE.MeshStandardMaterial({ color: '#111', emissive: new THREE.Color('#ff4b3a'), emissiveIntensity: 2 });

    for (const dir of [-1, 1]) {
      const g = new THREE.Group();
      const closedX = centerX + dir * (leafW / 2 - 0.015);
      g.position.set(closedX, this.leafY, this.leafZ);
      // glass
      const pane = new THREE.Mesh(new THREE.BoxGeometry(leafW - 0.08, H - 0.14, 0.012), glass);
      pane.castShadow = false;
      g.add(pane);
      // frame rails & stiles
      const railGeo = new THREE.BoxGeometry(leafW, 0.07, leafT);
      const top = new THREE.Mesh(railGeo, frame);
      top.position.y = H / 2 - 0.035;
      const bottom = new THREE.Mesh(railGeo, frame);
      bottom.position.y = -H / 2 + 0.035;
      const stileGeo = new THREE.BoxGeometry(0.04, H, leafT);
      const s1 = new THREE.Mesh(stileGeo, frame);
      s1.position.x = -leafW / 2 + 0.02;
      const s2 = new THREE.Mesh(stileGeo, frame);
      s2.position.x = leafW / 2 - 0.02;
      // vertical pull bar on the meeting stile
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.1, 12), mats.stainless());
      bar.position.set(-dir * (leafW / 2 - 0.1), -0.1, 0.06);
      for (const m of [top, bottom, s1, s2, bar]) {
        m.castShadow = true;
        g.add(m);
      }
      b.root.add(g);
      this.meshes.push(pane, top, bottom, s1, s2);
      const body = b.physics.addKinematicBox(
        b.toWorld(closedX, this.leafY, this.leafZ),
        new THREE.Vector3(leafW / 2, H / 2, 0.03),
        b.worldQuat(),
      );
      this.leaves.push({ group: g, body, closedX, dir });
    }

    // Header box (door operator housing) + status light.
    b.box({ size: [W + 0.5, 0.18, 0.2], pos: [centerX, H + 0.09, this.leafZ], material: frame });
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.02, 0.02), this.indicator);
    lamp.position.set(centerX, H + 0.09, this.leafZ + 0.11);
    b.root.add(lamp);

    this.centerWorld = b.toWorld(centerX, 1.0, facadeZ);
    this.interactable = {
      kind: 'door',
      prompt: () => (this.locked ? this.lockedText : t(this.holdOpen ? 'prompt.release' : 'prompt.hold', { label })),
      activate: () => {
        if (!this.locked) this.holdOpen = !this.holdOpen;
      },
    };
    for (const m of this.meshes) m.userData.interactable = this.interactable;
  }

  /** Fixed-step update: proximity sensing + kinematic leaf motion. */
  step(dt: number, player: THREE.Vector3): void {
    const dx = player.x - this.centerWorld.x;
    const dz = player.z - this.centerWorld.z;
    const near = Math.hypot(dx, dz) < BUILDING.DOOR_AUTO_OPEN_RADIUS && Math.abs(player.y - this.centerWorld.y) < 2.2;
    const target = !this.locked && (this.holdOpen || near) ? 1 : 0;
    if (target !== this.lastTarget) {
      this.lastTarget = target;
      this.onMove?.(target === 1, this.centerWorld);
    }
    const speed = 1 / 1.1; // ~1.1 s full travel, typical commercial operator
    this.progress = THREE.MathUtils.clamp(this.progress + Math.sign(target - this.progress) * speed * dt, 0, 1);
    this.openness = this.progress * this.progress * (3 - 2 * this.progress);
    const travel = BUILDING.DOOR_WIDTH / 2 - 0.02;
    for (const leaf of this.leaves) {
      const x = leaf.closedX + leaf.dir * travel * this.openness;
      leaf.group.position.x = x;
      const w = this.b.toWorld(x, this.leafY, this.leafZ);
      leaf.body.setNextKinematicTranslation({ x: w.x, y: w.y, z: w.z });
    }
    this.indicator.emissive.set(this.openness > 0.05 ? '#38e07b' : '#ff4b3a');
  }

  get isOpen(): boolean {
    return this.openness > 0.5;
  }
}
