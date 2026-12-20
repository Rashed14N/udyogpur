/**
 * The apartment viewer page: pick one of the 30 building types, a floor and a view, then orbit the cutaway
 * or walk through the decorated apartments in first person (walls block you; furniture does not).
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { FAMILIES } from '../economy/buildingTypes';
import { APARTMENT_TYPES, EXTRA_APARTMENT_TYPES, aptTypeById } from './aptCatalog';
import { FLOOR_PITCH } from '../world/typedLayout';
import { buildApartmentBuilding, type Built, type ShellMode, type ViewMode } from './apartmentScene';
import { PART_T, floorLabel, type Unit } from './apartmentPlan';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const q = new URLSearchParams(location.search);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9ec5e8);
scene.fog = new THREE.Fog(0x9ec5e8, 160, 420);
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 800);
const hemi = new THREE.HemisphereLight(0xdfeeff, 0x6b7280, 1.25);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff3dd, 2.2);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
scene.add(sun, sun.target);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshStandardMaterial({ color: 0x7c8a6b, roughness: 1 }));
ground.rotation.x = -Math.PI / 2;
ground.position.y = -0.31;
ground.receiveShadow = true;
scene.add(ground);

const orbit = new OrbitControls(camera, renderer.domElement);
orbit.enableDamping = true;
orbit.maxPolarAngle = Math.PI * 0.495;

let built: Built | null = null;
let floor = Math.max(0, Number(q.get('floor') ?? 0));
let selected: Unit | null = null;
let walking = false;

const state = { mode: 'cutaway' as ViewMode, shell: true, roof: true, labels: true };

function resize(): void {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// ------------------------------------------------------------------------------------------- UI

const typeSel = $<HTMLSelectElement>('type');
const addOpt = (og: HTMLElement, t: (typeof APARTMENT_TYPES)[number], label: string) => {
  const o = document.createElement('option');
  o.value = t.id;
  o.textContent = `${label} · ${t.floors} floor${t.floors > 1 ? 's' : ''} · ${t.footprint.w}×${t.footprint.d} m`;
  og.appendChild(o);
};
for (const f of FAMILIES) {
  const og = document.createElement('optgroup');
  og.label = f.en;
  for (const t of APARTMENT_TYPES.filter((x) => x.family === f.id && !EXTRA_APARTMENT_TYPES.includes(x))) {
    const o = document.createElement('option');
    o.value = t.id;
    o.textContent = `${f.en} ${t.model} · ${t.floors} floor${t.floors > 1 ? 's' : ''} · ${t.footprint.w}×${t.footprint.d} m`;
    og.appendChild(o);
  }
  typeSel.appendChild(og);
}
{
  const og = document.createElement('optgroup');
  og.label = 'New apartment buildings';
  for (const t of EXTRA_APARTMENT_TYPES) addOpt(og, t, t.en);
  typeSel.appendChild(og);
}

function applyView(): void {
  if (!built) return;
  const shell: ShellMode = state.shell ? 'glass' : 'off';
  built.setView({ mode: state.mode, floor, shell, roof: state.roof, labels: state.labels });
}

function renderFloorButtons(): void {
  const box = $('floors');
  box.innerHTML = '';
  if (!built) return;
  built.plans.forEach((p) => {
    const b = document.createElement('button');
    b.textContent = floorLabel(p.floor);
    b.className = p.floor === floor ? 'on' : '';
    b.onclick = () => setFloor(p.floor);
    box.appendChild(b);
  });
}

function renderUnits(): void {
  const box = $('units');
  box.innerHTML = '';
  if (!built) return;
  const plan = built.plans[floor];
  if (!plan.units.length) box.textContent = 'No apartments on this floor (lobby / shops / atrium).';
  for (const u of plan.units) {
    const b = document.createElement('button');
    b.className = selected === u ? 'on' : '';
    b.innerHTML = `<span>${u.id} · ${u.cls}</span><small>${Math.round(u.area)} m² · ${u.beds} bed</small>`;
    b.onclick = () => selectUnit(u);
    box.appendChild(b);
  }
}

function renderInfo(): void {
  if (!built) return;
  const t = built.type;
  const total = built.plans.reduce((n, p) => n + p.units.length, 0);
  $('info').textContent = `${t.floors} floors · ${total} apartments in total · ${built.plans[floor].units.length} on floor ${floorLabel(floor)}`;
}

function frame(): void {
  if (!built) return;
  const t = built.type;
  const h = built.height;
  const cz = -4 - t.footprint.d / 2 - 4;
  orbit.target.set(0, Math.min(h, floor * FLOOR_PITCH + 2), cz);
  const dist = Math.max(t.footprint.w, t.footprint.d, h) * 1.35 + 14;
  camera.position.set(dist * 0.55, floor * FLOOR_PITCH + dist * 0.55, cz + dist * 0.85);
  orbit.update();
  sun.position.set(60, 120, 40);
  sun.target.position.set(0, 0, cz);
  const e = Math.max(t.footprint.w, t.footprint.d) * 0.9 + 10;
  Object.assign(sun.shadow.camera, { left: -e, right: e, top: e, bottom: -e, near: 1, far: 400 });
  sun.shadow.camera.updateProjectionMatrix();
}

function load(id: string): void {
  built?.dispose();
  const t = aptTypeById(id) ?? APARTMENT_TYPES[0];
  built = buildApartmentBuilding(t);
  scene.add(built.group);
  floor = Math.min(floor, t.floors - 1);
  selected = null;
  typeSel.value = t.id;
  setWalk(false);
  applyView();
  renderFloorButtons();
  renderUnits();
  renderInfo();
  frame();
  history.replaceState(null, '', `?type=${t.id}&floor=${floor}`);
}

function setFloor(f: number): void {
  floor = f;
  selected = null;
  built?.highlight(null);
  applyView();
  renderFloorButtons();
  renderUnits();
  renderInfo();
  if (!walking) {
    orbit.target.y = Math.min(built!.height, f * FLOOR_PITCH + 2);
    orbit.update();
  } else enterUnit(built!.plans[floor].units[0] ?? null);
  history.replaceState(null, '', `?type=${built!.type.id}&floor=${floor}`);
}

function selectUnit(u: Unit): void {
  selected = u;
  built?.highlight(u);
  renderUnits();
  if (walking) { enterUnit(u); return; }
  const cx = (u.rect.x0 + u.rect.x1) / 2;
  const cz = (u.rect.z0 + u.rect.z1) / 2;
  const y = floor * FLOOR_PITCH;
  orbit.target.set(cx, y + 0.5, cz);
  camera.position.set(cx + 8, y + 16, cz + 14);
  orbit.update();
}

typeSel.onchange = () => { floor = 0; load(typeSel.value); };
$<HTMLSelectElement>('mode').onchange = (e) => { state.mode = (e.target as HTMLSelectElement).value as ViewMode; applyView(); };
$<HTMLInputElement>('shell').onchange = (e) => { state.shell = (e.target as HTMLInputElement).checked; applyView(); };
$<HTMLInputElement>('roof').onchange = (e) => { state.roof = (e.target as HTMLInputElement).checked; applyView(); };
$<HTMLInputElement>('labels').onchange = (e) => { state.labels = (e.target as HTMLInputElement).checked; applyView(); };
$('top').onclick = () => {
  setWalk(false);
  const t = built!.type;
  const cz = -4 - t.footprint.d / 2;
  orbit.target.set(0, floor * FLOOR_PITCH, cz);
  camera.position.set(0, floor * FLOOR_PITCH + Math.max(t.footprint.w, t.footprint.d) * 1.5 + 10, cz + 0.5);
  orbit.update();
};
$('iso').onclick = () => { setWalk(false); frame(); };
$('walk').onclick = () => setWalk(!walking);

// ------------------------------------------------------------------------------------- walking

const keys = new Set<string>();
let yaw = 0;
let pitch = 0;
const pos = new THREE.Vector3();
let walls: { x0: number; x1: number; z0: number; z1: number }[] = [];
const RADIUS = 0.25;

function wallBoxes(): void {
  walls = [];
  const plan = built!.plans[floor];
  const h = PART_T / 2;
  for (const u of plan.units) {
    for (const w of u.walls) {
      const edges: [number, number][] = [];
      let cur = w.a - h;
      for (const [g0, g1] of w.gaps) { if (g0 > cur) edges.push([cur, g0]); cur = g1; }
      edges.push([cur, w.b + h]);
      for (const [a, b] of edges) {
        if (b - a < 0.01) continue;
        walls.push(w.axis === 'x' ? { x0: a, x1: b, z0: w.at - h, z1: w.at + h } : { x0: w.at - h, x1: w.at + h, z0: a, z1: b });
      }
    }
  }
  for (const c of plan.cores) walls.push(c.rect);
  const i = plan.interior;
  walls.push({ x0: i.x0 - 1, x1: i.x0, z0: i.z0 - 1, z1: i.z1 + 1 }, { x0: i.x1, x1: i.x1 + 1, z0: i.z0 - 1, z1: i.z1 + 1 }, { x0: i.x0, x1: i.x1, z0: i.z0 - 1, z1: i.z0 }, { x0: i.x0, x1: i.x1, z0: i.z1, z1: i.z1 + 1 });
  for (const hole of plan.holes) walls.push(hole);
}

function enterUnit(u: Unit | null): void {
  if (!built) return;
  const plan = built.plans[floor];
  let x = 0;
  let z = plan.interior.z1 - 3;
  let face: [number, number] = [0, -1];
  if (u) {
    const d = u.doors.find((e) => e.entry)!;
    const mid = (d.g0 + d.g1) / 2;
    const into = d.into;
    x = d.axis === 'z' ? d.at + into[0] * 1.0 : mid;
    z = d.axis === 'z' ? mid : d.at + into[1] * 1.0;
    face = [into[0], into[1]];
    selected = u;
    built.highlight(u);
    renderUnits();
  } else if (plan.units[0]) return enterUnit(plan.units[0]);
  pos.set(x, floor * FLOOR_PITCH + 1.6, z);
  yaw = Math.atan2(-face[0], -face[1]);
  pitch = 0;
}

function setWalk(on: boolean): void {
  walking = on;
  orbit.enabled = !on;
  $('walk').className = on ? 'on' : '';
  $('hint').textContent = on ? 'Walk: W A S D move · drag to look · Shift run · Esc to leave' : 'Drag to orbit · scroll to zoom · right-drag to pan';
  if (on) {
    if (state.mode === 'all') { state.mode = 'cutaway'; $<HTMLSelectElement>('mode').value = 'cutaway'; applyView(); }
    wallBoxes();
    enterUnit(selected ?? built!.plans[floor].units[0] ?? null);
  } else if (built) frame();
}

addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLSelectElement) return;
  keys.add(e.code);
  if (e.code === 'Escape') setWalk(false);
});
addEventListener('keyup', (e) => keys.delete(e.code));
let dragging = false;
renderer.domElement.addEventListener('pointerdown', () => { dragging = true; });
addEventListener('pointerup', () => { dragging = false; });
addEventListener('pointermove', (e) => {
  if (!walking || !dragging) return;
  yaw -= e.movementX * 0.004;
  pitch = Math.max(-1.2, Math.min(1.2, pitch - e.movementY * 0.004));
});

function stepWalk(dt: number): void {
  const speed = (keys.has('ShiftLeft') ? 5 : 2.4) * dt;
  let fx = 0;
  let fz = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp')) fz -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) fz += 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) fx -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) fx += 1;
  if (fx || fz) {
    const l = Math.hypot(fx, fz);
    fx /= l;
    fz /= l;
    const s = Math.sin(yaw);
    const c = Math.cos(yaw);
    const dx = (fx * c + fz * s) * speed;
    const dz = (-fx * s + fz * c) * speed;
    for (const [mx, mz] of [[dx, 0], [0, dz]]) {
      const nx = pos.x + mx;
      const nz = pos.z + mz;
      if (!walls.some((w) => nx > w.x0 - RADIUS && nx < w.x1 + RADIUS && nz > w.z0 - RADIUS && nz < w.z1 + RADIUS)) { pos.x = nx; pos.z = nz; }
    }
  }
  camera.position.copy(pos);
  camera.rotation.set(pitch, yaw, 0, 'YXZ');
}

// --------------------------------------------------------------------------------------- loop

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.1);
  if (walking) stepWalk(dt);
  else orbit.update();
  renderer.render(scene, camera);
});

(window as unknown as { __apt: unknown }).__apt = { load, setFloor, get built() { return built; }, selectUnit, setWalk };

load(q.get('type') ?? 'glass-3');
const b0 = built as Built | null;
if (q.get('floor') && b0) setFloor(Math.min(floor, b0.type.floors - 1));
const wantUnit = q.get('unit');
if (wantUnit && b0) {
  const u = b0.plans[floor].units.find((x) => x.id === wantUnit);
  if (u) selectUnit(u);
}
