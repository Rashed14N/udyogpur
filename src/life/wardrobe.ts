/**
 * Stage 4: Clothing catalog, job uniforms, and wardrobe outfit rules.
 * Pure data and validation — shared by UI, LocalLifeBackend, and unit tests.
 */

export type WardrobeSlot = 'head' | 'top' | 'bottom' | 'shoes' | 'accessory';

export interface WardrobeItem {
  id: string;
  name: string;
  slot: WardrobeSlot;
  price: number;
  color: string;
  /** Optional job tag for work uniforms. */
  uniformFor?: string;
}

export type EquippedOutfit = Partial<Record<WardrobeSlot, string>>;

export const WARDROBE_ITEMS: readonly WardrobeItem[] = [
  // Tops
  { id: 'top_tee_teal', name: 'Classic Teal Tee', slot: 'top', price: 0, color: '#0f766e' },
  { id: 'top_shirt_white', name: 'Crisp Oxford Shirt', slot: 'top', price: 85, color: '#f8fafc' },
  { id: 'top_hoodie_slate', name: 'City Hoodie', slot: 'top', price: 120, color: '#334155' },
  { id: 'top_jacket_leather', name: 'Night Jacket', slot: 'top', price: 260, color: '#18181b' },
  { id: 'top_uniform_cashier', name: 'Cashier Apron', slot: 'top', price: 0, color: '#16a34a', uniformFor: 'cashier' },
  { id: 'top_uniform_police', name: 'Police Uniform', slot: 'top', price: 0, color: '#1e3a8a', uniformFor: 'police' },
  { id: 'top_uniform_doctor', name: 'Doctor Coat', slot: 'top', price: 0, color: '#f8fafc', uniformFor: 'doctor' },
  { id: 'top_uniform_nurse', name: 'Nurse Scrubs', slot: 'top', price: 0, color: '#06b6d4', uniformFor: 'nurse' },
  { id: 'top_uniform_cook', name: 'Chef Jacket', slot: 'top', price: 0, color: '#ea580c', uniformFor: 'cook' },
  { id: 'top_uniform_barista', name: 'Barista Apron', slot: 'top', price: 0, color: '#78350f', uniformFor: 'barista' },
  { id: 'top_uniform_mechanic', name: 'Mechanic Coverall', slot: 'top', price: 0, color: '#334155', uniformFor: 'mechanic' },
  { id: 'top_uniform_construction', name: 'Hi-Vis Safety Vest', slot: 'top', price: 0, color: '#facc15', uniformFor: 'construction' },
  { id: 'top_uniform_security', name: 'Security Jacket', slot: 'top', price: 0, color: '#0f172a', uniformFor: 'security_guard' },
  { id: 'top_uniform_delivery', name: 'Rider Jacket', slot: 'top', price: 0, color: '#0284c7', uniformFor: 'delivery_rider' },

  // Bottoms
  { id: 'bot_jeans_dark', name: 'Everyday Jeans', slot: 'bottom', price: 0, color: '#1e293b' },
  { id: 'bot_chinos_tan', name: 'Tan Chinos', slot: 'bottom', price: 95, color: '#c29b61' },
  { id: 'bot_trousers_navy', name: 'Formal Trousers', slot: 'bottom', price: 130, color: '#172554' },

  // Shoes
  { id: 'shoe_runner_white', name: 'Street Sneakers', slot: 'shoes', price: 0, color: '#e2e8f0' },
  { id: 'shoe_boots_brown', name: 'Leather Boots', slot: 'shoes', price: 160, color: '#78350f' },

  // Head
  { id: 'head_cap_black', name: 'City Cap', slot: 'head', price: 55, color: '#111827' },
  { id: 'head_police_cap', name: 'Police Cap', slot: 'head', price: 0, color: '#1e3a8a', uniformFor: 'police' },
  { id: 'head_hardhat', name: 'Safety Hardhat', slot: 'head', price: 0, color: '#facc15', uniformFor: 'construction' },
  { id: 'head_chef_hat', name: 'Chef Hat', slot: 'head', price: 0, color: '#f8fafc', uniformFor: 'cook' },

  // Accessories
  { id: 'acc_sunglasses', name: 'Aviator Shades', slot: 'accessory', price: 90, color: '#0f172a' },
  { id: 'acc_watch_gold', name: 'Gold Wristwatch', slot: 'accessory', price: 240, color: '#d4af37' },
];

export const FREE_STARTER_IDS: readonly string[] = WARDROBE_ITEMS.filter((i) => i.price === 0 && !i.uniformFor).map((i) => i.id);

/** Returns official uniform items unlocked for free in your Home Changing Room while holding this job. */
export const uniformsForJob = (jobId: string | null | undefined): WardrobeItem[] =>
  jobId ? WARDROBE_ITEMS.filter((i) => i.uniformFor === jobId) : [];

export const wardrobeItemById = (id: string): WardrobeItem | undefined => WARDROBE_ITEMS.find((i) => i.id === id);

export function canBuyWardrobeItem(
  itemId: string,
  ownedIds: readonly string[],
  bankBalance: number,
): { ok: true; item: WardrobeItem } | { ok: false; code: 'bad_input' | 'owned' | 'funds' } {
  const item = wardrobeItemById(itemId);
  if (!item) return { ok: false, code: 'bad_input' };
  if (ownedIds.includes(item.id)) return { ok: false, code: 'owned' };
  if (bankBalance < item.price) return { ok: false, code: 'funds' };
  return { ok: true, item };
}

export function equipWardrobeItem(
  outfit: EquippedOutfit,
  itemId: string,
  ownedIds: readonly string[],
): { ok: true; next: EquippedOutfit } | { ok: false; code: 'bad_input' | 'not_owned' } {
  const item = wardrobeItemById(itemId);
  if (!item) return { ok: false, code: 'bad_input' };
  if (!ownedIds.includes(item.id)) return { ok: false, code: 'not_owned' };
  return { ok: true, next: { ...outfit, [item.slot]: item.id } };
}
