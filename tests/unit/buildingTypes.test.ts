import { describe, expect, it } from 'vitest';
import { BUILDING_TYPES, DEFAULT_TYPE_ID, FAMILIES, MAIN_STREET_SHELL, MAX_FOOTPRINT, pickerState, quoteTypeChange, typeById, typeForPlot } from '../../src/economy/buildingTypes';
import { addMonths } from '../../src/economy/time';

describe('building types', () => {
  it('has 30 types, five per family and six families, with unique ids', () => {
    expect(FAMILIES.length).toBe(6);
    expect(BUILDING_TYPES.length).toBe(30);
    expect(new Set(BUILDING_TYPES.map((t) => t.id)).size).toBe(30);
    for (const f of FAMILIES) expect(BUILDING_TYPES.filter((t) => t.family === f.id).map((t) => t.model)).toEqual([1, 2, 3, 4, 5]);
  });
  it('gives every type an English and a Bangla name', () => {
    for (const t of BUILDING_TYPES) {
      expect(t.en.length).toBeGreaterThan(3);
      expect(t.bn).toMatch(/[ঀ-৿]/);
    }
  });
  it('fits every footprint on the plot with a 4 m yard', () => {
    for (const t of BUILDING_TYPES) {
      expect(t.footprint.w, t.id).toBeLessThanOrEqual(MAX_FOOTPRINT.w);
      expect(t.footprint.d, t.id).toBeLessThanOrEqual(MAX_FOOTPRINT.d);
    }
  });
  it('runs small to large in every family', () => {
    for (const f of FAMILIES) {
      const list = BUILDING_TYPES.filter((t) => t.family === f.id);
      for (let i = 1; i < list.length; i++) {
        expect(list[i].floors, list[i].id).toBeGreaterThanOrEqual(list[i - 1].floors);
        expect(list[i].footprint.w * list[i].footprint.d, list[i].id).toBeGreaterThan(list[i - 1].footprint.w * list[i - 1].footprint.d);
      }
    }
  });
  it('has the default type glass-2 with multiplier 1 and two floors', () => {
    expect(DEFAULT_TYPE_ID).toBe('glass-2');
    const t = typeById(DEFAULT_TYPE_ID)!;
    expect(t.rentMultiplier).toBe(1);
    expect(t.floors).toBe(2);
  });
  it('prices by model number in every family, mall included', () => {
    for (const t of BUILDING_TYPES) {
      expect(t.rentMultiplier, t.id).toBe([0.8, 1.0, 1.2, 1.4, 1.6][t.model - 1]);
      expect(t.fee, t.id).toBe([0, 500, 1200, 2000, 3000][t.model - 1]);
    }
  });
  it('gives the mall 6 to 15 floors and every other family 1 to 4', () => {
    for (const t of BUILDING_TYPES) {
      if (t.family === 'mall') {
        expect(t.floors, t.id).toBeGreaterThanOrEqual(6);
        expect(t.floors, t.id).toBeLessThanOrEqual(15);
      } else expect(t.floors, t.id).toBeLessThanOrEqual(4);
    }
    expect(typeById('mall-5')!.floors).toBe(15);
  });
  it('gives the shell on Main Street, the default with no type, the plot\'s own otherwise', () => {
    expect(typeForPlot({ street: true, typeId: 'glass-5' })).toBe(MAIN_STREET_SHELL);
    expect(typeForPlot({ street: false }).id).toBe('glass-2');
    expect(typeForPlot({ street: false, typeId: 'mall-3' }).id).toBe('mall-3');
    expect(typeForPlot({ street: false, typeId: 'nonsense' }).id).toBe('glass-2');
  });
});

