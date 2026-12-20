import * as THREE from 'three';
import { STREET, UPPER_FLOOR_Y } from './config/dimensions';
import { JUNCTIONS, PLOTS, PLOT_LABELS, districtAt, onPavement, plotArrival, roadAt, plotAt, plotById, type DistrictId, type Plot } from './config/cityPlan';
import { DISPLAY_SLOTS, STORES } from './config/storesConfig';
import { PLAYER_LOOKS, playerLook } from './config/people';
import { PARK, SEATS, inPark } from './config/park';
import { CENTRE } from './config/centre';
import { ADMIN, BANK, CIVIC, STATIONS, civicAt, civicById, civicFloorY, inCivic, liftFront, type Station } from './config/civic';
import { Occupancy } from './economy/occupancy';
import { createBackend } from './net/backend';
import { BackendError } from './net/types';
import { CentrePanel, coinText } from './ui/centrePanel';
import { AdminHall } from './world/adminHall';
import { BankHall } from './world/bankHall';
import { CityCentre } from './world/cityCentre';
import { TENANT_PREFIX, furnish, tenantStore } from './world/tenantBuilding';
import { Analytics } from './analytics/analytics';
import { cacheForOffline, setupPwa } from './pwa';
import { Sound, type Surface } from './audio/sound';
import { Cart, findProduct, parsePrice } from './commerce/cart';
import { Graphics, WALK_VIEW } from './core/graphics';
import { detectGpu } from './core/gpu';
import { Input } from './core/input';
import { applyDom, itemsText, lang, num, onLang, pick, t, type StrKey } from './i18n/i18n';
import { Physics, preloadRapier } from './core/physics';
import { PlayerController } from './player/controller';
import { setBrandAnisotropy } from './textures/brandTextures';
import { setMaxAnisotropy, setTextureScale } from './textures/procedural';
import { Hud, hideLoading, loadSettings, setLoading, type Settings } from './ui/hud';
import { CartPanel } from './ui/cartPanel';
import { GaragePanel } from './ui/garage';
import { createLifeBackend } from './net/supabaseLifeBackend';
import { createPresenceTransport } from './net/presence';
import { RemotePlayers } from './world/remotePlayers';
import { LandmarkMarkers } from './world/landmarkSigns';
import { LifeBuildings } from './world/lifeBuildings';
import { CarShowroom } from './world/carShowroom';
import { CashBagMarkers, PoliceCaseBeacon } from './world/cashBags';
import { WorkZone3D } from './world/workZone';
import { HomeZone3D } from './world/homeZone';
import { APARTMENTS } from './life/systems';
import { ApartmentBuilding, apartmentStore, setHomeServices } from './world/apartmentBuilding';
import { APT_BUILDINGS, aptBuildingOnPlot, aptUnitById } from './housing/aptCatalog';
import { setResident } from './housing/aptResident';
import { getWorldClock } from './life/clock';
import { JOBS, jobById } from './life/jobs';
import { landmarkForApartment, landmarkForEmployer } from './life/landmarks';
import { PhoneUI } from './ui/phone';
import { LoginModal } from './ui/loginModal';
import { Driving } from './vehicle/driving';
import type { CarSpec } from './config/cars';
import { CityMap, MiniMap } from './ui/cityMap';
import { PlaceCard, pickName, type Pick } from './ui/placeCard';
import { SkyView } from './ui/skyView';
import { ProductInspector } from './ui/inspector';
import type { PlaceBuilding } from './world/building';
import { TypedBuilding } from './world/typedBuilding';
import { BUILDING_TYPES, typeById } from './economy/buildingTypes';
import { CityStreamer, typeChanged } from './world/city';
import { CityLayout } from './world/cityLayout';
import { Crowd, NameTags } from './world/people';
import { Park } from './world/park';
import type { Interactable, SlidingDoor } from './world/doors';
import { Materials, type Quality } from './world/materials';
import { ProductDisplay } from './world/products';
import { blinkServerLights } from './world/rooms3d';
import { Street } from './world/street';

type Mode = 'menu' | 'playing' | 'inspecting' | 'cart' | 'map' | 'sky' | 'centre' | 'garage';

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

