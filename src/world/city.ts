import * as THREE from 'three';
import { STREET } from '../config/dimensions';
import { storePlot, type Plot } from '../config/cityPlan';
import { STORES, type StoreConfig } from '../config/storesConfig';
import type { Physics } from '../core/physics';
import { Building, type PlaceBuilding } from './building';
import type { Materials } from './materials';
import type { ProductDisplay } from './products';

/**
 * Streams the shops in as the visitor walks. Each shop has a fixed place (its plot, see
 * config/cityPlan.ts) so teleports and links work before it exists, but its geometry, colliders and
 * lights are only created when the visitor gets near. A city of 100 shops therefore costs what the
 * 2–3 nearest ones cost.
 *
 * A store names its plot with `plot: 'N-07'`; without one it takes the next free place on Main Street.
 */

export interface ShopSlot {
  index: number;
  store: StoreConfig;
  plot: Plot;
  origin: THREE.Vector3;
  rotY: number;
  /** Rented plots (City Center): built after creation by this hook (furniture). */
  decorate?: (b: PlaceBuilding) => void;
  /** Builds this slot's building (typed buildings); without it the shared two-storey shell is used. */
  make?: (s: ShopSlot, ctx: BuildContext) => PlaceBuilding;
}

export interface BuildContext {
  scene: THREE.Scene;
  physics: Physics;
  mats: Materials;
  onInspect: (d: ProductDisplay) => void;
}

/** Distance (m) from the visitor at which a shop is built. */
export const LOAD_RADIUS = 46;
const UP = new THREE.Vector3(0, 1, 0);

export function shopSlots(): ShopSlot[] {
  return STORES.map((store, index) => {
    const plot = storePlot(store);
    // The shop's front facade stands on the plot's building line; north-side shops face +z (rotation 0),
    // south-side shops are turned around to face −z.
    return { index, store, plot, origin: new THREE.Vector3(plot.frontX, STREET.CURB_HEIGHT, plot.frontZ), rotY: plot.yaw };
  });
}

/** True when a rebuild changed the building's type, so a visitor inside may be standing in a wall. */
export const typeChanged = (old: PlaceBuilding | undefined, now: PlaceBuilding): boolean => old?.type?.id !== now.type?.id;

export class CityStreamer {
  /** The shops from STORES first (index = store index), then rented plots as they appear. */
  readonly slots: ShopSlot[] = shopSlots();
  private readonly tenantSlot = new Map<string, ShopSlot>();
  private nextIndex = this.slots.length;
  /** Called right before a shop is taken away again. */
  onUnload: ((b: PlaceBuilding) => void) | null = null;
  /** Called when a standing rented plot was rebuilt in place (after the new one exists). */
  onRebuilt: ((plotId: string, b: PlaceBuilding, old: PlaceBuilding) => void) | null = null;
  /** Shops that exist right now (in the order they were built). */
  readonly loaded: PlaceBuilding[] = [];
  private readonly built = new Map<number, PlaceBuilding>();
  private readonly slotOf = new Map<PlaceBuilding, number>();
  /** Called right after a shop has been created. */
  onLoad: ((b: PlaceBuilding, index: number) => void) | null = null;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly physics: Physics,
    private readonly mats: Materials,
    private readonly onInspect: (d: ProductDisplay) => void,
  ) {}

  slotIndex(b: PlaceBuilding): number {
    return this.slotOf.get(b) ?? -1;
  }

  building(index: number): PlaceBuilding | undefined {
    return this.built.get(index);
  }

  /** Build the shop now if it does not exist yet. */
  ensure(index: number): PlaceBuilding {
    let b = this.built.get(index);
    if (b) return b;
    const s = this.slotAt(index)!;
    const ctx: BuildContext = { scene: this.scene, physics: this.physics, mats: this.mats, onInspect: this.onInspect };
    b = s.make ? s.make(s, ctx) : new Building(this.scene, this.physics, this.mats, s.store, s.origin, s.rotY, this.onInspect);
    s.decorate?.(b);
    this.built.set(index, b);
    this.slotOf.set(b, index);
    this.loaded.push(b);
    this.onLoad?.(b, index);
    return b;
  }

  /**
   * Builds the nearest missing shop within `radius` of the visitor, if any.
   * One shop per call, so a build never stacks on another in the same frame.
   */
  update(at: THREE.Vector3, radius = LOAD_RADIUS): boolean {
    this.lastAt = (this.lastAt ?? new THREE.Vector3()).copy(at);
    let best = -1;
    let bestD = radius;
    for (const s of this.allSlots()) {
      if (this.built.has(s.index)) continue;
      // Distance to the pavement in front of the shop.
      const d = Math.hypot(at.x - (s.plot.frontX + Math.sin(s.plot.yaw) * 3), at.z - (s.plot.frontZ + Math.cos(s.plot.yaw) * 3));
      if (d < bestD) {
        bestD = d;
        best = s.index;
      }
    }
    if (best < 0) return false;
    this.ensure(best);
    return true;
  }

  private slotAt(index: number): ShopSlot | undefined {
    return index < this.slots.length ? this.slots[index] : [...this.tenantSlot.values()].find((s) => s.index === index);
  }

  private *allSlots(): Iterable<ShopSlot> {
    yield* this.slots;
    yield* this.tenantSlot.values();
  }

  /** The slot of a rented plot, if it has one. */
  tenantIndex(plotId: string): number {
    return this.tenantSlot.get(plotId)?.index ?? -1;
  }

  /**
   * Puts a rented plot's building in the city, or takes it away (store null). A plot that changes
   * (a second startup, new furniture) is rebuilt if it is standing.
   */
  setTenant(plot: Plot, store: StoreConfig | null, decorate?: (b: PlaceBuilding) => void, make?: ShopSlot['make']): void {
    const old = this.tenantSlot.get(plot.id);
    let oldB: PlaceBuilding | undefined;
    if (old) {
      const b = this.built.get(old.index);
      oldB = b;
      if (b) {
        this.onUnload?.(b);
        b.dispose();
        this.built.delete(old.index);
        this.slotOf.delete(b);
        this.loaded.splice(this.loaded.indexOf(b), 1);
      }
      this.tenantSlot.delete(plot.id);
    }
    if (!store) return;
    const slot: ShopSlot = { index: this.nextIndex++, store, plot, origin: new THREE.Vector3(plot.frontX, STREET.CURB_HEIGHT, plot.frontZ), rotY: plot.yaw, decorate, make };
    this.tenantSlot.set(plot.id, slot);
    // It was standing: put it straight back so the visitor never sees a gap.
    if (old && oldB && this.wasNear(slot)) this.onRebuilt?.(plot.id, this.ensure(slot.index), oldB);
  }

  private wasNear(s: ShopSlot): boolean {
    return this.lastAt ? Math.hypot(this.lastAt.x - s.plot.frontX, this.lastAt.z - s.plot.frontZ) < LOAD_RADIUS + 10 : false;
  }

  private lastAt: THREE.Vector3 | null = null;

  /** World position + yaw for a point in a shop's local frame; works before the shop is built. */
  spawn(index: number, localX: number, localY: number, localZ: number, localYaw: number): { pos: THREE.Vector3; yaw: number } {
    const s = this.slotAt(index)!;
    return {
      pos: new THREE.Vector3(localX, localY, localZ).applyAxisAngle(UP, s.rotY).add(s.origin),
      yaw: localYaw + s.rotY,
    };
  }
}
