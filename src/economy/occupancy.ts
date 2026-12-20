/**
 * Turns the City Center's public state (from any visitor, live) into the city's plots: who rents
 * which floor, which plots are free, and what each startup has bought. The map, sky view, signs and
 * the building streamer all read the plots this updates.
 */
import { PLOTS, plotById, type Plot, type PlotTenant, type PlotTenants } from '../config/cityPlan';
import type { Booking, PublicState, Startup } from '../net/types';
import { floorSpace, itemById, spaceFloor, type ItemModel, type Space } from './catalog';
import type { RoomSpec } from './rooms';
import { typeForPlot, type BuildingType } from './buildingTypes';

export interface TenantView {
  plot: Plot;
  /** What the plot looks like (its chosen type, or the default). */
  type: BuildingType;
  tenants: PlotTenants;
  /** Changes whenever the building would look different (who, colours, furniture). */
  key: string;
  /** Furniture and tech per floor (0 = ground), in the order bought. */
  furniture: ItemModel[][];
  /** Room plan per floor (0 = ground); an empty list means no plan. */
  plans: RoomSpec[][];
}

const MAX_PER_FLOOR = 14;

/** Whether one space (a floor, or the whole building) can be booked. */
export function isFree(free: { floors: boolean[]; whole: boolean }, s: Space): boolean {
  const f = spaceFloor(s);
  return f === null ? free.whole : !!free.floors[f];
}

/** The first space that can be booked: a floor from the ground up, else the whole building. */
export function firstFree(free: { floors: boolean[]; whole: boolean }): Space {
  const f = free.floors.findIndex(Boolean);
  return f >= 0 ? floorSpace(f) : 'whole';
}

export class Occupancy {
  startups = new Map<string, Startup>();
  bookings: Booking[] = [];
  state: PublicState | null = null;
  /** Plots rented right now, by plot id. */
  readonly tenants = new Map<string, TenantView>();

  /** Applies a public state; returns the ids of plots whose look changed. */
  apply(state: PublicState): Set<string> {
    this.state = state;
    this.startups = new Map(state.startups.map((s) => [s.id, s]));
    this.bookings = state.bookings.filter((b) => b.ends > state.today && this.startups.has(b.startupId));
    const designs = new Map(state.designs.map((d) => [d.plotId, d.typeId]));
    for (const p of PLOTS) if (!p.street && !p.storeId) p.typeId = designs.get(p.id);
    const items = new Map<string, ItemModel[]>();
    for (const o of [...state.orders].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
      const model = itemById(o.itemId)?.model;
      if (!model) continue;
      const list = items.get(o.startupId) ?? [];
      for (let i = 0; i < o.qty; i++) list.push(model);
      items.set(o.startupId, list);
    }

    const next = new Map<string, TenantView>();
    for (const b of this.bookings) {
      const plot = plotById(b.plotId);
      if (!plot || plot.storeId) continue;
      const s = this.startups.get(b.startupId)!;
      const t: PlotTenant = { startupId: s.id, name: s.nameEn, colour: s.colour, monogram: s.monogram };
      const type = typeForPlot(plot);
      const view: TenantView = next.get(plot.id) ?? { plot, type, tenants: { floors: new Array(type.floors).fill(undefined) }, key: '', furniture: Array.from({ length: type.floors }, () => [] as ItemModel[]), plans: Array.from({ length: type.floors }, () => [] as RoomSpec[]) };
      const own = items.get(s.id) ?? [];
      const floor = spaceFloor(b.space);
      if (floor === null) {
        view.tenants.whole = t;
        // A whole building's things are dealt out over its floors in turn.
        for (let f = 0; f < type.floors; f++) view.furniture[f] = own.filter((_, i) => i % type.floors === f).slice(0, MAX_PER_FLOOR);
      } else if (floor < type.floors) {
        view.tenants.floors[floor] = t;
        view.furniture[floor] = own.slice(0, MAX_PER_FLOOR);
      }
      next.set(plot.id, view);
    }
    // A plan counts only on a floor somebody rents.
    for (const fp of state.plans ?? []) {
      const v = next.get(fp.plotId);
      if (!v || fp.floor < 0 || fp.floor >= v.type.floors) continue;
      if (v.tenants.whole || v.tenants.floors[fp.floor]) v.plans[fp.floor] = fp.rooms;
    }
    for (const v of next.values()) v.key = JSON.stringify([v.type.id, v.tenants, v.furniture, v.plans]);

    const changed = new Set<string>();
    for (const [id, old] of this.tenants) if (next.get(id)?.key !== old.key) changed.add(id);
    for (const [id, v] of next) if (this.tenants.get(id)?.key !== v.key) changed.add(id);
    this.tenants.clear();
    for (const [id, v] of next) this.tenants.set(id, v);

    for (const p of PLOTS) {
      if (p.storeId) continue;
      const v = next.get(p.id);
      p.tenants = v?.tenants;
      p.status = v ? 'occupied' : 'available';
    }
    return changed;
  }

  /** Which spaces of a plot can still be booked. */
  freeSpaces(plot: Plot): { floors: boolean[]; whole: boolean } {
    const type = typeForPlot(plot);
    if (plot.storeId) return { floors: new Array(type.floors).fill(false), whole: false };
    const t = this.tenants.get(plot.id)?.tenants;
    const floors = Array.from({ length: type.floors }, (_, i) => !t?.whole && !t?.floors[i]);
    return { floors, whole: floors.every(Boolean) };
  }

  startupName(id: string): string {
    return this.startups.get(id)?.nameEn ?? '';
  }
}
