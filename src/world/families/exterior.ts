import type { BuildingType, FamilyId } from '../../economy/buildingTypes';
import { bazaar } from './bazaar';
import { brick } from './brick';
import { eco } from './eco';
import { glass } from './glass';
import { Ext, type Exterior } from './kit';
import { mall } from './mall';
import { workshop } from './workshop';

const DRAW: Record<FamilyId, (e: Ext) => void> = { glass, brick, workshop, bazaar, eco, mall };

/**
 * What a building of this type looks like from outside, as boxes in the footprint's frame (front face
 * on z = 0, x centred, y from the ground). The Gallery draws all of it (`body` and `deco`); a real
 * building has its own walls and glass and takes only the `deco`.
 */
export function familyExterior(type: BuildingType, accent: string): Exterior {
  const e = new Ext(type, accent);
  DRAW[type.family](e);
  return { boxes: e.boxes, height: e.H };
}
