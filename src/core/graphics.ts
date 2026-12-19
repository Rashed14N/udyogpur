import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import type { Quality } from '../world/materials';

/** Walking view: 72°, clip planes, and haze that is complete by 520 m, so distant ground melts into the sky and the world edge never shows. */
export const WALK_VIEW = { fov: 72, near: 0.05, far: 1500, fogNear: 20, fogFar: 520 } as const;

export interface GraphicsSettings {
  quality: Quality;
  postFx: boolean;
}

/**
 * Renderer, camera, sky, sun and image-based lighting.
 * ACES filmic tone mapping, sRGB output, PCF soft shadows, clamped DPR,
 * optional bloom + SMAA through an EffectComposer.
 */
export class Graphics {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly sun: THREE.DirectionalLight;
  readonly sunDir = new THREE.Vector3();
  /** Distance haze: hides where the 5 km ground ends, and gives the sky view depth. */
  readonly fog = new THREE.Fog(new THREE.Color().setRGB(0.957, 0.969, 0.972, THREE.LinearSRGBColorSpace), WALK_VIEW.fogNear, WALK_VIEW.fogFar);
  private readonly sky: Sky;
  private readonly pmrem: THREE.PMREMGenerator;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private composer: EffectComposer | null = null;
  private bloom: UnrealBloomPass | null = null;
  private smaa: SMAAPass | null = null;
  settings: GraphicsSettings = { quality: 'high', postFx: true };

  constructor(container: HTMLElement, antialias = true) {
    this.renderer = new THREE.WebGLRenderer({ antialias, powerPreference: 'high-performance', stencil: false });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.62;
    this.renderer.shadowMap.enabled = true;
    // three r18x: PCFShadowMap is the soft (Vogel-disk) filter; PCFSoftShadowMap was folded into it.
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.info.autoReset = false; // count draws across all composer passes
    container.appendChild(this.renderer.domElement);

    RectAreaLightUniformsLib.init();

    this.camera = new THREE.PerspectiveCamera(WALK_VIEW.fov, window.innerWidth / window.innerHeight, WALK_VIEW.near, WALK_VIEW.far);
    this.camera.rotation.order = 'YXZ';

    // Physical sky (Preetham) — drives both background and IBL.
    this.sky = new Sky();
    this.sky.scale.setScalar(WALK_VIEW.far * 0.8);
    const u = this.sky.material.uniforms;
    u.turbidity.value = 3.2;
    u.rayleigh.value = 1.2;
    u.mieCoefficient.value = 0.0025;
    u.mieDirectionalG.value = 0.82;
    u.cloudCoverage.value = 0.32;
    u.cloudDensity.value = 0.35;
    this.scene.add(this.sky);
    this.scene.fog = this.fog;

    this.sun = new THREE.DirectionalLight(0xfff1de, 3.2);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    const sc = this.sun.shadow.camera;
    sc.left = -42;
    sc.right = 42;
    sc.top = 42;
    sc.bottom = -42;
    sc.near = 1;
    sc.far = 200;
    this.sun.shadow.bias = -0.00025;
    this.sun.shadow.normalBias = 0.025;
    this.sun.shadow.radius = 3;
    this.scene.add(this.sun, this.sun.target);

    // Sky/ground fill: the warm ground term stands in for bounce light on ceilings and soffits.
    const hemi = new THREE.HemisphereLight(0xdbe8ff, 0xb39f86, 0.55);
    this.scene.add(hemi);

    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.setSun(40, 32); // afternoon sun over the south-west: lights Store A's facade

    window.addEventListener('resize', this.onResize);
  }

  get maxAnisotropy(): number {
    return this.renderer.capabilities.getMaxAnisotropy();
  }

  /**
   * Field of view, clip planes and haze. Walking uses 72° / 0.05–1500 m; the sky view needs a far plane
   * that reaches the whole 5 km city, and the sky dome grows with it.
   */
  setRange(o: { fov: number; near: number; far: number; fogNear: number; fogFar: number }): void {
    const c = this.camera;
    if (c.fov !== o.fov || c.near !== o.near || c.far !== o.far) {
      c.fov = o.fov;
      c.near = o.near;
      c.far = o.far;
      c.updateProjectionMatrix();
      this.sky.scale.setScalar(o.far * 0.8);
    }
    this.fog.near = o.fogNear;
    this.fog.far = o.fogFar;
  }

