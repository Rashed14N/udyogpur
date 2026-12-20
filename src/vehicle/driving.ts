/**
 * Driving: one car in the world, which the visitor can get into, drive and leave parked.
 *
 * The arithmetic (engine, steering, grip) is in vehicleModel.ts. This file adds the physics world
 * (the car is a rounded box that slides along walls, climbs curbs and falls with gravity), the
 * interpolated model, and a chase / hood camera. The visitor's walking body rides along inside
 * the car (no collider of its own) so the map, streaming and sound all keep following them.
 */
import * as THREE from 'three';
import { RAPIER, type Physics, type RapierTypes } from '../core/physics';
import type { Input } from '../core/input';
import type { PlayerController } from '../player/controller';
import { topSpeed, type CarSpec } from '../config/cars';
import { CarModel } from './carMesh';
import { gearOf, newVehicle, forwardSpeed, headingOf, sideSpeed, stepVehicle, type DriveInput, type StepInfo, type VehicleState } from './vehicleModel';

const GRAVITY = -9.81;
const BORDER = 0.12; // rounded corners slide along walls instead of catching on them
const BASE_FOV = 72;

export type CamView = 'near' | 'far' | 'hood';
export const CAM_VIEWS: readonly CamView[] = ['near', 'far', 'hood'];

interface ParkedCar {
  spec: CarSpec;
  model: CarModel;
  collider: RapierTypes.Collider;
  /** A slightly smaller box used to ask "is there room?" without touching the ground. */
  probe: RapierTypes.Cuboid;
  state: VehicleState;
  /** Feet position (wheel contact), current and previous physics step. */
  pos: THREE.Vector3;
  prevPos: THREE.Vector3;
  prevYaw: number;
  vy: number;
  grounded: boolean;
  info: StepInfo;
  lastDrive: DriveInput;
  prevFwd: number;
  /** Longitudinal acceleration, m/s² (for the body pitch). */
  accelLong: number;
}

const angleDiff = (a: number, b: number): number => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const quatY = (yaw: number): { x: number; y: number; z: number; w: number } => ({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) });
const IDLE: DriveInput = { throttle: 0, steer: 0, handbrake: false, boost: false };

export class Driving {
  private car: ParkedCar | null = null;
  private readonly cc: RapierTypes.KinematicCharacterController;
  private _driving = false;
  view: CamView = 'near';

  /** Called when the car hits something: strength in m/s of speed lost against the wall. */
  onImpact: ((strength: number) => void) | null = null;

  // Camera state.
  private camYaw = 0;
  private orbitYaw = 0;
  private orbitPitch = 0;
  private idleLook = 0;
  private camFactor = 1;
  private fov = BASE_FOV;
  private shake = 0;

  private readonly tmpA = new THREE.Vector3();
  private readonly tmpB = new THREE.Vector3();
  private readonly tmpC = new THREE.Vector3();

  constructor(
    private readonly physics: Physics,
    private readonly scene: THREE.Scene,
  ) {
    this.cc = physics.world.createCharacterController(0.02);
    this.cc.setUp({ x: 0, y: 1, z: 0 });
    this.cc.enableAutostep(0.22, 0.2, false); // curbs are 0.15 m
    this.cc.enableSnapToGround(0.35);
    this.cc.setMaxSlopeClimbAngle(THREE.MathUtils.degToRad(28)); // the stair ramps (31°) stay off limits
    this.cc.setMinSlopeSlideAngle(THREE.MathUtils.degToRad(36));
    this.cc.setSlideEnabled(true);
    this.cc.setApplyImpulsesToDynamicBodies(false);
  }

  get driving(): boolean {
    return this._driving;
  }

  get spec(): CarSpec | null {
    return this.car?.spec ?? null;
  }

  get exists(): boolean {
    return this.car !== null;
  }

  /** Feet position of the car (render-interpolated). */
  get position(): THREE.Vector3 | null {
    return this.car ? this.car.pos : null;
  }

  // ------------------------------------------------------------ the car ---

  /** Put a car in the world (replacing the one already there). */
  place(spec: CarSpec, colour: string, feet: THREE.Vector3, yaw: number): void {
    this.remove();
    const model = new CarModel(spec, colour);
    this.scene.add(model.group);
    const hx = spec.width / 2 - BORDER;
    const hy = spec.height / 2 - BORDER;
    const hz = spec.length / 2 - BORDER;
    const collider = this.physics.world.createCollider(RAPIER.ColliderDesc.roundCuboid(hx, hy, hz, BORDER).setFriction(0));
    const car: ParkedCar = {
      spec,
      model,
      collider,
      probe: new RAPIER.Cuboid(spec.width / 2 - 0.06, spec.height / 2 - 0.1, spec.length / 2 - 0.06),
      state: newVehicle(yaw),
      pos: feet.clone(),
      prevPos: feet.clone(),
      prevYaw: yaw,
      vy: 0,
      grounded: true,
      info: { slip: 0, braking: false, boosting: false },
      lastDrive: IDLE,
      prevFwd: 0,
      accelLong: 0,
    };
    this.car = car;
    this.sync(car);
    this.camYaw = yaw;
    this.pose(car, 1);
  }

