import type RapierTypes from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { PHYSICS } from '../config/dimensions';

export type { RapierTypes };

/**
 * Rapier is loaded on demand (its WASM is ~2 MB gzipped) so the page can paint
 * the loading screen while it downloads. Assigned by Physics.create(); every
 * use happens after that.
 */
export let RAPIER: typeof RapierTypes;

/** Start downloading Rapier now; Physics.create() awaits the same promise. */
let rapierLoad: Promise<typeof RapierTypes> | null = null;
export function preloadRapier(): Promise<typeof RapierTypes> {
  rapierLoad ??= import('@dimforge/rapier3d-compat').then((m) => m.default);
  return rapierLoad;
}

/**
 * Rapier world with a fixed-timestep accumulator.
 * Static architecture uses parent-less colliders; doors use kinematic bodies.
 */
export class Physics {
  readonly world: RapierTypes.World;
  private accumulator = 0;
  /** 0..1 — how far between the last two physics steps we are (for render interpolation). */
  alpha = 0;
  staticColliderCount = 0;
  /** While set, every collider / body made goes in here (so a streamed building can be removed again). */
  private recording: (RapierTypes.Collider | RapierTypes.RigidBody)[] | null = null;

  private constructor() {
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.world.timestep = PHYSICS.FIXED_DT;
  }

  static async create(): Promise<Physics> {
    RAPIER = await preloadRapier();
    await RAPIER.init();
    return new Physics();
  }

  /** Static box collider from a world-space centre, half extents and optional rotation. */
  addStaticBox(center: THREE.Vector3, half: THREE.Vector3, rotation?: THREE.Quaternion, friction = 0.8): RapierTypes.Collider {
    const desc = RAPIER.ColliderDesc.cuboid(Math.max(half.x, 0.005), Math.max(half.y, 0.005), Math.max(half.z, 0.005))
      .setTranslation(center.x, center.y, center.z)
      .setFriction(friction);
    if (rotation) desc.setRotation({ x: rotation.x, y: rotation.y, z: rotation.z, w: rotation.w });
    this.staticColliderCount++;
    return this.rec(this.world.createCollider(desc));
  }

  /**
   * An endless flat floor at height y. Used for the open city: a huge box made the character slowly
   * sink in places (shape casts against a 5 km box lose precision), a half-space is exact everywhere.
   */
  addGroundPlane(y: number, friction = 0.8): RapierTypes.Collider {
    this.staticColliderCount++;
    return this.world.createCollider(new RAPIER.ColliderDesc(new RAPIER.HalfSpace({ x: 0, y: 1, z: 0 })).setTranslation(0, y, 0).setFriction(friction));
  }

  addStaticCylinder(center: THREE.Vector3, halfHeight: number, radius: number): RapierTypes.Collider {
    this.staticColliderCount++;
    return this.rec(this.world.createCollider(RAPIER.ColliderDesc.cylinder(halfHeight, radius).setTranslation(center.x, center.y, center.z)));
  }

  /** Kinematic box (sliding door leaves). Returns the body; move it with setNextKinematicTranslation. */
  addKinematicBox(center: THREE.Vector3, half: THREE.Vector3, rotation?: THREE.Quaternion): RapierTypes.RigidBody {
    const bodyDesc = RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(center.x, center.y, center.z);
    if (rotation) bodyDesc.setRotation({ x: rotation.x, y: rotation.y, z: rotation.z, w: rotation.w });
    const body = this.world.createRigidBody(bodyDesc);
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(half.x, half.y, half.z), body);
    return this.rec(body);
  }

  private rec<T extends RapierTypes.Collider | RapierTypes.RigidBody>(x: T): T {
    this.recording?.push(x);
    return x;
  }

  /** Start collecting what is created, until stopRecording(). */
  startRecording(): void {
    this.recording = [];
  }

  stopRecording(): (RapierTypes.Collider | RapierTypes.RigidBody)[] {
    const out = this.recording ?? [];
    this.recording = null;
    return out;
  }

  /** Removes colliders and bodies (with their colliders) made earlier. */
  remove(items: (RapierTypes.Collider | RapierTypes.RigidBody)[]): void {
    for (const x of items) {
      if (x instanceof RAPIER.RigidBody) this.world.removeRigidBody(x);
      else {
        this.world.removeCollider(x, false);
        this.staticColliderCount--;
      }
    }
  }

  /**
   * Advance the simulation by real elapsed time using fixed steps.
   * `beforeStep` runs once per fixed step (character controller, doors).
   */
  update(frameDt: number, beforeStep: (dt: number) => void): number {
    this.accumulator += Math.min(frameDt, PHYSICS.FIXED_DT * PHYSICS.MAX_SUBSTEPS);
    let steps = 0;
    while (this.accumulator >= PHYSICS.FIXED_DT && steps < PHYSICS.MAX_SUBSTEPS) {
      beforeStep(PHYSICS.FIXED_DT);
      this.world.step();
      this.accumulator -= PHYSICS.FIXED_DT;
      steps++;
    }
    this.alpha = this.accumulator / PHYSICS.FIXED_DT;
    return steps;
  }

  /** Distance along a ray to the first hit, or maxDist. */
  rayDistance(origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number, exclude?: RapierTypes.Collider): number {
    const ray = new RAPIER.Ray({ x: origin.x, y: origin.y, z: origin.z }, { x: dir.x, y: dir.y, z: dir.z });
    const hit = this.world.castRay(ray, maxDist, true, undefined, undefined, exclude);
    return hit ? hit.timeOfImpact : maxDist;
  }

  dispose(): void {
    this.world.free();
  }
}
