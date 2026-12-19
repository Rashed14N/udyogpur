import * as THREE from 'three';
import { PEOPLE, placePeople, type Gesture, type Look, type Person, type Placement } from '../config/people';
import { RAPIER, type Physics, type RapierTypes } from '../core/physics';
import { pick } from '../i18n/i18n';
import {
  CLOTH_COLS, FACE_COLS, PersonAtlas, atlasMaterial, calfGeo, foreArmGeo, handGeo, headGeo, rimGeo, roundedBox, shoeGeo,
  thighGeo, torsoGeo, upperArmGeo, weaveTexture, withFill, drapeGeo, hairTexture,
} from './personArt';

/**
 * The people of Udyogpur, drawn as jointed bodies (hips, knees, ankles, shoulders,
 * elbows, neck) out of a few shared instanced parts: every body in the city costs the
 * same ~20 draw calls. Index PEOPLE.length is the visitor's own character, seen in
 * third person. Walkers stroll their stretch of pavement and pause; standers do their
 * thing (sing, serve fuchka, vlog, cheer) and turn to greet you when you talk to them.
 */

// Baseline body: 1.79 m from soles to crown, scaled per person.
const BASE_H = 1.77;
const PELVIS_Y = 0.96;
/** Pelvis height when sitting on a park bench (seat 0.45 m). */
const SEAT_TOP = 0.53;
/** Half-height of a person's solid cylinder. */
const BODY_HALF = 0.85;

type PartId =
  | 'head' | 'nose' | 'ear' | 'neck' | 'torso' | 'torsoF' | 'pelvis' | 'upperLeg' | 'lowerLeg' | 'foot'
  | 'upperArm' | 'foreArm' | 'hand' | 'skirt' | 'hair' | 'hairBack' | 'beard' | 'glasses' | 'hat'
  | 'hijab' | 'drape' | 'sash' | 'prop';

const PAIRED: ReadonlySet<PartId> = new Set(['ear', 'glasses', 'upperLeg', 'lowerLeg', 'foot', 'upperArm', 'foreArm', 'hand']);

interface Agent {
  person: Person | null; // null = the visitor
  look: Look;
  home: Placement;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  cruise: number;
  dir: 1 | -1;
  pause: number;
  phase: number;
  t: number;
  /** Seconds left facing the visitor after a chat. */
  greet: number;
  visible: boolean;
  /** On a park bench. */
  sitting: boolean;
  /** Extra head turn (a sitter looking at the visitor). */
  headTurn: number;
  body: RapierTypes.RigidBody | null;
}

/** What a part looks like on one person: colour, or null when they don't have it. */
type Paint = (l: Look, side: number) => string | null;

const LONG_TOP = new Set(['panjabi', 'salwar', 'labcoat']);
const SHORT_SLEEVE = new Set(['tshirt', 'jersey', 'lungi', 'saree']);
const FULL_SKIRT = new Set(['saree', 'lungi']);

// ---------------------------------------------------------------- geometry ---

/** Open, flared tube hanging from its top edge (skirts, saree, lungi, kameez, coat tails, hijab drape). */
const skirtGeo = () => new THREE.CylinderGeometry(1, 1.32, 1, 18, 1, true).translate(0, -0.5, 0);

/** Head-shaped shell open at the face. */
function hijabGeo(): THREE.BufferGeometry {
  const gap = 0.95;
  return new THREE.SphereGeometry(1, 20, 14, (3 * Math.PI) / 2 + gap, 2 * Math.PI - 2 * gap, 0, Math.PI * 0.78);
}

// ---------------------------------------------------------------- the crowd ---

const _m = new THREE.Matrix4();
const _t = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

/** child = parent · T(x, y, z) · R(rx, ry, rz) */
function joint(out: THREE.Matrix4, parent: THREE.Matrix4, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.Matrix4 {
  _m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(1, 1, 1));
  return out.multiplyMatrices(parent, _m);
}

interface PartMesh {
  mesh: THREE.InstancedMesh;
  paint: Paint;
  per: number;
}

/** Joint angles for one frame. */
interface Pose {
  bob: number;
  twist: number;
  lean: number;
  hip: [number, number];
  knee: [number, number];
  armFwd: [number, number];
  armOut: [number, number];
  elbow: [number, number];
  headPitch: number;
  headYaw: number;
  sway: number;
}

const pose: Pose = { bob: 0, twist: 0, lean: 0, hip: [0, 0], knee: [0, 0], armFwd: [0, 0], armOut: [0, 0], elbow: [0, 0], headPitch: 0, headYaw: 0, sway: 0 };

export class Crowd {
  readonly root = new THREE.Group();
  readonly agents: Agent[] = [];
  /** Park seats someone is already sitting on (indexes into SEATS). */
  readonly takenSeats = new Set<number>();
  private readonly parts = new Map<PartId, PartMesh>();
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private readonly frames = Array.from({ length: 16 }, () => new THREE.Matrix4());
  private readonly playerIndex: number;
  private playerVisible = false;
  private readonly atlas = new PersonAtlas();
  private readonly weave = weaveTexture();
  private readonly strands = hairTexture();