  /** Is there room for this car here (not inside a wall, a person or another car)? */
  fits(spec: CarSpec, feet: THREE.Vector3, yaw: number, ignore?: RapierTypes.Collider): boolean {
    const shape = new RAPIER.Cuboid(spec.width / 2 - 0.06, spec.height / 2 - 0.1, spec.length / 2 - 0.06);
    const centre = { x: feet.x, y: feet.y + spec.height / 2 + 0.05, z: feet.z };
    return this.physics.world.intersectionWithShape(centre, quatY(yaw), shape, undefined, undefined, ignore) === null;
  }

  remove(): void {
    const car = this.car;
    if (!car) return;
    this.physics.world.removeCollider(car.collider, false);
    car.model.dispose();
    this.car = null;
    this._driving = false;
  }

  /** The car is close enough to get into. */
  isNear(feet: THREE.Vector3, reach = 2.4): boolean {
    const car = this.car;
    if (!car || this._driving) return false;
    const h = headingOf(car.state.yaw);
    // Distance from the visitor to the car's rectangle (in the car's own axes).
    const dx = feet.x - car.pos.x;
    const dz = feet.z - car.pos.z;
    const along = Math.abs(dx * h.x + dz * h.z) - car.spec.length / 2;
    const across = Math.abs(dx * -h.z + dz * h.x) - car.spec.width / 2;
    return Math.hypot(Math.max(along, 0), Math.max(across, 0)) < reach && Math.abs(feet.y - car.pos.y) < 2;
  }

  enter(player: PlayerController): void {
    const car = this.car;
    if (!car) return;
    this._driving = true;
    player.setDriven(true);
    this.orbitYaw = this.orbitPitch = 0;
    this.camYaw = car.state.yaw;
    this.camFactor = 1;
    this.follow(player, car, 1);
  }

  /** Get out on the driver's side (or any free side). Returns false if there is no room at all. */
  exit(player: PlayerController): boolean {
    const car = this.car;
    if (!car || !this._driving) return false;
    const h = headingOf(car.state.yaw);
    const right = { x: -h.z, z: h.x };
    const side = car.spec.width / 2 + 0.75;
    const end = car.spec.length / 2 + 0.9;
    const spots = [
      { x: right.x * side, z: right.z * side },
      { x: -right.x * side, z: -right.z * side },
      { x: -h.x * end, z: -h.z * end },
      { x: h.x * end, z: h.z * end },
    ];
    const capsule = new RAPIER.Capsule(0.525, 0.35);
    let pick = spots[0];
    for (const s of spots) {
      const c = { x: car.pos.x + s.x, y: car.pos.y + 0.875 + 0.12, z: car.pos.z + s.z };
      if (this.physics.world.intersectionWithShape(c, { x: 0, y: 0, z: 0, w: 1 }, capsule, undefined, undefined, car.collider) === null) {
        pick = s;
        break;
      }
    }
    this._driving = false;
    car.state.vx = car.state.vz = 0;
    car.state.steer = car.state.yawRate = 0;
    car.lastDrive = IDLE;
    player.setDriven(false);
    player.teleport(new THREE.Vector3(car.pos.x + pick.x, car.pos.y + 0.05, car.pos.z + pick.z), car.state.yaw);
    this.pose(car, 1);
    return true;
  }

  // --------------------------------------------------------- simulation ---

