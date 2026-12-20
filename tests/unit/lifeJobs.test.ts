import { describe, expect, it } from 'vitest';
import { DEFAULT_AVATAR } from '../../src/life/config';
import { DAILY_FULL_RATE_BAND, ENERGY_MAX, JOBS, TOTAL_JOB_SLOTS, calculateShiftPay, levelFromXp } from '../../src/life/jobs';
import { NPC_CITIZENS, npcFilledCounts } from '../../src/life/npcs';
import { LocalLifeBackend } from '../../src/net/localLifeBackend';

describe('jobs catalog & 100 NPC citizens', () => {
  it('defines 28 jobs with 247 slots and 100 NPCs holding 100 slots', () => {
    expect(JOBS.length).toBe(28);
    expect(TOTAL_JOB_SLOTS).toBe(247);
    expect(NPC_CITIZENS.length).toBe(100);

    const filled = npcFilledCounts();
    const sum = Object.values(filled).reduce((a, b) => a + b, 0);
    expect(sum).toBe(100);
    // Every job stays open on day one
    for (const j of JOBS) {
      expect(filled[j.id]).toBeLessThan(j.slots);
    }
  });

  it('scales shift pay across the daily full-rate band', () => {
    expect(calculateShiftPay(200, 0)).toBe(200);
    expect(calculateShiftPay(200, DAILY_FULL_RATE_BAND - 100)).toBe(150); // 100 full + 100 at 50%
    expect(calculateShiftPay(200, DAILY_FULL_RATE_BAND)).toBe(100); // all at 50%
  });

  it('levels up every 100 XP', () => {
    expect(levelFromXp(0)).toBe(1);
    expect(levelFromXp(99)).toBe(1);
    expect(levelFromXp(100)).toBe(2);
    expect(levelFromXp(350)).toBe(4);
  });
});

describe('LocalLifeBackend jobs & shifts', () => {
  it('enforces level gates, updates slots, pays to bank, spends energy, and frees slot on quit', async () => {
    const db = new LocalLifeBackend(false);
    await db.signInAsGuest();
    await db.createProfile('Worker One', DEFAULT_AVATAR, true);

    // Police requires level 2
    await expect(db.applyJob('police')).rejects.toThrow(/level 2/i);

    await db.applyJob('cashier');
    let st = await db.state();
    expect(st.jobId).toBe('cashier');
    const cashierAfterApply = st.jobFilled.cashier;

    const shift = await db.completeShift();
    expect(shift.paid).toBe(120);
    expect(shift.xpGain).toBe(25);

    st = await db.state();
    expect(st.bank).toBe(100000 + 120);
    expect(st.energy).toBe(ENERGY_MAX - 15);
    expect(st.xp).toBe(25);

    await db.quitJob();
    st = await db.state();
    expect(st.jobId).toBeNull();
    expect(st.jobFilled.cashier).toBe(cashierAfterApply - 1);
  });
});