  constructor(scene: THREE.Scene, private readonly physics: Physics, playerLook: Look) {
    this.root.name = 'people';
    scene.add(this.root);
    const placements = placePeople();
    for (const pl of placements) if (pl.seat !== undefined) this.takenSeats.add(pl.seat);
    PEOPLE.forEach((p, i) => this.agents.push(this.makeAgent(p, p.look, placements[i])));
    this.playerIndex = this.agents.length;
    this.agents.push(this.makeAgent(null, playerLook, { x: 0, y: 0, z: 0, yaw: 0, x0: 0, x1: 0 }));
    this.agents.forEach((a, i) => this.atlas.paint(i, a.look, i + 1));
    this.buildParts();
  }

  get people(): readonly Agent[] {
    return this.agents.slice(0, this.playerIndex);
  }

  private makeAgent(person: Person | null, look: Look, home: Placement): Agent {
    let body: RapierTypes.RigidBody | null = null;
    if (person) {
      // A solid capsule so the visitor bumps into people instead of walking through them.
      // A flat-sided cylinder from the ground up: you are pushed aside by it, never lifted onto it.
      body = this.physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(home.x, home.y + BODY_HALF, home.z));
      this.physics.world.createCollider(RAPIER.ColliderDesc.cylinder(BODY_HALF, 0.26), body);
    }
    const seed = (home.x * 13.37 + home.z * 7.1) % 1;
    return {
      person,
      look,
      home,
      x: home.x,
      y: home.y,
      z: home.z,
      yaw: home.yaw,
      speed: 0,
      cruise: 1.15 + Math.abs(seed) * 0.35,
      dir: home.yaw < 0 ? 1 : -1,
      pause: Math.abs(seed) * 3,
      phase: Math.abs(seed) * 6,
      t: Math.abs(seed) * 10,
      greet: 0,
      visible: true,
      sitting: person?.mode === 'sit',
      headTurn: 0,
      body,
    };
  }

  private mat(m: THREE.Material): THREE.Material {
    this.materials.push(m);
    return m;
  }

  private buildParts(): void {
    const cloth = this.mat(withFill(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.86, map: this.weave }), 0.06));
    const skin = this.mat(withFill(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5 }), 0.12));
    const face = this.mat(atlasMaterial(this.atlas.face, FACE_COLS, { roughness: 0.5 }, 0.12));
    const top = this.mat(atlasMaterial(this.atlas.cloth, CLOTH_COLS, { roughness: 0.85 }, 0.06));
    const lower = this.mat(atlasMaterial(this.atlas.cloth, CLOTH_COLS, { roughness: 0.85, side: THREE.DoubleSide }, 0.06));
    const shiny = this.mat(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.25, metalness: 0.3 }));
    const fabric = this.mat(withFill(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85, side: THREE.DoubleSide, map: this.weave }), 0.06));
    const hairMat = this.mat(withFill(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.45, map: this.strands }), 0.04));

    const sphere = new THREE.SphereGeometry(1, 20, 14);
    const smallSphere = new THREE.SphereGeometry(1, 10, 8);
    const box = new THREE.BoxGeometry(1, 1, 1);
    const rbox = roundedBox();
    const cyl = new THREE.CylinderGeometry(1, 1, 1, 18).translate(0, 0.5, 0);
    const cap = new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.6);
    this.geometries.push(sphere, smallSphere, box, rbox, cyl, cap);
    const white = () => '#ffffff';

    const sleeve = (l: Look) => (SHORT_SLEEVE.has(l.outfit) ? l.skin : l.top);
    const legColour = (l: Look) => (l.outfit === 'lungi' ? l.skin : l.bottom);
    const shoe = (l: Look) => (l.outfit === 'suit' ? '#141414' : l.outfit === 'lungi' || l.outfit === 'saree' ? '#6b4a32' : l.outfit === 'jersey' || l.outfit === 'hoodie' || l.outfit === 'tshirt' ? '#ececec' : '#3a2c22');
    const hasHair = (l: Look) => l.head !== 'hijab' && l.hairStyle !== 'bald';

    const def: [PartId, THREE.BufferGeometry, THREE.Material, Paint][] = [
      ['head', this.geo(headGeo()), face, white],
      ['nose', smallSphere, skin, (l) => l.skin],
      ['ear', smallSphere, skin, (l) => (l.head === 'hijab' ? null : l.skin)],
      ['neck', cyl, skin, (l) => (l.head === 'hijab' ? l.headColor ?? l.top : l.skin)],
      ['torso', this.geo(torsoGeo(false)), top, white],
      ['torsoF', this.geo(torsoGeo(true)), top, white],
      ['pelvis', sphere, cloth, (l) => (LONG_TOP.has(l.outfit) ? l.top : l.bottom)],
      ['upperLeg', this.geo(thighGeo()), cloth, (l) => (FULL_SKIRT.has(l.outfit) ? l.bottom : legColour(l))],
      ['lowerLeg', this.geo(calfGeo()), cloth, (l) => (l.outfit === 'saree' ? l.bottom : legColour(l))],
      ['foot', this.geo(shoeGeo()), cloth, shoe],
      ['upperArm', this.geo(upperArmGeo()), cloth, (l) => l.top],
      ['foreArm', this.geo(foreArmGeo()), cloth, sleeve],
      ['hand', this.geo(handGeo()), skin, (l) => l.skin],
      ['skirt', this.geo(skirtGeo()), lower, (l) => (FULL_SKIRT.has(l.outfit) || LONG_TOP.has(l.outfit) ? '#ffffff' : null)],
      ['hair', cap, hairMat, (l) => (hasHair(l) ? l.hair : null)],
      ['hairBack', rbox, hairMat, (l) => (hasHair(l) && (l.hairStyle === 'long' || l.hairStyle === 'bun') ? l.hair : null)],
      ['beard', sphere, hairMat, (l) => (l.beard === 'full' ? l.hair : null)], // stubble is painted on the face
      ['glasses', this.geo(rimGeo()), shiny, (l) => (l.glasses ? '#1b1b1f' : null)],
      ['hat', cyl, cloth, (l) => (l.head === 'tupi' || l.head === 'cap' ? l.headColor ?? '#f2f2ee' : null)],
      ['hijab', this.geo(hijabGeo()), fabric, (l) => (l.head === 'hijab' ? l.headColor ?? l.top : null)],
      ['drape', this.geo(drapeGeo()), fabric, (l) => (l.head === 'hijab' ? l.headColor ?? l.top : null)],
      ['sash', box, cloth, (l) => l.accent ?? null],
      ['prop', box, shiny, (l) => propColour(l)],
    ];
    const n = this.agents.length;
    const c = new THREE.Color();
    for (const [id, geo, material, paint] of def) {
      const per = PAIRED.has(id) ? 2 : 1;
      const mesh = new THREE.InstancedMesh(geo, material, n * per);
      mesh.name = `person-${id}`;
      mesh.frustumCulled = false; // spread over the whole city; bounds would be stale every frame
      mesh.castShadow = id !== 'nose' && id !== 'glasses';
      // Atlas parts: which tile each body uses (face i; torso 2i; skirt 2i + 1).
      const tileOf = id === 'head' ? (k: number) => k : id === 'torso' || id === 'torsoF' ? (k: number) => 2 * k : id === 'skirt' ? (k: number) => 2 * k + 1 : null;
      if (tileOf) geo.setAttribute('aTile', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n }, (_, k) => tileOf(k)), 1));
      mesh.receiveShadow = true;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      for (let i = 0; i < n; i++) {
        for (let s = 0; s < per; s++) {
          const col = paint(this.agents[i].look, s);
          mesh.setColorAt(i * per + s, c.set(col ?? '#000000'));
          mesh.setMatrixAt(i * per + s, ZERO);
        }
      }
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      this.root.add(mesh);
      this.parts.set(id, { mesh, paint, per });
    }
  }

  private geo(g: THREE.BufferGeometry): THREE.BufferGeometry {
    this.geometries.push(g);
    return g;
  }

  /** Change the visitor's own look (Settings → Your character). */
  setPlayerLook(look: Look): void {
    const i = this.playerIndex;
    this.agents[i].look = look;
    this.atlas.paint(i, look, i + 1);
    const c = new THREE.Color();
    for (const part of this.parts.values()) {
      for (let s = 0; s < part.per; s++) part.mesh.setColorAt(i * part.per + s, c.set(part.paint(look, s) ?? '#000000'));
      if (part.mesh.instanceColor) part.mesh.instanceColor.needsUpdate = true;
    }
  }

  /** The nearest person in front of the camera within reach, for talking to. */
  personInFront(cam: THREE.Camera, reach: number): number {
    const pos = cam.position;
    const fwd = _v.set(0, 0, -1).applyQuaternion(cam.quaternion);
    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < this.playerIndex; i++) {
      const a = this.agents[i];
      const dx = a.x - pos.x;
      const dy = a.y + (a.sitting ? 0.95 : 1.2) * (a.look.h / 1.7) - pos.y;
      const dz = a.z - pos.z;
      const d = Math.hypot(dx, dy, dz);
      if (d > reach || d > bestD) continue;
      const cos = (dx * fwd.x + dy * fwd.y + dz * fwd.z) / d;
      if (cos < Math.cos(THREE.MathUtils.degToRad(d < 1.6 ? 40 : 22))) continue;
      best = i;
      bestD = d;
    }
    return best;
  }

  /** Someone was spoken to: they turn to the visitor and wave. */
  greet(i: number): void {
    const a = this.agents[i];
    if (!a) return;
    a.greet = 7;
    a.t = 0;
  }

  /** Advance everybody one frame. `player` is the visitor's feet, yaw and speed. */
  update(dt: number, player: { x: number; y: number; z: number; yaw: number; speed: number; visible: boolean; sitting?: boolean }): void {
    for (let i = 0; i < this.agents.length; i++) {
      const a = this.agents[i];
      a.t += dt;
      if (!a.person) {
        a.x = player.x;
        a.y = player.y;
        a.z = player.z;
        a.yaw = player.yaw;
        a.speed = player.speed;
        a.visible = player.visible;
        a.sitting = !!player.sitting;
      } else this.think(a, dt, player);
      // Stride: one leg cycle per 2 × 0.65 m of ground.
      a.phase += (a.speed / (0.65 * (a.look.h / 1.7))) * Math.PI * dt;
      this.writeBody(i, a);
      if (a.body) a.body.setNextKinematicTranslation({ x: a.x, y: a.y + BODY_HALF, z: a.z });
    }
    for (const p of this.parts.values()) p.mesh.instanceMatrix.needsUpdate = true;
    this.playerVisible = player.visible;
  }

  private think(a: Agent, dt: number, player: { x: number; z: number }): void {
    const toP = Math.atan2(-(player.x - a.x), -(player.z - a.z));
    let goalYaw = a.yaw;
    let goalSpeed = 0;
    if (a.person!.mode === 'sit') {
      // Stay on the bench; turn the head (not the body) to whoever talks to them.
      a.x = a.home.x;
      a.z = a.home.z;
      a.yaw = a.home.yaw;
      a.speed = 0;
      let want = 0;
      if (a.greet > 0) {
        a.greet -= dt;
        want = Math.atan2(Math.sin(toP - a.yaw), Math.cos(toP - a.yaw));
        want = Math.max(-1.1, Math.min(1.1, want));
      }
      a.headTurn += (want - a.headTurn) * Math.min(1, dt * 4);
      return;
    }
    if (a.greet > 0) {
      a.greet -= dt;
      goalYaw = toP;
    } else if (a.person!.mode === 'stand') {
      // Turn back to the road, glancing about now and then.
      goalYaw = a.home.yaw + Math.sin(a.t * 0.23) * 0.35;
      // Drift back to their spot if nudged.
      a.x += (a.home.x - a.x) * Math.min(1, dt * 0.5);
      a.z += (a.home.z - a.z) * Math.min(1, dt * 0.5);
    } else {
      if (a.pause > 0) a.pause -= dt;
      else {
        if ((a.dir > 0 && a.x >= a.home.x1) || (a.dir < 0 && a.x <= a.home.x0)) {
          a.dir = a.dir > 0 ? -1 : 1;
          a.pause = 1 + ((a.t * 7.3) % 3);
        } else if (((a.t * 13.1) % 23) < dt * 1.0) a.pause = 1.5 + ((a.t * 3.7) % 2.5); // stop to look at something
        goalSpeed = a.cruise;
      }
      goalYaw = a.dir > 0 ? -Math.PI / 2 : Math.PI / 2;
      // Don't walk into the visitor: stop if they're just ahead.
      const dx = player.x - a.x;
      const dz = player.z - a.z;
      if (Math.hypot(dx, dz) < 1.4 && dx * a.dir > 0) goalSpeed = 0;
      a.z += (a.home.z - a.z) * Math.min(1, dt * 0.8);
    }
    let diff = goalYaw - a.yaw;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    a.yaw += diff * Math.min(1, dt * 4);
    // Walk only once roughly facing the way.
    if (Math.abs(diff) > 0.6) goalSpeed = 0;
    a.speed += (goalSpeed - a.speed) * Math.min(1, dt * 3);
    a.x += -Math.sin(a.yaw) * a.speed * dt;
    a.z += -Math.cos(a.yaw) * a.speed * dt;
  }

  private computePose(a: Agent): Pose {
    const l = a.look;
    const walk = Math.min(1, a.speed / 1.2);
    const sp = Math.sin(a.phase);
    const cp = Math.cos(a.phase);
    const skirt = FULL_SKIRT.has(l.outfit) ? 0.55 : LONG_TOP.has(l.outfit) ? 0.8 : 1;
    const swing = 0.38 * walk * skirt;
    const breathe = Math.sin(a.t * 1.6) * 0.004;
    pose.bob = Math.abs(sp) * 0.032 * walk - 0.012 * walk + breathe;
    pose.twist = sp * 0.08 * walk;
    pose.lean = 0.05 * walk;
    pose.hip[0] = sp * swing;
    pose.hip[1] = -sp * swing;
    // The knee bends as the leg swings through.
    pose.knee[0] = Math.max(0, -cp) * 0.75 * walk * skirt + 0.04;
    pose.knee[1] = Math.max(0, cp) * 0.75 * walk * skirt + 0.04;
    pose.armFwd[0] = -sp * 0.42 * walk;
    pose.armFwd[1] = sp * 0.42 * walk;
    pose.armOut[0] = 0.07;
    pose.armOut[1] = 0.07;
    pose.elbow[0] = 0.18 + 0.2 * walk;
    pose.elbow[1] = 0.18 + 0.2 * walk;
    pose.headPitch = 0;
    pose.headYaw = a.speed < 0.1 ? Math.sin(a.t * 0.4 + a.phase) * 0.25 : 0;
    pose.sway = sp * 0.05 * walk;

    const g: Gesture = a.greet > 5.2 ? 'wave' : a.greet > 0 ? 'talk' : a.person?.gesture ?? 'none';
    const t = a.t;
    const R = 1; // right arm index
    const L = 0;
    switch (g) {
      case 'phone':
        pose.armFwd[R] = 0.35;
        pose.armOut[R] = 0.3;
        pose.elbow[R] = 2.35;
        pose.headYaw = 0.1;
        break;
      case 'vlog':
        pose.armFwd[R] = 1.3;
        pose.armOut[R] = 0.25;
        pose.elbow[R] = 0.25;
        pose.headYaw = 0;
        pose.headPitch = 0.05;
        break;
      case 'sing':
        pose.armFwd[R] = 0.55;
        pose.armOut[R] = 0.2;
        pose.elbow[R] = 1.95;
        pose.armFwd[L] = 0.6 + Math.sin(t * 1.3) * 0.25;
        pose.armOut[L] = 0.45 + Math.sin(t * 0.9) * 0.2;
        pose.elbow[L] = 0.5;
        pose.headPitch = -0.12 + Math.sin(t * 1.3) * 0.05;
        pose.headYaw = Math.sin(t * 0.7) * 0.2;
        pose.bob += Math.sin(t * 2.6) * 0.008;
        break;
      case 'dance': {
        const b = t * 4.2;
        pose.bob += Math.abs(Math.sin(b)) * 0.05 - 0.03;
        pose.twist = Math.sin(b * 0.5) * 0.35;
        pose.sway = Math.sin(b * 0.5) * 0.1;
        pose.hip[0] = Math.max(0, Math.sin(b)) * 0.35 * skirt;
        pose.hip[1] = Math.max(0, -Math.sin(b)) * 0.35 * skirt;
        pose.knee[0] = pose.hip[0] * 1.4;
        pose.knee[1] = pose.hip[1] * 1.4;
        pose.armOut[L] = 1.5 + Math.sin(b) * 0.5;
        pose.armOut[R] = 1.5 - Math.sin(b) * 0.5;
        pose.armFwd[L] = 0.3;
        pose.armFwd[R] = 0.3;
        pose.elbow[L] = 0.9 + Math.cos(b) * 0.4;
        pose.elbow[R] = 0.9 - Math.cos(b) * 0.4;
        pose.headYaw = Math.sin(b * 0.5) * 0.25;
        break;
      }
      case 'cheer': {
        const b = t * 5.5;
        const up = Math.abs(Math.sin(b));
        pose.bob += up * 0.07;
        pose.armOut[L] = 2.55 + Math.sin(b) * 0.25;
        pose.armOut[R] = 2.55 - Math.sin(b) * 0.25;
        pose.elbow[L] = 0.3;
        pose.elbow[R] = 0.3;
        pose.knee[0] = pose.knee[1] = 0.15 + (1 - up) * 0.25;
        pose.hip[0] = pose.hip[1] = 0.1 + (1 - up) * 0.15;
        pose.headPitch = -0.2;
        break;
      }
      case 'talk':
        pose.armFwd[L] = 0.35 + Math.sin(t * 2.1) * 0.15;
        pose.armFwd[R] = 0.35 + Math.sin(t * 1.7 + 1) * 0.2;
        pose.elbow[L] = 1.2 + Math.sin(t * 2.3) * 0.25;
        pose.elbow[R] = 1.25 + Math.sin(t * 1.9) * 0.3;
        pose.armOut[L] = 0.15;
        pose.armOut[R] = 0.15;
        pose.headPitch = Math.sin(t * 2.7) * 0.06;
        pose.headYaw = Math.sin(t * 0.8) * 0.12;
        break;
      case 'read':
        pose.armFwd[L] = pose.armFwd[R] = 0.55;
        pose.elbow[L] = pose.elbow[R] = 1.35;
        pose.armOut[L] = pose.armOut[R] = -0.12;
        pose.headPitch = 0.4;
        pose.headYaw = 0;
        break;
      case 'serve':
        pose.armFwd[L] = pose.armFwd[R] = 0.45;
        pose.elbow[L] = pose.elbow[R] = 1.3;
        pose.armOut[L] = pose.armOut[R] = 0.05;
        pose.headPitch = 0.25 + Math.sin(t * 1.1) * 0.1;
        pose.armFwd[L] += Math.sin(t * 6) * 0.08; // busy hands
        break;
      case 'flute':
        pose.armFwd[R] = 1.15;
        pose.armOut[R] = -0.15;
        pose.elbow[R] = 1.55;
        pose.armFwd[L] = 1.15;
        pose.armOut[L] = 0.15;
        pose.elbow[L] = 1.35;
        pose.headYaw = 0.25;
        pose.headPitch = 0.05 + Math.sin(t * 1.2) * 0.04;
        pose.sway += Math.sin(t * 1.1) * 0.03;
        break;
      case 'wave':
        pose.armOut[R] = 2.45 + Math.sin(t * 9) * 0.28;
        pose.armFwd[R] = 0.25;
        pose.elbow[R] = 0.35;
        pose.headPitch = -0.05;
        break;
      case 'point':
        pose.armFwd[R] = 1.45 + Math.sin(t * 0.5) * 0.08;
        pose.armOut[R] = 0.2 + Math.sin(t * 0.37) * 0.25;
        pose.elbow[R] = 0.08;
        pose.headPitch = -0.08;
        break;
      case 'think':
        pose.armFwd[R] = 0.25;
        pose.armOut[R] = 0.1;
        pose.elbow[R] = 2.45;
        pose.armFwd[L] = 0.65;
        pose.armOut[L] = -0.35;
        pose.elbow[L] = 1.55;
        pose.headPitch = 0.12;
        pose.headYaw = Math.sin(t * 0.3) * 0.2;
        break;
      default:
        if (a.sitting) {
          // Hands resting on the thighs.
          pose.armFwd[L] = pose.armFwd[R] = 0.45;
          pose.elbow[L] = pose.elbow[R] = 0.75;
          pose.armOut[L] = pose.armOut[R] = 0.05;
          break;
        }
        // Something in hand while walking: carry it in front.
        if (a.look.prop === 'book' || a.look.prop === 'tablet' || a.look.prop === 'cup') {
          pose.armFwd[R] = 0.3;
          pose.elbow[R] = 1.45;
        }
    }
    if (a.sitting) {
      // Thighs level on the seat, shins down to the ground, leaning back a little.
      const scale = l.h / BASE_H;
      pose.bob = SEAT_TOP / scale - PELVIS_Y;
      pose.hip[0] = pose.hip[1] = 1.5;
      pose.knee[0] = pose.knee[1] = 1.45;
      pose.twist = 0;
      pose.sway = 0;
      pose.lean = -0.08;
      pose.headYaw += a.headTurn;
    }
    return pose;
  }

  private place(id: PartId, index: number, side: number, frame: THREE.Matrix4, ox: number, oy: number, oz: number, sx: number, sy: number, sz: number, rx = 0, rz = 0): void {
    const part = this.parts.get(id)!;
    _m.compose(_v.set(ox, oy, oz), _q.setFromEuler(_e.set(rx, 0, rz)), _s.set(sx, sy, sz));
    _t.multiplyMatrices(frame, _m);
    part.mesh.setMatrixAt(index * part.per + side, _t);
  }

  private hide(id: PartId, index: number): void {
    const part = this.parts.get(id)!;
    for (let s = 0; s < part.per; s++) part.mesh.setMatrixAt(index * part.per + s, ZERO);
  }

  private writeBody(i: number, a: Agent): void {
    const l = a.look;
    const [root, P, T, N, H, Sh, E, W, Hp, K, A] = this.frames;
    const scale = a.visible ? l.h / BASE_H : 0;
    _m.compose(_v.set(a.x, a.y, a.z), _q.setFromEuler(_e.set(0, a.yaw, 0)), _s.set(scale, scale, scale));
    root.copy(_m);
    if (!a.visible) {
      for (const id of this.parts.keys()) this.hide(id, i);
      return;
    }
    const p = this.computePose(a);
    const bw = l.build;
    const fem = l.sex === 'f';
    const hipW = fem ? 1.12 : 1;
    const shW = fem ? 0.9 : 1;

    joint(P, root, 0, PELVIS_Y + p.bob, a.sitting ? 0.07 : 0, 0, p.twist * 0.5, p.sway);
    this.place('pelvis', i, 0, P, 0, 0.02, 0, 0.165 * bw * hipW, 0.11, 0.11 * bw);

    // Legs.
    const longSkirt = FULL_SKIRT.has(l.outfit);
    for (let s = 0; s < 2; s++) {
      const sign = s === 0 ? -1 : 1;
      joint(Hp, P, sign * 0.088 * bw * hipW, -0.02, 0, p.hip[s], 0, sign * 0.025);
      this.place('upperLeg', i, s, Hp, 0, 0, 0, 0.07 * bw * (fem ? 1.05 : 1), 0.45, 0.074 * bw);
      joint(K, Hp, 0, -0.44, 0, -p.knee[s]);
      this.place('lowerLeg', i, s, K, 0, 0, 0, (longSkirt && l.outfit === 'saree' ? 0.07 : 0.056) * bw, 0.44, 0.06 * bw);
      joint(A, K, 0, -0.44, 0, p.knee[s] * 0.6 - p.hip[s] * 0.6);
      this.place('foot', i, s, A, 0, -0.04, -0.045, 0.088, 0.065, 0.25);
    }

    // Torso, skirt, sash.
    joint(T, P, 0, 0.03, 0, p.lean, p.twist, 0);
    this.place(fem ? 'torsoF' : 'torso', i, 0, T, 0, 0, 0, 0.18 * bw * shW, 0.5, 0.115 * bw);
    this.hide(fem ? 'torso' : 'torsoF', i);
    if (longSkirt) {
      // Saree to the ankle, lungi to just above it.
      const len = l.outfit === 'saree' ? 0.95 : 0.86;
      if (a.sitting) this.place('skirt', i, 0, P, 0, 0.06, 0, 0.19 * bw * hipW, len * 0.5, 0.2 * bw, 1.25);
      else this.place('skirt', i, 0, P, 0, 0.06, 0, 0.175 * bw * hipW, len, 0.13 * bw, Math.sin(a.phase) * 0.04 * Math.min(1, a.speed));
    } else if (LONG_TOP.has(l.outfit)) {
      // Kameez, panjabi or lab coat down to the knee.
      const len = l.outfit === 'salwar' ? 0.5 : 0.46;
      if (a.sitting) this.place('skirt', i, 0, T, 0, 0.04, 0.02, 0.18 * bw * hipW, len * 0.75, 0.16 * bw, 1.2);
      else this.place('skirt', i, 0, T, 0, 0.04, 0, 0.172 * bw * hipW, len, 0.122 * bw, Math.sin(a.phase) * 0.06 * Math.min(1, a.speed));
    } else this.hide('skirt', i);

    if (l.accent) {
      if (l.outfit === 'suit') this.place('sash', i, 0, T, 0, 0.3, -0.118 * bw, 0.04, 0.3, 0.012, 0, 0); // tie
      else if (l.outfit === 'saree') this.place('sash', i, 0, T, -0.02, 0.24, -0.11 * bw, 0.13, 0.62, 0.02, 0.12, 0.55); // pallu over the shoulder
      else if (l.outfit === 'lungi' || l.outfit === 'tshirt') this.place('sash', i, 0, T, 0.085, 0.47, -0.01, 0.075, 0.018, 0.26 * bw, 0, -0.25); // gamchha on the shoulder
      else this.place('sash', i, 0, T, 0, 0.4, -0.09 * bw, 0.36 * bw, 0.07, 0.05, 0.15, 0); // dupatta / scarf across the chest
    } else this.hide('sash', i);

    // Neck and head.
    joint(N, T, 0, 0.49, 0.005);
    this.place('neck', i, 0, N, 0, -0.03, 0, 0.054 * (fem ? 0.88 : 1), 0.11, 0.058 * (fem ? 0.88 : 1));
    joint(H, N, 0, 0.065, 0, p.headPitch, p.headYaw, 0);
    const hx = fem ? 0.09 : 0.095;
    this.place('head', i, 0, H, 0, 0.1, 0, hx, 0.118, 0.104);
    this.place('nose', i, 0, H, 0, 0.083, -0.098, 0.012, 0.02, 0.016);
    for (let s = 0; s < 2; s++) {
      const sign = s === 0 ? -1 : 1;
      if (l.glasses) this.place('glasses', i, s, H, sign * 0.034, 0.113, -0.101, 0.021, 0.018, 0.02);
      if (l.head === 'hijab') this.hide('ear', i);
      else this.place('ear', i, s, H, sign * hx * 0.96, 0.094, 0.008, 0.011, 0.024, 0.017);
    }
    if (l.head !== 'hijab' && l.hairStyle !== 'bald') {
      const big = l.hairStyle === 'curly' ? 1.13 : l.hairStyle === 'buzz' ? 1.02 : l.hairStyle === 'long' || l.hairStyle === 'bun' ? 1.06 : 1.07;
      this.place('hair', i, 0, H, 0, 0.1 + (big - 1) * 0.08, 0.008, hx * big, 0.118 * big, 0.106 * big, 0.75);
      if (l.hairStyle === 'long') this.place('hairBack', i, 0, H, 0, 0.0, 0.058, hx * 1.75, 0.32, 0.055, 0.12);
      else if (l.hairStyle === 'bun') this.place('hairBack', i, 0, H, 0, 0.17, 0.085, 0.07, 0.07, 0.07);
      else this.hide('hairBack', i);
    } else {
      this.hide('hair', i);
      this.hide('hairBack', i);
    }
    if (l.beard === 'full') this.place('beard', i, 0, H, 0, 0.0, -0.062, 0.05, 0.045, 0.04);
    else this.hide('beard', i);
    if (!l.glasses) this.hide('glasses', i);
    if (l.head === 'tupi') this.place('hat', i, 0, H, 0, 0.165, 0.004, hx * 1.03, 0.065, 0.106);
    else if (l.head === 'cap') this.place('hat', i, 0, H, 0, 0.17, 0.004, hx * 1.08, 0.07, 0.113, -0.15);
    else this.hide('hat', i);
    if (l.head === 'hijab') {
      this.place('hijab', i, 0, H, 0, 0.1, 0.006, hx * 1.2, 0.138, 0.124);
      this.place('drape', i, 0, N, 0, 0.075, 0.012, 0.2, 0.2, 0.15);
    } else {
      this.hide('hijab', i);
      this.hide('drape', i);
    }

    // Arms.
    for (let s = 0; s < 2; s++) {
      const sign = s === 0 ? -1 : 1;
      joint(Sh, T, sign * 0.172 * bw * shW, 0.45, 0, p.armFwd[s], 0, sign * p.armOut[s]);
      this.place('upperArm', i, s, Sh, 0, 0.01, 0, 0.05 * bw, 0.29, 0.052 * bw);
      joint(E, Sh, 0, -0.285, 0, p.elbow[s]);
      this.place('foreArm', i, s, E, 0, 0, 0, 0.041 * bw, 0.26, 0.043 * bw);
      joint(W, E, 0, -0.27, 0);
      this.place('hand', i, s, W, 0, 0.005, 0, 0.12, 0.145, 0.19);
      if (s === 1) this.placeProp(i, l, W);
    }
  }

  private placeProp(i: number, l: Look, W: THREE.Matrix4): void {
    switch (l.prop) {
      case 'phone': return this.place('prop', i, 0, W, 0, -0.07, -0.025, 0.04, 0.078, 0.009, 0.25);
      case 'tablet': return this.place('prop', i, 0, W, -0.05, -0.08, -0.04, 0.17, 0.23, 0.012, 0.5);
      case 'mic': return this.place('prop', i, 0, W, 0, -0.02, -0.035, 0.028, 0.13, 0.028, -0.4);
      case 'book': return this.place('prop', i, 0, W, -0.07, -0.08, -0.05, 0.15, 0.21, 0.035, 0.6);
      case 'tray': return this.place('prop', i, 0, W, -0.14, -0.04, -0.12, 0.38, 0.018, 0.27);
      case 'cup': return this.place('prop', i, 0, W, 0, -0.06, -0.035, 0.05, 0.07, 0.05);
      case 'flute': return this.place('prop', i, 0, W, -0.2, -0.04, -0.02, 0.45, 0.022, 0.022, 0, 0.1);
      default: return this.hide('prop', i);
    }
  }

  /** The visitor's own body is being drawn (third person). */
  get playerShown(): boolean {
    return this.playerVisible;
  }

  /** Name and role for a person, in the current language. */
  static label(p: Person): { name: string; role: string; line: string } {
    return { name: pick(p.en, p.bn), role: pick(p.roleEn, p.roleBn), line: pick(p.lineEn, p.lineBn) };
  }

  dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    for (const p of this.parts.values()) p.mesh.dispose();
    this.atlas.dispose();
    this.weave.dispose();
    this.strands.dispose();
    this.root.removeFromParent();
  }
}

