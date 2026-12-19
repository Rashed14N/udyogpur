/**
 * The Bank's statement: a visitor's ledger, newest first, filtered to money in, money out or
 * both, and cut into pages. Pure, so LocalBackend and the tests share it.
 */
import type { LedgerEntry } from '../net/types';

export type StatementFilter = 'all' | 'in' | 'out';
export const STATEMENT_PAGE = 20;

export interface StatementPage {
  rows: LedgerEntry[];
  /** 0-based, clamped to the pages there are. */
  page: number;
  /** At least 1, even with no rows. */
  pages: number;
  total: number;
  /** Over the filtered entries; sumOut is positive. */
  sumIn: number;
  sumOut: number;
}

export const matchesFilter = (amount: number, f: StatementFilter): boolean => (f === 'in' ? amount > 0 : f === 'out' ? amount < 0 : true);

export const pageCount = (total: number): number => Math.max(1, Math.ceil(total / STATEMENT_PAGE));
export const clampPage = (page: number, total: number): number => Math.min(Math.max(0, Math.floor(page)), pageCount(total) - 1);

export function statementPage(entries: readonly LedgerEntry[], filter: StatementFilter, page: number): StatementPage {
  const list = entries.filter((e) => matchesFilter(e.amount, filter));
  const p = clampPage(page, list.length);
  let sumIn = 0;
  let sumOut = 0;
  for (const e of list) e.amount > 0 ? (sumIn += e.amount) : (sumOut -= e.amount);
  return { rows: list.slice(p * STATEMENT_PAGE, (p + 1) * STATEMENT_PAGE), page: p, pages: pageCount(list.length), total: list.length, sumIn, sumOut };
}
