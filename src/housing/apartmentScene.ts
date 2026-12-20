/**
 * Draws a planned apartment building: per floor a slab, room floors, walls with door gaps, furniture, a
 * glass shell and unit labels. Each floor's furniture, walls and floors are three meshes with vertex
 * colours, so the whole 15-floor tower is a few dozen draw calls.
 */
import * as THREE from 'three';
import type { BuildingType } from '../economy/buildingTypes';
import { subtractRects } from '../world/geometry';
import { FLOOR_PITCH, WALL, layoutFor, type Rect } from '../world/typedLayout';
import { furnishCommon, furnishUnit, styleFor, type Style } from './apartmentFurnish';
import { MeshBuilder, addProp } from './apartmentGeometry';
import { DOOR_H, PART_T, planBuilding, type FloorPlan, type RoomKind, type Unit, type WallSeg } from './apartmentPlan';

export type ViewMode = 'cutaway' | 'isolate' | 'all';
export type ShellMode = 'glass' | 'solid' | 'off';

export interface ViewOptions { mode: ViewMode; floor: number; shell: ShellMode; roof: boolean; labels: boolean }

interface FloorView {
  plan: FloorPlan;
  group: THREE.Group;
  shell: THREE.Group;
  glass: THREE.Mesh;
  labels: THREE.Group;
}

export interface Built {
  type: BuildingType;
  group: THREE.Group;
  plans: FloorPlan[];
  floors: FloorView[];
  roof: THREE.Group;
  styles: Map<string, Style>;
  height: number;
  setView(o: ViewOptions): void;
  highlight(unit: Unit | null): void;
  dispose(): void;
}

const CONCRETE = 0xa9adb3;
const EPS = 1e-6;

const FAMILY_SHELL: Record<string, number> = { glass: 0x9ccbd6, brick: 0xb5654a, workshop: 0x7d8288, bazaar: 0xd9a441, eco: 0x7fae6b, mall: 0xc9ced6 };

function floorColor(kind: RoomKind, s: Style): number {
  switch (kind) {
    case 'living': return s.floorLiving;
    case 'bedroom':
    case 'master': return s.floorBed;
    case 'hall': return s.floorHall;
    default: return s.floorWet;
  }
}

function textSprite(text: string, sub: string): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 384;
  c.height = 96;
  const g = c.getContext('2d')!;
  g.fillStyle = 'rgba(15,23,42,0.82)';
  g.beginPath();
  g.roundRect(4, 4, 376, 88, 18);
  g.fill();
  g.fillStyle = '#fff';
  g.font = 'bold 34px system-ui, sans-serif';
  g.textAlign = 'center';
  g.fillText(text, 192, 42);
  g.fillStyle = '#9fb3c8';
  g.font = '24px system-ui, sans-serif';
  g.fillText(sub, 192, 76);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true });
  const sp = new THREE.Sprite(m);
  sp.scale.set(3.2, 0.8, 1);
  sp.renderOrder = 20;
  return sp;
}

/** Wall boxes for one segment: pieces between the gaps at full height, lintels over the gaps. */
export function addWall(mb: MeshBuilder, seg: WallSeg, ceil: number, color: number, lintel: number): void {
  const h = PART_T / 2;
  const pieces: [number, number][] = [];
  let cur = seg.a - h;
  for (const [g0, g1] of seg.gaps) {
    if (g0 - cur > EPS) pieces.push([cur, g0]);
    cur = g1;
  }
  if (seg.b + h - cur > EPS) pieces.push([cur, seg.b + h]);
  const put = (a: number, b: number, y0: number, hh: number, col: number) => {
    const len = b - a;
    const mid = (a + b) / 2;
    if (seg.axis === 'x') mb.box(mid, y0, seg.at, len, hh, PART_T, 0, col);
    else mb.box(seg.at, y0, mid, PART_T, hh, len, 0, col);
  };
  for (const [a, b] of pieces) put(a, b, 0, ceil, color);
  for (const [g0, g1] of seg.gaps) put(g0, g1, DOOR_H, ceil - DOOR_H, lintel);
}

