import { BUILD_OPTIONS, DEFAULT_AVATAR, type AvatarLook, type BodyBuild } from './config';

/** Basic English + Banglish profanity blocklist for player display names & chat. */
const BANNED_WORDS = [
  'fuck', 'shit', 'bitch', 'asshole', 'bastard', 'dick', 'pussy', 'cunt', 'nigger', 'faggot',
  'madarchod', 'behenchod', 'banchod', 'magi', 'khanki', 'bokachoda', 'choda', 'harami', 'shala',
];

export function containsProfanity(text: string): boolean {
  const clean = text.toLowerCase().replace(/[^a-z0-9\s]/g, '');
  const tokens = clean.split(/\s+/).filter(Boolean);
  for (const word of BANNED_WORDS) {
    if (tokens.includes(word) || clean.replace(/\s+/g, '').includes(word)) return true;
  }
  return false;
}

export type NameValidationResult =
  | { ok: true; name: string }
  | { ok: false; code: 'bad_input' | 'profanity'; message: string };

export function validateDisplayName(raw: string): NameValidationResult {
  const name = raw.trim().replace(/\s+/g, ' ');
  if (name.length < 3 || name.length > 16) {
    return { ok: false, code: 'bad_input', message: 'Display name must be 3 to 16 characters.' };
  }
  if (!/^[A-Za-z0-9 _-]+$/.test(name)) {
    return { ok: false, code: 'bad_input', message: 'Use only English letters, numbers, spaces, _ or -.' };
  }
  if (containsProfanity(name)) {
    return { ok: false, code: 'profanity', message: 'Please choose a respectful display name.' };
  }
  return { ok: true, name };
}

export function normalizeAvatar(input?: Partial<AvatarLook> | null): AvatarLook {
  const hex = (v: unknown, fallback: string) =>
    typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v.toLowerCase() : fallback;
  const build: BodyBuild =
    input?.build && (BUILD_OPTIONS as readonly string[]).includes(input.build) ? input.build : DEFAULT_AVATAR.build;
  return {
    skin: hex(input?.skin, DEFAULT_AVATAR.skin),
    hair: hex(input?.hair, DEFAULT_AVATAR.hair),
    shirt: hex(input?.shirt, DEFAULT_AVATAR.shirt),
    build,
  };
}
