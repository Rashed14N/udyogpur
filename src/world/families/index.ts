import * as THREE from 'three';
import type { FamilyId } from '../../economy/buildingTypes';
import type { Materials } from '../materials';
import { FLOOR_PITCH } from '../typedLayout';
import type { TypedCtx } from '../typedBuilding';
import { familyExterior } from './exterior';
import type { PartMaterial } from './kit';

export { familyExterior } from './exterior';
export type { ExtBox, Exterior, PartMaterial } from './kit';

/** The shared material for a part key (one per key, tinted by the startup's accent where the key says so). */
export function materialFor(key: PartMaterial, mats: Materials, accent: string): THREE.Material {
  switch (key) {
    case 'glass': return mats.glassPane('#e4f1f0');
    case 'dome': return mats.glassPane('#cfe9f3');
    case 'steel': return mats.darkMetal();
    case 'slab': return mats.concrete('#b9b7b1');
    case 'concrete': return mats.concrete('#9a9894');
    case 'stone': return mats.concrete('#cfc8ba');
    case 'brick': return mats.cladding('#a4553a');
    case 'plaster': return mats.plaster('#e8dcc6');
    case 'corrugated': return mats.matte('#8e969e', 0.55, 0.6);
    case 'awning': return mats.matte('#d9482b', 0.8);
    case 'timber': return mats.wood('#b98a5a');
    case 'green': return mats.matte('#3f8a3f', 0.9);
    case 'solar': return mats.matte('#1d2a44', 0.3, 0.6);
    case 'sign': return mats.emissive(accent, 1.4);
    case 'accent': return mats.matte(accent, 0.5);
  }
}

/** What every family adds to the shared shell: its exterior decorations, drawn once, merged with the facade. */
function exterior(c: TypedCtx): void {
  const accent = c.store.accentColor;
  const front = c.layout.zFront;
  for (const b of familyExterior(c.type, accent).boxes) {
    if (b.layer !== 'deco') continue;
    c.box('shell', b.size, [b.pos[0], b.pos[1], b.pos[2] + front], materialFor(b.m, c.mats, accent), b.solid, 2, b.rot);
  }
}

/** The Super Mall's inside: escalators up through the atrium, and the two named floors at the top. */
function mallInside(c: TypedCtx): void {
  const a = c.layout.atrium;
  if (!a) return;
  const F = c.type.floors;
  const steel = c.mats.matte('#aeb4ba', 0.35, 0.8);
  const belt = c.mats.matte('#23272c', 0.6, 0.3);
  const run = Math.min(a.z1 - a.z0 - 1.6, 6.5);
  const angle = Math.atan2(FLOOR_PITCH, run);
  const len = Math.hypot(run, FLOOR_PITCH);
  for (let f = 0; f < F - 1; f++) {
    const up = f % 2 === 0; // alternate the side so a visitor zig-zags upwards
    const x = up ? a.x0 + 1.1 : a.x1 - 1.1;
    const zMid = (a.z0 + a.z1) / 2;
    const rot: [number, number, number] = [up ? angle : -angle, 0, 0];
    const y = f * FLOOR_PITCH + FLOOR_PITCH / 2;
    c.box(f, [1.1, 0.16, len], [x, y, zMid], belt, false, 2, rot);
    for (const s of [-1, 1]) c.box(f, [0.06, 0.9, len], [x + s * 0.58, y + 0.5, zMid], steel, false, 2, rot);
  }
  // The top floor is the food court, the one below the cinema: a lit sign over the atrium on each.
  const sign = (floor: number, en: string, bn: string) => {
    if (floor < 1) return;
    const cv = document.createElement('canvas');
    cv.width = 1024;
    cv.height = 256;
    const g = cv.getContext('2d')!;
    g.fillStyle = '#10151c';
    g.fillRect(0, 0, 1024, 256);
    g.fillStyle = c.store.accentColor;
    g.fillRect(0, 238, 1024, 18);
    g.fillStyle = '#ffffff';
    g.textAlign = 'center';
    g.font = '700 96px "Segoe UI", system-ui, sans-serif';
    g.fillText(en, 512, 100);
    g.font = '600 80px "Noto Sans Bengali", "Nirmala UI", system-ui, sans-serif';
    g.fillText(bn, 512, 200);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    c.own(tex);
    const geo = new THREE.PlaneGeometry(4.8, 1.2);
    c.own(geo);
    const mat = new THREE.MeshStandardMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.9, roughness: 0.5 });
    c.own(mat);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set((a.x0 + a.x1) / 2, floor * FLOOR_PITCH + 2.7, a.z0 - 0.4);
    mesh.rotation.y = 0; // faces +z, towards the visitor at the front of the atrium
    c.group(floor).add(mesh);
  };
  sign(F - 1, 'FOOD COURT', 'ফুড কোর্ট');
  sign(F - 2, 'CINEMA', 'সিনেমা');
}

/** What each family adds to the shared typed-building shell. */
export const FAMILY_DECORATORS: Partial<Record<FamilyId, (c: TypedCtx) => void>> = {
  glass: exterior,
  brick: exterior,
  workshop: exterior,
  bazaar: exterior,
  eco: exterior,
  mall: (c) => {
    exterior(c);
    mallInside(c);
  },
};
