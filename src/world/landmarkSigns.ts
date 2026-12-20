import * as THREE from 'three';
import { CITY_LANDMARKS, type CityLandmark } from '../life/landmarks';

function makeLandmarkSignTexture(lm: CityLandmark): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const ctx = c.getContext('2d')!;

  // Dark slate card with accent border
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = lm.color;
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, c.width - 8, c.height - 8);

  // Plot ID badge on left
  ctx.fillStyle = lm.color;
  ctx.fillRect(20, 22, 118, 56);
  ctx.fillStyle = '#0f172a';
  ctx.font = '900 32px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(lm.plotId, 79, 51);

  // Category pill on right
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(340, 28, 148, 44);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '700 20px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(lm.kind.toUpperCase(), 414, 51);

  // Building name
  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'left';
  let fs = 38;
  ctx.font = `800 ${fs}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
  while (ctx.measureText(lm.name).width > 464 && fs > 20) {
    fs -= 2;
    ctx.font = `800 ${fs}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
  }
  ctx.fillText(lm.name, 22, 116);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Stage A: Physical 3D exterior landmark signs, glowing ground entry pads,
 * and a tall sky-beam GPS beacon for the active destination.
 */
import type { BuiltLandmark } from './lifeBuildings';

export class LandmarkMarkers {
  private readonly group = new THREE.Group();
  private readonly gpsBeam: THREE.Mesh;
  private readonly gpsRing: THREE.Mesh;
  private readonly rings: THREE.Mesh[] = [];
  private readonly seenCoords = new Set<string>();

  constructor(scene: THREE.Scene, groundY = 0.16, builtList?: readonly BuiltLandmark[]) {
    const postMat = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.6, roughness: 0.35 });
    const builtMap = new Map<string, BuiltLandmark>();
    if (builtList) for (const b of builtList) builtMap.set(b.landmark.id, b);

    for (const lm of CITY_LANDMARKS) {
      const b = builtMap.get(lm.id);
      const px = b ? b.frontX : lm.x;
      const pz = b ? b.frontZ : lm.z;
      // Avoid duplicate 3D poles at identical coordinates (e.g. two units in Riverside Flats)
      const coordKey = `${Math.round(px)},${Math.round(pz)}`;
      if (this.seenCoords.has(coordKey)) continue;
      this.seenCoords.add(coordKey);

      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 4.6, 10), postMat);
      post.position.set(px + (b ? Math.cos(b.yaw) * 4.5 : 0), groundY + 2.3, pz - (b ? Math.sin(b.yaw) * 4.5 : 0));
      post.castShadow = true;
      this.group.add(post);

      const tex = makeLandmarkSignTexture(lm);
      const faceMat = new THREE.MeshBasicMaterial({ map: tex });
      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(4.8, 1.5, 0.22),
        [postMat, postMat, postMat, postMat, faceMat, faceMat],
      );
      sign.position.set(post.position.x, groundY + 4.9, post.position.z);
      if (b) sign.rotation.y = b.yaw;
      this.group.add(sign);

      // Glowing ground entry ring at the doorway
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(1.75, 2.2, 28),
        new THREE.MeshBasicMaterial({ color: lm.color, side: THREE.DoubleSide, transparent: true, opacity: 0.55 }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(px, groundY + 0.04, pz);
      this.group.add(ring);
      this.rings.push(ring);
    }

    // Active GPS sky beam (hidden until a destination is pinned)
    this.gpsBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.35, 0.9, 140, 14, 1, true),
      new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.gpsBeam.position.y = 70;
    this.gpsBeam.visible = false;
    this.group.add(this.gpsBeam);

    this.gpsRing = new THREE.Mesh(
      new THREE.RingGeometry(2.6, 3.4, 32),
      new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0.8,
        side: THREE.DoubleSide,
      }),
    );
    this.gpsRing.rotation.x = -Math.PI / 2;
    this.gpsRing.position.y = groundY + 0.06;
    this.gpsRing.visible = false;
    this.group.add(this.gpsRing);

    scene.add(this.group);
  }

  setGpsTarget(x: number, z: number): void {
    this.gpsBeam.position.set(x, 70, z);
    this.gpsRing.position.x = x;
    this.gpsRing.position.z = z;
    this.gpsBeam.visible = true;
    this.gpsRing.visible = true;
  }

  clearGpsTarget(): void {
    this.gpsBeam.visible = false;
    this.gpsRing.visible = false;
  }

  update(elapsed: number): void {
    if (this.gpsBeam.visible) {
      this.gpsBeam.rotation.y = elapsed * 0.6;
      const pulse = 1 + Math.sin(elapsed * 4) * 0.14;
      this.gpsRing.scale.set(pulse, pulse, 1);
    }
    const rPulse = 0.42 + Math.sin(elapsed * 2.2) * 0.14;
    for (let i = 0; i < this.rings.length; i++) {
      (this.rings[i].material as THREE.MeshBasicMaterial).opacity = rPulse;
    }
  }
}
