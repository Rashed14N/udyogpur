/**
 * Data-driven store branding. Add a brand here and the city builds it —
 * no geometry code changes needed. Building slots are fixed by the shared
 * two-story shell (see DISPLAY_SLOTS); a brand chooses which product sits where.
 */

export type ProductModel =
  | 'phone'
  | 'laptop'
  | 'headphones'
  | 'smartwatch'
  | 'speaker'
  | 'sneaker'
  | 'handbag'
  | 'sunglasses'
  | 'jacket'
  | 'perfume';

export type FlooringType = 'oak' | 'concrete' | 'terrazzo';
export type FixtureStyle = 'tech' | 'boutique';
export type CtaType = 'Buy' | 'Pre-order' | 'Visit Store';

export interface ProductConfig {
  id: string;
  name: string;
  price: string;
  model: ProductModel;
  /** Main body colour of the procedural product mesh. */
  finish: string;
  /** Secondary colour (straps, soles, screen bezel…). */
  trim: string;
  slot: SlotId;
  cta: CtaType;
  badge?: string;
  specs: string[];
  blurb: string;
  /**
   * Optional real 3D model (.glb, Draco/Meshopt + KTX2 compressed). It is downloaded only when
   * a visitor walks within a few metres; until then, and if it fails, the built-in model shows.
   * The file is scaled to the same size as the built-in model, so no manual scaling is needed.
   */
  modelUrl?: string;
  /** Turn the loaded model around the vertical axis if it faces the wrong way (radians). */
  modelRotateY?: number;
  /** Bangla text for the inspector (names and prices stay as written). */
  bn?: { blurb: string; specs: string[]; badge?: string };
}

export interface InteriorTheme {
  flooring: FlooringType;
  wallColor: string;
  ceilingColor: string;
  accentWallColor: string;
  /** Colour temperature of the interior lighting, Kelvin. */
  lightingKelvin: number;
  fixtureStyle: FixtureStyle;
}

export interface ExteriorSignage {
  fasciaText: string;
  bladeText: string;
  windowDecal: string;
  /** Emissive strength of the illuminated fascia letters. */
  signGlow: number;
}

export interface StoreConfig {
  id: string;
  brandName: string;
  tagline: string;
  category: string;
  primaryColor: string;
  accentColor: string;
  /** Logo mark drawn on canvas: geometric monogram. */
  logo: { monogram: string; shape: 'circle' | 'hex' | 'diamond' };
  /** Typeface family used for all canvas-rendered brand typography. */
  typeface: 'sans' | 'serif';
  facadeColor: string;
  interiorTheme: InteriorTheme;
  exteriorSignage: ExteriorSignage;
  floorNames: string[];
  url: string;
  /**
   * The plot this store stands on, e.g. 'N-07' (ids are on the city map and on the signs in front of
   * each plot; the list is in src/config/cityPlan.ts). Leave it out for the next free place on Main Street.
   */
  plot?: string;
  products: ProductConfig[];
  /** Bangla text for UI labels. */
  bn?: { tagline: string; category: string; floorNames: string[] };
}

/** Building-local display slots: x, z in metres; floor 0 = ground, 1 = upper. */
export const DISPLAY_SLOTS = {
  g1: { floor: 0, x: -6.4, z: -3.9 },
  g2: { floor: 0, x: -1.0, z: -3.8 },
  g3: { floor: 0, x: 3.8, z: -7.6 },
  g4: { floor: 0, x: -3.2, z: -9.4 },
  g5: { floor: 0, x: 2.4, z: -12.6 },
  u1: { floor: 1, x: -7.6, z: -4.0 },
  u2: { floor: 1, x: 5.3, z: -4.2 },
  u3: { floor: 1, x: -4.0, z: -10.2 },
  u4: { floor: 1, x: 1.4, z: -12.2 },
  u5: { floor: 1, x: 5.6, z: -13.4 },
} as const;

export type SlotId = keyof typeof DISPLAY_SLOTS;

