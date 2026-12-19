import { beforeEach, describe, expect, it, vi } from 'vitest';

// A tiny localStorage so the cart can persist in Node.
const store = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
});

const { Cart, findProduct, formatPrice, parsePrice } = await import('../../src/commerce/cart');
const { STORES } = await import('../../src/config/storesConfig');

beforeEach(() => store.clear());

describe('prices', () => {
  it('parses "$1,299" and formats it back', () => {
    expect(parsePrice('$1,299')).toBe(1299);
    expect(parsePrice('$349')).toBe(349);
    expect(formatPrice(1299)).toBe('$1,299');
    expect(formatPrice(9.5)).toBe('$9.50');
  });
  it('every product in the config has a positive price', () => {
    for (const s of STORES) for (const p of s.products) expect(parsePrice(p.price), p.id).toBeGreaterThan(0);
  });
});

describe('Cart', () => {
  it('adds, merges lines and totals', () => {
    const c = new Cart();
    c.add('volta-pulse');
    c.add('volta-pulse');
    c.add('nord-runner');
    expect(c.count).toBe(3);
    expect(c.items()).toHaveLength(2);
    expect(c.subtotal).toBe(349 * 2 + 185);
  });
  it('ignores unknown products', () => {
    const c = new Cart();
    c.add('does-not-exist');
    expect(c.count).toBe(0);
  });
  it('caps a line at 9 and removes it at 0', () => {
    const c = new Cart();
    c.add('volta-pulse', 50);
    expect(c.count).toBe(9);
    c.setQty('volta-pulse', 0);
    expect(c.count).toBe(0);
  });
  it('survives a reload', () => {
    new Cart().add('volta-one');
    expect(new Cart().count).toBe(1);
  });
  it('drops lines of products that no longer exist, and survives corrupt storage', () => {
    store.set('virtual-city-cart-v1', JSON.stringify([{ productId: 'gone', qty: 2 }, { productId: 'volta-one', qty: 1 }]));
    expect(new Cart().count).toBe(1);
    store.set('virtual-city-cart-v1', '{not json');
    expect(new Cart().count).toBe(0);
  });
  it('placing an order empties the bag and stores the order without card data', () => {
    const c = new Cart();
    c.add('volta-pulse', 2);
    const order = c.placeOrder({ name: 'A', phone: '01700000000', address: 'Dhaka', payment: 'bkash' });
    expect(order.subtotal).toBe(698);
    expect(order.id).toMatch(/^MS-/);
    expect(c.count).toBe(0);
    const saved = JSON.parse(store.get('virtual-city-orders-v1')!);
    expect(saved).toHaveLength(1);
    expect(Object.keys(saved[0]).sort()).toEqual(['address', 'createdAt', 'id', 'lines', 'name', 'payment', 'phone', 'subtotal']);
  });
  it('findProduct resolves a product and its store', () => {
    expect(findProduct('nord-tote')?.store.id).toBe('nord');
    expect(findProduct('nope')).toBeNull();
  });
});
