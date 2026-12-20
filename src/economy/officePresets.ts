/**
 * 28 B-type office categories × 5 layout presets = 140 office presets for Udyogpur.
 * Each preset uses a divided room layout (Front Entry / Reception + Glass Divider + Main Office Zone)
 * with Photo Display Stands for uploading place photos (no 3D products placed).
 */

export type OfficeArchetypeKey = 'starter' | 'team' | 'executive' | 'showcase' | 'full';

export interface OfficeCategory {
  id: string;
  en: string;
  bn: string;
  wall: string;
  accent: string;
  floor: 'wood' | 'tile';
  sign: string;
  neon: string;
  standCount: Record<OfficeArchetypeKey, number>;
}

export interface OfficeArchetype {
  key: OfficeArchetypeKey;
  en: string;
  bn: string;
  badge: string;
}

export interface OfficePreset {
  id: string;
  catId: string;
  catEn: string;
  catBn: string;
  arch: OfficeArchetypeKey;
  en: string;
  bn: string;
  badge: string;
  accent: string;
  wall: string;
  floor: 'wood' | 'tile';
  stands: number;
}

export const OFFICE_ARCHETYPES: readonly OfficeArchetype[] = [
  { key: 'starter', en: 'Starter', bn: 'স্টার্টার', badge: '1/5' },
  { key: 'team', en: 'Team Setup', bn: 'টিম সেটআপ', badge: '2/5' },
  { key: 'executive', en: 'Executive', bn: 'এক্সিকিউটিভ', badge: '3/5' },
  { key: 'showcase', en: 'Photo Showcase', bn: 'ফটো শোকেস', badge: '4/5' },
  { key: 'full', en: 'Full Floor Hub', bn: 'ফুল ফ্লোর হাব', badge: '5/5' },
];

const STAND_COUNTS: Record<OfficeArchetypeKey, number> = {
  starter: 3,
  team: 2,
  executive: 3,
  showcase: 7,
  full: 4,
};

