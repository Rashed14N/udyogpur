// =============================================================================
// 28 Udyogpur B-Type Office Categories × 5 Layout Presets = 140 Presets
// Zero 3D products — uses office furniture + Photo Display Stands only.
// =============================================================================

const ARCHETYPES = [
  { key: 'starter', label: 'Starter', short: '1/5' },
  { key: 'team', label: 'Team Setup', short: '2/5' },
  { key: 'executive', label: 'Executive', short: '3/5' },
  { key: 'showcase', label: 'Photo Showcase', short: '4/5' },
  { key: 'full', label: 'Full Floor Hub', short: '5/5' },
];

export const OFFICE_CATEGORIES = [
  { id: 'saas', name: 'Software / SaaS Startup', wall: '#1f4e5f', accent: '#0f766e', floor: 'wood', neon: 'SHIP FAST', sign: 'CLOUD LABS', standLabel: 'Product Demo Spot', tech: true },
  { id: 'ai-lab', name: 'AI / Data / R&D Lab', wall: '#172554', accent: '#2563eb', floor: 'tile', neon: 'AI LAB', sign: 'NEURAL R&D', standLabel: 'Model Benchmark', tech: true },
  { id: 'server-ops', name: 'Cybersecurity / Server Ops', wall: '#0f172a', accent: '#0ea5e9', floor: 'tile', neon: 'SECURE', sign: 'CYBER OPS', standLabel: 'Network Topology', tech: true, night: true },
  { id: 'gamedev', name: 'Game Dev / 3D / AR-VR', wall: '#2e1065', accent: '#7c3aed', floor: 'tile', neon: 'LEVEL UP', sign: 'PIXEL FORGE', standLabel: 'Concept Art Wall', tech: true, night: true },
  { id: 'ecom-ops', name: 'E-commerce Operations', wall: '#1e3a4c', accent: '#f59e0b', floor: 'tile', neon: 'DISPATCH', sign: 'ECOM HUB', standLabel: 'Fulfillment Zone', tech: true },
  { id: 'marketing', name: 'Digital Marketing Agency', wall: '#831843', accent: '#ec4899', floor: 'wood', neon: 'CREATE', sign: 'GROWTH CO.', standLabel: 'Campaign Showcase', creative: true },
  { id: 'design', name: 'Design / UI-UX / Arch', wall: '#374151', accent: '#14b8a6', floor: 'wood', neon: 'STUDIO', sign: 'FORM & GRID', standLabel: 'Portfolio Board', creative: true },
  { id: 'production', name: 'Video / Photo / Podcast', wall: '#18181b', accent: '#ef4444', floor: 'tile', neon: 'ON AIR', sign: 'FRAME HOUSE', standLabel: 'Shoot Setup Photo', creative: true, night: true },
  { id: 'creator', name: 'Content Creator / Media', wall: '#4a1d4f', accent: '#f43f5e', floor: 'wood', neon: 'LIVE', sign: 'MEDIA DESK', standLabel: 'Channel Highlights', creative: true },
  { id: 'publishing', name: 'Print & Publishing Office', wall: '#3f3f46', accent: '#b45309', floor: 'wood', neon: 'PRESS', sign: 'INK & PAGE', standLabel: 'Edition Cover Photo', creative: true },
  { id: 'executive', name: 'Executive / CEO Cabin', wall: '#1e293b', accent: '#d4af37', floor: 'wood', neon: 'EXEC', sign: 'FOUNDER SUITE', standLabel: 'Vision Board', exec: true },
  { id: 'open-plan', name: 'Open-Plan Team Office', wall: '#2b6e72', accent: '#0f766e', floor: 'wood', neon: 'TEAM', sign: 'CORE TEAM', standLabel: 'Team Culture Photo' },
  { id: 'meeting', name: 'Conference / Meeting Room', wall: '#334155', accent: '#0284c7', floor: 'wood', neon: 'MEET', sign: 'BOARDROOM', standLabel: 'Agenda Display', meeting: true },
  { id: 'fintech', name: 'FinTech / Accounting', wall: '#1e3a5f', accent: '#1d4ed8', floor: 'tile', neon: 'FINTECH', sign: 'LEDGER PRO', standLabel: 'Branch Photo', exec: true },
  { id: 'law', name: 'Law / Legal Consultancy', wall: '#292524', accent: '#b45309', floor: 'wood', neon: 'COUNSEL', sign: 'PARTNERS LAW', standLabel: 'Chambers Photo', exec: true },
  { id: 'realestate', name: 'Real Estate Consultancy', wall: '#1c4d4f', accent: '#d97706', floor: 'wood', neon: 'PRIME', sign: 'ESTATE GROUP', standLabel: 'Property Photo', showcaseHeavy: true },
  { id: 'hr', name: 'HR / Recruitment Center', wall: '#065f46', accent: '#10b981', floor: 'wood', neon: 'HIRING', sign: 'TALENT HUB', standLabel: 'Workplace Photo' },
  { id: 'edtech', name: 'EdTech / Coaching Room', wall: '#1e40af', accent: '#f59e0b', floor: 'tile', neon: 'LEARN', sign: 'SKILL CAMPUS', standLabel: 'Classroom Photo', meeting: true },
  { id: 'coworking', name: 'Coworking / Hot-Desk Hub', wall: '#2d4a47', accent: '#14b8a6', floor: 'wood', neon: 'CO-WORK', sign: 'OPEN DESK', standLabel: 'Space Tour Photo' },
  { id: 'support', name: 'Customer Support / Call', wall: '#1e3a8a', accent: '#38bdf8', floor: 'tile', neon: '24/7', sign: 'CARE DESK', standLabel: 'Support Center Photo', tech: true },
  { id: 'reception', name: 'Reception / Waiting Lounge', wall: '#312e81', accent: '#c8a46a', floor: 'tile', neon: 'WELCOME', sign: 'FRONT DESK', standLabel: 'Welcome Banner', loungeHeavy: true },
  { id: 'pitch', name: 'Investor Pitch / Demo Room', wall: '#111827', accent: '#f59e0b', floor: 'wood', neon: 'PITCH', sign: 'DEMO STAGE', standLabel: 'Traction Slide Photo', showcaseHeavy: true },
  { id: 'medical', name: 'Medical / Telemedicine', wall: '#0e7490', accent: '#06b6d4', floor: 'tile', neon: 'CARE', sign: 'HEALTH DESK', standLabel: 'Clinic Place Photo' },
  { id: 'travel', name: 'Travel & Visa Consultancy', wall: '#0369a1', accent: '#f97316', floor: 'tile', neon: 'FLY', sign: 'ROUTE VISA', standLabel: 'Destination Photo', showcaseHeavy: true },
  { id: 'logistics', name: 'Logistics / Courier Ops', wall: '#334155', accent: '#f97316', floor: 'tile', neon: 'EXPRESS', sign: 'CARGO OPS', standLabel: 'Warehouse Photo' },
  { id: 'eco-ngo', name: 'NGO / Green Eco Office', wall: '#14532d', accent: '#22c55e', floor: 'wood', neon: 'GREEN', sign: 'ECO IMPACT', standLabel: 'Field Work Photo' },
  { id: 'makerspace', name: 'Makerspace / Prototyping', wall: '#3f3f46', accent: '#eab308', floor: 'tile', neon: 'BUILD', sign: 'MAKER LAB', standLabel: 'Prototype Photo', tech: true },
  { id: 'storeroom', name: 'Storeroom / Back-Office', wall: '#475569', accent: '#64748b', floor: 'tile', neon: 'OPS', sign: 'BACK OFFICE', standLabel: 'Floor Plan Photo' },
];

