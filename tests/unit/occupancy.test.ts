import type { Space } from '../../src/economy/catalog';
import { describe, expect, it } from 'vitest';
import { occupantOf, plotById } from '../../src/config/cityPlan';
import { Occupancy } from '../../src/economy/occupancy';
import type { PublicState } from '../../src/net/types';

const startup = (id: string, name: string) => ({ id, nameEn: name, nameBn: '', sector: 'tech', founder: 'F', colour: '#336699', monogram: name[0], createdAt: '2026-12-18' });
const booking = (id: string, startupId: string, plotId: string, space: Space, ends = '2027-01-18') => ({ id, startupId, plotId, space, starts: '2026-12-18', ends, rent: 1200, deposit: 1200, agreementNo: `UCC-${id}` });

describe('Occupancy (bookings → plots)', () => {
  it('marks rented plots occupied, shows a free floor, frees them again', () => {
    const o = new Occupancy();
    const state: PublicState = {
      startups: [startup('a', 'Alpha'), startup('b', 'Beta')],
      bookings: [booking('1', 'a', 'N-11', 'whole'), booking('2', 'b', 'N-12', 'floor:1')],
      orders: [{ id: 'o', startupId: 'a', itemId: 'desk', qty: 3, price: 300, createdAt: '2026-12-18T01:00:00Z' }],
      services: [],
      designs: [],
      today: '2026-12-18',
    };
    const changed = o.apply(state);
    expect([...changed].sort()).toEqual(['N-11', 'N-12']);
    expect(plotById('N-11')!.status).toBe('occupied');
    expect(occupantOf(plotById('N-11')!)).toMatchObject({ name: 'Alpha', freeFloor: false });
    expect(occupantOf(plotById('N-12')!)).toMatchObject({ name: 'Beta', freeFloor: true });
    expect(o.freeSpaces(plotById('N-12')!)).toEqual({ floors: [true, false], whole: false });
    expect(o.tenants.get('N-11')!.furniture.flat()).toHaveLength(3);

    // Same state again: nothing to rebuild. Then the term ends: free for everyone.
    expect(o.apply(state).size).toBe(0);
    const later = { ...state, today: '2027-01-18' };
    expect([...o.apply(later)].sort()).toEqual(['N-11', 'N-12']);
    expect(plotById('N-11')!.status).toBe('available');
    expect(occupantOf(plotById('N-11')!)).toBeNull();
  });

  it('never lets a booking take over a shop plot', () => {
    const o = new Occupancy();
    const shop = 'C-01';
    o.apply({ startups: [startup('a', 'Alpha')], bookings: [booking('1', 'a', shop, 'whole')], orders: [], services: [], designs: [], today: '2026-12-18' });
    expect(plotById(shop)!.tenants).toBeUndefined();
    expect(o.freeSpaces(plotById(shop)!)).toEqual({ floors: [false, false], whole: false });
  });

  it('gives a floor:0 and a floor:1 booking two tenants and a full plot', () => {
    const o = new Occupancy();
    o.apply({ startups: [startup('a', 'Alpha'), startup('b', 'Beta')], bookings: [booking('1', 'a', 'N-13', 'floor:0'), booking('2', 'b', 'N-13', 'floor:1')], orders: [], services: [], designs: [], today: '2026-12-18' });
    const v = o.tenants.get('N-13')!;
    expect(v.tenants.floors.map((x) => x?.name)).toEqual(['Alpha', 'Beta']);
    expect(o.freeSpaces(plotById('N-13')!)).toEqual({ floors: [false, false], whole: false });
    expect(occupantOf(plotById('N-13')!)).toMatchObject({ name: 'Alpha · Beta', freeFloor: false });
  });

  it('splits the furniture of a whole booking across the floors of the type', () => {
    const o = new Occupancy();
    o.apply({ startups: [startup('a', 'Alpha')], bookings: [booking('1', 'a', 'N-14', 'whole')], orders: [{ id: 'o', startupId: 'a', itemId: 'desk', qty: 4, price: 1200, createdAt: '2026-12-18' }], services: [], designs: [], today: '2026-12-18' });
    const v = o.tenants.get('N-14')!;
    expect(v.furniture.length).toBe(2);
    expect(v.furniture.map((f) => f.length)).toEqual([2, 2]);
    expect(v.type.id).toBe('glass-2');
  });

  it('reads a plot with a design as that type, and the key changes with the type', () => {
    const o = new Occupancy();
    const base = { startups: [startup('a', 'Alpha')], bookings: [booking('1', 'a', 'N-15', 'floor:0')], orders: [], services: [], today: '2026-12-18' };
    o.apply({ ...base, designs: [] });
    const first = o.tenants.get('N-15')!;
    expect(first.type.id).toBe('glass-2');
    expect(first.tenants.floors.length).toBe(2);
    const changed = o.apply({ ...base, designs: [{ plotId: 'N-15', typeId: 'mall-5' }] });
    expect([...changed]).toEqual(['N-15']);
    const now = o.tenants.get('N-15')!;
    expect(now.type.id).toBe('mall-5');
    expect(now.tenants.floors.length).toBe(15);
    expect(now.furniture.length).toBe(15);
    expect(now.key).not.toBe(first.key);
    expect(plotById('N-15')!.typeId).toBe('mall-5');
    expect(o.freeSpaces(plotById('N-15')!).floors.filter(Boolean).length).toBe(14);
    o.apply({ ...base, designs: [] });
    expect(plotById('N-15')!.typeId).toBeUndefined();
  });
  describe('room plans', () => {
    const base = (plans: PublicState['plans']): PublicState => ({ startups: [startup('a', 'Alpha')], bookings: [booking('1', 'a', 'N-15', 'floor:0')], orders: [], services: [], designs: [], plans, today: '2026-12-18' });
    const rooms = [{ kind: 'meeting' as const, size: 'S' as const }];

    it('a saved plan appears in the view\'s plans for that floor', () => {
      const o = new Occupancy();
      o.apply(base([{ plotId: 'N-15', floor: 0, rooms }]));
      const v = o.tenants.get('N-15')!;
      expect(v.plans).toEqual([rooms, []]);
      expect(v.plans.length).toBe(v.type.floors);
    });

    it('saving or changing a plan changes the key and reports the plot as changed', () => {
      const o = new Occupancy();
      expect([...o.apply(base([]))]).toEqual(['N-15']);
      expect([...o.apply(base([{ plotId: 'N-15', floor: 0, rooms }]))]).toEqual(['N-15']);
      expect(o.apply(base([{ plotId: 'N-15', floor: 0, rooms }])).size).toBe(0);
      expect([...o.apply(base([{ plotId: 'N-15', floor: 0, rooms: [{ kind: 'meeting', size: 'M' }] }]))]).toEqual(['N-15']);
    });

    it('a plan on a floor with no tenant is ignored', () => {
      const o = new Occupancy();
      const changed = o.apply(base([{ plotId: 'N-15', floor: 1, rooms }, { plotId: 'N-15', floor: 9, rooms }]));
      expect(o.tenants.get('N-15')!.plans).toEqual([[], []]);
      expect([...changed]).toEqual(['N-15']);
      expect(o.apply(base([])).size).toBe(0);
    });
  });
});
