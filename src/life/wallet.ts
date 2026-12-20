import { LIFE_CONFIG } from './config';

export interface WalletBalances {
  cash: number;
  bank: number;
}

export type WalletErrorCode = 'bad_input' | 'funds' | 'cap' | 'max_transfer';

export type WalletResult =
  | { ok: true; next: WalletBalances; amount: number }
  | { ok: false; code: WalletErrorCode };

function parsePositiveInt(amount: number): number | null {
  if (!Number.isInteger(amount) || amount <= 0) return null;
  return amount;
}

/** Move cash from pocket into the safe bank account. */
export function calcDeposit(wallet: WalletBalances, amount: number): WalletResult {
  const n = parsePositiveInt(amount);
  if (n === null) return { ok: false, code: 'bad_input' };
  if (wallet.cash < n) return { ok: false, code: 'funds' };
  return { ok: true, amount: n, next: { cash: wallet.cash - n, bank: wallet.bank + n } };
}

/** Move money from bank into pocket cash (enforces POCKET_CASH_CAP). */
export function calcWithdraw(wallet: WalletBalances, amount: number): WalletResult {
  const n = parsePositiveInt(amount);
  if (n === null) return { ok: false, code: 'bad_input' };
  if (wallet.bank < n) return { ok: false, code: 'funds' };
  if (wallet.cash + n > LIFE_CONFIG.POCKET_CASH_CAP) return { ok: false, code: 'cap' };
  return { ok: true, amount: n, next: { cash: wallet.cash + n, bank: wallet.bank - n } };
}

/** Debit bank for a player-to-player transfer. */
export function calcTransfer(wallet: WalletBalances, amount: number): WalletResult {
  const n = parsePositiveInt(amount);
  if (n === null) return { ok: false, code: 'bad_input' };
  if (n > LIFE_CONFIG.MAX_TRANSFER) return { ok: false, code: 'max_transfer' };
  if (wallet.bank < n) return { ok: false, code: 'funds' };
  return { ok: true, amount: n, next: { cash: wallet.cash, bank: wallet.bank - n } };
}

export function formatUc(value: number): string {
  return `${Math.round(value).toLocaleString('en-US')} ${LIFE_CONFIG.COIN_LABEL}`;
}
