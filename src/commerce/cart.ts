import { STORES, type ProductConfig, type StoreConfig } from '../config/storesConfig';

/**
 * Shopping bag kept in localStorage, so it survives reloads. Products are
 * referenced by id and resolved against storesConfig on every read, so a
 * price change in the config is reflected in an existing bag.
 */

export interface CartLine {
  productId: string;
  qty: number;
}

export interface ResolvedLine extends CartLine {
  store: StoreConfig;
  product: ProductConfig;
  unit: number;
  total: number;
}

export interface OrderDetails {
  name: string;
  phone: string;
  address: string;
  payment: 'cod' | 'bkash' | 'nagad';
}

export interface Order extends OrderDetails {
  id: string;
  createdAt: string;
  lines: { productId: string; name: string; store: string; qty: number; unit: number }[];
  subtotal: number;
}

const CART_KEY = 'virtual-city-cart-v1';
const ORDERS_KEY = 'virtual-city-orders-v1';
const MAX_QTY = 9;

/** "$1,299" → 1299 */
export const parsePrice = (price: string): number => Number(price.replace(/[^0-9.]/g, '')) || 0;
export const formatPrice = (n: number): string =>
  `$${n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;

export function findProduct(productId: string): { store: StoreConfig; product: ProductConfig } | null {
  for (const store of STORES) {
    const product = store.products.find((p) => p.id === productId);
    if (product) return { store, product };
  }
  return null;
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or blocked (private mode) — the bag still works for this visit */
  }
}

export class Cart {
  private lines: CartLine[];
  private readonly listeners = new Set<() => void>();

  constructor() {
    const saved = readJson<CartLine[]>(CART_KEY, []);
    this.lines = Array.isArray(saved)
      ? saved.filter((l) => l && typeof l.productId === 'string' && findProduct(l.productId)).map((l) => ({
          productId: l.productId,
          qty: Math.min(MAX_QTY, Math.max(1, Math.floor(Number(l.qty)) || 1)),
        }))
      : [];
  }

  onChange(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private commit(): void {
    writeJson(CART_KEY, this.lines);
    this.listeners.forEach((fn) => fn());
  }

  get count(): number {
    return this.lines.reduce((n, l) => n + l.qty, 0);
  }

  items(): ResolvedLine[] {
    const out: ResolvedLine[] = [];
    for (const l of this.lines) {
      const found = findProduct(l.productId);
      if (!found) continue;
      const unit = parsePrice(found.product.price);
      out.push({ ...l, ...found, unit, total: unit * l.qty });
    }
    return out;
  }

  get subtotal(): number {
    return this.items().reduce((s, l) => s + l.total, 0);
  }

  add(productId: string, qty = 1): void {
    if (!findProduct(productId)) return;
    const line = this.lines.find((l) => l.productId === productId);
    if (line) line.qty = Math.min(MAX_QTY, line.qty + qty);
    else this.lines.push({ productId, qty: Math.min(MAX_QTY, qty) });
    this.commit();
  }

  setQty(productId: string, qty: number): void {
    const line = this.lines.find((l) => l.productId === productId);
    if (!line) return;
    if (qty <= 0) this.lines = this.lines.filter((l) => l !== line);
    else line.qty = Math.min(MAX_QTY, qty);
    this.commit();
  }

  clear(): void {
    this.lines = [];
    this.commit();
  }

  /**
   * Places the order. Demo: stored locally only, no payment is taken.
   * Swap this body for a POST to a real order API (Shopify, WooCommerce,
   * or an own backend that starts a bKash / Nagad payment).
   */
  placeOrder(details: OrderDetails): Order {
    const lines = this.items();
    const order: Order = {
      ...details,
      id: `MS-${Date.now().toString(36).toUpperCase()}`,
      createdAt: new Date().toISOString(),
      lines: lines.map((l) => ({ productId: l.productId, name: l.product.name, store: l.store.brandName, qty: l.qty, unit: l.unit })),
      subtotal: lines.reduce((s, l) => s + l.total, 0),
    };
    const orders = readJson<Order[]>(ORDERS_KEY, []);
    writeJson(ORDERS_KEY, [...(Array.isArray(orders) ? orders : []), order].slice(-20));
    this.clear();
    return order;
  }
}
