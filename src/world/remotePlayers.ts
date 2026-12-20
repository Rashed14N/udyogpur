import * as THREE from 'three';
import type { RemotePlayer } from '../net/presence';

interface AvatarRig {
  userId: string;
  group: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  targetPos: THREE.Vector3;
  targetYaw: number;
  shirtKey: string;
  lastMoveSpeed: number;
  walkPhase: number;
}

const MAX_VISIBLE_DIST_SQ = 120 * 120;

function makeNameTag(text: string): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, c.width, c.height);

  ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
  ctx.beginPath();
  ctx.roundRect(12, 10, 232, 44, 22);
  ctx.fill();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 22px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text.slice(0, 18), 128, 32);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.6, 0.4, 1);
  sprite.position.set(0, 2.08, 0);
  sprite.renderOrder = 10;
  return sprite;
}

function buildAvatarRig(p: RemotePlayer): AvatarRig {
  const group = new THREE.Group();
  const wScale = p.build === 'broad' ? 1.18 : p.build === 'slim' ? 0.88 : 1.0;

  const skinMat = new THREE.MeshStandardMaterial({ color: p.skin, roughness: 0.72 });
  const hairMat = new THREE.MeshStandardMaterial({ color: p.hair, roughness: 0.8 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: p.shirt, roughness: 0.78 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.85 });

  // Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42 * wScale, 0.56, 0.24), shirtMat);
  torso.position.y = 1.12;
  torso.castShadow = true;
  group.add(torso);

  // Head + hair cap
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.28), skinMat);
  head.position.y = 1.56;
  head.castShadow = true;
  group.add(head);

  const hair = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.3), hairMat);
  hair.position.y = 1.69;
  group.add(hair);

  // Arms
  const armGeo = new THREE.BoxGeometry(0.12, 0.5, 0.12);
  const leftArm = new THREE.Mesh(armGeo, shirtMat);
  leftArm.position.set(-0.29 * wScale, 1.12, 0);
  group.add(leftArm);

  const rightArm = new THREE.Mesh(armGeo, shirtMat);
  rightArm.position.set(0.29 * wScale, 1.12, 0);
  group.add(rightArm);

  // Legs
  const legGeo = new THREE.BoxGeometry(0.15, 0.72, 0.16);
  const leftLeg = new THREE.Mesh(legGeo, pantsMat);
  leftLeg.position.set(-0.11 * wScale, 0.42, 0);
  leftLeg.castShadow = true;
  group.add(leftLeg);

  const rightLeg = new THREE.Mesh(legGeo, pantsMat);
  rightLeg.position.set(0.11 * wScale, 0.42, 0);
  rightLeg.castShadow = true;
  group.add(rightLeg);

  // Name tag above head
  group.add(makeNameTag(p.displayName));

  group.position.set(p.x, p.y, p.z);
  group.rotation.y = p.yaw;

  return {
    userId: p.userId,
    group,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    targetPos: new THREE.Vector3(p.x, p.y, p.z),
    targetYaw: p.yaw,
    shirtKey: `${p.skin}|${p.hair}|${p.shirt}|${p.build}|${p.displayName}`,
    lastMoveSpeed: 0,
    walkPhase: 0,
  };
}

function disposeRig(rig: AvatarRig): void {
  rig.group.traverse((obj) => {
    if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
    const mat = (obj as THREE.Mesh | THREE.Sprite).material;
    if (mat) {
      const mats = Array.isArray(mat) ? mat : [mat];
      for (const m of mats) {
        if ((m as THREE.SpriteMaterial).map) (m as THREE.SpriteMaterial).map!.dispose();
        m.dispose();
      }
    }
  });
}

/**
 * Renders and smoothly interpolates remote online players in the 3D city.
 * Distance-culled beyond 120 m to keep draw calls and FPS healthy.
 */
export class RemotePlayers {
  private readonly rigs = new Map<string, AvatarRig>();

  constructor(private readonly scene: THREE.Scene) {}

  sync(players: readonly RemotePlayer[]): void {
    const alive = new Set<string>();
    for (const p of players) {
      alive.add(p.userId);
      const key = `${p.skin}|${p.hair}|${p.shirt}|${p.build}|${p.displayName}`;
      const existing = this.rigs.get(p.userId);
      if (existing && existing.shirtKey !== key) {
        this.scene.remove(existing.group);
        disposeRig(existing);
        this.rigs.delete(p.userId);
      }
      let rig = this.rigs.get(p.userId);
      if (!rig) {
        rig = buildAvatarRig(p);
        this.scene.add(rig.group);
        this.rigs.set(p.userId, rig);
      } else {
        rig.targetPos.set(p.x, p.y, p.z);
        rig.targetYaw = p.yaw;
      }
    }
    for (const [id, rig] of this.rigs) {
      if (!alive.has(id)) {
        this.scene.remove(rig.group);
        disposeRig(rig);
        this.rigs.delete(id);
      }
    }
  }

  update(dt: number, viewerPos: THREE.Vector3): void {
    const lerpAlpha = Math.min(1, dt * 8);
    for (const rig of this.rigs.values()) {
      const prevX = rig.group.position.x;
      const prevZ = rig.group.position.z;
      rig.group.position.lerp(rig.targetPos, lerpAlpha);
      const moved = Math.hypot(rig.group.position.x - prevX, rig.group.position.z - prevZ) / Math.max(dt, 0.001);
      rig.lastMoveSpeed = moved;

      // Shortest-angle yaw lerp
      let diff = rig.targetYaw - rig.group.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      rig.group.rotation.y += diff * lerpAlpha;

      // Walk limb swing animation when moving
      if (moved > 0.12) {
        rig.walkPhase += dt * 7;
        const swing = Math.sin(rig.walkPhase) * 0.42;
        rig.leftLeg.rotation.x = swing;
        rig.rightLeg.rotation.x = -swing;
        rig.leftArm.rotation.x = -swing * 0.7;
        rig.rightArm.rotation.x = swing * 0.7;
      } else {
        rig.leftLeg.rotation.x *= 0.85;
        rig.rightLeg.rotation.x *= 0.85;
        rig.leftArm.rotation.x *= 0.85;
        rig.rightArm.rotation.x *= 0.85;
      }

      // Distance culling beyond 120 m
      const dSq = rig.group.position.distanceToSquared(viewerPos);
      rig.group.visible = dSq <= MAX_VISIBLE_DIST_SQ;
    }
  }

  dispose(): void {
    for (const rig of this.rigs.values()) {
      this.scene.remove(rig.group);
      disposeRig(rig);
    }
    this.rigs.clear();
  }
}
