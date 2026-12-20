import { describe, expect, it } from 'vitest';
import { BUILDING_TYPES } from '../../src/economy/buildingTypes';
import { ROOM_KINDS, type RoomKind, type RoomSize } from '../../src/economy/rooms';
import { packFloor, type PlacedRoom } from '../../src/economy/roomPacker';
import { PROP_SIZE, fitoutFor, type Prop } from '../../src/world/roomFitout';
import { PARTITION } from '../../src/world/typedLayout';

const KINDS = ROOM_KINDS.map((k) => k.id);
const SIZES: RoomSize[] = ['S', 'M', 'L'];
const EPS = 1e-6;

/** Every kind in every size, placed by the packer (a pair, so one left and one right of the corridor). */
function rooms(): PlacedRoom[] {
  const out: PlacedRoom[] = [];
  for (const kind of KINDS) {
    for (const size of SIZES) {
      const type = BUILDING_TYPES.find((t) => t.floors > 1 && packFloor(t, 1, [{ kind, size }, { kind, size }]).ok);
      if (!type) throw new Error(`no type packs two ${kind} ${size}`);
      const r = packFloor(type, 1, [{ kind, size }, { kind, size }]);
      if (r.ok) out.push(...r.packing.rooms);
    }
  }
  return out;
}
const ALL = rooms();

/** A prop's floor footprint: its width and depth, swapped when it is turned a quarter, times its scale. */
function footprint(p: Prop) {
  const [w, , d] = PROP_SIZE[p.kind];
  const s = p.scale ?? 1;
  const quarter = Math.abs(Math.sin(p.yaw)) > 0.5;
  const ex = ((quarter ? d : w) * s) / 2;
  const ez = ((quarter ? w : d) * s) / 2;
  return { x0: p.x - ex, x1: p.x + ex, z0: p.z - ez, z1: p.z + ez };
}

const of = (props: Prop[], kind: Prop['kind']) => props.filter((p) => p.kind === kind);

describe('fitoutFor', () => {
  it('covers every kind in every size, on both sides of the corridor', () => {
    for (const kind of KINDS) for (const size of SIZES) for (const side of ['left', 'right']) {
      expect(ALL.some((r) => r.spec.kind === kind && r.spec.size === size && r.side === side), `${kind} ${size} ${side}`).toBe(true);
    }
  });

  it('every room kind gets at least one prop', () => {
    for (const room of ALL) expect(fitoutFor(room, `P:1:${room.index}`).length, `${room.spec.kind} ${room.spec.size}`).toBeGreaterThan(0);
  });

  it('the same seed gives the same props, a different seed may differ', () => {
    for (const room of ALL) expect(fitoutFor(room, 'N-07:2:3')).toEqual(fitoutFor(room, 'N-07:2:3'));
    let differs = 0;
    for (const room of ALL) {
      const a = JSON.stringify(fitoutFor(room, 'A:0:0'));
      if (Array.from({ length: 12 }, (_, i) => JSON.stringify(fitoutFor(room, `S${i}:1:${room.index}`))).some((b) => b !== a)) differs++;
    }
    expect(differs).toBeGreaterThan(ALL.length / 2);
  });

  it('props stay inside their room and at least 0.3 m from its walls and 1 m from the door gap', () => {
    for (const room of ALL) {
      for (const seed of ['a', 'b', 'c', 'd', 'e', 'f']) {
        const r = room.rect;
        const m = PARTITION + 0.3; // the wall's inner face, then 0.3 m clear
        for (const p of fitoutFor(room, seed)) {
          const f = footprint(p);
          const what = `${room.spec.kind} ${room.spec.size} ${room.side} ${p.kind} ${JSON.stringify(f)}`;
          expect(f.x0 >= r.x0 + m - EPS && f.x1 <= r.x1 - m + EPS && f.z0 >= r.z0 + m - EPS && f.z1 <= r.z1 - m + EPS, what).toBe(true);
          // The door gap: a segment on the corridor-side edge of the rect, DOOR_W wide.
          const dx = room.side === 'left' ? r.x1 - f.x1 : f.x0 - r.x0;
          const dz = Math.max(0, f.z0 - (room.door.z + 0.5), room.door.z - 0.5 - f.z1);
          expect(Math.hypot(dx, dz), what).toBeGreaterThanOrEqual(1 - EPS);
        }
      }
    }
  });

  it('standing props do not overlap each other', () => {
    const flat = new Set<Prop['kind']>(['rug', 'sink', 'kettle', 'mirror']);
    for (const room of ALL) {
      const solid = fitoutFor(room, 'x').filter((p) => !flat.has(p.kind)).map(footprint);
      for (let i = 0; i < solid.length; i++) for (let j = i + 1; j < solid.length; j++) {
        const a = solid[i];
        const b = solid[j];
        expect(a.x0 < b.x1 - EPS && b.x0 < a.x1 - EPS && a.z0 < b.z1 - EPS && b.z0 < a.z1 - EPS, `${room.spec.kind} ${room.spec.size}`).toBe(false);
      }
    }
  });

  it('a meeting room has a table, at least 4 chairs and a screen', () => {
    for (const room of ALL.filter((r) => r.spec.kind === 'meeting')) {
      const p = fitoutFor(room, 'm');
      expect(of(p, 'table').length).toBe(1);
      expect(of(p, 'chair').length).toBeGreaterThanOrEqual(4);
      expect(of(p, 'screen').length).toBe(1);
    }
  });

  it('a server room has at least 2 racks', () => {
    for (const room of ALL.filter((r) => r.spec.kind === 'server')) expect(of(fitoutFor(room, 's'), 'rack').length).toBeGreaterThanOrEqual(2);
  });

  it('each kind has its defining props', () => {
    const want: Record<RoomKind, Prop['kind'][]> = {
      'open-office': ['desk', 'chair'],
      'private-office': ['desk', 'chair'],
      meeting: ['table', 'chair', 'screen'],
      reception: ['reception-desk', 'logo-wall'],
      pantry: ['counter', 'sink', 'fridge', 'kettle'],
      lounge: ['sofa', 'rug', 'plant', 'lamp'],
      lab: ['shelf'],
      storeroom: ['shelf'],
      server: ['rack'],
      washroom: ['basin', 'mirror', 'cubicle'],
      prayer: ['prayer-mat', 'shoe-rack'],
      showroom: ['plinth'],
    };
    for (const room of ALL) {
      const kinds = new Set(fitoutFor(room, 'k').map((p) => p.kind));
      for (const k of want[room.spec.kind]) expect(kinds.has(k), `${room.spec.kind} ${room.spec.size} lacks ${k}`).toBe(true);
    }
  });

  it('decorates with wall art, corner plants and rugs somewhere', () => {
    const all = ALL.flatMap((room) => ['a', 'b', 'c'].flatMap((s) => fitoutFor(room, s)));
    for (const k of ['art', 'plant', 'rug'] as const) expect(all.some((p) => p.kind === k)).toBe(true);
  });
});