export function onSolid(seg: WallSeg, solids: Rect[]): boolean {
  for (const r of solids) {
    const edges: [number, number, number][] =
      seg.axis === 'z' ? [[r.x0, r.z0, r.z1], [r.x1, r.z0, r.z1]] : [[r.z0, r.x0, r.x1], [r.z1, r.x0, r.x1]];
    for (const [at, a, b] of edges) {
      if (Math.abs(seg.at - at) > 0.05) continue;
      if (Math.min(b, seg.b) - Math.max(a, seg.a) > 0.5) return true;
    }
  }
  return false;
}

export function buildApartmentBuilding(type: BuildingType): Built {
  const layout = layoutFor(type);
  const plans = planBuilding(type);
  const styles = new Map<string, Style>();
  const root = new THREE.Group();
  root.name = `apartments-${type.id}`;
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];

  const matMain = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.02 });
  const matFloor = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.0 });
  const matShellSolid = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.05 });
  const matGlass = new THREE.MeshStandardMaterial({ color: 0xbfe3ee, transparent: true, opacity: 0.2, roughness: 0.1, metalness: 0.0, depthWrite: false, side: THREE.DoubleSide });
  const matGlassSolid = new THREE.MeshStandardMaterial({ color: 0x9fb8c4, roughness: 0.4, metalness: 0.1 });
  mats.push(matMain, matFloor, matShellSolid, matGlass, matGlassSolid);

  const shellCol = FAMILY_SHELL[type.family] ?? 0xb0b0b0;
  const fullRect: Rect = { x0: layout.x0, x1: layout.x1, z0: layout.zBack, z1: layout.zFront };
  const floors: FloorView[] = [];
  const unitById = new Map<string, { unit: Unit; view: FloorView }>();

  for (const plan of plans) {
    const f = plan.floor;
    const fg = new THREE.Group();
    fg.name = `floor-${f}`;
    fg.position.y = plan.y;
    const style0 = styleFor(type.family, `common${f}`, type.id);
    const slabB = new MeshBuilder();
    const finB = new MeshBuilder();
    const wallB = new MeshBuilder();
    const furB = new MeshBuilder();
    const shellB = new MeshBuilder();
    const glassB = new MeshBuilder();

    // Slab, with holes for stairs, lift and atrium.
    for (const r of subtractRects(fullRect, plan.holes)) slabB.box((r.x0 + r.x1) / 2, -0.3, (r.z0 + r.z1) / 2, r.x1 - r.x0, 0.3, r.z1 - r.z0, 0, CONCRETE);

    // Common floors.
    for (const c of plan.common) {
      const colour = c.kind === 'court' ? (f === 0 ? 0x7aa662 : style0.common) : c.kind === 'lobby' ? style0.common : style0.common;
      for (const r of subtractRects(c.rect, plan.holes)) {
        if (r.x1 - r.x0 < EPS || r.z1 - r.z0 < EPS) continue;
        finB.box((r.x0 + r.x1) / 2, 0, (r.z0 + r.z1) / 2, r.x1 - r.x0, 0.02, r.z1 - r.z0, 0, colour);
      }
      if (c.kind === 'corridor') {
        const r = c.rect;
        finB.box(0, 0.02, (r.z0 + r.z1) / 2, 0.9, 0.006, r.z1 - r.z0 - 0.4, 0, style0.carpet);
      }
    }

    // Walls and room floors per unit.
    const solids: Rect[] = [plan.interior, ...plan.cores.map((c) => c.rect)];
    const seen = new Set<string>();
    for (const u of plan.units) {
      const s = styleFor(type.family, u.id, type.id);
      styles.set(`${f}:${u.id}`, s);
      for (const rm of u.rooms) {
        const r = rm.rect;
        finB.box((r.x0 + r.x1) / 2, 0, (r.z0 + r.z1) / 2, r.x1 - r.x0, 0.02, r.z1 - r.z0, 0, floorColor(rm.kind, s));
      }
      for (const w of u.walls) {
        if (w.outline && onSolid(w, solids)) continue;
        const key = `${w.axis}|${w.at.toFixed(3)}|${w.a.toFixed(3)}|${w.b.toFixed(3)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        addWall(wallB, w, plan.ceil, s.wall, s.trim);
      }
      for (const d of u.doors) {
        // Door frames: dark posts each side of the gap.
        const T = PART_T + 0.04;
        for (const g of [d.g0, d.g1]) {
          if (d.axis === 'x') wallB.box(g, 0, d.at, 0.05, DOOR_H, T, 0, shade(s.trim, 0.55));
          else wallB.box(d.at, 0, g, T, DOOR_H, 0.05, 0, shade(s.trim, 0.55));
        }
        if (d.entry) {
          const wd = d.g1 - d.g0 - 0.06;
          if (d.axis === 'z') wallB.box(d.at + d.into[0] * wd / 2, 0.02, d.g0 + 0.04, wd, DOOR_H - 0.05, 0.04, 0, s.accent);
          else wallB.box(d.g0 + 0.04, 0.02, d.at + d.into[1] * wd / 2, 0.04, DOOR_H - 0.05, wd, 0, s.accent);
        }
      }
      for (const p of furnishUnit(u, s)) addProp(furB, p);
    }
    for (const p of furnishCommon(plan, style0)) addProp(furB, p);

    // Cores: stair tower and lift as solid shafts with a doorway.
    for (const c of plan.cores) {
      const r = c.rect;
      const col = c.kind === 'tower' ? 0xb7bcc3 : 0x9ea5ad;
      wallB.box((r.x0 + r.x1) / 2, 0, (r.z0 + r.z1) / 2, r.x1 - r.x0, plan.ceil, r.z1 - r.z0, 0, col);
      if (c.kind === 'tower') {
        const dw = layout.tower!.doorway;
        wallB.box((dw.x0 + dw.x1) / 2, 0, r.z1 + 0.012, dw.x1 - dw.x0, 2.2, 0.03, 0, 0x2b3037);
        wallB.box(r.x0 - 0.012, 0, (layout.tower!.sideDoor.z0 + layout.tower!.sideDoor.z1) / 2, 0.03, 2.2, layout.tower!.sideDoor.z1 - layout.tower!.sideDoor.z0, 0, 0x2b3037);
      } else {
        wallB.box((r.x0 + r.x1) / 2, 0, r.z1 + 0.012, 1.3, 2.2, 0.03, 0, 0xc7ccd2);
        wallB.box((r.x0 + r.x1) / 2, 2.25, r.z1 + 0.012, 1.4, 0.15, 0.03, 0, 0x2b3037);
      }
    }

    // Shell: outer walls in three bands (solid base, glass, solid spandrel) with mullions.
    const T = WALL;
    const entr = plan.entrance;
    const band = (x0: number, x1: number, z0: number, z1: number) => {
      const sx = x1 - x0;
      const sz = z1 - z0;
      shellB.box((x0 + x1) / 2, 0, (z0 + z1) / 2, sx, 0.9, sz, 0, shellCol);
      glassB.box((x0 + x1) / 2, 0.9, (z0 + z1) / 2, sx, plan.ceil - 1.3, sz, 0, 0xffffff);
      shellB.box((x0 + x1) / 2, plan.ceil - 0.4, (z0 + z1) / 2, sx, 0.4, sz, 0, shellCol);
    };
    const front: [number, number][] = entr ? [[layout.x0, entr.x0], [entr.x1, layout.x1]] : [[layout.x0, layout.x1]];
    for (const [a, b] of front) band(a, b, layout.zFront - T, layout.zFront);
    if (entr) {
      shellB.box((entr.x0 + entr.x1) / 2, 2.6, layout.zFront - T / 2, entr.x1 - entr.x0, plan.ceil - 2.6, T, 0, shellCol);
      shellB.box(entr.x0, 0, layout.zFront - T / 2, 0.12, 2.6, T + 0.04, 0, 0x2b3037);
      shellB.box(entr.x1, 0, layout.zFront - T / 2, 0.12, 2.6, T + 0.04, 0, 0x2b3037);
    }
    band(layout.x0, layout.x1, layout.zBack, layout.zBack + T);
    band(layout.x0, layout.x0 + T, layout.zBack + T, layout.zFront - T);
    band(layout.x1 - T, layout.x1, layout.zBack + T, layout.zFront - T);
    // Mullions.
    const mull = 0x30363d;
    for (let x = layout.x0 + 2.5; x < layout.x1 - 1; x += 2.5) {
      if (entr && x > entr.x0 - 0.2 && x < entr.x1 + 0.2) continue;
      shellB.box(x, 0.9, layout.zFront - T / 2, 0.08, plan.ceil - 1.3, T + 0.04, 0, mull);
      shellB.box(x, 0.9, layout.zBack + T / 2, 0.08, plan.ceil - 1.3, T + 0.04, 0, mull);
    }
    for (let z = layout.zBack + 2.5; z < layout.zFront - 1; z += 2.5) {
      shellB.box(layout.x0 + T / 2, 0.9, z, T + 0.04, plan.ceil - 1.3, 0.08, 0, mull);
      shellB.box(layout.x1 - T / 2, 0.9, z, T + 0.04, plan.ceil - 1.3, 0.08, 0, mull);
    }

    const mk = (b: MeshBuilder, m: THREE.Material, name: string, cast = true): THREE.Mesh | null => {
      if (b.empty) return null;
      const g = b.build();
      geos.push(g);
      const mesh = new THREE.Mesh(g, m);
      mesh.name = name;
      mesh.castShadow = cast;
      mesh.receiveShadow = true;
      return mesh;
    };
    for (const [b, m, n, cast] of [[slabB, matMain, 'slab', true], [finB, matFloor, 'floors', false], [wallB, matMain, 'walls', true], [furB, matMain, 'furniture', true]] as const) {
      const mesh = mk(b, m, n, cast);
      if (mesh) fg.add(mesh);
    }

    const shell = new THREE.Group();
    shell.name = 'shell';
    const sm = mk(shellB, matShellSolid, 'shell-solid');
    if (sm) shell.add(sm);
    const gm = mk(glassB, matGlass, 'shell-glass', false)!;
    gm.castShadow = false;
    gm.renderOrder = 5;
    shell.add(gm);
    fg.add(shell);

    // Labels.
    const labels = new THREE.Group();
    labels.name = 'labels';
    const view: FloorView = { plan, group: fg, shell, glass: gm, labels };
    for (const u of plan.units) {
      const d = u.doors.find((x) => x.entry)!;
      const mid = (d.g0 + d.g1) / 2;
      const x = d.axis === 'z' ? d.at - d.into[0] * 0.6 : mid;
      const z = d.axis === 'z' ? mid : d.at - d.into[1] * 0.6;
      const sp = textSprite(`${u.id} · ${u.cls}`, `${Math.round(u.area)} m² · ${u.beds} bed · ${u.baths} bath`);
      texs.push((sp.material as THREE.SpriteMaterial).map!);
      mats.push(sp.material);
      sp.position.set(x, 2.75, z);
      labels.add(sp);
      unitById.set(`${f}:${u.id}`, { unit: u, view });
    }
    for (const c of plan.cores) {
      const sp = textSprite(c.kind === 'tower' ? 'Stairs' : 'Lift', f === 0 ? 'Ground' : `Floor ${f}`);
      texs.push((sp.material as THREE.SpriteMaterial).map!);
      mats.push(sp.material);
      sp.position.set((c.rect.x0 + c.rect.x1) / 2, 2.9, c.rect.z1 + 0.8);
      sp.scale.set(2.2, 0.55, 1);
      labels.add(sp);
    }
    if (plan.lobby) {
      const sp = textSprite('Lobby', 'Reception · mail · lounge');
      texs.push((sp.material as THREE.SpriteMaterial).map!);
      mats.push(sp.material);
      sp.position.set(0, 3.0, (plan.lobby.z0 + plan.lobby.z1) / 2 - 0.5);
      labels.add(sp);
    }
    fg.add(labels);
    root.add(fg);
    floors.push(view);
  }

  // Roof.
  const roof = new THREE.Group();
  roof.name = 'roof';
  {
    const top = plans[plans.length - 1];
    const rb = new MeshBuilder();
    const y = top.y + top.ceil;
    rb.box((fullRect.x0 + fullRect.x1) / 2, y, (fullRect.z0 + fullRect.z1) / 2, fullRect.x1 - fullRect.x0, 0.3, fullRect.z1 - fullRect.z0, 0, 0x8d9299);
    const pw = 0.25;
    const ph = 0.9;
    rb.box((fullRect.x0 + fullRect.x1) / 2, y + 0.3, fullRect.z1 - pw / 2, fullRect.x1 - fullRect.x0, ph, pw, 0, shellCol);
    rb.box((fullRect.x0 + fullRect.x1) / 2, y + 0.3, fullRect.z0 + pw / 2, fullRect.x1 - fullRect.x0, ph, pw, 0, shellCol);
    rb.box(fullRect.x0 + pw / 2, y + 0.3, (fullRect.z0 + fullRect.z1) / 2, pw, ph, fullRect.z1 - fullRect.z0 - 2 * pw, 0, shellCol);
    rb.box(fullRect.x1 - pw / 2, y + 0.3, (fullRect.z0 + fullRect.z1) / 2, pw, ph, fullRect.z1 - fullRect.z0 - 2 * pw, 0, shellCol);
    // Water tanks and plant boxes.
    rb.box(fullRect.x0 + 3, y + 0.3, fullRect.z0 + 3, 1.6, 1.4, 1.6, 0, 0xcfd4da);
    rb.box(fullRect.x0 + 6, y + 0.3, fullRect.z0 + 3, 1.6, 1.4, 1.6, 0, 0xcfd4da);
    const g = rb.build();
    geos.push(g);
    const mesh = new THREE.Mesh(g, matMain);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    roof.add(mesh);
    root.add(roof);
  }

  // Selected-unit highlight.
  const hl = new THREE.Mesh(new THREE.BoxGeometry(1, 0.02, 1), new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.35, depthWrite: false }));
  geos.push(hl.geometry);
  mats.push(hl.material as THREE.Material);
  hl.visible = false;
  hl.renderOrder = 8;
  root.add(hl);

  const top = plans.length - 1;
  const built: Built = {
    type,
    group: root,
    plans,
    floors,
    roof,
    styles,
    height: plans[top].y + plans[top].ceil + 0.3,
    setView(o) {
      for (const v of floors) {
        const f = v.plan.floor;
        const visible = o.mode === 'all' ? true : o.mode === 'isolate' ? f === o.floor : f <= o.floor;
        v.group.visible = visible;
        v.shell.visible = o.shell !== 'off';
        v.glass.material = o.shell === 'solid' ? matGlassSolid : matGlass;
        v.glass.renderOrder = o.shell === 'solid' ? 0 : 5;
        v.labels.visible = o.labels && (o.mode === 'all' || f === o.floor);
      }
      roof.visible = o.roof && (o.mode === 'all' || (o.mode === 'cutaway' && o.floor === top));
    },
    highlight(unit) {
      if (!unit) { hl.visible = false; return; }
      const r = unit.rect;
      hl.visible = true;
      hl.scale.set(r.x1 - r.x0, 1, r.z1 - r.z0);
      hl.position.set((r.x0 + r.x1) / 2, plans[unit.floor].y + 0.035, (r.z0 + r.z1) / 2);
    },
    dispose() {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      texs.forEach((t) => t.dispose());
      root.removeFromParent();
    },
  };
  void unitById;
  void FLOOR_PITCH;
  return built;
}

function shade(hex: number, f: number): number {
  const r = Math.min(255, Math.round(((hex >> 16) & 255) * f));
  const g = Math.min(255, Math.round(((hex >> 8) & 255) * f));
  const b = Math.min(255, Math.round((hex & 255) * f));
  return (r << 16) | (g << 8) | b;
}
