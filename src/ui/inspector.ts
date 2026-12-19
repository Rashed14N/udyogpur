import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { num, onLang, pick, t } from '../i18n/i18n';
import { logoDataUrl } from '../textures/brandTextures';
import { buildProductModel, type ProductDisplay } from '../world/products';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/**
 * Product Inspector overlay: a 3D turntable preview in its own small renderer
 * (studio IBL via RoomEnvironment) plus brand badge, price, specs and CTAs.
 */
export class ProductInspector {
  private renderer: THREE.WebGLRenderer | null = null;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(30, 1, 0.01, 50);
  private readonly pivot = new THREE.Group();
  private model: THREE.Object3D | null = null;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private dragging = false;
  private lastX = 0;
  private lastY = 0;
  private spinVel = 0.5;
  private tilt = 0.18;
  private zoom = 1;
  private radius = 0.5;
  private openFlag = false;
  private readonly view = $<HTMLDivElement>('inspector-view');
  private readonly root = $<HTMLDivElement>('inspector');
  onClose: (viaEscape: boolean) => void = () => {};
  onCta: (msg: string) => void = () => {};
  onAddToBag: (productId: string) => void = () => {};
  onShare: (productId: string) => void = () => {};
  onViewBag: () => void = () => {};
  private currentId = '';
  private current: ProductDisplay | null = null;

  constructor() {
    this.scene.add(this.pivot);
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(2, 3, 2.5);
    const rim = new THREE.DirectionalLight(0xbfd8ff, 1.4);
    rim.position.set(-3, 1.5, -2);
    this.scene.add(key, rim);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(3, 64), new THREE.ShadowMaterial({ opacity: 0.25 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    this.scene.add(floor);

    this.view.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      this.view.setPointerCapture(e.pointerId);
    });
    this.view.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      const dx = e.clientX - this.lastX;
      const dy = e.clientY - this.lastY;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      this.pivot.rotation.y += dx * 0.01;
      this.spinVel = dx * 0.6;
      this.tilt = THREE.MathUtils.clamp(this.tilt + dy * 0.005, -0.3, 0.9);
    });
    const end = () => (this.dragging = false);
    this.view.addEventListener('pointerup', end);
    this.view.addEventListener('pointercancel', end);
    this.view.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.zoom = THREE.MathUtils.clamp(this.zoom * (1 + Math.sign(e.deltaY) * 0.1), 0.5, 2.2);
      },
      { passive: false },
    );
    $('insp-close').addEventListener('click', () => this.close(false));
    $('insp-share').addEventListener('click', () => this.onShare(this.currentId));
    $('insp-bag').addEventListener('click', () => this.onViewBag());
    onLang(() => {
      if (this.openFlag && this.current) this.fillText(this.current);
    });
    window.addEventListener('keydown', (e) => {
      if (this.openFlag && e.code === 'Escape') this.close(true);
    });
  }

  get isOpen(): boolean {
    return this.openFlag;
  }

  private ensureRenderer(): THREE.WebGLRenderer {
    if (this.renderer) return this.renderer;
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    r.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    this.view.appendChild(r.domElement);
    const pmrem = new THREE.PMREMGenerator(r);
    const room = new RoomEnvironment();
    this.envRT = pmrem.fromScene(room, 0.04);
    this.scene.environment = this.envRT.texture;
    room.dispose();
    pmrem.dispose();
    this.renderer = r;
    return r;
  }

  open(display: ProductDisplay): void {
    const { store, product } = display;
    const r = this.ensureRenderer();
    this.root.classList.remove('hidden');
    this.root.style.setProperty('--accent', store.accentColor);
    this.openFlag = true;

    // Fresh model (own geometries/materials, safe for this renderer).
    if (this.model) this.disposeModel();
    const m = buildProductModel(product, store);
    const box = new THREE.Box3().setFromObject(m);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    m.position.sub(new THREE.Vector3(center.x, box.min.y, center.z));
    this.pivot.add(m);
    this.model = m;
    this.radius = Math.max(size.x, size.y, size.z) * 0.5 + 0.02;
    this.pivot.position.y = 0;
    this.pivot.rotation.y = -0.6;
    this.zoom = 1;
    this.tilt = 0.18;
    this.spinVel = 0.45;
    this.camera.userData.lookY = size.y * 0.5;

    $('insp-logo').setAttribute('src', logoDataUrl(store));
    this.currentId = product.id;
    this.current = display;
    this.fillText(display);
    const cta = $<HTMLButtonElement>('insp-cta');
    cta.onclick = () =>
      product.cta === 'Visit Store'
        ? this.onCta(t('toast.reserved', { name: product.name, store: store.brandName }))
        : this.onAddToBag(product.id);
    const visit = $<HTMLAnchorElement>('insp-visit');
    visit.href = store.url;
    this.resize();
    r.setAnimationLoop(null);
  }

  /** Language-dependent text of the open product. */
  private fillText(display: ProductDisplay): void {
    const { store, product } = display;
    $('insp-brand').textContent = store.brandName;
    $('insp-badge').textContent = pick(product.badge ?? '', product.bn?.badge);
    $('insp-name').textContent = product.name;
    $('insp-price').textContent = num(product.price);
    $('insp-blurb').textContent = pick(product.blurb, product.bn?.blurb);
    $('insp-specs').replaceChildren(
      ...pick(product.specs, product.bn?.specs).map((s) => {
        const li = document.createElement('li');
        li.textContent = s; // model numbers (UV400, CR-39) stay in Latin digits
        return li;
      }),
    );
    const price = num(product.price);
    $('insp-cta').textContent =
      product.cta === 'Visit Store' ? t('insp.reserve') : t(product.cta === 'Pre-order' ? 'insp.preorder' : 'insp.add', { price });
  }

  close(viaEscape: boolean): void {
    if (!this.openFlag) return;
    this.openFlag = false;
    this.root.classList.add('hidden');
    this.disposeModel();
    this.current = null;
    this.onClose(viaEscape);
  }

  private disposeModel(): void {
    if (!this.model) return;
    this.pivot.remove(this.model);
    if (this.model.userData.shared) {
      this.model = null; // downloaded model: geometry and textures belong to the city
      return;
    }
    this.model.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.geometry.dispose();
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of mats) {
        for (const v of Object.values(mat)) if (v instanceof THREE.Texture) v.dispose();
        mat.dispose();
      }
    });
    this.model = null;
  }

  private resize(): void {
    if (!this.renderer) return;
    const w = this.view.clientWidth || 1;
    const h = this.view.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  update(dt: number): void {
    if (!this.openFlag || !this.renderer) return;
    this.resize();
    if (!this.dragging) {
      this.spinVel += (0.45 - this.spinVel) * Math.min(1, dt * 1.5);
      this.pivot.rotation.y += this.spinVel * dt;
    }
    const fovR = THREE.MathUtils.degToRad(this.camera.fov / 2);
    const dist = (this.radius / Math.sin(fovR)) * 1.15 * this.zoom;
    const lookY = (this.camera.userData.lookY as number) ?? 0.1;
    this.camera.position.set(0, lookY + Math.sin(this.tilt) * dist, Math.cos(this.tilt) * dist);
    this.camera.lookAt(0, lookY, 0);
    this.renderer.render(this.scene, this.camera);
  }
}
