/**
 * Tunable constants for City Life (Stage 1: Foundation).
 * All rules mirror supabase/city_life_schema.sql. Play money only.
 */
export const LIFE_CONFIG = {
  /** Starting pocket cash (can be stolen or dropped on leave). */
  START_CASH: 200,
  /** Starting bank balance (safe, persists across sessions). */
  START_BANK: 100000,
  /** Maximum cash a player may carry in their pocket. */
  POCKET_CASH_CAP: 5000,
  /** Maximum single bank transfer to another player. */
  MAX_TRANSFER: 10000,
  /** Minutes a dropped cash bag remains on the ground after leaving. */
  CASH_BAG_MINUTES: 10,
  /** Real minutes per in-game day (96 min = 1 game day). */
  GAME_DAY_MINUTES: 96,
  /** Currency label. */
  COIN_LABEL: 'UC',
} as const;

export const SKIN_TONES = ['#f6d5b8', '#e8b992', '#d29c70', '#b4784d', '#8c5633', '#5c3822'] as const;
export const HAIR_COLORS = ['#1c1917', '#3f2e21', '#6b4423', '#a16207', '#9ca3af', '#7f1d1d'] as const;
export const SHIRT_COLORS = ['#0f766e', '#2563eb', '#dc2626', '#d97706', '#7c3aed', '#1f2937', '#e2e8f0'] as const;
export const BUILD_OPTIONS = ['slim', 'regular', 'broad'] as const;

export type BodyBuild = (typeof BUILD_OPTIONS)[number];

export interface AvatarLook {
  skin: string;
  hair: string;
  shirt: string;
  build: BodyBuild;
}

export const DEFAULT_AVATAR: AvatarLook = {
  skin: SKIN_TONES[2],
  hair: HAIR_COLORS[0],
  shirt: SHIRT_COLORS[0],
  build: 'regular',
};
