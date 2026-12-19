import { describe, expect, it, vi } from 'vitest';

vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
// setLang() also refreshes the page; there is no page in Node, so give it an empty one.
vi.stubGlobal('document', { documentElement: { lang: '' }, querySelectorAll: () => [] });
const { t, num, setLang, itemsText } = await import('../../src/i18n/i18n');
const src = await import('node:fs').then((fs) => fs.readFileSync(new URL('../../src/i18n/i18n.ts', import.meta.url), 'utf8'));

// Pull every  'key': ['English', 'বাংলা']  pair out of the source so the test needs no export.
const pairs = [...src.matchAll(/^\s*'([\w.]+)':\s*\[\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")\s*,\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")\s*,?\s*\]/gm)].map((m) => ({
  key: m[1],
  en: m[2] ?? m[3],
  bn: m[4] ?? m[5],
}));

describe('translations', () => {
  it('found the string table', () => expect(pairs.length).toBeGreaterThan(100));
  it('tells a visitor in the Bank or Admin Building where to register (the City Center)', () => {
    const p = pairs.find((q) => q.key === 'cc.registerFirst')!;
    expect(p.en).toMatch(/City Center/);
    expect(p.bn).toMatch(/সিটি সেন্টার/);
  });
  it('sends a visitor with too few coins to the Bank for daily coins', () => {
    const p = pairs.find((q) => q.key === 'cc.err.funds')!;
    expect(p.en).toMatch(/Bank/);
    expect(p.bn).toMatch(/ব্যাংক/);
  });
  it('has non-empty English and Bangla for every key', () => {
    for (const p of pairs) {
      expect(p.en.length, p.key).toBeGreaterThan(0);
      expect(p.bn.length, p.key).toBeGreaterThan(0);
    }
  });
  it('uses the same {placeholders} in both languages', () => {
    const vars = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
    for (const p of pairs) expect(vars(p.bn), p.key).toBe(vars(p.en));
  });
  it('contains Bangla script in the Bangla column (except language-neutral strings)', () => {
    const neutral = new Set(['ctl.lang', 'loc.centre']); // loc.centre: only placeholders, both already Bangla
    for (const p of pairs) if (!neutral.has(p.key)) expect(/[\u0980-\u09FF]/.test(p.bn), p.key).toBe(true);
  });
});

describe('t() and numbers', () => {
  it('switches language and fills variables', () => {
    setLang('en');
    expect(t('toast.teleported', { place: 'X' })).toBe('Teleported to X');
    expect(itemsText(1)).toBe('1 item');
    expect(itemsText(3)).toBe('3 items');
    setLang('bn');
    expect(t('toast.teleported', { place: 'X' })).toContain('X');
    expect(num('$1,299')).toBe('$১,২৯৯');
    expect(itemsText(2)).toBe('২টি পণ্য');
    setLang('en');
    expect(num(42)).toBe('42');
  });
});
