import { describe, it, expect } from 'vitest';
import { ROOM_KINDS, ROOM_DIMS, MAX_ROOMS, ROOM_FEE, CORRIDOR_W, roomArea, validatePlan, planFee, type RoomSpec } from '../../src/economy/rooms';

const o = (size: RoomSpec['size'] = 'S'): RoomSpec => ({ kind: 'private-office', size });

describe('room kinds and sizes', () => {
  it('has the 12 kinds, each with English and Bangla names', () => {
    expect(ROOM_KINDS).toHaveLength(12);
    expect(new Set(ROOM_KINDS.map((k) => k.id)).size).toBe(12);
    for (const k of ROOM_KINDS) {
      expect(k.en.length).toBeGreaterThan(0);
      expect(k.bn.length).toBeGreaterThan(0);
    }
  });
  it('sizes are S 4x4, M 4x6, L 6x8', () => {
    expect(ROOM_DIMS).toEqual({ S: { depth: 4, width: 4 }, M: { depth: 4, width: 6 }, L: { depth: 6, width: 8 } });
    expect(roomArea(o('L'))).toBe(48);
    expect([CORRIDOR_W, MAX_ROOMS, ROOM_FEE]).toEqual([2, 12, 150]);
  });
});

describe('validatePlan', () => {
  it('flags too many rooms', () => expect(validatePlan(Array.from({ length: 13 }, () => o()), 9999)).toBe('count'));
  it('flags unknown kind and size', () => {
    expect(validatePlan([{ kind: 'x', size: 'S' } as unknown as RoomSpec], 100)).toBe('kind');
    expect(validatePlan([{ kind: 'lab', size: 'XL' } as unknown as RoomSpec], 100)).toBe('size');
  });
  it('flags area above usable', () => {
    expect(validatePlan([o('L'), o('L')], 95)).toBe('area');
    expect(validatePlan([o('L'), o('L')], 96)).toBeNull();
  });
  it('washroom rule', () => {
    const seven = Array.from({ length: 7 }, () => o());
    expect(validatePlan(seven, 999)).toBe('washroom');
    expect(validatePlan([...seven.slice(1), { kind: 'washroom', size: 'S' }], 999)).toBeNull();
    expect(validatePlan(seven.slice(1), 999)).toBeNull();
  });
  it('accepts empty', () => expect(validatePlan([], 0)).toBeNull());
});

describe('planFee', () => {
  const a = { kind: 'lab', size: 'M' } as RoomSpec;
  const b = { kind: 'pantry', size: 'S' } as RoomSpec;
  const c = { kind: 'lounge', size: 'L' } as RoomSpec;
  it('charges all new', () => expect(planFee([], [a, b, c])).toBe(450));
  it('identical and reordered are free', () => {
    expect(planFee([a, b], [a, b])).toBe(0);
    expect(planFee([a, b, c], [c, a, b])).toBe(0);
  });
  it('changed size charges one', () => expect(planFee([a], [{ ...a, size: 'L' }])).toBe(150));
  it('removal is free', () => expect(planFee([a, b], [a])).toBe(0));
  it('counts multiplicity', () => expect(planFee([o()], [o(), o()])).toBe(150));
});