  /** One fixed physics step. */
  fixedStep(dt: number, input: Input, player: PlayerController): void {
    const car = this.car;
    if (!car) return;
    const s = car.state;
    car.prevPos.copy(car.pos);
    car.prevYaw = s.yaw;
    const moving = Math.hypot(s.vx, s.vz) > 0.05 || !car.grounded;
    if (!this._driving && !moving) {
      car.accelLong = 0;
      return;
    }

    if (this._driving) {
      const d = input.drive();
      car.lastDrive = d;
      const oldYaw = s.yaw;
      car.info = stepVehicle(s, d, car.spec, dt);
      // Never turn into a wall: the corner of the box could end up inside it.
      if (s.yaw !== oldYaw && this.blockedAt(car, s.yaw) && !this.blockedAt(car, oldYaw)) {
        s.yaw = oldYaw;
        s.yawRate = 0;
      }
    } else {
      s.vx *= Math.exp(-5 * dt); // a car left in gear rolls to a stop
      s.vz *= Math.exp(-5 * dt);
      if (Math.hypot(s.vx, s.vz) < 0.08) s.vx = s.vz = 0;
    }

    car.vy = Math.max(car.vy + GRAVITY * dt, -30);
    this.cc.computeColliderMovement(car.collider, { x: s.vx * dt, y: car.vy * dt, z: s.vz * dt });
    const mv = this.cc.computedMovement();
    car.grounded = this.cc.computedGrounded();

    // Walls: remove the speed that pushes into them and bounce a little.
    let impact = 0;
    for (let i = 0; i < this.cc.numComputedCollisions(); i++) {
      const hit = this.cc.computedCollision(i);
      if (!hit) continue;
      const n = hit.normal1;
      if (n.y > 0.6) continue;
      const hn = Math.hypot(n.x, n.z);
      if (hn < 1e-3) continue;
      const nx = n.x / hn;
      const nz = n.z / hn;
      const into = s.vx * nx + s.vz * nz;
      if (into < 0) {
        impact = Math.max(impact, -into);
        s.vx -= into * nx * 1.15;
        s.vz -= into * nz * 1.15;
      }
    }
    if (car.grounded && car.vy < 0) car.vy = 0;
    if (impact > 3.5) this.onImpact?.(impact);

    car.pos.x += mv.x;
    car.pos.y += mv.y;
    car.pos.z += mv.z;
    if (car.pos.y < -20) {
      car.pos.set(0, 0.3, 0);
      car.prevPos.copy(car.pos);
      s.vx = s.vz = 0;
      car.vy = 0;
    }
    this.sync(car);

    const fwd = forwardSpeed(s);
    car.accelLong += ((fwd - car.prevFwd) / dt - car.accelLong) * 0.2;
    car.prevFwd = fwd;
    if (this._driving) this.follow(player, car, 1);
  }

  private blockedAt(car: ParkedCar, yaw: number): boolean {
    const c = { x: car.pos.x, y: car.pos.y + car.spec.height / 2 + 0.05, z: car.pos.z };
    return this.physics.world.intersectionWithShape(c, quatY(yaw), car.probe, undefined, undefined, car.collider) !== null;
  }

  /** The physics collider follows the car. */
  private sync(car: ParkedCar): void {
    car.collider.setTranslation({ x: car.pos.x, y: car.pos.y + car.spec.height / 2, z: car.pos.z });
    car.collider.setRotation(quatY(car.state.yaw));
  }

  /** The visitor's body rides along inside the car. */
  private follow(player: PlayerController, car: ParkedCar, _alpha: number): void {
    player.follow(car.pos.x, car.pos.y, car.pos.z, car.state.yaw, car.state.vx, car.state.vz);
  }

  // -------------------------------------------------------- per frame ---

  /** Where the car is drawn this frame (between the last two physics steps). */
  private pose(car: ParkedCar, alpha: number): void {
    car.model.group.position.lerpVectors(car.prevPos, car.pos, alpha);
    car.model.group.rotation.y = car.prevYaw + angleDiff(car.state.yaw, car.prevYaw) * alpha;
  }

  /** Visual yaw this frame. */
  get yaw(): number {
    const car = this.car;
    return car ? car.model.group.rotation.y : 0;
  }

  /** Numbers for the speedometer and the sound. */
  get readout(): { kmh: number; gear: number; rpm: number; boost: number; slip: number; throttle: number; speed: number; steer: number } {
    const car = this.car;
    if (!car) return { kmh: 0, gear: 0, rpm: 0, boost: 1, slip: 0, throttle: 0, speed: 0, steer: 0 };
    const f = forwardSpeed(car.state);
    const g = gearOf(f, topSpeed(car.spec), car.lastDrive.throttle);
    return { kmh: Math.abs(f) * 3.6, gear: g.gear, rpm: g.rpm, boost: car.state.boost, slip: Math.abs(sideSpeed(car.state)), throttle: car.lastDrive.throttle, speed: f, steer: car.state.steer };
  }

  cycleView(): CamView {
    this.view = CAM_VIEWS[(CAM_VIEWS.indexOf(this.view) + 1) % CAM_VIEWS.length];
    this.camFactor = 1;
    return this.view;
  }

  /**
   * Per-frame work: interpolate the model between physics steps, animate it, and place the camera.
   * `look` is this frame's mouse / touch drag in radians (orbits the chase camera, looks around in the cab).
   */
  update(camera: THREE.PerspectiveCamera, dt: number, alpha: number, look: { yaw: number; pitch: number }): void {
    const car = this.car;
    if (!car) return;
    this.pose(car, alpha);
    const s = car.state;
    const speed = forwardSpeed(s);
    const roll = THREE.MathUtils.clamp(-s.yawRate * speed * 0.0016, -0.08, 0.08);
    const pitch = THREE.MathUtils.clamp(-car.accelLong * 0.0035, -0.05, 0.05) * -1;
    car.model.animate(dt, speed, s.steer, this._driving ? roll : 0, this._driving ? pitch : 0);
    car.model.setBraking(car.info.braking && this._driving);
    if (!this._driving) return;
    this.updateCamera(camera, car, dt, look, Math.abs(speed) / topSpeed(car.spec));
  }