describe('changing a plot\'s type', () => {
  const today = '2026-12-19';
  const base = { street: false, today, from: typeById('glass-2')!, rent: 1200, deposit: 1200 };
  it('charges the fee plus the deposit and rent differences for the months left', () => {
    const q = quoteTypeChange({ ...base, space: 'floor:0', to: typeById('glass-5')!, ends: addMonths(today, 5) });
    expect(q).toEqual({ ok: true, fee: 3000, newRent: 1920, newDeposit: 1920, depositDiff: 720, rentDiff: 720 * 5, monthsLeft: 5, total: 3000 + 720 + 3600 });
  });
  it('refunds when the new type is smaller', () => {
    const q = quoteTypeChange({ ...base, space: 'floor:0', to: typeById('glass-1')!, ends: addMonths(today, 6) });
    expect(q).toMatchObject({ ok: true, fee: 0, newRent: 960, depositDiff: -240, rentDiff: -240 * 6, total: -240 - 1440 });
  });
  it('counts a part month as a whole month', () => {
    const q = quoteTypeChange({ ...base, space: 'floor:0', to: typeById('glass-3')!, ends: '2026-12-22' });
    expect(q).toMatchObject({ ok: true, monthsLeft: 1 });
  });
  it('refuses a type with fewer floors than your own floor', () => {
    expect(quoteTypeChange({ ...base, space: 'floor:1', to: typeById('glass-1')!, ends: addMonths(today, 3) })).toEqual({ ok: false, code: 'floors' });
  });
  it('refuses the type the plot already shows', () => {
    expect(quoteTypeChange({ ...base, space: 'floor:0', to: typeById('glass-2')!, ends: addMonths(today, 3) })).toEqual({ ok: false, code: 'bad_input' });
  });
  it('lets the whole building move to a smaller type', () => {
    const q = quoteTypeChange({ ...base, from: typeById('glass-5')!, space: 'whole', rent: 6400, deposit: 6400, to: typeById('glass-1')!, ends: addMonths(today, 2) });
    expect(q).toMatchObject({ ok: true, newRent: 800, fee: 0 });
  });
});

describe('pickerState', () => {
  const plot = { street: false, typeId: undefined as string | undefined };
  const base = {
    startup: true,
    booking: { space: 'floor:0' as const, rent: 1200, deposit: 1200, ends: '2027-06-19' },
    plot,
    others: false,
    today: '2026-12-19',
    balance: 10000,
    typeId: 'glass-5',
  };
  it('asks to register first when there is no startup', () => {
    expect(pickerState({ ...base, startup: false }).kind).toBe('no_startup');
  });
  it('needs a rented plot, and Main Street does not count', () => {
    expect(pickerState({ ...base, booking: null }).kind).toBe('no_space');
    expect(pickerState({ ...base, plot: { street: true, typeId: undefined } }).kind).toBe('no_space');
  });
  it('is locked while another startup is on the plot, and shows the current type', () => {
    const s = pickerState({ ...base, others: true });
    expect(s.kind).toBe('locked');
    expect(s.current?.id).toBe('glass-2');
  });
  it('quotes the chosen type: fee, deposit and rent differences, total', () => {
    const s = pickerState(base);
    expect(s.kind).toBe('ok');
    expect(s.quote && s.quote.ok && s.quote.fee).toBe(3000);
    expect(s.quote && s.quote.ok && s.quote.total).toBe(3000 + 720 + 720 * 6);
    expect(s.short).toBeUndefined();
  });
  it('disables the current type and any type with too few floors, with the reason', () => {
    const s = pickerState({ ...base, booking: { ...base.booking, space: 'floor:1' } });
    expect(s.disabled['glass-2']).toBe('current');
    expect(s.disabled['glass-1']).toBe('floors');
    expect(s.disabled['glass-3']).toBeUndefined();
  });
  it('says by how much the balance falls short', () => {
    const s = pickerState({ ...base, balance: 1000 });
    expect(s.short).toBe(3000 + 720 + 720 * 6 - 1000);
  });
  it('a whole-building booking may move to any type', () => {
    const s = pickerState({ ...base, booking: { ...base.booking, space: 'whole' } });
    expect(s.disabled['glass-1']).toBeUndefined();
  });
});
