/**
 * Stage A: Physical 3D city landmarks for every Job employer and Apartment building.
 * Grounded to the existing 256-plot Udyogpur street map (origin 0,0 = Main Street centre).
 * Gives every Phone Jobs/Home/Police button a REAL physical destination in the 3D world.
 */

import { plotById } from '../config/cityPlan';
import { aptBuildingById, aptUnitById } from '../housing/aptCatalog';

export interface CityLandmark {
  id: string;
  plotId: string;
  name: string;
  kind: 'workplace' | 'apartment' | 'civic' | 'shop';
  district: string;
  x: number;
  z: number;
  /** Colour of the 3D beacon / map marker. */
  color: string;
}

export const CITY_LANDMARKS: readonly CityLandmark[] = [
  // Civic row (north of Main Street)
  { id: 'town_hall', plotId: 'C-01', name: 'Job Centre / Town Hall', kind: 'civic', district: 'Startup Square', x: 0, z: -40, color: '#38bdf8' },
  { id: 'city_bank', plotId: 'C-02', name: 'City Bank', kind: 'civic', district: 'Startup Square', x: 44, z: -40, color: '#facc15' },
  { id: 'police_hq', plotId: 'C-03', name: 'Police HQ', kind: 'civic', district: 'Startup Square', x: -44, z: -40, color: '#1d4ed8' },

  // Major Job Workplaces across the 9 districts
  { id: 'supermarket', plotId: 'E-04', name: 'Bazaar Supermarket', kind: 'workplace', district: 'Bazaar Quarter', x: 460, z: 0, color: '#0f766e' },
  { id: 'super_mall', plotId: 'C-08', name: 'Super Mall', kind: 'shop', district: 'Startup Square', x: 110, z: 0, color: '#14b8a6' },
  { id: 'bazaar', plotId: 'E-11', name: 'Bazaar Quarter', kind: 'workplace', district: 'Bazaar Quarter', x: 520, z: 60, color: '#f59e0b' },
  { id: 'cafe', plotId: 'NE-05', name: 'Riverside Cafe', kind: 'workplace', district: 'Riverside', x: 480, z: -460, color: '#b45309' },
  { id: 'food_court', plotId: 'NE-09', name: 'City Food Court', kind: 'workplace', district: 'Riverside', x: 540, z: -440, color: '#ea580c' },
  { id: 'harbour', plotId: 'SE-03', name: 'Harbour Docks', kind: 'workplace', district: 'Harbour Docks', x: 480, z: 480, color: '#0284c7' },
  { id: 'courier_hub', plotId: 'SE-07', name: 'City Courier Hub', kind: 'workplace', district: 'Harbour Docks', x: 560, z: 460, color: '#0ea5e9' },
  { id: 'taxi_stand', plotId: 'C-05', name: 'Main Taxi Stand', kind: 'workplace', district: 'Startup Square', x: -40, z: 18, color: '#eab308' },
  { id: 'transit', plotId: 'C-06', name: 'Central Transit', kind: 'workplace', district: 'Startup Square', x: 60, z: 18, color: '#ca8a04' },
  { id: 'salon', plotId: 'C-04', name: 'Main Street Salon', kind: 'shop', district: 'Startup Square', x: -80, z: 0, color: '#be185d' },
  { id: 'old_town_atelier', plotId: 'SW-08', name: 'Old Town Atelier', kind: 'workplace', district: 'Old Town', x: -480, z: 480, color: '#9d174d' },
  { id: 'builders', plotId: 'N-06', name: 'City Builders Depot', kind: 'workplace', district: 'Innovation Park', x: -80, z: -460, color: '#c2410c' },
  { id: 'garage', plotId: 'SE-12', name: 'Dock Garage', kind: 'workplace', district: 'Harbour Docks', x: 440, z: 540, color: '#475569' },
  { id: 'hospital', plotId: 'W-02', name: 'City Hospital', kind: 'workplace', district: "Scholars' Row", x: -480, z: -40, color: '#06b6d4' },
  { id: 'pharmacy', plotId: 'W-05', name: 'Central Pharmacy', kind: 'shop', district: "Scholars' Row", x: -420, z: -20, color: '#0891b2' },
  { id: 'school', plotId: 'W-09', name: 'Scholars School', kind: 'workplace', district: "Scholars' Row", x: -520, z: 60, color: '#16a34a' },
  { id: 'skyline_tower', plotId: 'NW-04', name: 'Skyline Tower', kind: 'workplace', district: 'Skyline Heights', x: -480, z: -480, color: '#3b82f6' },
  { id: 'innovation_park', plotId: 'N-01', name: 'Innovation Park', kind: 'workplace', district: 'Innovation Park', x: 0, z: -480, color: '#7c3aed' },

  // Apartment Buildings (Stage C Homes)
  { id: 'apt-r101', plotId: 'NE-12', name: 'Riverside Flats', kind: 'apartment', district: 'Riverside', x: 460, z: -540, color: '#10b981' },
  { id: 'apt-r204', plotId: 'NE-12', name: 'Riverside Flats', kind: 'apartment', district: 'Riverside', x: 460, z: -540, color: '#10b981' },
  { id: 'apt-o102', plotId: 'SW-14', name: 'Old Town Court', kind: 'apartment', district: 'Old Town', x: -520, z: 540, color: '#a855f7' },
  { id: 'apt-s401', plotId: 'NW-11', name: 'Skyline Residences', kind: 'apartment', district: 'Skyline Heights', x: -540, z: -520, color: '#38bdf8' },
  { id: 'apt-g105', plotId: 'S-06', name: 'Green Meadows Apt', kind: 'apartment', district: 'Green Meadows', x: 0, z: 500, color: '#22c55e' },

  // Stage F Car Showroom (displays all 10 sculpted cars on rotating turntables)
  { id: 'car_showroom', plotId: 'E-02', name: 'City Motors Showroom', kind: 'shop', district: 'Bazaar Quarter', x: 460, z: -80, color: '#f59e0b' },
];