function buildLayoutItems(cat, archKey) {
  const acc = cat.accent;
  const label = cat.standLabel;
  const deskCol = archKey === 'executive' ? '#7c5534' : (cat.floor === 'tile' ? '#e2e8f0' : '#c8a27a');
  const chairCol = acc;
  const sofaCol = archKey === 'executive' ? '#3f2e21' : '#334155';

  // Common branding on back wall (Main Office Zone: z < 0.2)
  const out = [
    { type: 'logo', wallSide: 'back', x: 0, y: 2.38, text: cat.sign, color: acc },
    { type: 'neon', wallSide: 'back', x: 0, y: 1.48, text: cat.neon, color: acc },
  ];

  // Clear center entry aisle: x in [-1.0, 1.0] stays open from Front Entry (z=+4.5)
  // straight through the Interior Glass Divider doorway (z=+0.5) into the Main Office!

  if (archKey === 'starter') {
    out.push(
      // Main Office Zone (back)
      { type: 'whiteboard', wallSide: 'back', x: -3.5, y: 1.65 },
      { type: 'frame', wallSide: 'left', z: -2.0, y: 1.7, text: label, format: 'poster' },
      { type: 'desk', x: -2.5, z: -2.0, color: deskCol },
      { type: 'monitor', x: -2.75, z: -2.2 },
      { type: 'laptop', x: -2.05, z: -1.85 },
      { type: 'officeChair', x: -2.5, z: -1.2, rotY: Math.PI, color: chairCol },
      { type: 'bookshelf', x: 4.5, z: -3.0, rotY: -Math.PI / 2 },
      { type: 'plant', x: -5.0, z: -3.5 },
      // Entry / Lobby Zone (front, z > 1.2)
      { type: 'easelStand', x: -2.5, z: 2.25, rotY: 0.45, color: acc, text: `${label} 1`, format: 'fit' },
      { type: 'pedestalStand', x: 2.5, z: 2.25, rotY: -0.45, color: acc, text: `${label} 2`, format: 'polaroid' },
      { type: 'plant', x: 4.75, z: 3.25 },
    );
    return out;
  }

  if (archKey === 'team') {
    out.push(
      // Main Office Zone (back)
      { type: 'tv', wallSide: 'back', x: 3.5, y: 1.72 },
      { type: 'whiteboard', wallSide: 'back', x: -3.5, y: 1.68 },
      { type: 'desk', x: -3.25, z: -2.0, color: deskCol },
      { type: 'monitor', x: -3.5, z: -2.2 },
      { type: 'officeChair', x: -3.25, z: -1.2, rotY: Math.PI, color: chairCol },
      { type: 'desk', x: 0.0, z: -2.25, color: deskCol },
      { type: 'laptop', x: 0.0, z: -2.25 },
      { type: 'officeChair', x: 0.0, z: -1.45, rotY: Math.PI, color: chairCol },
      { type: 'desk', x: 3.25, z: -2.0, color: deskCol },
      { type: 'monitor', x: 3.0, z: -2.2 },
      { type: 'officeChair', x: 3.25, z: -1.2, rotY: Math.PI, color: chairCol },
      { type: 'bookshelf', x: -5.0, z: -2.25, rotY: Math.PI / 2 },
      // Entry / Reception Zone (front)
      { type: 'checkoutCounter', x: 3.0, z: 2.5, rotY: Math.PI, color: '#1e293b' },
      { type: 'kioskStand', x: -3.25, z: 2.25, rotY: 0.45, color: acc, text: `${label} A`, format: 'cover' },
      { type: 'easelStand', x: -1.75, z: 2.75, rotY: 0.35, color: acc, text: `${label} B`, format: 'wide' },
      { type: 'plant', x: -4.85, z: 3.35 },
      { type: 'plant', x: 4.85, z: 3.35 },
    );
    return out;
  }

  if (archKey === 'executive') {
    out.push(
      // Main Executive Office (back)
      { type: 'tv', wallSide: 'back', x: 3.5, y: 1.72 },
      { type: 'wallArt', wallSide: 'back', x: -3.75, y: 1.7, color: acc },
      { type: 'frame', wallSide: 'left', z: -2.0, y: 1.72, text: label, format: 'poster' },
      { type: 'desk', x: -2.25, z: -2.0, color: '#6b4423' },
      { type: 'monitor', x: -2.5, z: -2.2 },
      { type: 'laptop', x: -1.8, z: -1.85 },
      { type: 'officeChair', x: -2.25, z: -1.2, rotY: Math.PI, color: '#1e293b' },
      { type: 'bookshelf', x: -5.0, z: -2.0, rotY: Math.PI / 2, color: '#5b3a22' },
      { type: 'pedestalStand', x: 3.25, z: -1.75, rotY: -0.5, color: '#d4af37', text: `${label} 1`, format: 'fit' },
      { type: 'plant', x: 4.85, z: -3.25 },
      // Entry / Waiting Lounge (front)
      { type: 'roundRug', x: -2.75, z: 2.5, color: '#475569' },
      { type: 'sofa', x: -2.75, z: 3.25, rotY: Math.PI, color: sofaCol },
      { type: 'coffeeTable', x: -2.75, z: 2.15, color: '#6b4423' },
      { type: 'tableStand', x: -2.75, z: 2.15, color: acc, text: label, format: 'polaroid' },
      { type: 'easelStand', x: 2.75, z: 2.25, rotY: -0.45, color: '#d4af37', text: `${label} 2`, format: 'fit' },
      { type: 'floorLamp', x: -4.4, z: 3.25 },
      { type: 'plant', x: 4.85, z: 3.25 },
    );
    return out;
  }

  if (archKey === 'showcase') {
    out.push(
      // Main Showcase Room (back)
      { type: 'tv', wallSide: 'back', x: -3.5, y: 1.72 },
      { type: 'wallShelf', wallSide: 'back', x: 3.5, y: 1.65 },
      { type: 'frame', wallSide: 'left', z: -2.0, y: 1.72, text: `${label} 1`, format: 'poster' },
      { type: 'frame', wallSide: 'left', z: 2.25, y: 1.72, text: `${label} 2`, format: 'poster' },
      { type: 'easelStand', x: -3.25, z: -1.75, rotY: 0.35, color: acc, text: `${label} A`, format: 'fit' },
      { type: 'kioskStand', x: -1.75, z: -1.5, rotY: 0.2, color: acc, text: `${label} B`, format: 'cover' },
      { type: 'pedestalStand', x: 1.75, z: -1.5, rotY: -0.2, color: acc, text: `${label} C`, format: 'polaroid' },
      { type: 'easelStand', x: 3.25, z: -1.75, rotY: -0.35, color: acc, text: `${label} D`, format: 'wide' },
      { type: 'plant', x: -5.0, z: -3.5 },
      { type: 'plant', x: 5.0, z: -3.5 },
      // Entry / Reception Lobby (front)
      { type: 'checkoutCounter', x: 2.75, z: 2.5, rotY: Math.PI, color: '#1e293b' },
      { type: 'kioskStand', x: -2.75, z: 2.25, rotY: 0.45, color: acc, text: 'Welcome Display', format: 'cover' },
      { type: 'plant', x: -4.85, z: 3.25 },
    );
    return out;
  }

  // 'full' — Full Floor Hub
  out.push(
    // Main Work Room (back)
    { type: 'tv', wallSide: 'back', x: -3.5, y: 1.72 },
    { type: 'whiteboard', wallSide: 'back', x: 3.5, y: 1.65 },
    { type: 'frame', wallSide: 'left', z: -2.0, y: 1.72, text: `${label} 1`, format: 'poster' },
    { type: 'frame', wallSide: 'left', z: 2.25, y: 1.72, text: `${label} 2`, format: 'poster' },
    { type: 'desk', x: -3.25, z: -2.0, color: deskCol },
    { type: 'monitor', x: -3.45, z: -2.2 },
    { type: 'officeChair', x: -3.25, z: -1.2, rotY: Math.PI, color: chairCol },
    { type: 'desk', x: 0.0, z: -2.25, color: deskCol },
    { type: 'laptop', x: 0.0, z: -2.25 },
    { type: 'officeChair', x: 0.0, z: -1.45, rotY: Math.PI, color: chairCol },
    { type: 'desk', x: 3.25, z: -2.0, color: deskCol },
    { type: 'monitor', x: 3.05, z: -2.2 },
    { type: 'officeChair', x: 3.25, z: -1.2, rotY: Math.PI, color: chairCol },
    { type: 'filingCabinet', x: 4.85, z: -2.25, rotY: -Math.PI / 2 },
    { type: 'waterCooler', x: 4.85, z: -3.35, rotY: -Math.PI / 2 },
    { type: 'bookshelf', x: -5.0, z: -2.5, rotY: Math.PI / 2 },
    // Entry / Reception Lounge (front)
    { type: 'roundRug', x: -2.75, z: 2.45, color: '#64748b' },
    { type: 'sofa', x: -2.75, z: 3.25, rotY: Math.PI, color: sofaCol },
    { type: 'coffeeTable', x: -2.75, z: 2.1, color: deskCol },
    { type: 'tableStand', x: -2.75, z: 2.1, color: acc, text: label, format: 'fit' },
    { type: 'checkoutCounter', x: 3.0, z: 2.5, rotY: Math.PI, color: '#1e293b' },
    { type: 'kioskStand', x: 1.85, z: 1.65, rotY: -0.25, color: acc, text: `${label} A`, format: 'cover' },
    { type: 'floorLamp', x: -4.45, z: 3.25 },
    { type: 'plant', x: 4.85, z: 3.25 },
  );
  return out;
}

export const OFFICE_PRESETS = OFFICE_CATEGORIES.flatMap((cat) =>
  ARCHETYPES.map((arch) => ({
    id: `${cat.id}-${arch.key}`,
    catId: cat.id,
    catName: cat.name,
    name: `${arch.label}`,
    fullName: `${cat.name} — ${arch.label}`,
    badge: arch.short,
    accent: cat.accent,
    floor: cat.floor,
    wall: cat.wall,
    night: Boolean(cat.night && (arch.key === 'showcase' || arch.key === 'executive')),
    items: buildLayoutItems(cat, arch.key),
  })),
);

export const PRESET_MAP = new Map(OFFICE_PRESETS.map((p) => [p.id, p]));
