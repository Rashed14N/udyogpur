import * as THREE from 'three';

export interface DroppedCashBag {
  id: string;
  amount: number;
  x: number;
  z: number;
  ownerName: string;
}

const FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif';

function makeBagLabel(amount: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 80;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = 'rgba(15,23,42,0.92)';
  ctx.fillRect(0, 0, 256, 80);
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 250, 74);
  ctx.fillStyle = '#fde047';
  ctx.font = `900 34px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${amount} UC BAG`, 128, 40);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Stage G: Physical 3D dropped cash bag pickups on the city streets.
 */
export class CashBagMarkers {
  private readonly group = new THREE.Group();
  private readonly entries = new Map<string, { data: DroppedCashBag; root: THREE.Group; ring: THREE.Mesh }>();
  private readonly bagMat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.65 });
  private readonly strapMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.4, metalness: 0.3 });

  constructor(scene: THREE.Scene, private readonly groundY = 0.16) {
    this.group.name = 'dropped-cash-bags';
    scene.add(this.group);
  }

  addBag(bag: DroppedCashBag): void {
    if (this.entries.has(bag.id)) return;
    const root = new THREE.Group();
    root.position.set(bag.x, this.groundY, bag.z);

    // 3D Duffel / cash bag body + gold strap + handle
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.38, 0.42), this.bagMat);
    body.position.y = 0.24;
    body.castShadow = true;
    root.add(body);

    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 0.46), this.strapMat);
    strap.position.y = 0.24;
    root.add(strap);

    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.025, 8, 16, Math.PI), this.strapMat);
    handle.position.y = 0.44;
    root.add(handle);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.65, 0.88, 24),
      new THREE.MeshBasicMaterial({ color: '#facc15', side: THREE.DoubleSide, transparent: true, opacity: 0.72 }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    root.add(ring);

    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeBagLabel(bag.amount), transparent: true }));
    sprite.scale.set(1.5, 0.48, 1);
    sprite.position.y = 1.05;
    root.add(sprite);

    this.group.add(root);
    this.entries.set(bag.id, { data: bag, root, ring });
  }

  removeBag(id: string): void {
    const e = this.entries.get(id);
    if (!e) return;
    this.group.remove(e.root);
    this.entries.delete(id);
  }

  findNear(px: number, pz: number, radius = 2.6): DroppedCashBag | null {
    const r2 = radius * radius;
    for (const e of this.entries.values()) {
      const dx = px - e.data.x;
      const dz = pz - e.data.z;
      if (dx * dx + dz * dz <= r2) return e.data;
    }
    return null;
  }

  update(elapsed: number): void {
    for (const e of this.entries.values()) {
      e.root.rotation.y = elapsed * 0.9;
      e.ring.scale.setScalar(1 + Math.sin(elapsed * 4) * 0.12);
    }
  }
}

/**
 * Stage G: Flashing red/blue 3D Police Crime Scene beacon for active investigations.
 */
export class PoliceCaseBeacon {
  private readonly group = new THREE.Group();
  private readonly redLight: THREE.Mesh;
  private readonly blueLight: THREE.Mesh;
  private readonly ring: THREE.Mesh;

  constructor(scene: THREE.Scene, groundY = 0.16) {
    this.group.name = 'police-case-beacon';
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.12, 3.2, 10),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.4 }),
    );
    pole.position.y = groundY + 1.6;
    this.group.add(pole);

    this.redLight = new THREE.Mesh(
      new THREE.BoxGeometry(0.48, 0.28, 0.48),
      new THREE.MeshBasicMaterial({ color: '#ef4444' }),
    );
    this.redLight.position.set(-0.28, groundY + 3.3, 0);
    this.group.add(this.redLight);

    this.blueLight = new THREE.Mesh(
      new THREE.BoxGeometry(0.48, 0.28, 0.48),
      new THREE.MeshBasicMaterial({ color: '#2563eb' }),
    );
    this.blueLight.position.set(0.28, groundY + 3.3, 0);
    this.group.add(this.blueLight);

    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(2.4, 3.0, 32),
      new THREE.MeshBasicMaterial({ color: '#ef4444', side: THREE.DoubleSide, transparent: true, opacity: 0.72 }),
    );
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = groundY + 0.08;
    this.group.add(this.ring);

    this.group.visible = false;
    scene.add(this.group);
  }

  setTarget(x: number, z: number): void {
    this.group.position.set(x, 0, z);
    this.group.visible = true;
  }

  clear(): void {
    this.group.visible = false;
  }

  update(elapsed: number): void {
    if (!this.group.visible) return;
    const flash = Math.sin(elapsed * 10) > 0;
    (this.redLight.material as THREE.MeshBasicMaterial).color.set(flash ? '#ef4444' : '#450a0a');
    (this.blueLight.material as THREE.MeshBasicMaterial).color.set(flash ? '#1e3a8a' : '#3b82f6');
    (this.ring.material as THREE.MeshBasicMaterial).color.set(flash ? '#ef4444' : '#3b82f6');
  }
}
