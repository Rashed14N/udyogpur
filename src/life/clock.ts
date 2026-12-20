import { LIFE_CONFIG } from './config';

export type DayPeriod = 'Morning' | 'Day' | 'Evening' | 'Night';

export interface WorldClockState {
  day: number;
  hour: number;
  minute: number;
  /** Zero-padded 24h time, e.g. "14:05". */
  formatted: string;
  period: DayPeriod;
  isNight: boolean;
  /** 0..1 fraction through the current game day. */
  fraction: number;
}

/** Fixed epoch so every online player sees the exact same game day & clock. */
const EPOCH_MS = Date.UTC(2026, 0, 1, 0, 0, 0);
const GAME_DAY_MS = LIFE_CONFIG.GAME_DAY_MINUTES * 60 * 1000;

export function getWorldClock(nowMs: number = Date.now()): WorldClockState {
  const elapsed = Math.max(0, nowMs - EPOCH_MS);
  const day = Math.floor(elapsed / GAME_DAY_MS) + 1;
  const fraction = (elapsed % GAME_DAY_MS) / GAME_DAY_MS;
  const totalMinutes = Math.floor(fraction * 24 * 60);
  const hour = Math.floor(totalMinutes / 60) % 24;
  const minute = totalMinutes % 60;
  const formatted = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;

  let period: DayPeriod = 'Day';
  if (hour >= 5 && hour < 10) period = 'Morning';
  else if (hour >= 10 && hour < 17) period = 'Day';
  else if (hour >= 17 && hour < 20) period = 'Evening';
  else period = 'Night';

  return {
    day,
    hour,
    minute,
    formatted,
    period,
    isNight: hour >= 20 || hour < 5,
    fraction,
  };
}
