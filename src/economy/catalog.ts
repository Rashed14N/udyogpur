/**
 * Prices and the City Center market. Udyog Coin (UC) is a play coin: it cannot be bought, sold or
 * withdrawn. The same numbers are written into supabase/schema.sql (npm run db:sql), so the
 * database — not the page — decides what anything costs.
 */
import type { BuildingType } from './buildingTypes';

export const COIN = { en: 'UC', bn: 'ইউসি', nameEn: 'Udyog Coin', nameBn: 'উদ্যোগ কয়েন' } as const;

export const PRICES = {
  WELCOME: 10_000,
  DAILY: 500,
  /** Rent per month for one floor, before the type's multiplier. */
  FLOOR: 1_200,
  /** Rent per month for each floor of a whole building, before the type's multiplier. */
  WHOLE_PER_FLOOR: 1_000,
  /** Main Street places cost this many times more. */
  MAIN_STREET: 2,
} as const;

export const TERMS = [1, 6, 12] as const;
export type Term = (typeof TERMS)[number];

/** One floor of a building (0 = ground, up to 14), or all of it. */
export type Space = 'whole' | `floor:${number}`;
export const MAX_FLOORS = 15;

export const floorSpace = (n: number): Space => `floor:${n}`;
export const spaceFloor = (s: Space): number | null => (s === 'whole' ? null : Number(s.slice(6)));
/** True for 'whole' and 'floor:0' … 'floor:14'. */
export const isSpace = (s: string): s is Space => /^(whole|floor:([0-9]|1[0-4]))$/.test(s);
/** Every space of a building: its floors in order, then the whole building. */
export const spacesOf = (t: Pick<BuildingType, 'floors'>): Space[] => [...Array.from({ length: t.floors }, (_, i) => floorSpace(i)), 'whole'];

/** Monthly rent: a floor costs 1,200 x the type's multiplier; the whole building 1,000 x floors x multiplier; both double on Main Street. */
export const rentFor = (plot: { street: boolean }, type: BuildingType, space: Space): number =>
  Math.round((space === 'whole' ? PRICES.WHOLE_PER_FLOOR * type.floors : PRICES.FLOOR) * type.rentMultiplier * (plot.street ? PRICES.MAIN_STREET : 1));

/** What booking costs upfront: rent for the whole term plus one month's deposit. */
export function bookingCost(plot: { street: boolean }, type: BuildingType, space: Space, months: number): { rent: number; deposit: number; total: number } {
  const rent = rentFor(plot, type, space);
  return { rent, deposit: rent, total: rent * months + rent };
}

export type ItemKind = 'furniture' | 'tech' | 'service';
/** The procedural model a bought item shows as inside the startup's building. */
export type ItemModel = 'desk' | 'chair' | 'sofa' | 'shelf' | 'table' | 'plant' | 'board' | 'counter' | 'laptop' | 'pc' | 'router' | 'printer' | 'projector' | 'cctv' | 'tv' | 'rack';

export interface CatalogItem {
  id: string;
  kind: ItemKind;
  en: string;
  bn: string;
  vendorEn: string;
  vendorBn: string;
  price: number;
  model?: ItemModel;
}

const f = (id: string, en: string, bn: string, price: number, model: ItemModel, vendorEn: string, vendorBn: string): CatalogItem => ({ id, kind: 'furniture', en, bn, price, model, vendorEn, vendorBn });
const tc = (id: string, en: string, bn: string, price: number, model: ItemModel, vendorEn: string, vendorBn: string): CatalogItem => ({ id, kind: 'tech', en, bn, price, model, vendorEn, vendorBn });
const s = (id: string, en: string, bn: string, price: number, vendorEn: string, vendorBn: string): CatalogItem => ({ id, kind: 'service', en, bn, price, vendorEn, vendorBn });