describe('buildFitout', () => {
  it('draws one InstancedMesh per prop kind, rack lights in one shared material, and owns what it makes', async () => {
    const THREE = await import('three');
    const { RACK_LIGHTS, blinkServerLights, buildFitout } = await import('../../src/world/rooms3d');
    const type = BUILDING_TYPES.find((t) => t.floors > 1 && packFloor(t, 1, [{ kind: 'server', size: 'M' }, { kind: 'meeting', size: 'M' }, { kind: 'server', size: 'S' }]).ok)!;
    const r = packFloor(type, 1, [{ kind: 'server', size: 'M' }, { kind: 'meeting', size: 'M' }, { kind: 'server', size: 'S' }]);
    if (!r.ok) throw new Error('pack failed');
    const group = new THREE.Group();
    const owned: { dispose(): void }[] = [];
    buildFitout(group, r.packing, 4, 'P:1', '#ff6600', (x) => void owned.push(x));
    const meshes = group.children.filter((o): o is InstanceType<typeof THREE.InstancedMesh> => (o as InstanceType<typeof THREE.InstancedMesh>).isInstancedMesh);
    const want = new Map<string, number>();
    for (const room of r.packing.rooms) for (const p of fitoutFor(room, `P:1:${room.index}`)) want.set(p.kind, (want.get(p.kind) ?? 0) + 1);
    expect(meshes.length).toBe(want.size);
    expect(new Set(meshes.map((m) => m.name)).size).toBe(meshes.length);
    for (const m of meshes) expect(m.count).toBe(want.get(m.name.replace('prop-', '')));
    const racks = meshes.filter((m) => m.name === 'prop-rack');
    expect(racks.length).toBe(1);
    expect((racks[0].material as unknown[])[1]).toBe(RACK_LIGHTS);
    // Every mesh and its geometry is handed to the disposal list.
    for (const m of meshes) expect(owned.includes(m) && owned.includes(m.geometry)).toBe(true);
    const seen = new Set<number>();
    for (let t = 0; t < 4; t += 0.2) {
      blinkServerLights(t);
      seen.add(RACK_LIGHTS.emissiveIntensity);
    }
    expect(seen.size).toBeGreaterThan(1);
  });
});
