import { describe, expect, it } from 'vitest';
import { getWorldClock } from '../../src/life/clock';
import { DEFAULT_AVATAR, LIFE_CONFIG } from '../../src/life/config';
import { containsProfanity, normalizeAvatar, validateDisplayName } from '../../src/life/profile';
import { calcDeposit, calcTransfer, calcWithdraw, formatUc } from '../../src/life/wallet';
import { LocalLifeBackend } from '../../src/net/localLifeBackend';

describe('world clock', () => {
  it('computes day, formatted time, and period deterministically', () => {
    const epoch = Date.UTC(2026, 0, 1, 0, 0, 0);
    const midnight = getWorldClock(epoch);
    expect(midnight.day).toBe(1);
    expect(midnight.formatted).toBe('00:00');
    expect(midnight.isNight).toBe(true);
    expect(midnight.period).toBe('Night');

    // Halfway through 96-minute game day = 12:00 Day
    const noon = getWorldClock(epoch + (LIFE_CONFIG.GAME_DAY_MINUTES / 2) * 60 * 1000);
    expect(noon.day).toBe(1);
    expect(noon.hour).toBe(12);
    expect(noon.isNight).toBe(false);
    expect(noon.period).toBe('Day');

    // Next day
    const day2 = getWorldClock(epoch + LIFE_CONFIG.GAME_DAY_MINUTES * 60 * 1000);
    expect(day2.day).toBe(2);
    expect(day2.formatted).toBe('00:00');
  });
});

describe('profile & name validation', () => {
  it('accepts clean English display names and normalizes spaces', () => {
    const res = validateDisplayName('  Rashed   Khan ');
    expect(res).toEqual({ ok: true, name: 'Rashed Khan' });
  });

  it('rejects too-short, invalid chars, and profanity', () => {
    expect(validateDisplayName('ab').ok).toBe(false);
    expect(validateDisplayName('Bad@Name!').ok).toBe(false);
    expect(containsProfanity('bokachoda')).toBe(true);
    expect(validateDisplayName('hello fuck').ok).toBe(false);
  });

  it('normalizes invalid avatar values to defaults', () => {
    expect(normalizeAvatar({ skin: 'nope', build: 'giant' as never })).toEqual(DEFAULT_AVATAR);
  });
});

describe('wallet arithmetic', () => {
  it('handles deposit, withdraw, cap, and transfer limits', () => {
    expect(calcDeposit({ cash: 200, bank: 300 }, 50)).toEqual({ ok: true, amount: 50, next: { cash: 150, bank: 350 } });
    expect(calcDeposit({ cash: 20, bank: 300 }, 50)).toEqual({ ok: false, code: 'funds' });
    expect(calcDeposit({ cash: 200, bank: 300 }, 0)).toEqual({ ok: false, code: 'bad_input' });

    expect(calcWithdraw({ cash: 200, bank: 300 }, 100)).toEqual({ ok: true, amount: 100, next: { cash: 300, bank: 200 } });
    expect(calcWithdraw({ cash: 4950, bank: 300 }, 100)).toEqual({ ok: false, code: 'cap' });

    expect(calcTransfer({ cash: 0, bank: 500 }, 200)).toEqual({ ok: true, amount: 200, next: { cash: 0, bank: 300 } });
    expect(calcTransfer({ cash: 0, bank: 20000 }, LIFE_CONFIG.MAX_TRANSFER + 1)).toEqual({ ok: false, code: 'max_transfer' });
    expect(formatUc(1500)).toBe('1,500 UC');
  });
});

describe('LocalLifeBackend parity', () => {
  it('creates profile with 200 cash + 300 bank, deposits, withdraws, transfers, and drops cash bag', async () => {
    const db = new LocalLifeBackend(false);
    await db.signInAsGuest();

    // Seeded citizen name should be rejected
    await expect(db.createProfile('Karim Uddin', DEFAULT_AVATAR, true)).rejects.toThrow(/taken/i);

    await db.createProfile('Rashed Dev', DEFAULT_AVATAR, true);
    let st = await db.state();
    expect(st.cash).toBe(200);
    expect(st.bank).toBe(100000);
    expect(st.profile?.displayName).toBe('Rashed Dev');

    await db.deposit(100);
    st = await db.state();
    expect(st.cash).toBe(100);
    expect(st.bank).toBe(100100);

    await db.withdraw(50);
    st = await db.state();
    expect(st.cash).toBe(150);
    expect(st.bank).toBe(100050);

    await db.transfer('Karim Uddin', 150);
    st = await db.state();
    expect(st.bank).toBe(99900);

    await db.setAppearance({ ...DEFAULT_AVATAR, shirt: '#dc2626', build: 'broad' });
    st = await db.state();
    expect(st.profile?.shirt).toBe('#dc2626');
    expect(st.profile?.build).toBe('broad');

    await db.dropCashBag(0, 0, 0);
    st = await db.state();
    expect(st.cash).toBe(0);
    expect(st.ledger.length).toBeGreaterThanOrEqual(5);
  });
});