/** Vendors are made-up local businesses. */
export const CATALOG: readonly CatalogItem[] = [
  f('desk', 'Work desk', 'কাজের ডেস্ক', 300, 'desk', 'Shegun Kath Furniture', 'সেগুন কাঠ ফার্নিচার'),
  f('chair', 'Office chair', 'অফিস চেয়ার', 150, 'chair', 'Shegun Kath Furniture', 'সেগুন কাঠ ফার্নিচার'),
  f('sofa', 'Lounge sofa', 'লাউঞ্জ সোফা', 700, 'sofa', 'Aram Home', 'আরাম হোম'),
  f('shelf', 'Bookshelf', 'বইয়ের তাক', 250, 'shelf', 'Aram Home', 'আরাম হোম'),
  f('table', 'Meeting table', 'মিটিং টেবিল', 900, 'table', 'Shegun Kath Furniture', 'সেগুন কাঠ ফার্নিচার'),
  f('plant', 'Office plant', 'অফিসের গাছ', 80, 'plant', 'Sabuj Nursery', 'সবুজ নার্সারি'),
  f('board', 'Whiteboard', 'হোয়াইটবোর্ড', 120, 'board', 'Kagoj Kolom Stationers', 'কাগজ কলম স্টেশনার্স'),
  f('counter', 'Reception counter', 'রিসেপশন কাউন্টার', 1_100, 'counter', 'Aram Home', 'আরাম হোম'),
  tc('laptop', 'Laptop', 'ল্যাপটপ', 1_200, 'laptop', 'Bijli Tech Bazar', 'বিজলি টেক বাজার'),
  tc('pc', 'Desktop PC', 'ডেস্কটপ পিসি', 1_000, 'pc', 'Bijli Tech Bazar', 'বিজলি টেক বাজার'),
  tc('router', 'Wi-Fi router', 'ওয়াই-ফাই রাউটার', 90, 'router', 'Jaal Net Shop', 'জাল নেট শপ'),
  tc('printer', 'Printer', 'প্রিন্টার', 350, 'printer', 'Bijli Tech Bazar', 'বিজলি টেক বাজার'),
  tc('projector', 'Projector', 'প্রজেক্টর', 800, 'projector', 'Pordar Electronics', 'পর্দা ইলেকট্রনিক্স'),
  tc('cctv', 'CCTV kit', 'সিসিটিভি কিট', 600, 'cctv', 'Pahara Security Tech', 'পাহারা সিকিউরিটি টেক'),
  tc('tv', 'Smart TV', 'স্মার্ট টিভি', 950, 'tv', 'Pordar Electronics', 'পর্দা ইলেকট্রনিক্স'),
  tc('rack', 'Server rack', 'সার্ভার র‍্যাক', 1_500, 'rack', 'Jaal Net Shop', 'জাল নেট শপ'),
  s('internet', 'Internet setup', 'ইন্টারনেট সংযোগ', 300, 'Jaal Net Shop', 'জাল নেট শপ'),
  s('cleaning', 'Office cleaning', 'অফিস পরিষ্কার', 150, 'Jhakjhake Cleaners', 'ঝকঝকে ক্লিনার্স'),
  s('accountant', 'Accountant (half day)', 'হিসাবরক্ষক (আধা দিন)', 500, 'Hisab Nikash Associates', 'হিসাব নিকাশ অ্যাসোসিয়েটস'),
  s('interior', 'Interior design visit', 'ইন্টেরিয়র ডিজাইন ভিজিট', 900, 'Ghor Sajao Studio', 'ঘর সাজাও স্টুডিও'),
  s('licence', 'Trade-licence help', 'ট্রেড লাইসেন্স সহায়তা', 400, 'Kagoj Potro Consultancy', 'কাগজপত্র কনসালটেন্সি'),
  s('branding', 'Logo & branding', 'লোগো ও ব্র্যান্ডিং', 700, 'Rong Tuli Design', 'রংতুলি ডিজাইন'),
  s('guard', 'Security guard (a day)', 'নিরাপত্তা প্রহরী (এক দিন)', 250, 'Pahara Security Tech', 'পাহারা সিকিউরিটি টেক'),
  s('photo', 'Photographer', 'ফটোগ্রাফার', 450, 'Click Bangla Studio', 'ক্লিক বাংলা স্টুডিও'),
];

export const itemById = (id: string): CatalogItem | undefined => CATALOG.find((i) => i.id === id);

/** A service can be booked for one of these times on each of the next SERVICE_DAYS days. */
export const SERVICE_SLOTS = ['10:00', '12:00', '14:00', '16:00'] as const;
export const SERVICE_DAYS = 14;
export const MAX_QTY = 10;

/** Text limits checked by the page and again by the database. */
export const LIMITS = { NAME: 40, FOUNDER: 40, SECTOR: 30, MONOGRAM: 2 } as const;

export const SECTORS = [
  { id: 'tech', en: 'Tech & software', bn: 'প্রযুক্তি ও সফটওয়্যার' },
  { id: 'food', en: 'Food & drinks', bn: 'খাবার ও পানীয়' },
  { id: 'fashion', en: 'Fashion & crafts', bn: 'ফ্যাশন ও কারুশিল্প' },
  { id: 'agri', en: 'Agriculture', bn: 'কৃষি' },
  { id: 'health', en: 'Health', bn: 'স্বাস্থ্য' },
  { id: 'edu', en: 'Education', bn: 'শিক্ষা' },
  { id: 'finance', en: 'Finance', bn: 'অর্থ' },
  { id: 'services', en: 'Services', bn: 'সেবা' },
] as const;
