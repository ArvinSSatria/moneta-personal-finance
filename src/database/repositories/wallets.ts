import type { SQLiteDatabase } from 'expo-sqlite';

import { requireDate, requireId, requireRupiah, requireText } from '@/src/database/repositories/validation';
import type { Wallet, WalletType } from '@/src/types/finance';

export type WalletInput = { name: string; initialBalance: number; type: WalletType };
export type WalletWithBalance = Wallet & { balance: number };

export class InsufficientWalletBalanceError extends Error {
  readonly walletId: number;
  readonly available: number;
  readonly required: number;

  constructor(walletId: number, available: number, required: number) {
    super('Insufficient wallet balance.');
    this.name = 'InsufficientWalletBalanceError';
    this.walletId = walletId;
    this.available = available;
    this.required = required;
  }
}

export async function listWallets(db: SQLiteDatabase): Promise<Wallet[]> {
  return db.getAllAsync<Wallet>('SELECT * FROM wallets ORDER BY created_at, id');
}

export async function listWalletsWithBalances(db: SQLiteDatabase): Promise<WalletWithBalance[]> {
  const rows = await db.getAllAsync<WalletWithBalance>(`
    SELECT w.*, w.initial_balance
      + COALESCE((SELECT SUM(CASE WHEN t.type = 'income' THEN t.amount ELSE -t.amount END)
          FROM transactions t WHERE t.wallet_id = w.id), 0)
      + COALESCE((SELECT SUM(tr.amount) FROM transfers tr WHERE tr.to_wallet_id = w.id), 0)
      - COALESCE((SELECT SUM(tr.amount) FROM transfers tr WHERE tr.from_wallet_id = w.id), 0)
      + COALESCE((SELECT SUM(s.sale_price) FROM asset_sales s WHERE s.wallet_id = w.id), 0) AS balance
    FROM wallets w ORDER BY w.created_at, w.id
  `);
  return rows.map((row) => ({ ...row, balance: requireRupiah(row.balance, 'Wallet balance') }));
}

export async function listWalletsWithBalancesAsOf(db: SQLiteDatabase, date: string): Promise<WalletWithBalance[]> {
  const through = requireDate(date);
  const rows = await db.getAllAsync<WalletWithBalance>(`
    SELECT w.*, w.initial_balance
      + COALESCE((SELECT SUM(CASE WHEN t.type = 'income' THEN t.amount ELSE -t.amount END)
          FROM transactions t WHERE t.wallet_id = w.id AND t.date <= ?), 0)
      + COALESCE((SELECT SUM(tr.amount) FROM transfers tr WHERE tr.to_wallet_id = w.id AND tr.date <= ?), 0)
      - COALESCE((SELECT SUM(tr.amount) FROM transfers tr WHERE tr.from_wallet_id = w.id AND tr.date <= ?), 0)
      + COALESCE((SELECT SUM(s.sale_price) FROM asset_sales s WHERE s.wallet_id = w.id AND s.date <= ?), 0) AS balance
    FROM wallets w ORDER BY w.created_at, w.id
  `, through, through, through, through);
  return rows.map((row) => ({ ...row, balance: requireRupiah(row.balance, 'Wallet balance') }));
}

export async function getWallet(db: SQLiteDatabase, id: number): Promise<Wallet | null> {
  return db.getFirstAsync<Wallet>('SELECT * FROM wallets WHERE id = ?', requireId(id));
}

export async function createWallet(db: SQLiteDatabase, input: WalletInput): Promise<Wallet> {
  const initialBalance = requireRupiah(input.initialBalance, 'Initial balance');
  if (initialBalance < 0) throw new Error('Opening balance cannot be negative.');
  const result = await db.runAsync(
    'INSERT INTO wallets (name, initial_balance, type) VALUES (?, ?, ?)',
    requireText(input.name, 'Wallet name'), initialBalance, input.type,
  );
  const wallet = await getWallet(db, result.lastInsertRowId);
  if (!wallet) throw new Error('Created wallet could not be loaded.');
  return wallet;
}

export async function updateWallet(db: SQLiteDatabase, id: number, input: WalletInput): Promise<void> {
  const walletId = requireId(id);
  const initialBalance = requireRupiah(input.initialBalance, 'Initial balance');
  if (initialBalance < 0) throw new Error('Opening balance cannot be negative.');
  const existing = await getWallet(db, walletId);
  if (!existing) throw new Error('Wallet not found.');
  await assertWalletBalanceAfter(db, walletId, initialBalance - existing.initial_balance);
  const result = await db.runAsync(
    'UPDATE wallets SET name = ?, initial_balance = ?, type = ? WHERE id = ?',
    requireText(input.name, 'Wallet name'), initialBalance, input.type, walletId,
  );
  if (result.changes === 0) throw new Error('Wallet not found.');
}

export async function deleteWallet(db: SQLiteDatabase, id: number): Promise<boolean> {
  const result = await db.runAsync('DELETE FROM wallets WHERE id = ?', requireId(id));
  return result.changes > 0;
}

export async function getWalletBalance(db: SQLiteDatabase, id: number): Promise<number | null> {
  const row = await db.getFirstAsync<{ balance: number }>(`
    SELECT w.initial_balance
      + COALESCE((SELECT SUM(CASE WHEN t.type = 'income' THEN t.amount ELSE -t.amount END)
          FROM transactions t WHERE t.wallet_id = w.id), 0)
      + COALESCE((SELECT SUM(tr.amount) FROM transfers tr WHERE tr.to_wallet_id = w.id), 0)
      - COALESCE((SELECT SUM(tr.amount) FROM transfers tr WHERE tr.from_wallet_id = w.id), 0)
      + COALESCE((SELECT SUM(s.sale_price) FROM asset_sales s WHERE s.wallet_id = w.id), 0) AS balance
    FROM wallets w WHERE w.id = ?
  `, requireId(id));
  if (!row) return null;
  return requireRupiah(row.balance, 'Wallet balance');
}

export async function assertWalletBalanceAfter(db: SQLiteDatabase, walletId: number, change: number): Promise<void> {
  const balance = await getWalletBalance(db, walletId);
  if (balance === null) throw new Error('Wallet not found.');
  if (change < 0 && balance + change < 0) throw new InsufficientWalletBalanceError(walletId, balance, -change);
}