function propColour(l: Look): string | null {
  switch (l.prop) {
    case 'phone': return '#15161a';
    case 'tablet': return '#22252b';
    case 'mic': return '#2b2b2b';
    case 'book': return l.accent ?? '#7b2d26';
    case 'tray': return '#c9ccd1';
    case 'cup': return '#f4efe6';
    case 'flute': return '#c9a86a';
    default: return null;
  }
}

// ---------------------------------------------------------------- name tags ---

const CATEGORY_COLOUR: Record<Person['category'], string> = { viral: '#ff6b8b', scientist: '#6fd3ff', billionaire: '#f2c14e' };
const TAG_POOL = 6;
const TAG_RANGE = 14;

/** Name tags over the heads of the few people nearest the visitor. */
export class NameTags {
  private readonly sprites: { sprite: THREE.Sprite; tex: THREE.CanvasTexture; ctx: CanvasRenderingContext2D; key: string; who: number }[] = [];
  private acc = 1;

  constructor(private readonly crowd: Crowd) {
    for (let i = 0; i < TAG_POOL; i++) {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 128;
      const ctx = canvas.getContext('2d')!;
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
      sprite.scale.set(0.84, 0.21, 1);
      sprite.visible = false;
      sprite.name = 'name-tag';
      crowd.root.add(sprite);
      this.sprites.push({ sprite, tex, ctx, key: '', who: -1 });
    }
  }

