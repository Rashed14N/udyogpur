import * as THREE from 'three';
import { loadModel } from './modelLoader';

export interface GlbPlacement {
  /** URL under /models/, e.g. '/models/apartment-demo.glb'. */
  url: string;
  x: number;
  y: number;
  z: number;
  yaw?: number;
  scale?: number;
}

/**
 * Loads a Draco-compressed .glb apartment or furniture asset from public/models/
 * using the repo's shared cached GLTFLoader (Draco + KTX2 + Meshopt).
 * Returns null cleanly if the file has not been exported yet.
 */
export async function loadApartmentGlb(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  placement: GlbPlacement,
): Promise<THREE.Group | null> {
  try {
    const raw = await loadModel(placement.url, renderer);
    const clone = raw.clone(true);
    clone.position.set(placement.x, placement.y, placement.z);
    if (placement.yaw) clone.rotation.y = placement.yaw;
    if (placement.scale) clone.scale.setScalar(placement.scale);
    clone.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
    scene.add(clone);
    return clone;
  } catch {
    return null;
  }
}