const EMPLOYER_TO_LANDMARK: Record<string, string> = {
  'Bazaar Supermarket': 'supermarket',
  'Super Mall': 'super_mall',
  'Bazaar Quarter': 'bazaar',
  'Riverside Cafe': 'cafe',
  'City Food Court': 'food_court',
  'Riverside Bistro': 'cafe',
  'Harbour Docks': 'harbour',
  'City Courier Hub': 'courier_hub',
  'Main Taxi Stand': 'taxi_stand',
  'Central Transit': 'transit',
  'City Security': 'town_hall',
  'Town Hall': 'town_hall',
  'Main Street Salon': 'salon',
  'Old Town Atelier': 'old_town_atelier',
  'City Builders': 'builders',
  'Dock Garage': 'garage',
  'Power Works': 'builders',
  'Water Works': 'builders',
  'City Hospital': 'hospital',
  'Central Pharmacy': 'pharmacy',
  'City Bank': 'city_bank',
  'Skyline Tower': 'skyline_tower',
  'City Daily': 'skyline_tower',
  'Town Hall Studio': 'town_hall',
  'Innovation Park': 'innovation_park',
  'Scholars School': 'school',
  'Police HQ': 'police_hq',
};

export function landmarkForEmployer(employer: string): CityLandmark | undefined {
  const id = EMPLOYER_TO_LANDMARK[employer];
  return id ? CITY_LANDMARKS.find((l) => l.id === id) : undefined;
}

export function landmarkForApartment(unitId: string): CityLandmark | undefined {
  const fixed = CITY_LANDMARKS.find((l) => l.id === unitId);
  if (fixed) return fixed;
  // Flats of the walk-in apartment buildings share their building's plot.
  const u = aptUnitById(unitId);
  const b = u ? aptBuildingById(u.buildingId) : undefined;
  const plot = b ? plotById(b.plotId) : undefined;
  if (!b || !plot) return undefined;
  return { id: unitId, plotId: plot.id, name: b.name, kind: 'apartment', district: String(plot.district), x: plot.frontX, z: plot.frontZ, color: '#10b981' };
}
