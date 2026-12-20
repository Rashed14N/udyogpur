/**
 * The city's apartment buildings: 10 extra building types (on top of the 30), 20 buildings standing on real
 * plots in every district, and the rentable units of each (planned by apartmentPlan.ts). Pure data.
 */
import { PLOTS, type DistrictId, type Plot } from '../config/cityPlan';
import { BUILDING_TYPES, type BuildingType } from '../economy/buildingTypes';
import { floorLabel, planBuilding, type UnitClass } from './apartmentPlan';

function t(id: string, family: BuildingType['family'], model: BuildingType['model'], en: string, floors: number, w: number, d: number): BuildingType {
  return { id, family, model, en, bn: en, floors, footprint: { w, d }, fee: 0, rentMultiplier: 1 };
}

/** The 10 extra types, built for living in (the 30 originals are in BUILDING_TYPES). */
export const EXTRA_APARTMENT_TYPES: readonly BuildingType[] = [
  t('skyline-tower', 'glass', 5, 'Skyline Tower', 12, 28, 24),
  t('garden-court', 'eco', 4, 'Garden Court', 3, 40, 28),
  t('heritage-row', 'brick', 3, 'Heritage Row', 3, 40, 18),
  t('loft-works', 'workshop', 5, 'Loft Works', 3, 40, 28),
  t('bazaar-flats', 'bazaar', 5, 'Bazaar Flats', 5, 22, 30),
  t('eco-terraces', 'eco', 5, 'Eco Terraces', 6, 30, 24),
  t('river-slab', 'glass', 3, 'Riverside Slab', 6, 40, 16),
  t('studio-pods', 'glass', 2, 'Studio Pods', 5, 22, 20),
  t('grand-residence', 'mall', 4, 'Grand Residence', 9, 36, 28),
  t('villa-block', 'brick', 5, 'Villa Block', 2, 40, 30),
];

export const APARTMENT_TYPES: readonly BuildingType[] = [...BUILDING_TYPES, ...EXTRA_APARTMENT_TYPES];
export const aptTypeById = (id: string): BuildingType | undefined => APARTMENT_TYPES.find((x) => x.id === id);

export interface AptBuilding {
  id: string;
  name: string;
  typeId: string;
  plotId: string;
  district: DistrictId;
  /** Rent per square metre per day, before the floor bonus. */
  rate: number;
  garage: boolean;
}

const NAMES: [string, string, number, boolean][] = [
  ['Skyline Crest', 'skyline-tower', 1.35, true],
  ['Riverside Court', 'glass-3', 1.1, false],
  ['Old Town Terrace', 'brick-4', 0.9, false],
  ['Meadow Apartments', 'eco-4', 1.0, true],
  ['Garden Court', 'garden-court', 1.05, true],
  ['Heritage Row', 'heritage-row', 0.95, false],
  ['Loft Works', 'loft-works', 1.15, false],
  ['Bazaar Flats', 'bazaar-flats', 0.85, false],
  ['Eco Terraces', 'eco-terraces', 1.2, true],
  ['Riverside Slab', 'river-slab', 1.0, false],
  ['Studio Pods', 'studio-pods', 0.8, false],
  ['Grand Residence', 'grand-residence', 1.5, true],
  ['Villa Block', 'villa-block', 1.3, true],
  ['Harbour View', 'glass-5', 1.25, true],
  ['Maple Court', 'brick-5', 1.0, false],
  ['Sunrise Heights', 'mall-1', 1.1, true],
  ['Lantern Flats', 'bazaar-4', 0.85, false],
  ['Fern Gardens', 'eco-5', 1.05, true],
  ['Forge Lofts', 'workshop-4', 0.95, false],
  ['Crown Tower', 'mall-3', 1.45, true],
];

/** Two plots (the 3rd and the 9th free one) in each outer district, plus four more in the north and south. */
function pickPlots(): Plot[] {
  const out: Plot[] = [];
  const free = (d: DistrictId) => PLOTS.filter((p) => p.district === d && !p.street && p.status === 'available');
  for (const d of ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'] as DistrictId[]) {
    const list = free(d);
    out.push(list[2], list[8]);
  }
  for (const d of ['n', 's'] as DistrictId[]) {
    const list = free(d);
    out.push(list[14], list[15]);
  }
  return out.filter(Boolean);
}

export const APT_BUILDINGS: readonly AptBuilding[] = (() => {
  const plots = pickPlots();
  return NAMES.slice(0, plots.length).map(([name, typeId, rate, garage], i): AptBuilding => ({
    id: `b${String(i + 1).padStart(2, '0')}`,
    name,
    typeId,
    plotId: plots[i].id,
    district: plots[i].district,
    rate,
    garage,
  }));
})();

export const aptBuildingById = (id: string): AptBuilding | undefined => APT_BUILDINGS.find((b) => b.id === id);
export const aptBuildingOnPlot = (plotId: string): AptBuilding | undefined => APT_BUILDINGS.find((b) => b.plotId === plotId);

export interface AptUnitDef {
  /** Globally unique, e.g. "apt-b03-2C". */
  id: string;
  buildingId: string;
  building: string;
  floor: number;
  /** The id inside the building's plan, e.g. "2C". */
  planId: string;
  cls: UnitClass;
  size: string;
  area: number;
  dailyRent: number;
  hasGarage: boolean;
}

const SIZE_LABEL: Record<UnitClass, string> = { studio: 'Studio', '1-bed': '1BR', '2-bed': '2BR', '3-bed': '3BR', penthouse: 'Penthouse' };

function unitsOf(b: AptBuilding): AptUnitDef[] {
  const type = aptTypeById(b.typeId)!;
  const out: AptUnitDef[] = [];
  for (const plan of planBuilding(type)) {
    for (const u of plan.units) {
      const raw = u.area * b.rate * (1 + 0.025 * plan.floor) * 0.55;
      out.push({
        id: `apt-${b.id}-${u.id}`,
        buildingId: b.id,
        building: b.name,
        floor: plan.floor,
        planId: u.id,
        cls: u.cls,
        size: SIZE_LABEL[u.cls],
        area: Math.round(u.area),
        dailyRent: Math.max(20, Math.round(raw / 5) * 5),
        hasGarage: b.garage && (u.cls === '3-bed' || u.cls === 'penthouse' || u.cls === '2-bed'),
      });
    }
  }
  return out;
}

export const APT_UNITS: readonly AptUnitDef[] = APT_BUILDINGS.flatMap(unitsOf);
export const aptUnitById = (id: string): AptUnitDef | undefined => APT_UNITS.find((u) => u.id === id);
export const aptUnitsOf = (buildingId: string): AptUnitDef[] => APT_UNITS.filter((u) => u.buildingId === buildingId);
export { floorLabel };
