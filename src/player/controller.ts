import * as THREE from 'three';
import { AVATAR } from '../config/dimensions';
import { RAPIER, type Physics, type RapierTypes } from '../core/physics';
import type { Input } from '../core/input';

const HALF_CYL = (AVATAR.HEIGHT - 2 * AVATAR.RADIUS) / 2; // 0.525
const CENTER_TO_FEET = HALF_CYL + AVATAR.RADIUS; // 0.875
const SKIN = 0.02;

/**
 * Grounded first-person character controller on Rapier's
 * KinematicCharacterController: capsule r = 0.35 m, h = 1.75 m,
 * gravity −9.81 m/s², momentum-based acceleration, auto-step,
 * slope climbing, wall sliding, damped look, stride-synced head-bob.
 */
export class PlayerController {
  readonly body: RapierTypes.RigidBody;
  readonly collider: RapierTypes.Collider;
  private readonly cc: RapierTypes.KinematicCharacterController;

  /** Horizontal velocity (m/s) and vertical velocity. */
  readonly velocity = new THREE.Vector3();
  grounded = false;

  // Look (radians). Targets come from the mouse; actual values are damped.
  yaw = 0;
  pitch = 0;
  private targetYaw = 0;
  private targetPitch = 0;

  // Interpolation between fixed steps.
  private readonly prevCenter = new THREE.Vector3();
  private readonly currCenter = new THREE.Vector3();
  private smoothEyeY = 0;

  // Head-bob.
  headBob = true;
  private stridePhase = 0;
  private bobWeight = 0;

  /** Sitting on a park bench (feet on the ground in front of the seat). Any move key stands up. */
  seat: { x: number; y: number; z: number; yaw: number } | null = null;
  onStand: (() => void) | null = null;

  /** Inside a car: collider is disabled and the body rides along with the vehicle. */
  driven = false;

  // Third person.
  thirdPerson = false;
  private camDist = 0;
  readonly avatar: THREE.Group;

  // Click-to-walk autopilot (xz target); cancelled by any move input or when blocked.
  private autoTarget: THREE.Vector3 | null = null;
  private autoBest = Infinity;
  private autoStuck = 0;
  /** Called when the autopilot ends. */
  onAutoEnd: ((reason: 'arrived' | 'blocked' | 'cancelled') => void) | null = null;
  /** Called once per footstep (for sound). */
  onStep: ((sprinting: boolean) => void) | null = null;
  private lastStep = 0;

  private readonly tmp = new THREE.Vector3();
  private readonly feetTmp = new THREE.Vector3();

  constructor(private readonly physics: Physics, scene: THREE.Scene, spawn: THREE.Vector3, yaw: number) {
    const c = spawn.clone().setY(spawn.y + CENTER_TO_FEET + SKIN);
    this.body = physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(c.x, c.y, c.z));
    this.collider = physics.world.createCollider(RAPIER.ColliderDesc.capsule(HALF_CYL, AVATAR.RADIUS).setFriction(0), this.body);

    this.cc = physics.world.createCharacterController(SKIN);
    this.cc.setUp({ x: 0, y: 1, z: 0 });
    this.cc.enableAutostep(AVATAR.STEP_HEIGHT, AVATAR.STEP_MIN_WIDTH, false);
    this.cc.enableSnapToGround(0.3);
    this.cc.setMaxSlopeClimbAngle(THREE.MathUtils.degToRad(AVATAR.MAX_SLOPE_DEG));
    this.cc.setMinSlopeSlideAngle(THREE.MathUtils.degToRad(AVATAR.MAX_SLOPE_DEG + 5));
    this.cc.setSlideEnabled(true);
    this.cc.setApplyImpulsesToDynamicBodies(false);

    this.prevCenter.copy(c);
    this.currCenter.copy(c);
    this.smoothEyeY = spawn.y + AVATAR.EYE_HEIGHT;
    this.yaw = this.targetYaw = yaw;

