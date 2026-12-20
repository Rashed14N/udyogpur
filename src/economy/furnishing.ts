/**
 * Which bought item stands where on a planned floor. Pure numbers, no Three.js.
 * Routing: desk -> open / private office; chair -> meeting room, then offices; sofa -> lounge;
 * rack (the server item) -> server room; everything else, or an item whose rooms have no spot left
 * -> the open area, then storerooms. At most 14 items a floor, each spot used once, purchase order
 * kept; items that find no spot are dropped.
 * Yaw (about +y; items face +z at yaw 0): an item in a room faces the room's door, so towards the
 * corridor (left room: +x, yaw PI/2; right room: -x, yaw -PI/2). Items in the open area face the street (yaw 0).
 */
import type { ItemModel } from './catalog';
import type { Packing } from './roomPacker';
import type { RoomKind } from './rooms';

export const MAX_ITEMS_PER_FLOOR = 14;

export interface RoutedItem { kind: ItemModel; x: number; z: number; yaw: number }

const PREFERRED: Partial<Record<ItemModel, RoomKind[]>> = {
  desk: ['open-office', 'private-office'],
  chair: ['meeting', 'open-office', 'private-office'],
  sofa: ['lounge'],
  rack: ['server'],
};
const FALLBACK: (RoomKind | 'open')[] = ['open', 'storeroom'];

export function routeFurniture(items: ItemModel[], packing: Packing): RoutedItem[] {
  const used = new Set<string>();
  const yawAt = (x: number, z: number): number => {
    const r = packing.rooms.find((q) => x >= q.rect.x0 && x <= q.rect.x1 && z >= q.rect.z0 && z <= q.rect.z1);
    if (!r) return 0;
    return r.door.facing === 'right' ? Math.PI / 2 : -Math.PI / 2;
  };
  const take = (kinds: (RoomKind | 'open')[]): [number, number] | null => {
    for (const k of kinds) {
      for (const [x, z] of packing.spots(k)) {
        const key = `${x},${z}`;
        if (used.has(key)) continue;
        used.add(key);
        return [x, z];
      }
    }
    return null;
  };
  const out: RoutedItem[] = [];
  for (const kind of items) {
    if (out.length >= MAX_ITEMS_PER_FLOOR) break;
    const spot = take([...(PREFERRED[kind] ?? []), ...FALLBACK]);
    if (spot) out.push({ kind, x: spot[0], z: spot[1], yaw: yawAt(spot[0], spot[1]) });
  }
  return out;
}
