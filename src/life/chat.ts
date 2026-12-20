import { containsProfanity } from './profile';

export const CHAT_MAX_LEN = 200;
export const CHAT_COOLDOWN_MS = 2000;
export const NEARBY_RANGE_M = 22;

export type ChatKind = 'nearby' | 'shout' | 'private';

export interface ChatMessage {
  id: string;
  fromId: string;
  fromName: string;
  kind: ChatKind;
  toId?: string;
  text: string;
  at: number;
}

export type ChatValidation =
  | { ok: true; text: string }
  | { ok: false; reason: 'empty' | 'too_long' | 'profanity' };

export function validateChatText(raw: string): ChatValidation {
  const text = raw.trim().replace(/\s+/g, ' ');
  if (!text) return { ok: false, reason: 'empty' };
  if (text.length > CHAT_MAX_LEN) return { ok: false, reason: 'too_long' };
  if (containsProfanity(text)) return { ok: false, reason: 'profanity' };
  return { ok: true, text };
}

export function canSendChat(lastSentMs: number, nowMs: number, cooldownMs: number = CHAT_COOLDOWN_MS): boolean {
  return nowMs - lastSentMs >= cooldownMs;
}

export function isInRange(ax: number, az: number, bx: number, bz: number, rangeM: number = NEARBY_RANGE_M): boolean {
  const dx = ax - bx;
  const dz = az - bz;
  return dx * dx + dz * dz <= rangeM * rangeM;
}
