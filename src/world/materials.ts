import * as THREE from 'three';
import * as P from '../textures/procedural';
import type { FlooringType } from '../config/storesConfig';

/**
 * Brushed metal: the grain is one random value per texel row, so a strong normal map and a glossy
 * finish turn thin frames into bright stripes that shimmer as you move. Keep the grain subtle.
 * (The roughness parameter multiplies the texture's roughness, about 0.27–0.49.)
 */
const BRUSH_NORMAL = new THREE.Vector2(0.12, 0.12);

export type Quality = 'high' | 'medium' | 'low';

/**
 * Central PBR material library. Every material is created once and shared;
 * glass is switched between true transmission (High) and cheaper alpha glass.
 */
export class Materials {
  private readonly cache = new Map<string, THREE.Material>();
  private readonly glass: THREE.MeshPhysicalMaterial[] = [];
  readonly textures = new Set<THREE.Texture>();

  private remember<T extends THREE.Material>(key: string, make: () => T): T {
    let m = this.cache.get(key) as T | undefined;
    if (!m) {
      m = make();
      this.cache.set(key, m);
    }
    return m;
  }

  private track(set: P.PbrSet): P.PbrSet {
    this.textures.add(set.map);
    this.textures.add(set.normalMap);
    this.textures.add(set.roughnessMap);
    return set;
  }

  private pbr(key: string, set: () => P.PbrSet, params: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
    return this.remember(key, () => {
      const s = this.track(set());
      return new THREE.MeshStandardMaterial({
        map: s.map,
        normalMap: s.normalMap,
        roughnessMap: s.roughnessMap,
        roughness: 1,
        metalness: 0,
        ...params,
      });
    });
  }

  // ---- street -----------------------------------------------------------
  asphalt() {
    return this.pbr('asphalt', () => P.asphalt(), { normalScale: new THREE.Vector2(0.8, 0.8) });
  }
  pavers() {
    return this.pbr('pavers', () => P.pavers());
  }
  curb() {
    return this.pbr('curb', () => P.concrete('#b4b1aa', 12));
  }
  concrete(tint = '#9a9894') {
    return this.pbr(`concrete-${tint}`, () => P.concrete(tint, 13));
  }
  grass() {
    return this.pbr('grass', () => P.grass());
  }
  roadPaint(color = '#f2f0ea') {
    return this.remember(`paint-${color}`, () => new THREE.MeshStandardMaterial({ color, roughness: 0.62, metalness: 0 }));
  }

  // ---- architecture -----------------------------------------------------
  plaster(tint: string) {
    return this.pbr(`plaster-${tint}`, () => P.plaster(tint, 61));
  }
  cladding(tint: string) {
    return this.pbr(`clad-${tint}`, () => P.concrete(tint, 17), { roughness: 0.9 });
  }
  flooring(type: FlooringType) {
    switch (type) {
      case 'oak':
        return this.pbr('oak', () => P.oakPlanks(), { roughness: 0.75 });
      case 'terrazzo':
        return this.pbr('terrazzo', () => P.terrazzo(), { roughness: 0.5 });
      default:
        return this.pbr('polished-concrete', () => P.concrete('#b1aea8', 19, 512, true), { roughness: 0.35, envMapIntensity: 1.1 });
    }
  }
  aluminium() {
    return this.pbr('alu', () => P.brushedMetal('#c4c7cb'), { metalness: 1, roughness: 0.9, normalScale: BRUSH_NORMAL });
  }
  darkMetal() {
    return this.pbr('darkmetal', () => P.brushedMetal('#2b2e33', 72), { metalness: 0.9, roughness: 1.1, normalScale: BRUSH_NORMAL });
  }
  stainless() {
    return this.pbr('stainless', () => P.brushedMetal('#d9dbdd', 73), { metalness: 1, roughness: 0.6, normalScale: BRUSH_NORMAL });
  }
  wood(tint = '#ffffff') {
    return this.pbr(`wood-${tint}`, () => P.oakPlanks(43), { color: new THREE.Color(tint), roughness: 0.7 });
  }
  matte(color: string, roughness = 0.85, metalness = 0) {
    return this.remember(`matte-${color}-${roughness}-${metalness}`, () => new THREE.MeshStandardMaterial({ color, roughness, metalness }));
  }
  emissive(color: string, intensity: number) {
    return this.remember(
      `emit-${color}-${intensity}`,
      () => new THREE.MeshStandardMaterial({ color: '#111', emissive: new THREE.Color(color), emissiveIntensity: intensity, roughness: 0.4 }),
    );
  }

  // ---- glass ------------------------------------------------------------
  /** Architectural low-iron glass: transmission on High, alpha on Medium/Low. */
  glassPane(tint = '#e4f1f0') {
    return this.remember(`glass-${tint}`, () => {
      const m = new THREE.MeshPhysicalMaterial({
        color: tint,
        metalness: 0,
        roughness: 0.03,
        ior: 1.52,
        thickness: 0.012,
        transmission: 1,
        specularIntensity: 1,
        envMapIntensity: 1.3,
        side: THREE.DoubleSide,
      });
      this.glass.push(m);
      return m;
    });
  }

  /** Glass balustrade: always alpha-blended so it shows through facade glass too. */
  railingGlass() {
    return this.remember(
      'railing-glass',
      () =>
        new THREE.MeshPhysicalMaterial({
          color: '#cfe6e2',
          metalness: 0,
          roughness: 0.05,
          ior: 1.52,
          transparent: true,
          opacity: 0.22,
          envMapIntensity: 1.5,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
    );
  }

  applyQuality(q: Quality): void {
    for (const m of this.glass) {
      if (q === 'high') {
        m.transmission = 1;
        m.transparent = false;
        m.opacity = 1;
        m.depthWrite = true;
      } else {
        m.transmission = 0;
        m.transparent = true;
        m.opacity = 0.18;
        m.depthWrite = false;
      }
      m.needsUpdate = true;
    }
  }

  dispose(): void {
    this.cache.forEach((m) => m.dispose());
    this.textures.forEach((t) => t.dispose());
    this.cache.clear();
    this.textures.clear();
  }
}
