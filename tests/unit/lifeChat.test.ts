import { describe, expect, it } from 'vitest';
import { CHAT_COOLDOWN_MS, CHAT_MAX_LEN, canSendChat, isInRange, validateChatText } from '../../src/life/chat';
import { DEFAULT_AVATAR } from '../../src/life/config';
import { LocalPresenceTransport } from '../../src/net/presence';

describe('chat validation & rate limiting', () => {
  it('accepts clean text and rejects empty, over-limit, or profanity', () => {
    expect(validateChatText('  Hello   city! ')).toEqual({ ok: true, text: 'Hello city!' });
    expect(validateChatText('   ')).toEqual({ ok: false, reason: 'empty' });
    expect(validateChatText('a'.repeat(CHAT_MAX_LEN + 1))).toEqual({ ok: false, reason: 'too_long' });
    expect(validateChatText('you are bokachoda')).toEqual({ ok: false, reason: 'profanity' });
  });

  it('enforces 2s cooldown and 22m nearby range', () => {
    expect(canSendChat(1000, 2500)).toBe(false);
    expect(canSendChat(1000, 1000 + CHAT_COOLDOWN_MS)).toBe(true);
    expect(isInRange(0, 0, 10, 10)).toBe(true);
    expect(isInRange(0, 0, 30, 0)).toBe(false);
  });
});

describe('LocalPresenceTransport', () => {
  it('tracks demo citizens, sends chat, and hides messages from blocked users', () => {
    const tr = new LocalPresenceTransport();
    tr.start({ userId: 'u1', displayName: 'Player 1', ...DEFAULT_AVATAR, x: 0, y: 0, z: 0, yaw: 0, updatedAt: Date.now() });

    expect(tr.getPlayers().length).toBeGreaterThanOrEqual(2);
    expect(tr.getMessages().length).toBeGreaterThanOrEqual(1);

    tr.sendChat('nearby', 'Hey everyone!');
    expect(tr.getMessages()[0].text).toBe('Hey everyone!');

    tr.block('npc-karim');
    expect(tr.isBlocked('npc-karim')).toBe(true);
    expect(tr.getMessages().some((m) => m.fromId === 'npc-karim')).toBe(false);

    tr.unblock('npc-karim');
    expect(tr.getMessages().some((m) => m.fromId === 'npc-karim')).toBe(true);
    tr.stop();
  });
});