export const OFFICE_CATEGORIES: readonly OfficeCategory[] = [
  { id: 'saas', en: 'Software / SaaS Startup', bn: 'সফটওয়্যার / SaaS স্টার্টআপ', wall: '#1f4e5f', accent: '#0f766e', floor: 'wood', sign: 'CLOUD LABS', neon: 'SHIP FAST', standCount: STAND_COUNTS },
  { id: 'ai-lab', en: 'AI / Data / R&D Lab', bn: 'এআই / ডেটা / গবেষণা ল্যাব', wall: '#172554', accent: '#2563eb', floor: 'tile', sign: 'NEURAL R&D', neon: 'AI LAB', standCount: STAND_COUNTS },
  { id: 'server-ops', en: 'Cybersecurity / Server Ops', bn: 'সাইবার সিকিউরিটি / সার্ভার অপস', wall: '#0f172a', accent: '#0ea5e9', floor: 'tile', sign: 'CYBER OPS', neon: 'SECURE', standCount: STAND_COUNTS },
  { id: 'gamedev', en: 'Game Dev / 3D / AR-VR', bn: 'গেম ডেভ / ৩ডি / এআর-ভিআর', wall: '#2e1065', accent: '#7c3aed', floor: 'tile', sign: 'PIXEL FORGE', neon: 'LEVEL UP', standCount: STAND_COUNTS },
  { id: 'ecom-ops', en: 'E-commerce Operations', bn: 'ই-কমার্স অপারেশনস', wall: '#1e3a4c', accent: '#f59e0b', floor: 'tile', sign: 'ECOM HUB', neon: 'DISPATCH', standCount: STAND_COUNTS },
  { id: 'marketing', en: 'Digital Marketing Agency', bn: 'ডিজিটাল মার্কেটিং এজেন্সি', wall: '#831843', accent: '#ec4899', floor: 'wood', sign: 'GROWTH CO.', neon: 'CREATE', standCount: STAND_COUNTS },
  { id: 'design', en: 'Design / UI-UX / Arch', bn: 'ডিজাইন / UI-UX / আর্কিটেকচার', wall: '#374151', accent: '#14b8a6', floor: 'wood', sign: 'FORM & GRID', neon: 'STUDIO', standCount: STAND_COUNTS },
  { id: 'production', en: 'Video / Photo / Podcast', bn: 'ভিডিও / ফটো / পডকাস্ট', wall: '#18181b', accent: '#ef4444', floor: 'tile', sign: 'FRAME HOUSE', neon: 'ON AIR', standCount: STAND_COUNTS },
  { id: 'creator', en: 'Content Creator / Media', bn: 'কনটেন্ট ক্রিয়েটর / মিডিয়া', wall: '#4a1d4f', accent: '#f43f5e', floor: 'wood', sign: 'MEDIA DESK', neon: 'LIVE', standCount: STAND_COUNTS },
  { id: 'publishing', en: 'Print & Publishing Office', bn: 'প্রিন্ট ও পাবলিশিং অফিস', wall: '#3f3f46', accent: '#b45309', floor: 'wood', sign: 'INK & PAGE', neon: 'PRESS', standCount: STAND_COUNTS },
  { id: 'executive', en: 'Executive / CEO Cabin', bn: 'এক্সিকিউটিভ / সিইও কেবিন', wall: '#1e293b', accent: '#d4af37', floor: 'wood', sign: 'FOUNDER SUITE', neon: 'EXEC', standCount: STAND_COUNTS },
  { id: 'open-plan', en: 'Open-Plan Team Office', bn: 'ওপেন-প্ল্যান টিম অফিস', wall: '#2b6e72', accent: '#0f766e', floor: 'wood', sign: 'CORE TEAM', neon: 'TEAM', standCount: STAND_COUNTS },
  { id: 'meeting', en: 'Conference / Meeting Room', bn: 'কনফারেন্স / মিটিং রুম', wall: '#334155', accent: '#0284c7', floor: 'wood', sign: 'BOARDROOM', neon: 'MEET', standCount: STAND_COUNTS },
  { id: 'fintech', en: 'FinTech / Accounting', bn: 'ফিনটেক / অ্যাকাউন্টিং', wall: '#1e3a5f', accent: '#1d4ed8', floor: 'tile', sign: 'LEDGER PRO', neon: 'FINTECH', standCount: STAND_COUNTS },
  { id: 'law', en: 'Law / Legal Consultancy', bn: 'আইন / লিগ্যাল কনসালটেন্সি', wall: '#292524', accent: '#b45309', floor: 'wood', sign: 'PARTNERS LAW', neon: 'COUNSEL', standCount: STAND_COUNTS },
  { id: 'realestate', en: 'Real Estate Consultancy', bn: 'রিয়েল এস্টেট কনসালটেন্সি', wall: '#1c4d4f', accent: '#d97706', floor: 'wood', sign: 'ESTATE GROUP', neon: 'PRIME', standCount: STAND_COUNTS },
  { id: 'hr', en: 'HR / Recruitment Center', bn: 'এইচআর / রিক্রুটমেন্ট সেন্টার', wall: '#065f46', accent: '#10b981', floor: 'wood', sign: 'TALENT HUB', neon: 'HIRING', standCount: STAND_COUNTS },
  { id: 'edtech', en: 'EdTech / Coaching Room', bn: 'এডটেক / কোচিং রুম', wall: '#1e40af', accent: '#f59e0b', floor: 'tile', sign: 'SKILL CAMPUS', neon: 'LEARN', standCount: STAND_COUNTS },
  { id: 'coworking', en: 'Coworking / Hot-Desk Hub', bn: 'কো-ওয়ার্কিং / হট-ডেস্ক হাব', wall: '#2d4a47', accent: '#14b8a6', floor: 'wood', sign: 'OPEN DESK', neon: 'CO-WORK', standCount: STAND_COUNTS },
  { id: 'support', en: 'Customer Support / Call', bn: 'কাস্টমার সাপোর্ট / কল সেন্টার', wall: '#1e3a8a', accent: '#38bdf8', floor: 'tile', sign: 'CARE DESK', neon: '24/7', standCount: STAND_COUNTS },
  { id: 'reception', en: 'Reception / Waiting Lounge', bn: 'রিসেপশন / ওয়েটিং লাউঞ্জ', wall: '#312e81', accent: '#c8a46a', floor: 'tile', sign: 'FRONT DESK', neon: 'WELCOME', standCount: STAND_COUNTS },
  { id: 'pitch', en: 'Investor Pitch / Demo Room', bn: 'ইনভেস্টর পিচ / ডেমো রুম', wall: '#111827', accent: '#f59e0b', floor: 'wood', sign: 'DEMO STAGE', neon: 'PITCH', standCount: STAND_COUNTS },
  { id: 'medical', en: 'Medical / Telemedicine', bn: 'মেডিকেল / টেলিমেডিসিন', wall: '#0e7490', accent: '#06b6d4', floor: 'tile', sign: 'HEALTH DESK', neon: 'CARE', standCount: STAND_COUNTS },
  { id: 'travel', en: 'Travel & Visa Consultancy', bn: 'ট্রাভেল ও ভিসা কনসালটেন্সি', wall: '#0369a1', accent: '#f97316', floor: 'tile', sign: 'ROUTE VISA', neon: 'FLY', standCount: STAND_COUNTS },
  { id: 'logistics', en: 'Logistics / Courier Ops', bn: 'লজিস্টিকস / কুরিয়ার অপস', wall: '#334155', accent: '#f97316', floor: 'tile', sign: 'CARGO OPS', neon: 'EXPRESS', standCount: STAND_COUNTS },
  { id: 'eco-ngo', en: 'NGO / Green Eco Office', bn: 'এনজিও / সবুজ ইকো অফিস', wall: '#14532d', accent: '#22c55e', floor: 'wood', sign: 'ECO IMPACT', neon: 'GREEN', standCount: STAND_COUNTS },
  { id: 'makerspace', en: 'Makerspace / Prototyping', bn: 'মেকারস্পেস / প্রোটোটাইপিং', wall: '#3f3f46', accent: '#eab308', floor: 'tile', sign: 'MAKER LAB', neon: 'BUILD', standCount: STAND_COUNTS },
  { id: 'storeroom', en: 'Storeroom / Back-Office', bn: 'স্টোররুম / ব্যাক-অফিস', wall: '#475569', accent: '#64748b', floor: 'tile', sign: 'BACK OFFICE', neon: 'OPS', standCount: STAND_COUNTS },
];

export const OFFICE_PRESETS: readonly OfficePreset[] = OFFICE_CATEGORIES.flatMap((cat) =>
  OFFICE_ARCHETYPES.map((arch): OfficePreset => ({
    id: `${cat.id}-${arch.key}`,
    catId: cat.id,
    catEn: cat.en,
    catBn: cat.bn,
    arch: arch.key,
    en: arch.en,
    bn: arch.bn,
    badge: arch.badge,
    accent: cat.accent,
    wall: cat.wall,
    floor: cat.floor,
    stands: cat.standCount[arch.key],
  })),
);

export const officePresetById = (id: string): OfficePreset | undefined =>
  OFFICE_PRESETS.find((p) => p.id === id);

export const officePresetsForCategory = (catId: string): OfficePreset[] =>
  OFFICE_PRESETS.filter((p) => p.catId === catId);
