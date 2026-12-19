import { describe, expect, it } from 'vitest';
import { STATEMENT_PAGE, statementPage } from '../../src/economy/statement';
import type { LedgerEntry } from '../../src/net/types';

// Newest first, as the ledger is kept: +100, −40, +100, −40, …
const entries: LedgerEntry[] = Array.from({ length: 45 }, (_, i) => ({ amount: i % 2 ? -40 : 100, balanceAfter: 0, kind: i % 2 ? 'buy' : 'daily', ref: String(i), at: new Date(2026, 0, 45 - i).toISOString() }));

describe('the bank statement', () => {
  it('pages 20 rows at a time, newest first', () => {
    expect(STATEMENT_PAGE).toBe(20);
    const p0 = statementPage(entries, 'all', 0);
    expect([p0.pages, p0.total, p0.rows.length, p0.page]).toEqual([3, 45, 20, 0]);
    expect(p0.rows[0].ref).toBe('0');
    const p2 = statementPage(entries, 'all', 2);
    expect(p2.rows.map((r) => r.ref)).toEqual(['40', '41', '42', '43', '44']);
  });
  it('clamps a page past the end to the last page, and below zero to the first', () => {
    expect(statementPage(entries, 'all', 7).page).toBe(2);
    expect(statementPage(entries, 'all', -3).page).toBe(0);
  });
  it('filters money in and money out, and their totals add back up', () => {
    const all = statementPage(entries, 'all', 0);
    const inn = statementPage(entries, 'in', 0);
    const out = statementPage(entries, 'out', 0);
    expect(inn.total).toBe(23);
    expect(out.total).toBe(22);
    expect(inn.rows.every((r) => r.amount > 0)).toBe(true);
    expect(out.rows.every((r) => r.amount < 0)).toBe(true);
    expect([inn.sumIn, inn.sumOut]).toEqual([2300, 0]);
    expect([out.sumIn, out.sumOut]).toEqual([0, 880]);
    expect([all.sumIn, all.sumOut]).toEqual([2300, 880]);
    expect(out.pages).toBe(2);
  });
  it('has one empty page when there is nothing yet', () => {
    expect(statementPage([], 'all', 0)).toEqual({ rows: [], page: 0, pages: 1, total: 0, sumIn: 0, sumOut: 0 });
  });
});