export const STORES: StoreConfig[] = [
  {
    id: 'volta',
    brandName: 'VOLTA LABS',
    tagline: 'Hardware for the next decade',
    category: 'Tech & Gadgets Flagship',
    primaryColor: '#101826',
    accentColor: '#38c6f4',
    logo: { monogram: 'V', shape: 'hex' },
    typeface: 'sans',
    facadeColor: '#2a2f36',
    interiorTheme: {
      flooring: 'concrete',
      wallColor: '#e9ebee',
      ceilingColor: '#f4f5f7',
      accentWallColor: '#101826',
      lightingKelvin: 4300,
      fixtureStyle: 'tech',
    },
    exteriorSignage: {
      fasciaText: 'VOLTA LABS',
      bladeText: 'VOLTA',
      windowDecal: 'NOW SHOWING · VOLTA ONE',
      signGlow: 2.6,
    },
    floorNames: ['Showroom', 'Demo Lounge'],
    bn: { tagline: 'আগামী দশকের হার্ডওয়্যার', category: 'টেক ও গ্যাজেট ফ্ল্যাগশিপ', floorNames: ['শোরুম', 'ডেমো লাউঞ্জ'] },
    url: 'https://example.com/volta',
    products: [
      {
        id: 'volta-one',
        name: 'Volta One',
        price: '$899',
        model: 'phone',
        finish: '#2b3440',
        trim: '#0b0d10',
        slot: 'g2',
        cta: 'Pre-order',
        badge: 'MVP · Flagship',
        specs: ['6.3" 120 Hz OLED', '5,000 mAh, 65 W charging', 'Titanium frame, 187 g', '50 MP main + 12 MP ultra-wide'],
        blurb: 'Our first phone: one camera system tuned for low light, two days of battery.',
        bn: { blurb: "আমাদের প্রথম ফোন: কম আলোয় ভালো ছবি তোলে, ব্যাটারি চলে দুই দিন।", specs: ["6.3\" 120 Hz OLED", "5,000 mAh ব্যাটারি, 65 W চার্জিং", "টাইটানিয়াম ফ্রেম, 187 গ্রাম", "50 MP মেইন + 12 MP আল্ট্রা-ওয়াইড"], badge: "MVP · ফ্ল্যাগশিপ" },
      },
      {
        id: 'volta-book',
        name: 'Volta Book Air 14',
        price: '$1,299',
        model: 'laptop',
        finish: '#b9bec5',
        trim: '#1a1d21',
        slot: 'g1',
        cta: 'Buy',
        badge: 'MVP',
        specs: ['14" 2.8K matte display', '18 h battery', '1.19 kg aluminium unibody', '32 GB / 1 TB'],
        blurb: 'A fanless 14-inch laptop with a full-size keyboard.',
        bn: { blurb: "ফ্যান ছাড়া ১৪ ইঞ্চির ল্যাপটপ, পুরো সাইজের কিবোর্ডসহ।", specs: ["14\" 2.8K ম্যাট ডিসপ্লে", "18 ঘণ্টা ব্যাটারি", "1.19 কেজি অ্যালুমিনিয়াম বডি", "32 GB / 1 TB"], badge: "MVP" },
      },
      {
        id: 'volta-pulse',
        name: 'Volta Pulse ANC',
        price: '$349',
        model: 'headphones',
        finish: '#20242a',
        trim: '#38c6f4',
        slot: 'g3',
        cta: 'Buy',
        specs: ['Adaptive noise cancelling', '40 h playback', 'Multipoint Bluetooth 5.4', '254 g'],
        blurb: 'Over-ear headphones with memory-foam cushions and a 40-hour battery.',
        bn: { blurb: "মেমরি-ফোম কুশনের ওভার-ইয়ার হেডফোন, ব্যাটারি চলে ৪০ ঘণ্টা।", specs: ["অ্যাডাপটিভ নয়েজ ক্যানসেলিং", "40 ঘণ্টা গান শোনা", "মাল্টিপয়েন্ট Bluetooth 5.4", "254 গ্রাম"] },
      },
      {
        id: 'volta-orbit',
        name: 'Volta Orbit Watch',
        price: '$429',
        model: 'smartwatch',
        finish: '#3a3f46',
        trim: '#ff7a45',
        slot: 'u1',
        cta: 'Pre-order',
        badge: 'Demo zone',
        specs: ['1.9" always-on AMOLED', 'Dual-band GPS', 'ECG + SpO₂', '7-day battery'],
        blurb: 'A health-first smartwatch with a week of battery.',
        bn: { blurb: "স্বাস্থ্যের খেয়াল রাখা স্মার্টওয়াচ, এক সপ্তাহের ব্যাটারি।", specs: ["1.9\" অলওয়েজ-অন AMOLED", "ডুয়াল-ব্যান্ড GPS", "ECG + SpO₂", "7 দিন ব্যাটারি"], badge: "ডেমো জোন" },
      },
      {
        id: 'volta-halo',
        name: 'Volta Halo Speaker',
        price: '$249',
        model: 'speaker',
        finish: '#d8d4cc',
        trim: '#38c6f4',
        slot: 'u2',
        cta: 'Visit Store',
        specs: ['360° sound', 'Room-calibrating mics', 'Wi-Fi + AirPlay / Cast', 'Fabric made from recycled PET'],
        blurb: 'A 360° speaker that tunes itself to the room.',
        bn: { blurb: "৩৬০° স্পিকার, ঘরের মাপ বুঝে নিজেই সাউন্ড ঠিক করে নেয়।", specs: ["360° সাউন্ড", "ঘরের মাপ বোঝার মাইক", "Wi-Fi + AirPlay / Cast", "রিসাইকেল করা PET-এর কাপড়"] },
      },
    ],
  },
  {
    id: 'nord',
    brandName: 'ATELIER NORD',
    tagline: 'Slow fashion, sharp lines',
    category: 'Fashion & Lifestyle Boutique',
    primaryColor: '#1d1a17',
    accentColor: '#c8a46a',
    logo: { monogram: 'N', shape: 'diamond' },
    typeface: 'serif',
    facadeColor: '#d9d2c5',
    interiorTheme: {
      flooring: 'oak',
      wallColor: '#efe9df',
      ceilingColor: '#f6f2ec',
      accentWallColor: '#5b4636',
      lightingKelvin: 3000,
      fixtureStyle: 'boutique',
    },
    exteriorSignage: {
      fasciaText: 'ATELIER NORD',
      bladeText: 'NORD',
      windowDecal: 'AUTUMN DROP · NEW IN',
      signGlow: 2.0,
    },
    floorNames: ['Boutique', 'Gallery & Drops'],
    bn: { tagline: 'ধীরে বানানো ফ্যাশন, পরিষ্কার নকশা', category: 'ফ্যাশন ও লাইফস্টাইল বুটিক', floorNames: ['বুটিক', 'গ্যালারি ও নতুন কালেকশন'] },
    url: 'https://example.com/nord',
    products: [
      {
        id: 'nord-runner',
        name: 'Nord Runner 01',
        price: '$185',
        model: 'sneaker',
        finish: '#f2efe8',
        trim: '#c8a46a',
        slot: 'g2',
        cta: 'Buy',
        badge: 'MVP · Best seller',
        specs: ['Full-grain leather upper', 'Natural rubber cupsole', 'Hand-finished in Portugal', 'EU 36–47'],
        blurb: 'Our everyday leather sneaker, made to be resoled.',
        bn: { blurb: "প্রতিদিনের চামড়ার স্নিকার, সোল ক্ষয় হলে নতুন সোল লাগানো যায়।", specs: ["ফুল-গ্রেইন চামড়ার উপরিভাগ", "প্রাকৃতিক রাবারের সোল", "পর্তুগালে হাতে ফিনিশ করা", "EU 36–47"], badge: "MVP · বেস্ট সেলার" },
      },
      {
        id: 'nord-tote',
        name: 'Weekend Tote',
        price: '$320',
        model: 'handbag',
        finish: '#7a4a2c',
        trim: '#c8a46a',
        slot: 'g1',
        cta: 'Buy',
        specs: ['Vegetable-tanned leather', '38 × 30 × 14 cm', 'Solid brass hardware', 'Fits a 14" laptop'],
        blurb: 'A structured tote that ages well.',
        bn: { blurb: "শক্ত গড়নের টোট ব্যাগ, যত পুরোনো হয় তত সুন্দর দেখায়।", specs: ["ভেজিটেবল-ট্যানড চামড়া", "38 × 30 × 14 সেমি", "খাঁটি পিতলের হার্ডওয়্যার", "14\" ল্যাপটপ ধরে"] },
      },
      {
        id: 'nord-aurora',
        name: 'Aurora Sunglasses',
        price: '$210',
        model: 'sunglasses',
        finish: '#2a1f1a',
        trim: '#3d6b5a',
        slot: 'g3',
        cta: 'Buy',
        specs: ['Hand-polished acetate', 'Polarised CR-39 lenses', 'UV400', '5-barrel hinges'],
        blurb: 'A soft square frame with green polarised lenses.',
        bn: { blurb: "নরম চৌকো ফ্রেম, সবুজ পোলারাইজড লেন্স।", specs: ["হাতে পালিশ করা অ্যাসিটেট", "পোলারাইজড CR-39 লেন্স", "UV400", "৫-ব্যারেল কবজা"] },
      },
      {
        id: 'nord-field',
        name: 'Field Jacket',
        price: '$460',
        model: 'jacket',
        finish: '#56603f',
        trim: '#c8a46a',
        slot: 'u1',
        cta: 'Pre-order',
        badge: 'Featured drop',
        specs: ['Waxed organic cotton', 'Removable wool liner', '4 bellows pockets', 'Sizes XS–XXL'],
        blurb: 'A waxed-cotton field jacket with a removable wool liner, made in a limited run.',
        bn: { blurb: "ওয়াক্সড কটনের ফিল্ড জ্যাকেট, উলের লাইনার খুলে রাখা যায়; সীমিত সংখ্যায় তৈরি।", specs: ["ওয়াক্সড অর্গানিক কটন", "খুলে রাখা যায় এমন উলের লাইনার", "৪টি বেলোস পকেট", "সাইজ XS–XXL"], badge: "নতুন কালেকশন" },
      },
      {
        id: 'nord-no7',
        name: 'Nº 7 Eau de Parfum',
        price: '$140',
        model: 'perfume',
        finish: '#e8d7b0',
        trim: '#1d1a17',
        slot: 'u2',
        cta: 'Visit Store',
        specs: ['50 ml', 'Cedar, fig leaf, vetiver', 'Refillable glass flacon', 'Made in Grasse'],
        blurb: 'A woody green scent in a refillable glass bottle.',
        bn: { blurb: "কাঠের মতো সবুজ সুবাস, রিফিল করা যায় এমন কাচের বোতলে।", specs: ["50 মিলি", "সিডার, ডুমুর পাতা, ভেটিভার", "রিফিল করা যায় এমন কাচের বোতল", "ফ্রান্সের গ্রাসে তৈরি"] },
      },
    ],
  },
];