    // Anchor for the visitor's body in third person (drawn by world/people.ts).
    this.avatar = new THREE.Group();
    this.avatar.name = 'avatar';
    this.avatar.visible = false;
    scene.add(this.avatar);
  }

  /** Feet position (render-interpolated). */
  get feet(): THREE.Vector3 {
    return this.feetTmp.copy(this.currCenter).setY(this.currCenter.y - CENTER_TO_FEET);
  }

  get speed(): number {
    return Math.hypot(this.velocity.x, this.velocity.z);
  }

  teleport(feet: THREE.Vector3, yaw: number): void {
    const c = feet.clone().setY(feet.y + CENTER_TO_FEET + SKIN);
    this.body.setTranslation({ x: c.x, y: c.y, z: c.z }, true);
    this.body.setNextKinematicTranslation({ x: c.x, y: c.y, z: c.z });
    this.prevCenter.copy(c);
    this.currCenter.copy(c);
    this.velocity.set(0, 0, 0);
    this.smoothEyeY = feet.y + AVATAR.EYE_HEIGHT;
    this.yaw = this.targetYaw = yaw;
    this.pitch = this.targetPitch = 0;
    this.seat = null;
    this.stopAuto('cancelled');
  }

  /** Sit down on a bench seat, facing the way the bench faces. */
  sit(seat: { x: number; y: number; z: number; yaw: number }): void {
    this.teleport(new THREE.Vector3(seat.x, seat.y, seat.z), seat.yaw);
    this.seat = seat;
  }

  /** Get up and step forward, clear of the bench. */
  standUp(): void {
    const s = this.seat;
    if (!s) return;
    this.seat = null;
    const yaw = this.yaw;
    const pitch = this.pitch;
    this.teleport(new THREE.Vector3(s.x - Math.sin(s.yaw) * 0.85, s.y + 0.05, s.z - Math.cos(s.yaw) * 0.85), yaw);
    this.pitch = this.targetPitch = pitch;
    this.onStand?.();
  }

  /** Walk to a world point on your own (click-to-walk). */
  walkTo(point: THREE.Vector3): void {
    this.autoTarget = point.clone();
    this.autoBest = Infinity;
    this.autoStuck = 0;
  }

  get autoWalking(): boolean {
    return this.autoTarget !== null;
  }

  stopAuto(reason: 'arrived' | 'blocked' | 'cancelled' = 'cancelled'): void {
    if (!this.autoTarget) return;
    this.autoTarget = null;
    this.onAutoEnd?.(reason);
  }

  /** Autopilot wish direction (world xz, length ≤ 1), or null when not walking. */
  private autoWish(dt: number): { x: number; z: number } | null {
    const target = this.autoTarget;
    if (!target) return null;
    const dx = target.x - this.currCenter.x;
    const dz = target.z - this.currCenter.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.3) {
      this.stopAuto('arrived');
      return null;
    }
    // Blocked: no real progress for 1.2 s (wall, glass, railing).
    if (dist < this.autoBest - 0.05) {
      this.autoBest = dist;
      this.autoStuck = 0;
    } else if ((this.autoStuck += dt) > 1.2) {
      this.stopAuto('blocked');
      return null;
    }
    // Turn gently toward the walking direction, like a person would.
    const heading = Math.atan2(-dx, -dz);
    let diff = heading - this.targetYaw;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    this.targetYaw += diff * (1 - Math.exp(-2.5 * dt));
    const slow = Math.min(1, dist / 0.9); // ease in to a stop
    return { x: (dx / dist) * slow, z: (dz / dist) * slow };
  }

  /** Mouse/touch look: applied to targets, then damped each frame. */
  look(dYaw: number, dPitch: number): void {
    this.targetYaw += dYaw;
    const lim = THREE.MathUtils.degToRad(AVATAR.PITCH_LIMIT_DEG);
    this.targetPitch = THREE.MathUtils.clamp(this.targetPitch + dPitch, -lim, lim);
  }

  /** Toggle driving mode: disables the walking collider while riding inside a car. */
  setDriven(on: boolean): void {
    this.driven = on;
    this.collider.setEnabled(!on);
    if (on) {
      this.seat = null;
      this.stopAuto('cancelled');
      this.velocity.set(0, 0, 0);
      this.avatar.visible = false;
    }
  }

  /** Keep the player body synced to the car while driving (used by map, streaming, sound). */
  follow(x: number, y: number, z: number, yaw: number, vx: number, vz: number): void {
    const cy = y + CENTER_TO_FEET + SKIN;
    this.prevCenter.set(x, cy, z);
    this.currCenter.set(x, cy, z);
    this.body.setTranslation({ x, y: cy, z }, true);
    this.body.setNextKinematicTranslation({ x, y: cy, z });
    this.velocity.set(vx, 0, vz);
    this.yaw = this.targetYaw = yaw;
    this.smoothEyeY = y + AVATAR.EYE_HEIGHT;
    this.grounded = true;
  }

  /** One fixed physics step. */
  fixedStep(dt: number, input: Input): void {
    if (this.driven) return;
    const intent = input.move();
    if (this.seat) {
      if (Math.hypot(intent.x, intent.y) > 0.3) this.standUp();
      else {
        // Seated: no physics movement (the body overlaps the bench on purpose).
        this.velocity.set(0, 0, 0);
        this.grounded = true;
        this.prevCenter.copy(this.currCenter);
        return;
      }
    }
    if (this.autoTarget && Math.hypot(intent.x, intent.y) > 0.05) this.stopAuto('cancelled'); // keys take over
    const maxSpeed = intent.sprint ? AVATAR.SPRINT_SPEED : AVATAR.WALK_SPEED;
    // Wish direction in world space from yaw (camera forward = −z).
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    let wishX = intent.x * cos - intent.y * sin;
    let wishZ = -intent.x * sin - intent.y * cos;
    const auto = this.autoWish(dt);
    if (auto) {
      wishX = auto.x;
      wishZ = auto.z;
    }
    const targetVX = wishX * maxSpeed;
    const targetVZ = wishZ * maxSpeed;

    // Momentum: exponential approach (smooth start/stop), reduced control in the air.
    const accelerating = Math.hypot(targetVX, targetVZ) > this.speed;
    let rate = accelerating ? AVATAR.ACCELERATION : AVATAR.DECELERATION;
    if (!this.grounded) rate *= AVATAR.AIR_CONTROL;
    const k = 1 - Math.exp(-rate * dt);
    this.velocity.x += (targetVX - this.velocity.x) * k;
    this.velocity.z += (targetVZ - this.velocity.z) * k;

    // Gravity.
    this.velocity.y += AVATAR.GRAVITY * dt;
    this.velocity.y = Math.max(this.velocity.y, -40);

    const desired = { x: this.velocity.x * dt, y: this.velocity.y * dt, z: this.velocity.z * dt };
    this.cc.computeColliderMovement(this.collider, desired);
    const mv = this.cc.computedMovement();
    this.grounded = this.cc.computedGrounded();

    // Wall sliding: remove only the velocity component pushing into walls
    // (floors and the stair ramp — normals pointing up — are ignored).
    for (let i = 0; i < this.cc.numComputedCollisions(); i++) {
      const hit = this.cc.computedCollision(i);
      if (!hit) continue;
      const n = hit.normal1;
      if (n.y > 0.6) continue;
      const hn = Math.hypot(n.x, n.z);
      if (hn < 1e-3) continue;
      const nx = n.x / hn;
      const nz = n.z / hn;
      const into = this.velocity.x * nx + this.velocity.z * nz;
      if (into < 0) {
        this.velocity.x -= into * nx;
        this.velocity.z -= into * nz;
      }
    }
    if (this.grounded && this.velocity.y < 0) this.velocity.y = 0;
    // Bonked a ceiling.
    if (this.velocity.y > 0 && mv.y < desired.y * 0.5) this.velocity.y = 0;

    const t = this.body.translation();
    this.prevCenter.copy(this.currCenter);
    this.currCenter.set(t.x + mv.x, t.y + mv.y, t.z + mv.z);
    this.body.setNextKinematicTranslation({ x: this.currCenter.x, y: this.currCenter.y, z: this.currCenter.z });

    // Safety net: respawn if something went badly wrong.
    if (this.currCenter.y < -20) this.teleport(new THREE.Vector3(0, 0.2, 0), this.yaw);
  }

  /** Per-frame camera update with interpolation, damping and head-bob. */
  updateCamera(camera: THREE.PerspectiveCamera, dt: number, alpha: number): void {
    // Damped look.
    const lk = 1 - Math.exp(-28 * dt);
    this.yaw += (this.targetYaw - this.yaw) * lk;
    this.pitch += (this.targetPitch - this.pitch) * lk;

    const center = this.tmp.lerpVectors(this.prevCenter, this.currCenter, alpha);
    const feetY = center.y - CENTER_TO_FEET;
    // Smooth vertical eye motion (auto-steps on curbs don't pop the camera).
    const eyeTarget = feetY + (this.seat ? 1.17 : AVATAR.EYE_HEIGHT);
    const ek = 1 - Math.exp(-(eyeTarget > this.smoothEyeY ? 14 : 22) * dt);
    this.smoothEyeY += (eyeTarget - this.smoothEyeY) * ek;
    if (Math.abs(eyeTarget - this.smoothEyeY) > 1.5) this.smoothEyeY = eyeTarget; // teleport / fall

    // Head-bob synced to stride: one vertical cycle per step, lateral sway per stride.
    const spd = this.speed;
    const sprinting = spd > AVATAR.WALK_SPEED + 0.3;
    const stride = sprinting ? AVATAR.STRIDE_LENGTH_SPRINT : AVATAR.STRIDE_LENGTH_WALK;
    const moving = this.grounded && spd > 0.15;
    this.bobWeight += ((moving ? Math.min(spd / AVATAR.WALK_SPEED, 1.6) : 0) - this.bobWeight) * Math.min(1, dt * 6);
    this.stridePhase += (spd / stride) * Math.PI * dt; // π per step → sin(2φ) bobs once per step
    // Footstep at the bottom of each bob (one per π of stride phase).
    const stepIndex = Math.floor(this.stridePhase / Math.PI - 0.25); // bob is lowest at φ = π/4 + kπ
    if (stepIndex !== this.lastStep) {
      this.lastStep = stepIndex;
      if (moving) this.onStep?.(sprinting);
    }
    let bobY = 0;
    let bobX = 0;
    if (this.headBob) {
      bobY = (Math.sin(this.stridePhase * 2) * 0.5 + 0.5) * -0.022 * this.bobWeight;
      bobX = Math.sin(this.stridePhase) * 0.011 * this.bobWeight;
    }

    const eye = new THREE.Vector3(center.x, this.smoothEyeY + bobY, center.z);
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    eye.addScaledVector(right, bobX);

    camera.rotation.set(this.pitch, this.yaw, this.headBob ? -bobX * 0.35 : 0, 'YXZ');

    this.avatar.visible = this.thirdPerson;
    this.avatar.position.set(center.x, feetY + CENTER_TO_FEET, center.z);
    this.avatar.rotation.y = this.yaw;

    // Third-person boom with collision against architecture.
    const goal = this.thirdPerson ? 3.2 : 0;
    this.camDist += (goal - this.camDist) * (1 - Math.exp(-8 * dt));
    if (this.camDist > 0.05) {
      const back = new THREE.Vector3(0, 0, 1).applyEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'));
      const pivot = eye.clone().add(new THREE.Vector3(0, 0.2, 0)).addScaledVector(right, 0.45);
      const hit = this.physics.rayDistance(pivot, back, this.camDist, this.collider);
      camera.position.copy(pivot).addScaledVector(back, Math.max(0.2, hit - 0.2));
    } else {
      camera.position.copy(eye);
    }
  }
}
