import type * as THREE from 'three';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

/**
 * Loads compressed product models (.glb with Draco or Meshopt geometry and KTX2 textures).
 * This file is imported on demand, so none of this code or its decoders are downloaded
 * until the first product that has a `modelUrl` is approached.
 */

let loader: GLTFLoader | null = null;
const pending = new Map<string, Promise<THREE.Group>>();

function getLoader(renderer: THREE.WebGLRenderer): GLTFLoader {
  if (loader) return loader;
  const draco = new DRACOLoader().setDecoderPath('/vendor/draco/gltf/');
  const ktx2 = new KTX2Loader().setTranscoderPath('/vendor/basis/').detectSupport(renderer);
  loader = new GLTFLoader().setDRACOLoader(draco).setKTX2Loader(ktx2).setMeshoptDecoder(MeshoptDecoder);
  return loader;
}

/** One download per URL, however many displays ask for it. */
export function loadModel(url: string, renderer: THREE.WebGLRenderer): Promise<THREE.Group> {
  let p = pending.get(url);
  if (!p) {
    p = getLoader(renderer)
      .loadAsync(url)
      .then((gltf) => gltf.scene);
    pending.set(url, p);
    p.catch(() => pending.delete(url)); // allow a retry later
  }
  return p;
}