  private draw(slot: (typeof this.sprites)[number], p: Person): void {
    const { ctx } = slot;
    const { name, role } = Crowd.label(p);
    ctx.clearRect(0, 0, 512, 128);
    ctx.fillStyle = 'rgba(12, 14, 18, 0.72)';
    ctx.beginPath();
    ctx.roundRect(6, 10, 500, 108, 26);
    ctx.fill();
    ctx.fillStyle = CATEGORY_COLOUR[p.category];
    ctx.beginPath();
    ctx.arc(44, 64, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '600 40px "Segoe UI", "Noto Sans Bengali", system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(name, 70, 46, 420);
    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.font = '26px "Segoe UI", "Noto Sans Bengali", system-ui, sans-serif';
    ctx.fillText(role.split(' · ')[0], 70, 90, 420);
    slot.tex.needsUpdate = true;
  }

  /** Call every frame; `on` is false while overlays hide the street. */
  update(dt: number, cam: THREE.Vector3, on: boolean, lang: string): void {
    this.acc += dt;
    const agents = this.crowd.people;
    if (this.acc > 0.3) {
      this.acc = 0;
      const near = agents
        .map((a, i) => ({ i, d: Math.hypot(a.x - cam.x, a.z - cam.z) }))
        .filter((n) => n.d < TAG_RANGE)
        .sort((a, b) => a.d - b.d)
        .slice(0, TAG_POOL);
      this.sprites.forEach((slot, k) => {
        const n = near[k];
        slot.who = on && n ? n.i : -1;
        if (slot.who < 0) return;
        const p = agents[slot.who].person!;
        const key = `${p.id}:${lang}`;
        if (slot.key !== key) {
          slot.key = key;
          this.draw(slot, p);
        }
      });
    }
    for (const slot of this.sprites) {
      slot.sprite.visible = on && slot.who >= 0;
      if (!slot.sprite.visible) continue;
      const a = agents[slot.who];
      slot.sprite.position.set(a.x, a.y + a.look.h + 0.22, a.z);
    }
  }

  dispose(): void {
    for (const s of this.sprites) {
      s.tex.dispose();
      s.sprite.material.dispose();
    }
  }
}
