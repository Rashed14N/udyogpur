/**
 * The rooms a startup can build on a floor it rents: 12 kinds, 3 sizes, and the rules a plan must
 * follow. Pure data and arithmetic: the planner page, the local backend and the SQL (generated into
 * supabase/schema.sql by npm run db:sql) all use these numbers.
 */
export type RoomKind =
  | 'open-office' | 'private-office' | 'meeting' | 'reception' | 'pantry' | 'lounge'
  | 'lab' | 'storeroom' | 'server' | 'washroom' | 'prayer' | 'showroom';
export type RoomSize = 'S' | 'M' | 'L';

export interface RoomSpec { kind: RoomKind; size: RoomSize }
export interface FloorPlan { plotId: string; floor: number; rooms: RoomSpec[] }

export const ROOM_KINDS: readonly { id: RoomKind; en: string; bn: string }[] = [
  { id: 'open-office', en: 'Open office', bn: 'ওপেন অফিস' },
  { id: 'private-office', en: 'Private office', bn: 'প্রাইভেট অফিস' },
  { id: 'meeting', en: 'Meeting room', bn: 'মিটিং রুম' },
  { id: 'reception', en: 'Reception', bn: 'রিসেপশন' },
  { id: 'pantry', en: 'Pantry', bn: 'প্যান্ট্রি' },
  { id: 'lounge', en: 'Lounge', bn: 'লাউঞ্জ' },
  { id: 'lab', en: 'Lab', bn: 'ল্যাব' },
  { id: 'storeroom', en: 'Storeroom', bn: 'স্টোররুম' },
  { id: 'server', en: 'Server room', bn: 'সার্ভার রুম' },
  { id: 'washroom', en: 'Washroom', bn: 'ওয়াশরুম' },
  { id: 'prayer', en: 'Prayer room', bn: 'নামাজের ঘর' },
  { id: 'showroom', en: 'Showroom', bn: 'শোরুম' },
];

/** Metres: depth across the corridor, width along it. */
export const ROOM_DIMS: Record<RoomSize, { depth: number; width: number }> = {
  S: { depth: 4, width: 4 },
  M: { depth: 4, width: 6 },
  L: { depth: 6, width: 8 },
};

export const CORRIDOR_W = 2;
export const MAX_ROOMS = 12;
/** UC per new room. */
export const ROOM_FEE = 150;
/** More than this many rooms needs a washroom. */
export const WASHROOM_FROM = 6;

export const roomArea = (r: RoomSpec): number => ROOM_DIMS[r.size].depth * ROOM_DIMS[r.size].width;

export type PlanIssue = 'count' | 'kind' | 'size' | 'area' | 'washroom';

/** The first rule a plan breaks (null: none). Whether the rooms fit the shape is the packer's job. */
export function validatePlan(rooms: RoomSpec[], usableArea: number): PlanIssue | null {
  if (rooms.length > MAX_ROOMS) return 'count';
  if (rooms.some((r) => !ROOM_KINDS.some((k) => k.id === r.kind))) return 'kind';
  if (rooms.some((r) => !Object.prototype.hasOwnProperty.call(ROOM_DIMS, r.size))) return 'size';
  if (rooms.reduce((s, r) => s + roomArea(r), 0) > usableArea) return 'area';
  if (rooms.length > WASHROOM_FROM && !rooms.some((r) => r.kind === 'washroom')) return 'washroom';
  return null;
}

/** What saving a plan costs: only rooms with no match (kind and size) in the old plan are charged. */
export function planFee(before: RoomSpec[], after: RoomSpec[]): number {
  const have = new Map<string, number>();
  for (const r of before) {
    const k = `${r.kind}/${r.size}`;
    have.set(k, (have.get(k) ?? 0) + 1);
  }
  let fresh = 0;
  for (const r of after) {
    const k = `${r.kind}/${r.size}`;
    const n = have.get(k) ?? 0;
    if (n > 0) have.set(k, n - 1);
    else fresh++;
  }
  return fresh * ROOM_FEE;
}
