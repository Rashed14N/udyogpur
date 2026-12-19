import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BUILDING, STREET } from '../../src/config/dimensions';
import { PLOTS } from '../../src/config/cityPlan';
import type { PlaceBuilding } from '../../src/world/building';
import { typeChanged } from '../../src/world/city';
import { CityStreamer, shopSlots } from '../../src/world/city';

describe('shop placement', () => {
  const slots = shopSlots();
  it('puts the first two shops across the street from each other', () => {
    expect(slots[0].origin.z).toBeLessThan(0);
    expect(slots[1].origin.z).toBeGreaterThan(0);
    expect(slots[0].origin.x).toBe(0);
    expect(slots[1].origin.x).toBe(0);
    expect(slots[0].rotY).toBe(0);
    expect(slots[1].rotY).toBeCloseTo(Math.PI);
  });
  it('keeps every shop on the street and none overlapping', () => {
    for (const a of slots) {
      expect(Math.abs(a.origin.x) + BUILDING.WIDTH / 2).toBeLessThanOrEqual(STREET.LENGTH / 2);
      for (const b of slots) {
        if (a === b || Math.sign(a.origin.z) !== Math.sign(b.origin.z)) continue;
        expect(Math.abs(a.origin.x - b.origin.x)).toBeGreaterThanOrEqual(BUILDING.WIDTH);
      }
    }
  });
});

describe('rented plots with their own building', () => {
  const plot = PLOTS.find((p) => p.id === 'N-01')!;
  const fake = (): PlaceBuilding & { gone: boolean } => {
    const b = {
      root: new THREE.Group(),
      doors: [],
      displays: [],
      pickables: [],
      store: { id: 'tenant-N-01' },
      gone: false,
      floorAt: () => null,
      toLocal: (v: THREE.Vector3) => v,
      spawn: () => ({ pos: new THREE.Vector3(), yaw: 0 }),
      dispose() {
        b.gone = true;
      },
      applyQuality() {},
    };
    return b as unknown as PlaceBuilding & { gone: boolean };
  };
  const streamer = () => new CityStreamer(new THREE.Scene(), {} as never, {} as never, () => {});

  it('builds a plot with the factory it was given', () => {
    const s = streamer();
    let made = 0;
    s.setTenant(plot, { id: 'tenant-N-01' } as never, undefined, () => (made++, fake()));
    const b = s.ensure(s.tenantIndex('N-01'));
    expect(made).toBe(1);
    expect(s.loaded).toContain(b);
  });

  it('rebuilds a standing plot in place: the old one goes, the new one is announced', () => {
    const s = streamer();
    const first = fake();
    s.setTenant(plot, { id: 'tenant-N-01' } as never, undefined, () => first);
    s.ensure(s.tenantIndex('N-01'));
    s.update(new THREE.Vector3(plot.frontX, 0, plot.frontZ)); // the visitor stands at the plot
    const unloaded: unknown[] = [];
    const rebuilt: string[] = [];
    s.onUnload = (b) => unloaded.push(b);
    s.onRebuilt = (id) => rebuilt.push(id);
    const second = fake();
    s.setTenant(plot, { id: 'tenant-N-01' } as never, undefined, () => second);
    expect(unloaded).toEqual([first]);
    expect(first.gone).toBe(true);
    expect(rebuilt).toEqual(['N-01']);
    expect(s.loaded).toEqual([second]);
  });

  it('takes a plot away without announcing a rebuild', () => {
    const s = streamer();
    const first = fake();
    s.setTenant(plot, { id: 'tenant-N-01' } as never, undefined, () => first);
    s.ensure(s.tenantIndex('N-01'));
    const rebuilt: string[] = [];
    s.onRebuilt = (id) => rebuilt.push(id);
    s.setTenant(plot, null);
    expect(first.gone).toBe(true);
    expect(rebuilt).toEqual([]);
    expect(s.loaded).toEqual([]);
  });

  it('hands over the old building with the new one, so a rebuild of the same type can leave visitors in place', () => {
    const s = streamer();
    const first = fake();
    s.setTenant(plot, { id: 'tenant-N-01' } as never, undefined, () => first);
    s.ensure(s.tenantIndex('N-01'));
    s.update(new THREE.Vector3(plot.frontX, 0, plot.frontZ));
    let seen: unknown[] = [];
    s.onRebuilt = (_id, b, old) => (seen = [b, old]);
    const second = fake();
    s.setTenant(plot, { id: 'tenant-N-01' } as never, undefined, () => second);
    expect(seen).toEqual([second, first]);
    expect(typeChanged({ type: { id: 'glass-2' } } as never, { type: { id: 'glass-2' } } as never)).toBe(false);
    expect(typeChanged({ type: { id: 'glass-2' } } as never, { type: { id: 'eco-2' } } as never)).toBe(true);
  });
});
