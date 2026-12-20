import { describe, expect, it } from 'vitest';
import { LocalBackend, reservedPlotIds } from '../../src/net/localBackend';
import { BackendError } from '../../src/net/types';
import { PLOTS } from '../../src/config/cityPlan';
import { PRICES, itemById } from '../../src/economy/catalog';
import { DEFAULT_TYPE_ID, quoteTypeChange, typeById } from '../../src/economy/buildingTypes';
import { ROOM_FEE, type RoomSpec } from '../../src/economy/rooms';
import { usableArea } from '../../src/economy/roomPacker';
import { addDays, dhakaToday } from '../../src/economy/time';

const reg = (name: string, founder: string) => ({ nameEn: name, nameBn: '', sector: 'tech', founder, colour: '#3366cc', monogram: name[0] });
const code = async (p: Promise<unknown>) => {
  try {
    await p;
    return 'ok';
  } catch (e) {
    return e instanceof BackendError ? e.code : String(e);
  }
};

async function city() {
  const a = new LocalBackend('a');
  const b = a.asUser('b');
  await a.registerStartup(reg('Alpha', 'Asha Rahman'));
  await b.registerStartup(reg('Beta', 'Bilal Khan'));
  return { a, b };
}

describe('LocalBackend (the same rules as the database)', () => {
  it('gives 10,000 UC on registering, once per visitor', async () => {
    const { a } = await city();
    expect((await a.me()).balance).toBe(PRICES.WELCOME);
    expect(await code(a.registerStartup(reg('Again', 'Asha Rahman')))).toBe('has_startup');
  });

  it('pays the daily bonus once a day', async () => {
    const { a } = await city();
    expect(await a.claimDaily()).toBe(PRICES.WELCOME + PRICES.DAILY);
    expect(await code(a.claimDaily())).toBe('already_claimed');
  });

  it('lets exactly one of two racing startups take a floor', async () => {
    const { a, b } = await city();
    const req = { plotId: 'N-01', space: 'floor:0' as const, months: 1 };
    const results = await Promise.all([code(a.bookSpace({ ...req, signedName: 'Asha Rahman' })), code(b.bookSpace({ ...req, signedName: 'Bilal Khan' }))]);
    expect(results.sort()).toEqual(['ok', 'taken']);
  });

  it('keeps a whole building and its floors apart, but lets two startups share the two floors', async () => {
    const { a, b } = await city();
    const c = a.asUser('c');
    await c.registerStartup(reg('Gamma', 'Gita Das'));
    expect(await code(a.bookSpace({ plotId: 'N-02', space: 'whole', months: 1, signedName: 'asha  rahman ' }))).toBe('ok');
    expect(await code(b.bookSpace({ plotId: 'N-02', space: 'floor:1', months: 1, signedName: 'Bilal Khan' }))).toBe('taken');
    expect(await code(b.bookSpace({ plotId: 'N-03', space: 'floor:1', months: 1, signedName: 'Bilal Khan' }))).toBe('ok');
    expect(await code(c.bookSpace({ plotId: 'N-03', space: 'whole', months: 1, signedName: 'Gita Das' }))).toBe('taken');
    expect(await code(c.bookSpace({ plotId: 'N-03', space: 'floor:0', months: 1, signedName: 'Gita Das' }))).toBe('ok');
    const pub = await a.publicState();
    expect(pub.bookings.filter((x) => x.plotId === 'N-03').map((x) => x.space).sort()).toEqual(['floor:0', 'floor:1']);
  });

  it('refuses a floor the plot\'s type does not have, and spaces that are not spaces', async () => {
    const { a } = await city();
    expect(await code(a.bookSpace({ plotId: 'N-12', space: 'floor:2', months: 1, signedName: 'Asha Rahman' }))).toBe('bad_input');
    expect(await code(a.bookSpace({ plotId: 'N-12', space: 'ground' as never, months: 1, signedName: 'Asha Rahman' }))).toBe('bad_input');
    expect(await code(a.bookSpace({ plotId: 'N-12', space: 'floor:1', months: 1, signedName: 'Asha Rahman' }))).toBe('ok');
  });

  it('allows one space per startup', async () => {
    const { a } = await city();
    await a.bookSpace({ plotId: 'N-04', space: 'floor:0', months: 1, signedName: 'Asha Rahman' });
    expect(await code(a.bookSpace({ plotId: 'N-05', space: 'floor:0', months: 1, signedName: 'Asha Rahman' }))).toBe('has_space');
  });

  it('refuses a signature that is not the founder, and plots held by the shops', async () => {
    const { a } = await city();
    expect(await code(a.bookSpace({ plotId: 'N-06', space: 'floor:0', months: 1, signedName: 'Someone Else' }))).toBe('signature');
    const reserved = reservedPlotIds();
    expect(reserved.length).toBeGreaterThan(0);
    expect(await code(a.bookSpace({ plotId: reserved[0], space: 'floor:0', months: 1, signedName: 'Asha Rahman' }))).toBe('reserved');
  });

  it('allows spending down to exactly zero, never below, and writes nothing when short', async () => {
    const { a } = await city();
    // Main Street whole for 1 month: 4,000 rent + 4,000 deposit = 8,000 → 2,000 left.
    await a.bookSpace({ plotId: 'C-03', space: 'whole', months: 1, signedName: 'Asha Rahman' });
    expect((await a.me()).balance).toBe(2000);
    await a.buyItem('desk', 5); // 1,500
    await a.buyItem('chair', 2); // 300 → 200
    await a.buyItem('router', 2); // 180 → 20
    expect((await a.me()).balance).toBe(20);
    const before = (await a.me()).ledger.length;
    expect(await code(a.buyItem('plant', 1))).toBe('funds');
    const me = await a.me();
    expect(me.balance).toBe(20);
    expect(me.ledger.length).toBe(before);
    expect((await a.publicState()).orders.filter((o) => o.itemId === 'plant')).toHaveLength(0);
  });

  it('needs a space before furniture can be delivered', async () => {
    const { a } = await city();
    expect(await code(a.buyItem('desk', 1))).toBe('no_space');
  });

  it('frees a space when its term ends and returns the deposit once', async () => {
    const { a, b } = await city();
    let now = Date.parse('2026-12-18T06:00:00Z');
    a.setClock(() => now);
    await a.bookSpace({ plotId: 'N-07', space: 'whole', months: 1, signedName: 'Asha Rahman' });
    expect((await a.me()).balance).toBe(PRICES.WELCOME - 4000);
    now = Date.parse('2027-01-18T06:00:00Z'); // the end day
    expect((await b.publicState()).bookings.find((x) => x.plotId === 'N-07')).toBeUndefined();
    await a.publicState();
    const me = await a.me();
    expect(me.booking).toBeNull();
    expect(me.balance).toBe(PRICES.WELCOME - 2000);
    expect(await code(b.bookSpace({ plotId: 'N-07', space: 'whole', months: 1, signedName: 'Bilal Khan' }))).toBe('ok');
  });

  it('renews from the old end date and keeps every agreement', async () => {
    const { a } = await city();
    const first = await a.bookSpace({ plotId: 'N-08', space: 'floor:0', months: 1, signedName: 'Asha Rahman' });
    const renewal = await a.renewBooking(6, 'Asha Rahman');
    expect(renewal.starts).toBe(first.ends);
    expect(renewal.kind).toBe('renewal');
    expect(renewal.no).not.toBe(first.no);
    expect((await a.me()).agreements.map((x) => x.no)).toEqual([renewal.no, first.no]);
  });

  it('ending early returns the deposit but not the rent', async () => {
    const { a } = await city();
    await a.bookSpace({ plotId: 'N-09', space: 'floor:0', months: 6, signedName: 'Asha Rahman' });
    await a.endBooking();
    expect((await a.me()).balance).toBe(PRICES.WELCOME - 1200 * 6);
  });

  it('shares service slots: a slot taken by one startup is taken for everyone', async () => {
    const { a, b } = await city();
    const day = (await a.publicState()).today;
    await a.bookService('cleaning', day, 1);
    expect(await code(b.bookService('cleaning', day, 1))).toBe('taken');
    expect(await code(b.bookService('cleaning', day, 2))).toBe('ok');
    expect(await code(b.bookService('cleaning', addDays(day, 14), 0))).toBe('bad_input');
    expect(await code(b.bookService('desk', day, 0))).toBe('bad_input');
  });

  it('tells every visitor when something changes', async () => {
    const { a, b } = await city();
    let pings = 0;
    b.subscribe(() => pings++);
    await a.bookSpace({ plotId: 'N-10', space: 'floor:0', months: 1, signedName: 'Asha Rahman' });
    await new Promise((r) => setTimeout(r, 5));
    expect(pings).toBeGreaterThan(0);
  });

  it('gives each visitor their own full statement, newest first', async () => {
    const { a, b } = await city();
    await a.claimDaily();
    await b.claimDaily();
    const st = await a.statement('all', 0);
    expect(st.rows.map((r) => r.kind)).toEqual(['daily', 'welcome']);
    expect(st.sumIn).toBe(PRICES.WELCOME + PRICES.DAILY);
    expect((await a.statement('out', 0)).total).toBe(0);
  });

  it('needs a startup to show a statement', async () => {
    const { a } = await city();
    expect(await code(a.asUser('c').statement('all', 0))).toBe('no_startup');
  });

  describe('choosing a building type', () => {
    const book = (b: LocalBackend, plotId: string, space: 'whole' | `floor:${number}`, months: number, name: string) => b.bookSpace({ plotId, space, months, signedName: name });
    const quoteFor = async (b: LocalBackend, plotId: string, typeId: string) => {
      const me = await b.me();
      const bk = me.booking!;
      const pub = await b.publicState();
      const from = typeById(pub.designs.find((d) => d.plotId === plotId)?.typeId ?? DEFAULT_TYPE_ID)!;
      return quoteTypeChange({ street: false, space: bk.space, from, to: typeById(typeId)!, rent: bk.rent, deposit: bk.deposit, ends: bk.ends, today: pub.today });
    };

    it('charges fee + deposit difference + rent difference, and the booking shows the new rent', async () => {
      const { a } = await city();
      await book(a, 'N-13', 'floor:0', 1, 'Asha Rahman');
      const before = (await a.me()).balance;
      const q = await quoteFor(a, 'N-13', 'glass-5');
      if (!q.ok) throw new Error('quote');
      await a.chooseBuildingType('N-13', 'glass-5');
      const me = await a.me();
      expect(before - me.balance).toBe(q.total);
      expect(me.booking).toMatchObject({ rent: q.newRent, deposit: q.newDeposit });
      expect(me.ledger.some((l) => l.kind === 'build' && l.amount === -q.fee)).toBe(true);
      expect((await a.publicState()).designs).toEqual([{ plotId: 'N-13', typeId: 'glass-5' }]);
    });

    it('refunds when the new type is smaller, and the ledger says so', async () => {
      const { a } = await city();
      await book(a, 'N-14', 'floor:0', 6, 'Asha Rahman');
      const before = (await a.me()).balance;
      const q = await quoteFor(a, 'N-14', 'glass-1');
      if (!q.ok) throw new Error('quote');
      expect(q.total).toBeLessThan(0);
      await a.chooseBuildingType('N-14', 'glass-1');
      const me = await a.me();
      expect(me.balance - before).toBe(-q.total);
      expect(me.ledger.filter((l) => l.kind === 'refund').length).toBeGreaterThanOrEqual(2);
    });

    it('changes nothing with too few coins', async () => {
      const { a } = await city();
      await book(a, 'N-15', 'whole', 1, 'Asha Rahman');
      const before = await a.me();
      expect(await code(a.chooseBuildingType('N-15', 'glass-5'))).toBe('funds');
      const after = await a.me();
      expect(after.balance).toBe(before.balance);
      expect(after.booking).toEqual(before.booking);
      expect(after.ledger.length).toBe(before.ledger.length);
      expect((await a.publicState()).designs).toEqual([]);
    });

    it('refuses a type with fewer floors than your own floor, without moving coins', async () => {
      const { a } = await city();
      await book(a, 'N-16', 'floor:1', 1, 'Asha Rahman');
      const before = (await a.me()).balance;
      expect(await code(a.chooseBuildingType('N-16', 'glass-1'))).toBe('floors');
      expect((await a.me()).balance).toBe(before);
    });

    it('locks the type once a second startup is on the plot', async () => {
      const { a, b } = await city();
      await book(a, 'N-17', 'floor:0', 1, 'Asha Rahman');
      await book(b, 'N-17', 'floor:1', 1, 'Bilal Khan');
      const before = (await a.me()).balance;
      expect(await code(a.chooseBuildingType('N-17', 'glass-3'))).toBe('locked');
      expect((await a.me()).balance).toBe(before);
    });

    it('offers the chosen type\'s floors to the next booking', async () => {
      const { a, b } = await city();
      await book(a, 'N-18', 'floor:0', 1, 'Asha Rahman');
      expect(await code(book(b, 'N-18', 'floor:3', 1, 'Bilal Khan'))).toBe('bad_input');
      await a.chooseBuildingType('N-18', 'glass-5');
      expect(await code(book(b, 'N-18', 'floor:3', 1, 'Bilal Khan'))).toBe('ok');
    });

    it('refuses what is not a choice', async () => {
      const { a, b } = await city();
      expect(await code(a.chooseBuildingType('N-19', 'glass-3'))).toBe('no_space');
      await book(a, 'N-19', 'floor:0', 1, 'Asha Rahman');
      expect(await code(a.chooseBuildingType('N-19', DEFAULT_TYPE_ID))).toBe('bad_input');
      expect(await code(a.chooseBuildingType('N-19', 'nonsense'))).toBe('bad_input');
      expect(await code(a.chooseBuildingType('N-20', 'glass-3'))).toBe('no_space');
      expect(await code(b.chooseBuildingType('N-19', 'glass-3'))).toBe('no_space');
      await book(b, 'C-03', 'whole', 1, 'Bilal Khan');
      expect(await code(b.chooseBuildingType('C-03', 'glass-3'))).toBe('bad_input');
      const nobody = a.asUser('nobody');
      expect(await code(nobody.chooseBuildingType('N-19', 'glass-3'))).toBe('no_startup');
    });

    it('clears the design when the only booking ends, or runs out', async () => {
      const { a, b } = await city();
      await book(a, 'N-21', 'floor:0', 1, 'Asha Rahman');
      await a.chooseBuildingType('N-21', 'glass-3');
      await a.endBooking();
      expect((await a.publicState()).designs).toEqual([]);
      let now = Date.now();
      a.setClock(() => now);
      await book(b, 'N-22', 'floor:0', 1, 'Bilal Khan');
      await b.chooseBuildingType('N-22', 'glass-3');
      now += 40 * 86_400_000;
      expect((await a.publicState()).designs).toEqual([]);
    });

    it('renews at the new rent', async () => {
      const { a } = await city();
      await book(a, 'N-23', 'floor:0', 1, 'Asha Rahman');
      await a.chooseBuildingType('N-23', 'glass-5');
      const snap = await a.renewBooking(1, 'Asha Rahman');
      expect(snap.rent).toBe(1920);
      expect(snap.total).toBe(1920);
    });

    it('reprices a booking with 3 days left for one more month', async () => {
      const { a } = await city();
      let now = Date.now();
      a.setClock(() => now);
      await book(a, 'N-24', 'floor:0', 1, 'Asha Rahman');
      const ends = (await a.me()).booking!.ends;
      now += (Math.round((Date.parse(ends) - Date.parse(dhakaToday(now))) / 86_400_000) - 3) * 86_400_000;
      const q = await quoteFor(a, 'N-24', 'glass-3');
      if (!q.ok) throw new Error('quote');
      expect(q.monthsLeft).toBe(1);
      const before = (await a.me()).balance;
      await a.chooseBuildingType('N-24', 'glass-3');
      expect(before - (await a.me()).balance).toBe(q.total);
    });

    it('moves the coins once when two clicks arrive together', async () => {
      const { a } = await city();
      await book(a, 'N-11', 'floor:0', 1, 'Asha Rahman');
      const before = (await a.me()).balance;
      const q = await quoteFor(a, 'N-11', 'glass-3');
      if (!q.ok) throw new Error('quote');
      const results = await Promise.all([code(a.chooseBuildingType('N-11', 'glass-3')), code(a.chooseBuildingType('N-11', 'glass-3'))]);
      expect(results.sort()).toEqual(['bad_input', 'ok']);
      expect(before - (await a.me()).balance).toBe(q.total);
    });
  });
  describe('floor plans', () => {
    const room = (kind: RoomSpec['kind'], size: RoomSpec['size'] = 'S'): RoomSpec => ({ kind, size });
    const three = [room('open-office'), room('meeting'), room('pantry')];
    const book = (b: LocalBackend, plotId: string, space: 'whole' | `floor:${number}`, name: string) => b.bookSpace({ plotId, space, months: 1, signedName: name });
    const builds = async (b: LocalBackend) => (await b.me()).ledger.filter((l) => l.kind === 'build');

    it('saves a plan, charges 150 per room and publishes it', async () => {
      const { a } = await city();
      await book(a, 'N-01', 'floor:0', 'Asha Rahman');
      const before = (await a.me()).balance;
      await a.saveFloorPlan('N-01', 0, three);
      expect(before - (await a.me()).balance).toBe(3 * ROOM_FEE);
      const rows = await builds(a);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ amount: -450, ref: 'fitout:N-01:0' });
      expect((await a.publicState()).plans).toEqual([{ plotId: 'N-01', floor: 0, rooms: three }]);
    });

    it('re-saving the same plan, or the same rooms reordered, charges nothing and adds no ledger row', async () => {
      const { a } = await city();
      await book(a, 'N-01', 'floor:0', 'Asha Rahman');
      await a.saveFloorPlan('N-01', 0, three);
      const bal = (await a.me()).balance;
      await a.saveFloorPlan('N-01', 0, three);
      await a.saveFloorPlan('N-01', 0, [...three].reverse());
      expect((await a.me()).balance).toBe(bal);
      expect(await builds(a)).toHaveLength(1);
    });

    it("changing one room's size charges 150", async () => {
      const { a } = await city();
      await book(a, 'N-01', 'floor:0', 'Asha Rahman');
      await a.saveFloorPlan('N-01', 0, three);
      const bal = (await a.me()).balance;
      await a.saveFloorPlan('N-01', 0, [room('open-office', 'M'), three[1], three[2]]);
      expect(bal - (await a.me()).balance).toBe(ROOM_FEE);
    });

    it('an empty plan clears the floor and costs nothing', async () => {
      const { a } = await city();
      await book(a, 'N-01', 'floor:0', 'Asha Rahman');
      await a.saveFloorPlan('N-01', 0, three);
      const bal = (await a.me()).balance;
      await a.saveFloorPlan('N-01', 0, []);
      expect((await a.me()).balance).toBe(bal);
      expect((await a.publicState()).plans).toEqual([]);
    });

    it('refuses with the right code', async () => {
      const { a } = await city();
      await book(a, 'N-01', 'floor:0', 'Asha Rahman');
      const area = usableArea(typeById(DEFAULT_TYPE_ID)!);
      expect(area).toBeLessThan(12 * 24);
      const save = (rooms: RoomSpec[]) => code(a.saveFloorPlan('N-01', 0, rooms));
      expect(await save(Array.from({ length: 13 }, () => room('washroom')))).toBe('too_many');
      expect(await save(Array.from({ length: 12 }, () => room('washroom', 'L')))).toBe('too_big');
      expect(await save(Array.from({ length: 7 }, () => room('pantry')))).toBe('no_washroom');
      expect(await save([{ kind: 'dungeon' as never, size: 'S' }])).toBe('bad_input');
      expect(await save([{ kind: 'pantry', size: 'XL' as never }])).toBe('bad_input');
      expect(await save(Array.from({ length: 4 }, () => room('open-office', 'L')))).toBe('no_fit');
      expect((await a.publicState()).plans).toEqual([]);
    });

    it('leaves the plan and balance alone when one coin short', async () => {
      const { a } = await city();
      await book(a, 'N-01', 'floor:0', 'Asha Rahman');
      // The catalog's prices are multiples of 10, so spend down to somewhere in [300, 450): short of three rooms.
      const items = ['desk', 'chair', 'router', 'plant'].map((id) => itemById(id)!).sort((x, y) => y.price - x.price);
      for (;;) {
        const bal = (await a.me()).balance;
        if (bal < 3 * ROOM_FEE) break;
        await a.buyItem(items.find((it) => it.price <= bal - 2 * ROOM_FEE)!.id, 1);
      }
      const before = await a.me();
      expect(before.balance).toBeLessThan(3 * ROOM_FEE);
      expect(before.balance).toBeGreaterThanOrEqual(2 * ROOM_FEE);
      expect(await code(a.saveFloorPlan('N-01', 0, three))).toBe('funds');
      const after = await a.me();
      expect(after.balance).toBe(before.balance);
      expect(after.ledger.length).toBe(before.ledger.length);
      expect((await a.publicState()).plans).toEqual([]);
      await a.saveFloorPlan('N-01', 0, three.slice(0, 2));
      expect((await a.publicState()).plans).toHaveLength(1);
    });

    it('refuses a floor the visitor does not rent', async () => {
      const { a, b } = await city();
      await book(a, 'N-01', 'floor:0', 'Asha Rahman');
      const before = (await a.me()).balance;
      expect(await code(a.saveFloorPlan('N-01', 1, three))).toBe('no_space');
      expect(await code(b.saveFloorPlan('N-01', 0, three))).toBe('no_space');
      expect(await code(a.saveFloorPlan('N-01', 5, three))).toBe('no_space');
      expect(await code(a.saveFloorPlan('N-99', 0, three))).toBe('no_space');
      expect((await a.me()).balance).toBe(before);
      expect((await a.publicState()).plans).toEqual([]);
    });

    it('refuses a tenant with no startup and Main Street shells', async () => {
      const { a } = await city();
      const nobody = a.asUser('zed');
      expect(await code(nobody.saveFloorPlan('N-01', 0, three))).toBe('no_startup');
      const street = PLOTS.find((p) => p.street && !p.storeId)!;
      expect(await code(a.saveFloorPlan(street.id, 0, three))).toBe('no_space');
    });

    it('a whole-building tenant can plan any floor', async () => {
      const { a } = await city();
      await book(a, 'N-01', 'whole', 'Asha Rahman');
      expect(await code(a.saveFloorPlan('N-01', 0, [room('pantry')]))).toBe('ok');
      expect(await code(a.saveFloorPlan('N-01', 1, [room('lounge')]))).toBe('ok');
      expect((await a.publicState()).plans).toHaveLength(2);
    });

    it("changing the building type clears the plot's plans", async () => {
      const { a } = await city();
      await book(a, 'N-01', 'whole', 'Asha Rahman');
      await a.saveFloorPlan('N-01', 0, three);
      await a.saveFloorPlan('N-01', 1, three);
      await a.chooseBuildingType('N-01', 'glass-3');
      expect((await a.publicState()).plans).toEqual([]);
    });

    it('ending a booking, or letting it expire, removes the plans', async () => {
      const { a, b } = await city();
      await book(a, 'N-01', 'floor:0', 'Asha Rahman');
      await a.saveFloorPlan('N-01', 0, three);
      await a.endBooking();
      expect((await a.publicState()).plans).toEqual([]);
      let t = Date.now();
      a.setClock(() => t);
      await book(b, 'N-02', 'floor:0', 'Bilal Khan');
      await b.saveFloorPlan('N-02', 0, three);
      t += 40 * 86400000;
      expect((await b.publicState()).plans).toEqual([]);
    });
    it('a floor tenant leaving, or expiring, clears only that floor while the other tenant stays', async () => {
      const { a, b } = await city();
      await book(a, 'N-03', 'floor:0', 'Asha Rahman');
      await b.bookSpace({ plotId: 'N-03', space: 'floor:1', months: 6, signedName: 'Bilal Khan' });
      await a.saveFloorPlan('N-03', 0, three);
      await b.saveFloorPlan('N-03', 1, three);
      await a.endBooking();
      const plans = (await b.publicState()).plans;
      expect(plans.map((p) => p.floor)).toEqual([1]);
      const c = a.asUser('c');
      await c.registerStartup(reg('Gamma', 'Gita Das'));
      await c.bookSpace({ plotId: 'N-03', space: 'floor:0', months: 1, signedName: 'Gita Das' });
      expect((await c.publicState()).plans.map((p) => p.floor)).toEqual([1]);
      // expiry: floor 0 lapses after a month, floor 1 (6 months) stays
      await c.saveFloorPlan('N-03', 0, three);
      let t = Date.now();
      c.setClock(() => t);
      t += 40 * 86400000;
      expect((await b.publicState()).plans.map((p) => p.floor)).toEqual([1]);
    });
  });
});