  /** Back to the walking view. */
  resetRange(): void {
    this.setRange(WALK_VIEW);
  }

  /** Sun elevation/azimuth in degrees; rebuilds the PMREM environment. */
  setSun(elevationDeg: number, azimuthDeg: number): void {
    const phi = THREE.MathUtils.degToRad(90 - elevationDeg);
    const theta = THREE.MathUtils.degToRad(azimuthDeg);
    this.sunDir.setFromSphericalCoords(1, phi, theta);
    this.sky.material.uniforms.sunPosition.value.copy(this.sunDir);

    // IBL: render the sky alone into a prefiltered cube map.
    const envScene = new THREE.Scene();
    const envSky = new Sky();
    envSky.scale.setScalar(1000);
    for (const k of Object.keys(this.sky.material.uniforms)) {
      const src = this.sky.material.uniforms[k].value;
      envSky.material.uniforms[k].value = src && typeof src.clone === 'function' ? src.clone() : src;
    }
    envSky.material.uniforms.showSunDisc.value = 0; // sun handled by the DirectionalLight
    // Ground bounce so interiors and undersides get warm reflected light.
    const ground = new THREE.Mesh(new THREE.CircleGeometry(900, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x6f6a62 }));
    ground.position.y = -1;
    envScene.add(envSky, ground);
    if (this.envRT) this.envRT.dispose();
    this.envRT = this.pmrem.fromScene(envScene, 0, 0.1, 2000);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.45;
    envSky.geometry.dispose();
    envSky.material.dispose();
    ground.geometry.dispose();
    (ground.material as THREE.Material).dispose();
  }

  /** Keep the shadow frustum centred on the player, snapped to texels to avoid shimmering. */
  followShadow(focus: THREE.Vector3): void {
    const cam = this.sun.shadow.camera;
    const texel = (cam.right - cam.left) / this.sun.shadow.mapSize.x;
    const fx = Math.round(focus.x / texel) * texel;
    const fz = Math.round(focus.z / texel) * texel;
    this.sun.target.position.set(fx, 0, fz);
    this.sun.position.set(fx, 0, fz).addScaledVector(this.sunDir, 90);
    this.sun.target.updateMatrixWorld();
  }

  applySettings(s: GraphicsSettings): void {
    const prevShadows = this.renderer.shadowMap.enabled;
    this.settings = { ...s };
    const dpr = window.devicePixelRatio;
    // Render scale: High ≤ 1.5× (never full 2× retina), Medium 1×, Low 0.8× (upscaled by the browser).
    const pr = s.quality === 'high' ? Math.min(dpr, 1.5) : s.quality === 'medium' ? 1 : 0.8;
    this.renderer.setPixelRatio(pr);
    const shadows = s.quality !== 'low';
    this.renderer.shadowMap.enabled = shadows;
    this.sun.castShadow = shadows;
    const size = s.quality === 'high' ? 2048 : 1024;
    if (this.sun.shadow.mapSize.x !== size) {
      this.sun.shadow.mapSize.set(size, size);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    if (prevShadows !== shadows) {
      this.scene.traverse((o) => {
        const m = (o as THREE.Mesh).material;
        if (!m) return;
        (Array.isArray(m) ? m : [m]).forEach((mm) => (mm.needsUpdate = true));
      });
    }
    if (s.postFx && !this.composer) this.buildComposer();
    this.onResize();
  }

  private buildComposer(): void {
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 2 });
    this.composer = new EffectComposer(this.renderer, rt);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.28, 0.5, 1.8);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.smaa = new SMAAPass();
    this.composer.addPass(this.smaa);
  }

  private readonly onResize = (): void => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer) {
      this.composer.setPixelRatio(this.renderer.getPixelRatio());
      this.composer.setSize(w, h);
    }
  };

  /** Animate slow cloud drift. */
  tick(elapsed: number): void {
    this.sky.material.uniforms.time.value = elapsed;
  }

  render(): void {
    this.renderer.info.reset();
    this.sky.position.copy(this.camera.position); // the dome travels with the camera: the city is 5 km wide
    if (this.settings.postFx && this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    window.removeEventListener('resize', this.onResize);
    this.composer?.dispose();
    this.envRT?.dispose();
    this.pmrem.dispose();
    this.sky.geometry.dispose();
    this.sky.material.dispose();
    this.renderer.dispose();
  }
}