async function boot(): Promise<void> {
  const container = document.getElementById('app')!;
  applyDom();
  setupPwa();
  void preloadRapier(); // download the physics engine while the renderer and textures are prepared
  const gpu = detectGpu();
  if (!gpu.webgl2) throw new Error(t('load.noWebgl'));
  const loaded = loadSettings(gpu.suggested);
  const analytics = new Analytics();
  const linked = new URLSearchParams(window.location.search).get('product');
  const { saved: hadSavedSettings, ...initialSettings } = loaded;
  // Low quality: half-resolution procedural textures and no MSAA on the main canvas.
  setTextureScale(initialSettings.quality === 'low' ? 0.5 : 1);
  setLoading(0.05, t('load.physics'));
  await nextFrame();
  const physics = await Physics.create();

  setLoading(0.18, t('load.renderer'));
  await nextFrame();
  const gfx = new Graphics(container, initialSettings.quality !== 'low');
  setMaxAnisotropy(gfx.maxAnisotropy);
  setBrandAnisotropy(gfx.maxAnisotropy);
  const mats = new Materials();

  setLoading(0.32, t('load.textures'));
  await nextFrame();
  const street = new Street(gfx.scene, physics, mats);
  // The 2.4 km city around Main Street: ground, avenues, plots, district gateways (and the sky-view overlays).
  const layout = new CityLayout(gfx.scene, physics, mats);
  const park = new Park(gfx.scene, physics, mats);
  const centre = new CityCentre(gfx.scene, physics, mats);
  const admin = new AdminHall(gfx.scene, physics, mats);
  const bank = new BankHall(gfx.scene, physics, mats);

  setLoading(0.6, t('load.stores'));
  await nextFrame();
  const inspector = new ProductInspector();
  // Real product models: the loader (and the Draco / KTX2 decoders) download on first use only.
  ProductDisplay.modelProvider = async (url) => (await import('./world/modelLoader')).loadModel(url, gfx.renderer);
  let openInspector: (d: ProductDisplay, source?: 'look' | 'link') => void = () => {};
  const onInspect = (d: ProductDisplay) => openInspector(d);
  const curb = STREET.CURB_HEIGHT;
  // Shops are built as the visitor gets near (see world/city.ts). The arrays below grow as they appear.
  const streamer = new CityStreamer(gfx.scene, physics, mats, onInspect);
  const buildings = streamer.loaded;
  const pickables: THREE.Object3D[] = [];
  const displays: ProductDisplay[] = [];
  const displayOf = new Map<Interactable, ProductDisplay>();
  const doors: SlidingDoor[] = [];
  let wireShop: (b: PlaceBuilding) => void = () => {}; // set once settings and sound exist
  streamer.onLoad = (b) => {
    pickables.push(...b.pickables);
    displays.push(...b.displays);
    for (const d of b.displays) displayOf.set(d.interactable, d);
    doors.push(...b.doors);
    wireShop(b);
  };
  // A rented plot's building goes away again (agreement ended, or it changed and is rebuilt).
  const without = <T,>(list: T[], gone: readonly T[]) => {
    const drop = new Set(gone);
    for (let i = list.length - 1; i >= 0; i--) if (drop.has(list[i])) list.splice(i, 1);
  };
  streamer.onUnload = (b) => {
    without(pickables, b.pickables);
    without(displays, b.displays);
    without(doors, b.doors);
  };

  // A plot that was rebuilt under a visitor (its type changed): the old walls are gone, so put them on the pavement.
  streamer.onRebuilt = (plotId, b, old) => {
    if (!typeChanged(old, b)) return; // new furniture or a second tenant: the walls did not move
    if (b.floorAt(player.feet) === null) return;
    const a = plotArrival(plotById(plotId)!);
    player.teleport(new THREE.Vector3(a.x, a.y, a.z), a.yaw);
  };

  // Teleport targets.
  const teleports: Record<string, { label: StrKey; pos: THREE.Vector3; yaw: number; shop?: number }> = {
    '1': { label: 'tp.street', pos: new THREE.Vector3(26, 0, 0), yaw: Math.PI / 2 },
    '2': { label: 'tp.storeA', shop: 0, ...streamer.spawn(0, 0, 0, -2.2, 0) },
    '3': { label: 'tp.a2', shop: 0, ...streamer.spawn(0, -1, UPPER_FLOOR_Y, -8.2, Math.PI) },
    '4': { label: 'tp.storeB', shop: 1, ...streamer.spawn(1, 0, 0, -2.2, 0) },
    '5': { label: 'tp.b2', shop: 1, ...streamer.spawn(1, -1, UPPER_FLOOR_Y, -8.2, Math.PI) },
    '6': { label: 'tp.park', pos: new THREE.Vector3(PARK.gate.x, PARK.y + 0.05, PARK.z0 + 5), yaw: Math.PI },
    '7': { label: 'tp.centre', pos: new THREE.Vector3(CENTRE.door.x, 0.05, CENTRE.z1 + 8), yaw: 0 },
    '8': { label: 'tp.admin', pos: new THREE.Vector3(ADMIN.door.x, 0.05, ADMIN.z1 + 8), yaw: 0 },
    '9': { label: 'tp.bank', pos: new THREE.Vector3(BANK.door.x, 0.05, BANK.z1 + 8), yaw: 0 },
  };

  setLoading(0.82, t('load.walker'));
  await nextFrame();
  const input = new Input(gfx.renderer.domElement);
  const start = teleports['1'];
  while (streamer.update(start.pos)); // build every shop near the spawn point before the first frame
  const player = new PlayerController(physics, gfx.scene, start.pos, start.yaw);
  physics.world.step(); // register colliders before the first query

  let settings: Settings = initialSettings;
  // The 50 people of Udyogpur, and the visitor's own body for third person.
  const crowd = new Crowd(gfx.scene, physics, playerLook(settings.character));
  const tags = new NameTags(crowd);
  if (!hadSavedSettings) console.info(`GPU: ${gpu.renderer} → starting on ${settings.quality}`);
  const hud = new Hud(
    input,
    settings,
    Object.entries(teleports).map(([key, tp]) => ({ key, label: tp.label })),
  );
  applyDom(); // teleport buttons were just created

  // ------------------------------------------------------------ sound ---
  const sound = new Sound();
  sound.configureStores(STORES.map((s) => (s.interiorTheme.fixtureStyle === 'tech' ? 'pad' : 'pluck')));
  // Browsers only allow audio after a user gesture.
  const unlockAudio = () => sound.unlock();
  window.addEventListener('pointerdown', unlockAudio);
  window.addEventListener('keydown', unlockAudio);
  const floorSurface: Record<string, Surface> = { oak: 'wood', concrete: 'concrete', terrazzo: 'terrazzo' };
  const surfaceAt = (feet: THREE.Vector3): Surface => {
    if (inCivic(feet.x, feet.z)) return 'terrazzo';
    for (const b of buildings) {
      if (b.floorAt(feet) === null) continue;
      const y = feet.y - curb;
      if (y > 0.2 && y < UPPER_FLOOR_Y - 0.2) return 'stairs';
      return floorSurface[b.store.interiorTheme.flooring] ?? 'concrete';
    }
    return Math.abs(feet.z) < STREET.ROAD_HALF_WIDTH ? 'asphalt' : 'pavers';
  };
  player.onStep = (sprinting) => sound.footstep(surfaceAt(player.feet), sprinting);
  wireShop = (b) => {
    for (const d of b.doors) d.onMove = (opening, at) => sound.door(opening, at);
    b.applyQuality(settings.quality);
  };
  buildings.forEach(wireShop);

  const applySettings = (s: Settings) => {
    settings = s;
    gfx.applySettings({ quality: s.quality, postFx: s.postFx });
    mats.applyQuality(s.quality);
    buildings.forEach((b) => b.applyQuality(s.quality));
    player.headBob = s.headBob;
    player.thirdPerson = s.thirdPerson;
    input.sensitivity = s.sensitivity;
    sound.setEnabled(s.sound);
    sound.setVolume(s.volume);
    crowd.setPlayerLook(playerLook(s.character));
  };
  applySettings(settings);
  // Adaptive quality: auto-steps down while the user hasn't chosen a level themselves.
  let autoQuality = true;
  hud.onSettings = (s) => {
    if (s.quality !== settings.quality) autoQuality = false;
    if (s.character !== settings.character) {
      const c = PLAYER_LOOKS.find((p) => p.id === s.character);
      if (c) hud.showToast(t('toast.character', { name: pick(c.en, c.bn) }));
      analytics.track('character', { look: s.character });
    }
    applySettings(s);
  };
  const lower: Record<Quality, Quality | null> = { high: 'medium', medium: 'low', low: null };
  let slowTime = 0;
  let warmup = 4; // seconds before judging (shader compile, first texture uploads)

  // ------------------------------------------------------------- state ---
  let mode: Mode = 'menu';
  const driving = new Driving(physics, gfx.scene);
  const driveHud = document.getElementById('drive-hud')!;
  const driveTouch = document.getElementById('drive-touch')!;
  const syncDriveUi = () => {
    const show = driving.driving && mode === 'playing';
    driveHud.classList.toggle('hidden', !show);
    driveTouch.classList.toggle('hidden', !show || !input.touch);
    if (show && input.touch) document.getElementById('touch-ui')!.classList.add('hidden');
  };
  const setMode = (m: Mode) => {
    mode = m;
    input.enabled = m === 'playing';
    hud.showMenu(m === 'menu');
    if (m === 'inspecting' || m === 'cart' || m === 'map' || m === 'sky' || m === 'centre' || m === 'garage') hud.showHud(false);
    if (m !== 'playing') {
      player.stopAuto();
      sound.setEngine(false, 'petrol', 0, 0, 0);
    }
    syncDriveUi();
    sound.setDucked(m !== 'playing');
    input.clearPressed();
  };

  const enter = async () => {
    if (input.touch) {
      setMode('playing');
      return;
    }
    await input.lock();
    if (!input.locked) setMode('menu');
  };
  hud.onEnter = () => void enter();
  hud.onTouchMenu = () => setMode('menu');

  document.addEventListener('pointerlockchange', () => {
    if (input.locked) setMode('playing');
    else if (mode === 'playing') setMode('menu');
  });

  const teleport = (key: string) => {
    const tp = teleports[key];
    if (!tp) return;
    if (driving.driving) {
      driving.exit(player);
      driving.releaseCamera(gfx.camera, WALK_VIEW.fov);
      sound.setEngine(false, 'petrol', 0, 0, 0);
      syncDriveUi();
    }
    if (tp.shop !== undefined) streamer.ensure(tp.shop); // the shop may not be built yet
    player.teleport(tp.pos, tp.yaw);
    hud.showToast(t('toast.teleported', { place: t(tp.label) }));
    sound.ui('teleport');
    analytics.track('teleport', { to: tp.label });
    if (mode === 'menu') void enter();
  };
  hud.onTeleport = teleport;

  // Shareable link: ?product=<id> follows whatever product is open.
  const setUrlProduct = (id: string | null) => {
    const url = new URL(window.location.href);
    if (id) url.searchParams.set('product', id);
    else url.searchParams.delete('product');
    window.history.replaceState(null, '', url);
  };
  const productUrl = (id: string) => {
    const url = new URL(window.location.pathname, window.location.origin);
    url.searchParams.set('product', id);
    return url.toString();
  };

  // Back to walking after an overlay closes (Esc goes to the pause menu).
  const resume = (viaEscape: boolean) => {
    if (viaEscape || input.touch) {
      setMode(input.touch ? 'playing' : 'menu');
      return;
    }
    void enter();
  };

  // ------------------------------------------------- city map, sky view, plots ---
  const placeCard = new PlaceCard();
  const cityMap = new CityMap();
  const miniMap = new MiniMap();
  const sky = new SkyView(gfx, layout, gfx.renderer.domElement);
  const pose = () => ({ x: player.feet.x, z: player.feet.z, yaw: player.yaw });
  let picked: Pick | null = null;
  let districtId: DistrictId = districtAt(player.feet.x, player.feet.z).id;

  const selectPick = (p: Pick | null, source: 'map' | 'sky') => {
    picked = p;
    layout.highlight(p?.kind === 'plot' ? p.plot : null, p?.kind === 'spot' ? p : undefined);
    cityMap.setPicked(p);
    if (!p) return placeCard.hide();
    placeCard.show(p, pose());
    if (p.kind === 'plot') analytics.track('plot_select', { plot: p.plot.id, district: p.plot.district, status: p.plot.status, source });
  };
  cityMap.onPick = (p) => selectPick(p, 'map');
  sky.onPick = (p) => selectPick(p, 'sky');
  placeCard.onClose = () => selectPick(null, 'map');

  const openMap = (source: 'key' | 'hud' | 'menu' | 'sky') => {
    if (mode === 'map' || mode === 'cart' || mode === 'inspecting' || mode === 'centre' || mode === 'garage') return;
    if (mode === 'sky') sky.hide();
    setMode('map');
    input.unlock();
    cityMap.open(pose(), picked);
    sound.ui('open');
    analytics.track('map_open', { source });
  };
  cityMap.onClose = (viaEscape) => {
    if (mode !== 'map') return; // switching to the sky view: it takes over
    selectPick(null, 'map');
    sound.ui('close');
    resume(viaEscape);
  };

  const openSky = (source: 'key' | 'hud' | 'menu' | 'map') => {
    if (mode === 'sky' || mode === 'cart' || mode === 'inspecting' || mode === 'centre' || mode === 'garage') return;
    const fromMap = mode === 'map';
    setMode('sky');
    input.unlock();
    if (fromMap) cityMap.close(false); // its close handler sees we are in the sky now and steps aside
    sky.open(player.feet, player.yaw);
    sound.ui('open');
    analytics.track('sky_open', { source });
  };
  const closeSky = (viaEscape: boolean) => {
    if (mode !== 'sky' || sky.leaving) return;
    sound.ui('close');
    sky.leave({ x: player.feet.x, z: player.feet.z, yaw: player.yaw }, () => {
      selectPick(null, 'sky');
      resume(viaEscape);
    });
  };
  cityMap.onSky = () => openSky('map');
  document.getElementById('sky-exit')!.addEventListener('click', () => closeSky(false));
  document.getElementById('sky-map')!.addEventListener('click', () => openMap('sky'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && mode === 'sky') closeSky(true);
  });
  hud.onMap = () => openMap(mode === 'menu' ? 'menu' : 'hud');
  hud.onSky = () => openSky(mode === 'menu' ? 'menu' : 'hud');
  miniMap.onClick = () => openMap('hud');

  /** Take the visitor to a plot or a spot picked on the map or in the sky view. */
  const goTo = (p: Pick) => {
    if (driving.driving) {
      driving.exit(player);
      driving.releaseCamera(gfx.camera, WALK_VIEW.fov);
      sound.setEngine(false, 'petrol', 0, 0, 0);
      syncDriveUi();
    }
    let x: number;
    let y = 0.4; // dropped from a little above the ground: always clear of pavement and pads
    let z: number;
    let yaw = player.yaw;
    if (p.kind === 'plot') {
      const a = plotArrival(p.plot);
      ({ x, y, z, yaw } = a);
    } else {
      ({ x, z } = p);
      // Inside the walled block of Main Street: arrive on the street itself.
      if (Math.abs(x) < STREET.LENGTH / 2 + 22 && Math.abs(z) < 50) ({ x, z, y } = { x: Math.max(-50, Math.min(50, x)), z: 0, y: 0 });
    }
    const d = districtAt(x, z);
    analytics.track('teleport', { to: p.kind === 'plot' ? `plot:${p.plot.id}` : `spot:${d.id}` });
    player.teleport(new THREE.Vector3(x, y, z), yaw);
    layout.update(player.feet, 1); // signs at the new spot right away
    while (streamer.update(player.feet)); // a shop at the destination is built before the first frame
    districtId = d.id;
    hud.showToast(t('toast.teleported', { place: pickName(p) }));
    sound.ui('teleport');
    if (mode === 'map') cityMap.close(false);
    else if (mode === 'sky') closeSky(false);
  };
  placeCard.onGo = goTo;

  let inspecting: { id: string; store: string; since: number } | null = null;
  openInspector = (d: ProductDisplay, source = 'look') => {
    setMode('inspecting');
    input.unlock();
    inspector.open(d);
    sound.ui('open');
    setUrlProduct(d.product.id);
    inspecting = { id: d.product.id, store: d.store.id, since: performance.now() };
    analytics.track('product_inspect', { product: d.product.id, store: d.store.id, source });
  };
  inspector.onClose = (viaEscape) => {
    setUrlProduct(null);
    if (inspecting) {
      const seconds = +((performance.now() - inspecting.since) / 1000).toFixed(1);
      analytics.track('inspect_close', { product: inspecting.id, store: inspecting.store, seconds });
      inspecting = null;
    }
    if (cartPanel.isOpen) return; // switched to the bag
    sound.ui('close');
    resume(viaEscape);
  };
  inspector.onCta = (msg) => hud.showToast(msg);

  // ------------------------------------------------------------ bag ---
  const cart = new Cart();
  const lifeBackend = createLifeBackend();
  const presence = createPresenceTransport();
  const remotePlayers = new RemotePlayers(gfx.scene);
  const lifeBuildings = new LifeBuildings(gfx.scene, physics, curb);
  const carShowroom = new CarShowroom(gfx.scene, physics, curb);
  const cashBags = new CashBagMarkers(gfx.scene, curb);
  const caseBeacon = new PoliceCaseBeacon(gfx.scene, curb);
  cashBags.addBag({ id: 'demo-bag-1', amount: 150, x: -10, z: -34, ownerName: 'Lost Wallet' });
  cashBags.addBag({ id: 'demo-bag-2', amount: 300, x: 32, z: -34, ownerName: 'Suspect Drop' });
  caseBeacon.setTarget(-44, -36);
  const landmarks = new LandmarkMarkers(gfx.scene, curb, lifeBuildings.all());
  const workZone = new WorkZone3D(gfx.scene, curb);
  const homeZone = new HomeZone3D(gfx.scene, curb);
  let restingAtHome = false;
  let shiftPaying = false;
  const syncWorkZone = async () => {
    try {
      const ls = await lifeBackend.state();
      const job = ls.jobId ? jobById(ls.jobId) : undefined;
      const lm = job ? landmarkForEmployer(job.employer) : undefined;
      const b = lm ? lifeBuildings.get(lm.id) : undefined;
      if (job && lm) workZone.setJobZone(b ? b.x : lm.x, b ? b.z : lm.z, `${job.title} (${lm.plotId})`);
      else workZone.clear();
    } catch { /* ignore */ }
  };
  lifeBackend.subscribe(() => void syncWorkZone());
  void syncWorkZone();
  let presenceStarted = false;
  let lastSeenChatId = '';
  const startPresenceIfReady = async () => {
    try {
      const ls = await lifeBackend.state();
      if (!ls.profile || presenceStarted) return;
      presenceStarted = true;
      const p = ls.profile;
      const f = player.feet;
      presence.start({ userId: p.userId, displayName: p.displayName, skin: p.skin, hair: p.hair, shirt: p.shirt, build: p.build, x: f.x, y: f.y, z: f.z, yaw: player.yaw, updatedAt: Date.now() });
      remotePlayers.sync(presence.getPlayers());
    } catch { /* ignore */ }
  };
  presence.onUpdate(() => {
    remotePlayers.sync(presence.getPlayers());
    const latest = presence.getMessages()[0];
    if (latest && latest.id !== lastSeenChatId) {
      lastSeenChatId = latest.id;
      if (!phone.isOpen) hud.showToast(`${latest.fromName}: ${latest.text.slice(0, 64)}`);
    }
  });
  lifeBackend.subscribe(() => void startPresenceIfReady());
  const phone = new PhoneUI(lifeBackend, presence);
  const loginModal = new LoginModal(lifeBackend);
  let gpsTarget: { x: number; z: number; plotId: string; label: string } | null = null;
  const gpsEl = document.createElement('div');
  gpsEl.style.cssText = 'position:fixed;top:14px;left:50%;transform:translateX(-50%);background:rgba(15,23,42,0.88);color:#f8fafc;border:1px solid #38bdf8;border-radius:999px;padding:6px 14px;font:700 12px/1.2 -apple-system,Segoe UI,sans-serif;z-index:85;display:none;box-shadow:0 6px 20px rgba(0,0,0,0.35)';
  document.body.appendChild(gpsEl);
  phone.onOpenMap = () => openMap('hud');
  phone.onOpenGarage = () => openGarage('hud');
  phone.onOpenLogin = () => void loginModal.open();
  phone.getPlayerPos = () => ({ x: player.feet.x, z: player.feet.z });
  phone.onSetGps = (tx, tz, plotId, label) => {
    const match = lifeBuildings.all().find((b) => b.landmark.plotId === plotId);
    const gx = match ? match.frontX : tx;
    const gz = match ? match.frontZ : tz;
    gpsTarget = { x: gx, z: gz, plotId, label };
    landmarks.setGpsTarget(gx, gz);
    gpsEl.style.display = 'block';
    hud.showToast(`GPS set: Plot ${plotId} · ${label} — drive your car or call Auto!`);
  };
  phone.onLeaseChange = (unitId) => {
    if (!unitId) { homeZone.clear(); setResident(null); saveLease(null); return; }
    const unit = APARTMENTS.find((u) => u.id === unitId);
    const lm = landmarkForApartment(unitId);
    const b = lm ? lifeBuildings.get(lm.id) : undefined;
    saveLease(unitId);
    if (aptUnitById(unitId)) {
      // A flat in one of the walk-in buildings: the real rooms are the home, no marker zone needed.
      homeZone.clear();
      setResident(unitId);
      if (unit && lm) hud.showToast(`${unit.building} · ${unit.size} is yours. Walk in through the lobby (Plot ${lm.plotId}).`);
      return;
    }
    if (unit && lm) {
      homeZone.setHome(b ? b.x : lm.x, b ? b.z : lm.z, `${unit.building} (${lm.plotId})`, unit.hasGarage);
      hud.showToast(`Home ready at Plot ${lm.plotId} · ${unit.building}!`);
    }
  };
  phone.onToast = (msg) => hud.showToast(msg);
  phone.onAvatarChange = (look) => {
    // Recolor the local player's 3D shirt/torso mesh in third-person view
    player.avatar.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
        if (obj.name.toLowerCase().includes('shirt') || obj.name.toLowerCase().includes('torso') || obj.position.y > 0.9 && obj.position.y < 1.55) {
          obj.material.color.set(look.shirt);
        }
      }
    });
    // Broadcast new outfit live to all online players
    void lifeBackend.state().then((ls) => {
      if (!ls.profile) return;
      const f = player.feet;
      presence.start({
        userId: ls.profile.userId,
        displayName: ls.profile.displayName,
        skin: look.skin,
        hair: look.hair,
        shirt: look.shirt,
        build: look.build,
        x: f.x, y: f.y, z: f.z, yaw: player.yaw, updatedAt: Date.now(),
      });
    }).catch(() => {});
  };

  // --- The walk-in apartment buildings -----------------------------------------------------
  setHomeServices({
    toast: (m) => hud.showToast(m),
    sleep: () => {
      if (restingAtHome || !lifeBackend.restEnergy) return;
      restingAtHome = true;
      lifeBackend.restEnergy()
        .then((e) => hud.showToast(`You sleep in your own bed. Energy is now ${e}/100.`))
        .catch(() => hud.showToast('You are not tired yet. Try again in a moment.'))
        .finally(() => { restingAtHome = false; });
    },
    wardrobe: () => { document.exitPointerLock?.(); void phone.openApp('shop'); },
  });
  for (const ab of APT_BUILDINGS) {
    const plot = plotById(ab.plotId)!;
    plot.status = 'occupied';
    PLOT_LABELS.set(plot.id, { name: ab.name, colour: '#10b981' });
    plot.storeId = `apt-${ab.id}`; // keeps City Center bookings and the Build-here sign off this plot
    streamer.setTenant(plot, apartmentStore(ab), undefined, (s, c) => new ApartmentBuilding(c.scene, c.physics, c.mats, s.store, ab.id, s.origin, s.rotY, c.onInspect));
  }
  layout.refreshPlots();

  // Daily rent: charged from the bank when a new game day starts. Three missed days and you are evicted.
  const LEASE_KEY = 'udyogpur.lease.v1';
  type Lease = { unitId: string; paidDay: number; missed: number };
  const loadLease = (): Lease | null => {
    try { return JSON.parse(localStorage.getItem(LEASE_KEY) ?? 'null') as Lease | null; } catch { return null; }
  };
  const saveLease = (unitId: string | null): void => {
    try {
      if (!unitId) localStorage.removeItem(LEASE_KEY);
      else {
        const cur = loadLease();
        const keep = cur && cur.unitId === unitId ? cur : { unitId, paidDay: getWorldClock().day, missed: 0 };
        localStorage.setItem(LEASE_KEY, JSON.stringify(keep));
      }
    } catch { /* storage may be blocked */ }
  };
  let collecting = false;
  const collectRent = async (): Promise<void> => {
    const lease = loadLease();
    const unitId = phone.leaseUnitId;
    if (collecting || !lease || !unitId || lease.unitId !== unitId || !lifeBackend.payRent) return;
    const unit = APARTMENTS.find((u) => u.id === unitId);
    const today = getWorldClock().day;
    if (!unit || lease.paidDay >= today) return;
    collecting = true;
    try {
      const st = await lifeBackend.state();
      if (!st.profile) return;
      const days = Math.min(today - lease.paidDay, 5);
      for (let i = 0; i < days; i++) {
        try {
          await lifeBackend.payRent(unit.dailyRent, `rent:${unit.id}`);
          lease.missed = 0;
          hud.showToast(`Rent paid: ${unit.dailyRent} UC for ${unit.building}.`);
        } catch {
          lease.missed++;
          hud.showToast(`Could not pay rent (${unit.dailyRent} UC). Missed days: ${lease.missed}/3.`);
        }
        lease.paidDay++;
        if (lease.missed >= 3) {
          phone.endLeaseNow('You were evicted for unpaid rent.');
          return;
        }
      }
      lease.paidDay = today;
      localStorage.setItem(LEASE_KEY, JSON.stringify(lease));
    } catch { /* ignore */ } finally { collecting = false; }
  };
  setInterval(() => void collectRent(), 20000);
  lifeBackend.subscribe(() => void collectRent());
  {
    const saved = loadLease();
    if (saved && APARTMENTS.some((u) => u.id === saved.unitId)) phone.restoreLease(saved.unitId);
  }
  loginModal.onDone = () => {
    void startPresenceIfReady();
    hud.showToast('Welcome to City Life! You started with 200 UC cash + 100,000 UC in the bank.');
    void phone.openApp('home');
  };
  document.getElementById('phone-btn')?.addEventListener('click', () => {
    document.exitPointerLock?.();
    void phone.toggle();
  });
  const cartPanel = new CartPanel(cart);
  const bagBtn = document.getElementById('bag-btn')!;
  const openCart = (source: 'key' | 'hud' | 'menu' | 'inspector') => {
    if (cartPanel.isOpen) return;
    analytics.track('bag_open', { source, items: cart.count });
    setMode('cart');
    input.unlock();
    cartPanel.open();
    sound.ui('open');
    if (inspector.isOpen) inspector.close(false);
  };
  cartPanel.onClose = (viaEscape) => {
    sound.ui('close');
    resume(viaEscape);
  };
  cartPanel.onCheckout = () => analytics.track('checkout_start', { items: cart.count, value: cart.subtotal });
  cartPanel.onOrder = (order) => {
    console.info(`Order ${order.id} placed (demo, saved in localStorage)`);
    sound.ui('order');
    analytics.track('order_placed', {
      order: order.id,
      items: order.lines.reduce((n, l) => n + l.qty, 0),
      value: order.subtotal,
      payment: order.payment,
      products: order.lines.map((l) => `${l.productId}:${l.qty}`).join(','),
    });
  };
  bagBtn.addEventListener('click', () => openCart('hud'));
  document.getElementById('menu-bag')!.addEventListener('click', () => openCart('menu'));
  inspector.onViewBag = () => openCart('inspector');
  inspector.onAddToBag = (id) => {
    cart.add(id);
    const found = findProduct(id);
    if (found) analytics.track('add_to_bag', { product: id, store: found.store.id, price: parsePrice(found.product.price) });
    hud.showToast(t('toast.added', { name: found?.product.name ?? '', count: itemsText(cart.count) }));
    sound.ui('add');
    bagBtn.classList.remove('bump');
    void bagBtn.offsetWidth; // restart the animation
    bagBtn.classList.add('bump');
  };
  inspector.onShare = (id) => {
    const link = productUrl(id);
    analytics.track('share_link', { product: id });
    navigator.clipboard
      .writeText(link)
      .then(() => hud.showToast(t('toast.linkCopied')))
      .catch(() => hud.showToast(link));
  };

  // ------------------------------------------------------- Garage & Cars ---
  const garage = new GaragePanel();
  driving.onImpact = (strength) => {
    driving.bump(strength);
    sound.crash(strength);
  };
  const enterCar = () => {
    if (!driving.exists || driving.driving) return;
    driving.enter(player);
    syncDriveUi();
    const spec = driving.spec!;
    hud.showToast(t('car.enter', { name: pick(spec.en, spec.bn) }));
    sound.ui('click');
    analytics.track('car_drive', { car: spec.id });
  };
  const exitCar = () => {
    if (!driving.driving) return;
    driving.exit(player);
    driving.releaseCamera(gfx.camera, WALK_VIEW.fov);
    sound.setEngine(false, 'petrol', 0, 0, 0);
    syncDriveUi();
    sound.ui('click');
  };
  const summonCar = (spec: CarSpec, colour: string) => {
    const feet = player.feet.clone();
    if (inCivic(feet.x, feet.z) || buildings.some((b) => b.floorAt(feet) !== null)) {
      hud.showToast(t('car.indoor'));
      resume(false);
      return;
    }
    const yaw = player.yaw;
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);
    const candidates = [
      new THREE.Vector3(feet.x + fx * 3.8, Math.max(0.05, feet.y), feet.z + fz * 3.8),
      new THREE.Vector3(feet.x, Math.max(0.05, feet.y), feet.z),
      new THREE.Vector3(feet.x + rx * 3.5, Math.max(0.05, feet.y), feet.z + rz * 3.5),
      new THREE.Vector3(feet.x - rx * 3.5, Math.max(0.05, feet.y), feet.z - rz * 3.5),
      new THREE.Vector3(feet.x - fx * 3.8, Math.max(0.05, feet.y), feet.z - fz * 3.8),
    ];
    let spot: THREE.Vector3 | null = null;
    for (const c of candidates) {
      if (driving.fits(spec, c, yaw)) {
        spot = c;
        break;
      }
    }
    if (!spot) {
      hud.showToast(t('car.noRoom'));
      resume(false);
      return;
    }
    driving.place(spec, colour, spot, yaw);
    driving.enter(player);
    analytics.track('car_spawn', { car: spec.id });
    hud.showToast(t('car.enter', { name: pick(spec.en, spec.bn) }));
    sound.ui('teleport');
    resume(false);
    syncDriveUi();
  };
  const openGarage = (source: 'key' | 'hud' | 'menu') => {
    if (mode === 'garage' || mode === 'cart' || mode === 'inspecting' || mode === 'centre' || mode === 'map' || mode === 'sky') return;
    setMode('garage');
    input.unlock();
    garage.open(driving.exists);
    sound.ui('open');
    analytics.track('garage_open', { source });
  };
  garage.onClose = (viaEscape) => {
    sound.ui('close');
    resume(viaEscape);
  };
  garage.onDrive = (spec, colour) => summonCar(spec, colour);
  garage.onRemove = () => {
    if (driving.driving) exitCar();
    driving.remove();
    hud.showToast(t('car.removed'));
    sound.ui('close');
  };
  hud.onGarage = () => openGarage(mode === 'menu' ? 'menu' : 'hud');

  // Wire touch driving buttons.
  const bindHold = (id: string, onDown: () => void, onUp: () => void) => {
    const el = document.getElementById(id)!;
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      el.classList.add('on');
      el.setPointerCapture(e.pointerId);
      onDown();
    });
    const end = () => {
      el.classList.remove('on');
      onUp();
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  };
  bindHold('dt-left', () => { input.driveTouch.steer = -1; }, () => { if (input.driveTouch.steer < 0) input.driveTouch.steer = 0; });
  bindHold('dt-right', () => { input.driveTouch.steer = 1; }, () => { if (input.driveTouch.steer > 0) input.driveTouch.steer = 0; });
  bindHold('dt-gas', () => { input.driveTouch.throttle = 1; }, () => { if (input.driveTouch.throttle > 0) input.driveTouch.throttle = 0; });
  bindHold('dt-brake', () => { input.driveTouch.throttle = -1; }, () => { if (input.driveTouch.throttle < 0) input.driveTouch.throttle = 0; });
  bindHold('dt-drift', () => { input.driveTouch.handbrake = true; }, () => { input.driveTouch.handbrake = false; });
  bindHold('dt-boost', () => { input.driveTouch.boost = true; }, () => { input.driveTouch.boost = false; });
  document.getElementById('dt-exit')!.addEventListener('click', () => exitCar());
  document.getElementById('dt-cam')!.addEventListener('click', () => {
    const v = driving.cycleView();
    hud.showToast(t(`car.cam.${v}`));
  });
  document.getElementById('dt-horn')!.addEventListener('click', () => {
    if (driving.spec) sound.horn(driving.spec.engine);
  });

  // ------------------------------------------------------- City Center ---
  // Bookings, coins and the market live in the database (Supabase), shared by every visitor.
  const occupancy = new Occupancy();
  const backend = await createBackend();
  const centrePanel = new CentrePanel(backend, occupancy);
  const walletBtn = document.getElementById('wallet-btn')!;

  /** Puts the city's rented plots in step with the shared state (any visitor's change, live). */
  const refreshCity = async (): Promise<void> => {
    if (backend.kind === 'offline') return;
    const state = await backend.publicState();
    const changed = occupancy.apply(state);
    for (const id of changed) {
      const plot = plotById(id)!;
      if (aptBuildingOnPlot(id)) { plot.status = 'occupied'; continue; } // apartment buildings keep their plots
      const view = occupancy.tenants.get(id);
      streamer.setTenant(
        plot,
        view ? tenantStore(view) : null,
        view ? (b) => void furnish(b, view) : undefined,
        // Startups' plots get a typed building; Main Street's places keep the shared two-storey shell.
        view && !plot.street ? (s, c) => new TypedBuilding(c.scene, c.physics, c.mats, s.store, view.type, s.origin, s.rotY, c.onInspect, view.plans) : undefined,
      );
    }
    if (changed.size) layout.refreshPlots();
    centre.setBoard({ startups: JOBS.length, free: 147, online: true });
    centrePanel.refresh();
  };
  const refreshMe = async (): Promise<void> => {
    const me = await backend.me();
    centrePanel.me = me;
    walletBtn.classList.toggle('hidden', !me.startup);
    document.getElementById('wallet-text')!.textContent = coinText(me.balance);
    centrePanel.refresh();
  };
  const refreshAll = async () => {
    await Promise.all([refreshCity(), backend.kind === 'offline' ? Promise.resolve() : refreshMe()]);
  };
  centrePanel.onChanged = refreshAll;
  if (backend.kind === 'offline') centrePanel.offlineReason = import.meta.env.VITE_SUPABASE_ANON_KEY ? '' : 'VITE_SUPABASE_ANON_KEY is not set.';
  backend.ready
    .then(() => refreshAll())
    .catch((e: unknown) => {
      if (e instanceof BackendError && e.message !== 'offline') centrePanel.offlineReason = e.message;
      void refreshCity().catch(() => {}); // the city can still be read before signing in
      centre.setBoard({ startups: JOBS.length, free: 147, online: false });
    });
  let pending: ReturnType<typeof setTimeout> | null = null;
  backend.subscribe(() => {
    if (pending) return;
    pending = setTimeout(() => {
      pending = null;
      void refreshAll().catch((e) => console.warn('City Center refresh failed', e));
    }, 250);
  });
  // Agreements end on their own: look again every minute.
  setInterval(() => void refreshAll().catch(() => {}), 60_000);

  const openCentre = (view: Parameters<CentrePanel['open']>[0], opts?: { plotId?: string; typeId?: string }) => {
    if (mode === 'cart' || mode === 'inspecting' || mode === 'map' || mode === 'sky' || mode === 'garage') return;
    setMode('centre');
    input.unlock();
    const here = civicAt(player.feet.x, player.feet.y, player.feet.z);
    centrePanel.floor = here?.floor ?? 0;
    centrePanel.open(view, { ...opts, building: here?.building.id });
    sound.ui('open');
    analytics.track('centre_open', { view });
  };
  centrePanel.onClose = (viaEscape) => {
    sound.ui('close');
    resume(viaEscape);
  };
  centrePanel.onLift = (floor) => {
    // The lift of the building you are in, never another one's.
    const b = civicAt(player.feet.x, player.feet.y, player.feet.z)?.building ?? civicById('centre');
    const at = liftFront(b);
    player.teleport(new THREE.Vector3(at.x, civicFloorY(b, floor) + 0.05, at.z), Math.PI);
    sound.ui('teleport');
    hud.showToast(pick(b.floorNames[floor].en, b.floorNames[floor].bn));
  };
  centrePanel.onPlotLift = (plotId, floor, stairs) => {
    const b = streamer.building(streamer.tenantIndex(plotId));
    const at = b && (stairs ? b.stairFoot?.(Math.max(0, Math.min(floor, (b.type?.floors ?? 1) - 2))) : b.liftLobby?.(floor));
    if (!b || !at) return;
    const s = b.spawn(at.x, at.y + 0.05, at.z, at.yaw);
    player.teleport(s.pos, s.yaw);
    sound.ui('teleport');
    hud.showToast(t('floor.n', { n: floor + 1 }));
  };
  centrePanel.onTrack = (event, data) => analytics.track(event, data);
  centrePanel.onToast = (text) => hud.showToast(text);
  walletBtn.addEventListener('click', () => {
    document.exitPointerLock?.();
    phone.openApp('bank');
  });

  /** The counter in front of the visitor, inside a civic building. */
  const findStation = (): Station | null => {
    const feet = player.feet;
    const here = civicAt(feet.x, feet.y, feet.z);
    if (!here || Math.abs(feet.y - civicFloorY(here.building, here.floor)) > 0.6) return null;
    const floor = here.floor;
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(gfx.camera.quaternion).setY(0).normalize();
    let best: Station | null = null;
    let bestD = 2.4;
    for (const s of STATIONS) {
      if (s.building !== here.building.id || s.floor !== floor) continue;
      const dx = s.x - feet.x;
      const dz = s.z - feet.z;
      const d = Math.hypot(dx, dz);
      if (d >= bestD || (dx * fwd.x + dz * fwd.z) / Math.max(d, 0.01) < 0.35) continue;
      best = s;
      bestD = d;
    }
    return best;
  };
  /** A free plot's BUILD HERE sign right in front of the visitor. */
  const findPlotSign = (): Plot | null => {
    const feet = player.feet;
    let best: Plot | null = null;
    let bestD = 3.2;
    for (const p of PLOTS) {
      if (p.storeId) continue;
      const free = occupancy.freeSpaces(p);
      if (!free.floors.some(Boolean)) continue;
      const sx = p.street ? (p.frontX >= 0 ? 8 : -8) : 0;
      const d = Math.hypot(feet.x - (p.frontX + sx), feet.z - p.frontZ);
      if (d < bestD) {
        best = p;
        bestD = d;
      }
    }
    return best;
  };

  // --------------------------------------------------------- interaction ---
  const raycaster = new THREE.Raycaster();
  raycaster.far = 3.0;
  const center = new THREE.Vector2(0, 0);
  let target: Interactable | null = null;
  let targetObj: THREE.Object3D | null = null;

  const findTarget = (at: THREE.Vector2 = center) => {
    raycaster.far = 3.0 + (player.thirdPerson ? 3.2 : 0);
    raycaster.setFromCamera(at, gfx.camera);
    const hits = raycaster.intersectObjects(pickables, true);
    for (const h of hits) {
      let o: THREE.Object3D | null = h.object;
      while (o && !o.userData.interactable) o = o.parent;
      if (o) {
        targetObj = o;
        return o.userData.interactable as Interactable;
      }
    }
    targetObj = null;
    return null;
  };

  // Talking to people in the street.
  let npc = -1;
  const npcCard = document.getElementById('npc-card')!;
  let talking = -1;
  let talkTime = 0;
  const catKey = { viral: 'npc.viral', scientist: 'npc.scientist', billionaire: 'npc.billionaire' } as const;
  const catColour = { viral: '#ff6b8b', scientist: '#6fd3ff', billionaire: '#f2c14e' } as const;
  const showTalk = () => {
    const p = crowd.agents[talking]?.person;
    if (!p) return;
    const l = Crowd.label(p);
    document.getElementById('npc-name')!.textContent = l.name;
    document.getElementById('npc-role')!.textContent = l.role;
    document.getElementById('npc-line')!.textContent = l.line;
    const cat = document.getElementById('npc-cat')!;
    cat.textContent = t(catKey[p.category]);
    cat.style.background = catColour[p.category];
    document.getElementById('npc-dot')!.style.background = p.look.top;
  };
  const talkTo = (i: number) => {
    const p = crowd.agents[i]?.person;
    if (!p) return;
    talking = i;
    talkTime = 0;
    crowd.greet(i);
    showTalk();
    npcCard.classList.remove('hidden');
    sound.ui('hover');
    analytics.track('npc_talk', { person: p.id, category: p.category });
  };
  const endTalk = () => {
    talking = -1;
    npcCard.classList.add('hidden');
  };
  const findPerson = (): number => {
    if (target) return -1;
    const i = crowd.personInFront(gfx.camera, 3.2 + (player.thirdPerson ? 3.4 : 0));
    if (i < 0) return -1;
    const a = crowd.agents[i];
    return Math.hypot(a.x - player.feet.x, a.z - player.feet.z) < 3.2 ? i : -1;
  };

  // Park benches: the only place to sit down.
  let seatTarget = -1;
  const findSeat = (): number => {
    if (target || npc >= 0 || player.seat) return -1;
    const feet = player.feet;
    if (!inPark(feet.x, feet.z)) return -1;
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(gfx.camera.quaternion).setY(0).normalize();
    let best = -1;
    let bestD = 2.2;
    SEATS.forEach((st, i) => {
      if (crowd.takenSeats.has(i)) return;
      const dx = st.x - feet.x;
      const dz = st.z - feet.z;
      const d = Math.hypot(dx, dz);
      if (d >= bestD || d < 0.05 || (dx * fwd.x + dz * fwd.z) / d < 0.6) return;
      best = i;
      bestD = d;
    });
    return best;
  };
  const sitDown = (i: number) => {
    const st = SEATS[i];
    player.sit({ x: st.x, y: PARK.y, z: st.z, yaw: st.yaw });
    sound.ui('click');
    analytics.track('park_sit', { bench: st.bench });
  };

  let station: Station | null = null;
  let plotSign: Plot | null = null;
  let plotLift: string | null = null;
  let nearCar = false;
  /** The lift door of a tenant building the visitor stands in front of (its plot id). */
  const findPlotLift = (): string | null => {
    const feet = player.feet;
    for (const b of buildings) {
      const f = b.floorAt(feet);
      const lp = f === null ? null : b.liftLobby?.(f);
      if (!lp || !b.store.plot) continue;
      const l = b.toLocal(feet);
      if (Math.hypot(l.x - lp.x, l.z - lp.z) < 1.8) return b.store.plot;
    }
    return null;
  };
  const interact = () => {
    if (mode !== 'playing') return;
    if (driving.driving) return;
    if (nearCar) enterCar();
    else if (target) target.activate();
    else if (npc >= 0) talkTo(npc);
    else if (seatTarget >= 0) sitDown(seatTarget);
    else if (station) {
      const id = station.id;
      if (id === 'lift' || id === 'type-card') {
        openCentre(id, { typeId: station.typeId });
      } else if (id === 'balance' || id === 'statement' || id === 'daily') {
        document.exitPointerLock?.();
        phone.openApp('bank');
      } else if (id === 'choose-type' || id === 'design-rooms') {
        document.exitPointerLock?.();
        phone.openApp('police');
      } else if (id === 'furniture') {
        document.exitPointerLock?.();
        phone.openApp('gigs');
      } else {
        document.exitPointerLock?.();
        phone.openApp('jobs');
      }
    }
    else if (plotLift) openCentre('lift', { plotId: plotLift });
    else if (plotSign) {
      centrePanel.pickPlot(plotSign.id);
      hud.showToast(t('toast.plotPicked', { id: plotSign.id }));
      sound.ui('add');
    }
  };
  hud.onTouchInteract = interact;

  // ------------------------------------------------------ click-to-walk ---
  const marker = new THREE.Mesh(
    new THREE.RingGeometry(0.2, 0.28, 40).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false, toneMapped: false }),
  );
  marker.renderOrder = 5;
  gfx.scene.add(marker);
  const walkRay = new THREE.Raycaster();
  walkRay.far = 40;
  const notWalkable = new Set<THREE.Object3D>([marker, player.avatar, crowd.root]);
  const shown = (o: THREE.Object3D | null): boolean => {
    for (; o; o = o.parent) if (!o.visible) return false;
    return true;
  };
  const up = new THREE.Vector3(0, 1, 0);
  const normal = new THREE.Vector3();
  const nMat = new THREE.Matrix3();
  const iMat = new THREE.Matrix4();
  /** Walk to whatever floor point is under the given screen position (NDC). */
  const walkToScreen = (ndc: THREE.Vector2): boolean => {
    walkRay.setFromCamera(ndc, gfx.camera);
    const roots = gfx.scene.children.filter((o) => !notWalkable.has(o));
    const feet = player.feet.clone();
    for (const h of walkRay.intersectObjects(roots, true)) {
      const mat = (h.object as THREE.Mesh).material as THREE.Material | undefined;
      if (!shown(h.object) || (mat && !Array.isArray(mat) && mat.transparent && mat.opacity < 0.1)) continue;
      // World-space face normal (instanced meshes: include the instance matrix).
      if (h.face) {
        const m = h.object.matrixWorld.clone();
        if (h.instanceId !== undefined && (h.object as THREE.InstancedMesh).isInstancedMesh) {
          (h.object as THREE.InstancedMesh).getMatrixAt(h.instanceId, iMat);
          m.multiply(iMat);
        }
        normal.copy(h.face.normal).applyMatrix3(nMat.getNormalMatrix(m)).normalize();
      } else normal.copy(up);
      const floorLike = normal.y > 0.7 && h.point.y - feet.y < 1.0;
      const dest = h.point.clone();
      if (!floorLike) {
        // A wall, shelf or product: stop 0.6 m in front of it.
        const back = new THREE.Vector3(feet.x - dest.x, 0, feet.z - dest.z);
        if (back.lengthSq() < 0.01) return false;
        dest.addScaledVector(back.normalize(), 0.6);
        dest.y = feet.y;
      }
      if (Math.hypot(dest.x - feet.x, dest.z - feet.z) < 0.6) return false;
      player.walkTo(dest);
      marker.position.set(dest.x, dest.y + 0.03, dest.z);
      marker.scale.setScalar(1.6);
      sound.ui('walk');
      analytics.track('click_walk', { distance: +Math.hypot(dest.x - feet.x, dest.z - feet.z).toFixed(1) });
      return true;
    }
    return false;
  };
  player.onAutoEnd = (reason) => {
    if (reason === 'blocked' && mode === 'playing') sound.ui('blocked');
  };
  const updateMarker = (dt: number, elapsed: number) => {
    const mat = marker.material;
    const goal = player.autoWalking ? 0.85 : 0;
    mat.opacity += (goal - mat.opacity) * Math.min(1, dt * 10);
    marker.visible = mat.opacity > 0.01;
    const s = marker.scale.x + (1 + Math.sin(elapsed * 6) * 0.08 - marker.scale.x) * Math.min(1, dt * 8);
    marker.scale.setScalar(s);
  };

  gfx.renderer.domElement.addEventListener('mousedown', (e) => {
    if (e.button !== 0 || !input.locked || mode !== 'playing' || driving.driving) return;
    if (nearCar || target || npc >= 0 || seatTarget >= 0 || station || plotLift || plotSign) interact();
    else if (settings.clickWalk) walkToScreen(center);
  });
  // Touch: a short tap opens what was tapped, or walks to the tapped floor.
  hud.onTouchTap = (x, y) => {
    if (mode !== 'playing') return;
    const ndc = new THREE.Vector2((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
    const tapped = findTarget(ndc);
    if (tapped) tapped.activate();
    else if (settings.clickWalk) walkToScreen(ndc);
  };

  // --------------------------------------------------------- locations ---
  const locate = (): { text: string; accent: string } => {
    const feet = player.feet;
    for (const b of buildings) {
      const f = b.floorAt(feet);
      if (f !== null) {
        const s = b.store;
        const text = t('loc.building', {
          b: s.id.startsWith(TENANT_PREFIX) && s.plot ? s.plot : String.fromCharCode(65 + streamer.slotIndex(b)),
          store: s.brandName,
          floor: f < 2 ? t(f === 0 ? 'floor.0' : 'floor.1') : t('floor.n', { n: f + 1 }),
          name: pick(s.floorNames, s.bn?.floorNames)[f],
        });
        return { text, accent: s.accentColor };
      }
    }
    // The City Center, north of Main Street.
    const cv = civicAt(feet.x, feet.y, feet.z);
    if (cv) {
      const n = cv.building.floorNames[cv.floor];
      return { text: t('loc.centre', { centre: pick(cv.building.en, cv.building.bn), floor: pick(n.en, n.bn) }), accent: cv.building.colour };
    }
    // The park, just south of Main Street.
    if (inPark(feet.x, feet.z)) {
      const parkName = pick(PARK.en, PARK.bn);
      if (player.seat) return { text: t('loc.sitting', { park: parkName }), accent: PARK.colour };
      return { text: t('loc.park', { park: parkName, name: pick(districtAt(0, 0).en, districtAt(0, 0).bn) }), accent: PARK.colour };
    }
    // Out in the rest of the city: district, avenue or plot.
    if (Math.abs(feet.x) > STREET.LENGTH / 2 + 2 || Math.abs(feet.z) > 30) {
      const d = districtAt(feet.x, feet.z);
      const name = pick(d.en, d.bn);
      const plot = plotAt(feet.x, feet.z);
      if (plot) return { text: t('loc.plot', { name, id: plot.id, status: t(plot.status === 'available' ? 'place.available' : 'place.open') }), accent: d.color };
      const road = roadAt(feet.x, feet.z);
      if (road) return { text: t('loc.avenue', { road: pick(road.name.en, road.name.bn), name }), accent: d.color };
      return { text: t(onPavement(feet.x, feet.z) ? 'loc.pavement' : 'loc.open', { name }), accent: d.color };
    }
    if (Math.abs(feet.z) < STREET.ROAD_HALF_WIDTH) {
      const onCrossing = STREET.CROSSWALK_X.some((x) => Math.abs(feet.x - x) < STREET.CROSSWALK_DEPTH / 2);
      return { text: t(onCrossing ? 'loc.crosswalk' : 'loc.road'), accent: '#e8b931' };
    }
    return { text: t(feet.z < 0 ? 'loc.north' : 'loc.south'), accent: '#9fd36b' };
  };

  // --------------------------------------------------------- language ---
  onLang((l) => {
    hud.refreshLocation();
    showTalk();
    hud.showToast(t('toast.lang'));
    analytics.track('language', { to: l });
  });

  // ---------------------------------------------------------- tracking ---
  let zone = '';
  let zoneTime = 0;
  let lookDisplay: ProductDisplay | null = null;
  let lookTime = 0;
  let heatAcc = 0;
  const endZone = () => {
    if (zone && zoneTime >= 0.5) analytics.track('zone_time', { zone, seconds: +zoneTime.toFixed(1) });
    zoneTime = 0;
  };
  const trackZone = () => {
    const feet = player.feet;
    let next = 'street';
    let store = '';
    let floor = -1;
    let index = -1;
    for (const b of buildings) {
      const f = index < 0 ? b.floorAt(feet) : null;
      if (f !== null) {
        next = `${b.store.id}:${f}`;
        store = b.store.id;
        floor = f;
        index = streamer.slotIndex(b); // store index = which music plays
      }
    }
    sound.setZone(index);
    if (next !== zone) {
      endZone();
      zone = next;
      analytics.track('zone_enter', store ? { zone, store, floor } : { zone });
    }
  };
  /** Runs only while walking: menus and overlays don't count as time in a place. */
  const trackFrame = (dt: number) => {
    trackZone();
    zoneTime += dt;
    const feet = player.feet;

    // A product counts as "viewed" after 0.8 s of looking at it.
    const d = target ? displayOf.get(target) ?? null : null;
    if (d !== lookDisplay) {
      lookDisplay = d;
      lookTime = 0;
    }
    if (d) {
      const before = lookTime;
      lookTime += dt;
      if (before < 0.8 && lookTime >= 0.8) analytics.track('product_view', { product: d.product.id, store: d.store.id });
    }

    // Entering another district: a short banner, and it counts as a visit.
    const dist = districtAt(feet.x, feet.z);
    if (dist.id !== districtId) {
      districtId = dist.id;
      hud.showToast(t('toast.enter', { name: pick(dist.en, dist.bn) }));
      analytics.track('district_enter', { district: dist.id });
    }

    heatAcc += dt;
    if (heatAcc >= 0.5) {
      heatAcc = 0;
      // The heatmap is of the street; the rest of the city is counted by district instead.
      if (Math.abs(feet.x) < STREET.LENGTH / 2 + 2 && Math.abs(feet.z) < 30) analytics.step(feet.y > UPPER_FLOOR_Y - 0.6 ? 1 : 0, feet.x, feet.z);
    }
  };

  // ---------------------------------------------------------- main loop ---
  const timer = new THREE.Timer();
  timer.connect(document);
  let fpsAcc = 0;
  let fpsFrames = 0;

  const frame = (now: number) => {
    timer.update(now);
    const dt = Math.min(timer.getDelta(), 0.1);
    const elapsed = timer.getElapsed();

    // Keyboard shortcuts.
    let driveLook = { yaw: 0, pitch: 0 };
    if (mode === 'playing') {
      if (driving.driving) {
        if (input.wasPressed('KeyF') || input.wasPressed('KeyE')) exitCar();
        if (input.wasPressed('KeyC') || input.wasPressed('KeyV')) {
          const v = driving.cycleView();
          hud.showToast(t(`car.cam.${v}`));
          sound.ui('toggle');
        }
        if (input.wasPressed('KeyH')) {
          if (driving.spec) sound.horn(driving.spec.engine);
        }
        if (input.wasPressed('KeyG')) openGarage('key');
        if (input.wasPressed('KeyE') && workZone.triggerBonusTask(player.feet.x, player.feet.z)) {
          hud.showToast('Task completed! +20% shift progress.');
        }
        if (input.wasPressed('KeyE')) {
          const bag = cashBags.findNear(player.feet.x, player.feet.z);
          if (bag) {
            cashBags.removeBag(bag.id);
            hud.showToast(`Picked up cash bag evidence (${bag.amount} UC) — report at Police HQ!`);
          }
        }
        if (input.wasPressed('KeyR') && !restingAtHome && homeZone.isInside(player.feet.x, player.feet.z) && lifeBackend.restEnergy) {
          restingAtHome = true;
          lifeBackend.restEnergy()
            .then((e) => hud.showToast(`Rested at home! Energy is now ${e}/100.`))
            .catch(() => hud.showToast('Rest cooldown active — try again in a moment.'))
            .finally(() => { restingAtHome = false; });
        }
        if (input.wasPressed('KeyC') && homeZone.isInside(player.feet.x, player.feet.z)) {
          document.exitPointerLock?.();
          phone.openApp('shop');
        }
        if (input.wasPressed('KeyP')) { document.exitPointerLock?.(); void phone.toggle(); }
        if (input.wasPressed('KeyN')) openMap('key');
        if (input.wasPressed('KeyT')) openSky('key');
        if (input.wasPressed('KeyM')) {
          const on = !settings.sound;
          hud.setSound(on);
          applySettings({ ...settings, sound: on });
          if (on) sound.ui('toggle');
          hud.showToast(t(on ? 'toast.soundOn' : 'toast.soundOff'));
        }
        // English-only UI (KeyL language toggle disabled)
        for (const k of Object.keys(teleports)) if (input.wasPressed(`Digit${k}`)) teleport(k);
        driveLook = input.consumeLook();
      } else {
        if (input.wasPressed('KeyE')) interact();
        if (input.wasPressed('KeyB')) openCart('key');
        if (input.wasPressed('KeyN')) openMap('key');
        if (input.wasPressed('KeyT')) openSky('key');
        if (input.wasPressed('KeyG')) openGarage('key');
        if (input.wasPressed('KeyE') && workZone.triggerBonusTask(player.feet.x, player.feet.z)) {
          hud.showToast('Task completed! +20% shift progress.');
        }
        if (input.wasPressed('KeyE')) {
          const bag = cashBags.findNear(player.feet.x, player.feet.z);
          if (bag) {
            cashBags.removeBag(bag.id);
            hud.showToast(`Picked up cash bag evidence (${bag.amount} UC) — report at Police HQ!`);
          }
        }
        if (input.wasPressed('KeyR') && !restingAtHome && homeZone.isInside(player.feet.x, player.feet.z) && lifeBackend.restEnergy) {
          restingAtHome = true;
          lifeBackend.restEnergy()
            .then((e) => hud.showToast(`Rested at home! Energy is now ${e}/100.`))
            .catch(() => hud.showToast('Rest cooldown active — try again in a moment.'))
            .finally(() => { restingAtHome = false; });
        }
        if (input.wasPressed('KeyC') && homeZone.isInside(player.feet.x, player.feet.z)) {
          document.exitPointerLock?.();
          phone.openApp('shop');
        }
        if (input.wasPressed('KeyP')) { document.exitPointerLock?.(); void phone.toggle(); }
        if (input.wasPressed('KeyM')) {
          const on = !settings.sound;
          hud.setSound(on);
          applySettings({ ...settings, sound: on });
          if (on) sound.ui('toggle');
          hud.showToast(t(on ? 'toast.soundOn' : 'toast.soundOff'));
        }
        // English-only UI (KeyL language toggle disabled)
        if (input.wasPressed('KeyV')) {
          player.thirdPerson = !player.thirdPerson;
          hud.setThirdPerson(player.thirdPerson);
        }
        for (const k of Object.keys(teleports)) if (input.wasPressed(`Digit${k}`)) teleport(k);
        const look = input.consumeLook();
        player.look(look.yaw, look.pitch);
      }
    } else {
      if (mode === 'map') {
        if (input.wasPressed('KeyN')) cityMap.close(false);
        if (input.wasPressed('KeyT')) openSky('map');
      } else if (mode === 'sky') {
        if (input.wasPressed('KeyT')) closeSky(false);
        if (input.wasPressed('KeyN')) openMap('sky');
      }
      input.consumeLook();
    }

    // Physics at a fixed 60 Hz.
    physics.update(dt, (fixedDt) => {
      driving.fixedStep(fixedDt, input, player);
      player.fixedStep(fixedDt, input);
      const feet = player.feet;
      for (const d of doors) d.step(fixedDt, feet);
    });

    if (driving.driving) {
      driving.update(gfx.camera, dt, physics.alpha, driveLook);
      const ro = driving.readout;
      const spec = driving.spec!;
      document.getElementById('drive-speed')!.textContent = num(Math.round(ro.kmh));
      document.getElementById('drive-gear')!.textContent = ro.gear === 0 ? t('car.gear.n') : ro.gear < 0 ? t('car.gear.r') : num(ro.gear);
      document.getElementById('drive-car-name')!.textContent = pick(spec.en, spec.bn);
      document.getElementById('drive-rpm')!.style.width = `${Math.round(ro.rpm * 100)}%`;
      document.getElementById('drive-boost')!.style.width = `${Math.round(ro.boost * 100)}%`;
      sound.setEngine(mode === 'playing', spec.engine, ro.rpm, ro.throttle, ro.slip);
    } else {
      driving.update(gfx.camera, dt, physics.alpha, { yaw: 0, pitch: 0 });
      player.updateCamera(gfx.camera, dt, physics.alpha);
      sound.setEngine(false, 'petrol', 0, 0, 0);
    }
    streamer.update(player.feet);
    for (const b of buildings) b.setVisitorFloor?.(b.floorAt(player.feet));
    layout.update(player.feet, dt);
    if (mode === 'sky') sky.update(dt, input, player.feet, player.yaw); // takes the camera from the walker
    sound.updateListener(gfx.camera);
    updateMarker(dt, elapsed);
    const feetNow = player.feet;
    if (gpsTarget) {
      const dist = Math.round(Math.hypot(gpsTarget.x - feetNow.x, gpsTarget.z - feetNow.z));
      if (dist <= 14) {
        hud.showToast(`Arrived at Plot ${gpsTarget.plotId} · ${gpsTarget.label}!`);
        gpsTarget = null;
        landmarks.clearGpsTarget();
        gpsEl.style.display = 'none';
      } else {
        gpsEl.textContent = `GPS · Plot ${gpsTarget.plotId} · ${gpsTarget.label} — ${dist} m`;
      }
    }
    landmarks.update(elapsed);
    carShowroom.update(elapsed);
    cashBags.update(elapsed);
    caseBeacon.update(elapsed);
    homeZone.update(elapsed, feetNow.x, feetNow.z);
    if (!shiftPaying && workZone.update(dt, elapsed, feetNow.x, feetNow.z) && lifeBackend.completeShift) {
      shiftPaying = true;
      lifeBackend.completeShift()
        .then((res) => hud.showToast(`Shift complete! +${res.paid} UC to bank (+${res.xpGain} XP).`))
        .catch(() => hud.showToast('Could not complete shift (check energy / job).'))
        .finally(() => { shiftPaying = false; });
    }
    if (presenceStarted) presence.updatePosition(feetNow.x, feetNow.y, feetNow.z, player.yaw);
    remotePlayers.update(dt, gfx.camera.position);
    crowd.update(dt, {
      x: feetNow.x,
      y: feetNow.y,
      z: feetNow.z,
      yaw: player.seat ? player.seat.yaw : player.yaw,
      speed: player.grounded ? player.speed : 0,
      visible: player.thirdPerson && !driving.driving && mode !== 'sky',
      sitting: !!player.seat,
    });
    park.update(elapsed);
    blinkServerLights(elapsed);
    tags.update(dt, gfx.camera.position, mode === 'playing' || mode === 'menu', lang());
    if (talking >= 0) {
      talkTime += dt;
      const a = crowd.agents[talking];
      if (talkTime > 9 || Math.hypot(a.x - feetNow.x, a.z - feetNow.z) > 6 || (mode !== 'playing' && mode !== 'menu')) endTalk();
    }

    // Products: proximity beacons + look-at highlight.
    const prevTarget = target;
    nearCar = mode === 'playing' && !driving.driving && driving.isNear(feetNow);
    target = mode === 'playing' && !driving.driving ? findTarget() : null;
    if (target && target !== prevTarget) sound.ui('hover');
    npc = mode === 'playing' && !driving.driving ? findPerson() : -1;
    seatTarget = mode === 'playing' && !driving.driving ? findSeat() : -1;
    station = mode === 'playing' && !driving.driving && !target && npc < 0 && seatTarget < 0 ? findStation() : null;
    plotLift = mode === 'playing' && !driving.driving && !target && npc < 0 && seatTarget < 0 && !station ? findPlotLift() : null;
    plotSign = mode === 'playing' && !driving.driving && !target && npc < 0 && seatTarget < 0 && !station && !plotLift ? findPlotSign() : null;
    if (mode === 'playing') trackFrame(dt);
    const camPos = gfx.camera.position;
    for (const d of displays) {
      const isTarget = !!targetObj && target === d.interactable;
      d.update(dt, elapsed, camPos.distanceTo(d.anchorWorld), isTarget);
    }

    if (mode === 'playing') miniMap.update(dt, pose());
    if (mode !== 'inspecting' && mode !== 'cart' && mode !== 'map' && mode !== 'garage') {
      const npcName = npc >= 0 && npc !== talking ? crowd.agents[npc].person : null;
      hud.setPrompt(
        nearCar && driving.spec ? t('car.prompt', { name: pick(driving.spec.en, driving.spec.bn) })
        : target ? target.prompt()
        : npcName ? t('prompt.talk', { name: pick(npcName.en, npcName.bn) })
        : seatTarget >= 0 ? t('prompt.sit')
        : station ? t('prompt.station', { what: station.typeId ? pick(typeById(station.typeId)!.en, typeById(station.typeId)!.bn) : t(`st.${station.id}`) })
        : plotLift ? t('ty.liftHere')
        : plotSign ? t('prompt.plotBook', { id: plotSign.id })
        : player.seat && mode === 'playing' ? t('prompt.stand')
        : null,
      );
      const loc = locate();
      hud.setLocation(loc.text, loc.accent);
      gfx.followShadow(mode === 'sky' ? new THREE.Vector3(sky.center.x, 0, sky.center.z) : player.feet);
      gfx.tick(elapsed);
      gfx.render();
    }
    inspector.update(dt);

    fpsAcc += dt;
    fpsFrames++;
    if (mode === 'playing' && autoQuality) {
      if (warmup > 0) warmup -= dt;
      else {
        slowTime = 1 / Math.max(dt, 1e-3) < 28 ? slowTime + dt : Math.max(0, slowTime - dt * 2);
        const next = lower[settings.quality];
        if (slowTime > 3 && next) {
          applySettings({ ...settings, quality: next, postFx: false });
          hud.setQuality(next);
          hud.showToast(t('toast.lowered', { q: t(next === 'medium' ? 'q.medium' : 'q.low') }));
          analytics.track('quality_auto', { to: next });
          slowTime = 0;
          warmup = 3;
        }
      }
    }
    if (fpsAcc > 0.5) {
      const info = gfx.renderer.info.render;
      hud.setStats(`${Math.round(fpsFrames / fpsAcc)} fps · ${info.calls} draws · ${settings.quality}`);
      fpsAcc = 0;
      fpsFrames = 0;
    }
  };

  setLoading(1, t('load.ready'));
  await nextFrame();
  hideLoading();
  gfx.renderer.setAnimationLoop(frame);
  void cacheForOffline();

  analytics.track('session_start', {
    quality: settings.quality,
    suggested: gpu.suggested,
    touch: input.touch,
    link: !!linked,
    referrer: document.referrer ? new URL(document.referrer).host : '',
    width: window.innerWidth,
    language: lang(),
  });

  // Deep link: ?product=<id> puts the visitor in front of that product with it open.
  const linkedShop = linked ? findProduct(linked) : null;
  const linkedIndex = linkedShop ? STORES.indexOf(linkedShop.store) : -1;
  // The shop may be far away and not built yet: build it first.
  const linkedDisplay = linkedIndex >= 0 ? streamer.ensure(linkedIndex).displays.find((d) => d.product.id === linked) : undefined;
  if (linkedDisplay) {
    const slot = DISPLAY_SLOTS[linkedDisplay.product.slot];
    const at = streamer.spawn(linkedIndex, slot.x, slot.floor ? UPPER_FLOOR_Y : 0, slot.z + 1.5, 0);
    player.teleport(at.pos, at.yaw);
    player.updateCamera(gfx.camera, 1, 1);
    trackZone(); // a shared link puts the visitor inside the store
    gfx.render(); // draw the store behind the inspector
    openInspector(linkedDisplay, 'link');
  } else {
    if (linked) setUrlProduct(null);
    setMode('menu');
  }

  // Expose a tiny debug handle (handy in the console).
  (window as unknown as { city: unknown }).city = { typed: { TypedBuilding, types: BUILDING_TYPES, mats }, gfx, physics, player, buildings, streamer, teleport, cart, analytics, sound, walkToScreen, layout, sky, cityMap, placeCard, goTo, openMap, openSky, plotById, crowd, talkTo, park, sitDown, backend, occupancy, centrePanel, refreshAll, centre, admin, bank, openCentre, driving, garage, openGarage, civic: { CIVIC, STATIONS }, plan: { JUNCTIONS, PLOTS, plotArrival } };

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      endZone();
      analytics.flush();
      sound.suspend();
    } else sound.resume();
  });
  window.addEventListener('pagehide', () => {
    endZone();
    analytics.dispose();
    sound.dispose();
    gfx.renderer.setAnimationLoop(null);
    input.dispose();
    street.dispose();
    layout.dispose();
    tags.dispose();
    park.dispose();
    centre.dispose();
    crowd.dispose();
    driving.dispose();
    mats.dispose();
    gfx.dispose();
    physics.dispose();
  });
}

boot().catch((err: unknown) => {
  console.error(err);
  setLoading(1, t('load.failed', { msg: err instanceof Error ? err.message : String(err) }));
});
