import { describe, expect, it } from 'vitest';
import { DISPLAY_SLOTS, STORES } from '../../src/config/storesConfig';

describe('store config', () => {
  it('has unique store and product ids', () => {
    const stores = STORES.map((s) => s.id);
    expect(new Set(stores).size).toBe(stores.length);
    const products = STORES.flatMap((s) => s.products.map((p) => p.id));
    expect(new Set(products).size).toBe(products.length);
  });
  it('gives each product its own display slot within a store', () => {
    for (const s of STORES) {
      const slots = s.products.map((p) => p.slot);
      expect(new Set(slots).size, s.id).toBe(slots.length);
      for (const slot of slots) expect(DISPLAY_SLOTS[slot], `${s.id}:${slot}`).toBeDefined();
    }
  });
  it('has Bangla text for every store and product, with matching spec counts', () => {
    for (const s of STORES) {
      expect(s.bn, s.id).toBeDefined();
      for (const p of s.products) {
        expect(p.bn, p.id).toBeDefined();
        expect(p.bn!.blurb.length, p.id).toBeGreaterThan(5);
        expect(p.bn!.specs.length, p.id).toBe(p.specs.length);
        expect(!!p.bn!.badge, `${p.id} badge`).toBe(!!p.badge);
      }
    }
  });
});