  private updateCamera(camera: THREE.PerspectiveCamera, car: ParkedCar, dt: number, look: { yaw: number; pitch: number }, speedFrac: number): void {
    const spec = car.spec;
    const yaw = car.model.group.rotation.y;

    // Mouse or touch drag orbits; the camera swings back behind the car after a moment.
    if (Math.abs(look.yaw) + Math.abs(look.pitch) > 1e-4) {
      this.orbitYaw += look.yaw;
      this.orbitPitch = THREE.MathUtils.clamp(this.orbitPitch + look.pitch, -0.7, 0.7);
      this.idleLook = 0;
    } else if ((this.idleLook += dt) > 1.3) {
      const k = 1 - Math.exp(-2.4 * dt);
      this.orbitYaw -= this.orbitYaw * k;
      this.orbitPitch -= this.orbitPitch * k;
    }
    this.orbitYaw = Math.atan2(Math.sin(this.orbitYaw), Math.cos(this.orbitYaw));

    // The chase camera lags the car's heading a little, so turns feel weighty but never jerky.
    const swing = 1 - Math.exp(-(Math.abs(forwardSpeed(car.state)) < 1 ? 2.2 : 5.5) * dt);
    this.camYaw += angleDiff(yaw, this.camYaw) * swing;

    const targetFov = BASE_FOV + speedFrac * 15 + (car.info.boosting ? 8 : 0);
    this.fov += (targetFov - this.fov) * (1 - Math.exp(-4 * dt));
    if (Math.abs(camera.fov - this.fov) > 0.05) {
      camera.fov = this.fov;
      camera.updateProjectionMatrix();
    }
    this.shake = Math.max(0, this.shake - dt * 2.4);
    const sh = this.shake * 0.05;

    if (this.view === 'hood') {
      const eye = this.tmpA.copy(car.model.eye).applyAxisAngle(THREE.Object3D.DEFAULT_UP, yaw).add(car.model.group.position);
      camera.position.set(eye.x + (Math.random() - 0.5) * sh, eye.y + (Math.random() - 0.5) * sh, eye.z + (Math.random() - 0.5) * sh);
      const lookYaw = THREE.MathUtils.clamp(this.orbitYaw, -2.4, 2.4);
      camera.rotation.set(THREE.MathUtils.clamp(-this.orbitPitch * 0.8, -0.6, 0.6), yaw + lookYaw, car.model.body.rotation.z * 0.5, 'YXZ');
      return;
    }

    const near = this.view === 'near';
    const dist = spec.length * 0.5 + (near ? 3.6 : 7);
    const rise = spec.height + (near ? 0.85 : 2.4);
    const baseElev = Math.atan2(rise - spec.height * 0.6, dist);
    const elev = THREE.MathUtils.clamp(baseElev - this.orbitPitch * 0.9, -0.05, 1.3);
    const total = Math.hypot(dist, rise - spec.height * 0.6);
    const a = this.camYaw + this.orbitYaw;
    const pivot = this.tmpA.copy(car.model.group.position).setY(car.model.group.position.y + spec.height * 0.6);
    const dir = this.tmpB.set(Math.sin(a) * Math.cos(elev), Math.sin(elev), Math.cos(a) * Math.cos(elev));
    // Keep the camera out of walls: pull in at once, ease back out.
    const room = this.physics.rayDistance(pivot, dir, total, car.collider);
    const want = Math.min(1, Math.max(0.12, (room - 0.3) / total));
    this.camFactor = want < this.camFactor ? want : this.camFactor + (want - this.camFactor) * (1 - Math.exp(-3 * dt));
    camera.position.copy(pivot).addScaledVector(dir, total * this.camFactor);
    camera.position.x += (Math.random() - 0.5) * sh;
    camera.position.y += (Math.random() - 0.5) * sh;
    const h = headingOf(yaw);
    const aim = this.tmpC.copy(pivot).addScaledVector(new THREE.Vector3(h.x, 0, h.z), 1.5 + speedFrac * 3);
    camera.lookAt(aim);
  }

  /** Called when the car crashes: a little camera shake. */
  bump(strength: number): void {
    this.shake = Math.min(1.2, this.shake + strength / 14);
  }

  /** Leave driving cameras behind (restore the walking field of view). */
  releaseCamera(camera: THREE.PerspectiveCamera, fov: number): void {
    this.fov = BASE_FOV;
    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
  }

  dispose(): void {
    this.remove();
  }
}
