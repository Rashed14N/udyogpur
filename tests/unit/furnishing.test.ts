import { describe, expect, it } from 'vitest';
import { routeFurniture } from '../../src/economy/furnishing';
import { packFloor, type Packing } from '../../src/economy/roomPacker';
import type { RoomSpec } from '../../src/economy/rooms';
import type { ItemModel } from '../../src/economy/catalog';
import { BUILDING_TYPES } from '../../src/economy/buildingTypes';

const type = BUILDING_TYPES[0];
const pack = (rooms: RoomSpec[]): Packing => {
  const r = packFloor(type, 1, rooms);
  if (!r.ok) throw new Error('pack failed');
  return r.packing;
};
const inRoom = (p: Packing, kind: string, x: number, z: number) =>
  p.rooms.some((r) => r.spec.kind === kind && x >= r.rect.x0 && x <= r.rect.x1 && z >= r.rect.z0 && z <= r.rect.z1);

describe('routeFurniture', () => {
  it('a desk goes to an open or private office', () => {
    const p = pack([{ kind: 'open-office', size: 'L' }, { kind: 'lounge', size: 'M' }]);
    const [d] = routeFurniture(['desk'], p);
    expect(inRoom(p, 'open-office', d.x, d.z) || inRoom(p, 'private-office', d.x, d.z)).toBe(true);
  });
  it('a sofa goes to the lounge', () => {
    const p = pack([{ kind: 'open-office', size: 'L' }, { kind: 'lounge', size: 'M' }]);
    const [s] = routeFurniture(['sofa'], p);
    expect(inRoom(p, 'lounge', s.x, s.z)).toBe(true);
  });
  it('with no matching room an item goes to the open area, then to a storeroom', () => {
    const p = pack([{ kind: 'storeroom', size: 'M' }]);
    const open = p.spots('open');
    const out = routeFurniture(['sofa', 'plant'], p);
    expect([out[0].x, out[0].z]).toEqual(open[0]);
    const many = routeFurniture(Array(14).fill('plant') as ItemModel[], p);
    if (open.length < 14) expect(many.some((m) => inRoom(p, 'storeroom', m.x, m.z))).toBe(true);
  });
  it('no two items share a spot', () => {
    const p = pack([{ kind: 'open-office', size: 'L' }, { kind: 'meeting', size: 'M' }]);
    const out = routeFurniture(Array(14).fill('desk') as ItemModel[], p);
    expect(new Set(out.map((o) => `${o.x},${o.z}`)).size).toBe(out.length);
  });
  it('with no rooms at all the result is the open spots in order', () => {
    const p = pack([]);
    const out = routeFurniture(['desk', 'chair', 'sofa'], p);
    const open = p.spots('open');
    expect(out.map((o) => [o.x, o.z])).toEqual(open.slice(0, out.length));
  });
  it('at most 14 items', () => {
    const p = pack([{ kind: 'open-office', size: 'L' }]);
    expect(routeFurniture(Array(30).fill('desk') as ItemModel[], p).length).toBeLessThanOrEqual(14);
  });
});
