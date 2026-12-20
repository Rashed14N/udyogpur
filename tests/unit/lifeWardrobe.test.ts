import { describe, expect, it } from 'vitest';
import { FREE_STARTER_IDS, WARDROBE_ITEMS, canBuyWardrobeItem, equipWardrobeItem } from '../../src/life/wardrobe';

describe('wardrobe & fitting booth rules', () => {
  it('provides free starter clothes across top, bottom, and shoes', () => {
    expect(WARDROBE_ITEMS.length).toBeGreaterThanOrEqual(15);
    expect(FREE_STARTER_IDS).toContain('top_tee_teal');
    expect(FREE_STARTER_IDS).toContain('bot_jeans_dark');
    expect(FREE_STARTER_IDS).toContain('shoe_runner_white');
  });

  it('validates purchases against ownership and bank balance', () => {
    expect(canBuyWardrobeItem('top_tee_teal', FREE_STARTER_IDS, 500)).toEqual({ ok: false, code: 'owned' });
    expect(canBuyWardrobeItem('top_jacket_leather', FREE_STARTER_IDS, 100)).toEqual({ ok: false, code: 'funds' });
    const ok = canBuyWardrobeItem('top_uniform_police', FREE_STARTER_IDS, 300);
    expect(ok.ok).toBe(true);
  });

  it('only allows equipping owned items', () => {
    expect(equipWardrobeItem({}, 'top_jacket_leather', FREE_STARTER_IDS)).toEqual({ ok: false, code: 'not_owned' });
    const eq = equipWardrobeItem({}, 'top_uniform_police', [...FREE_STARTER_IDS, 'top_uniform_police']);
    expect(eq).toEqual({ ok: true, next: { top: 'top_uniform_police' } });
  });
});
