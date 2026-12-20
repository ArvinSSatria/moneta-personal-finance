import type { SQLiteDatabase } from 'expo-sqlite';

import { requireDate, requireId, requireRupiah } from '@/src/database/repositories/validation';
import { assertWalletBalanceAfter, getWalletBalance } from '@/src/database/repositories/wallets';
import type { Transfer } from '@/src/types/finance';

export type TransferInput = {
  fromWalletId: number;
  toWalletId: number;
  amount: number;
  description: string;
  date: string;
};

export type TransferEntry = Transfer & { from_wallet_name: string; to_wallet_name: string };

export async function getTransferEntry(db: SQLiteDatabase, id: number): Promise<TransferEntry | null> {
  return db.getFirstAsync<TransferEntry>(`
    SELECT tr.*, source.name AS from_wallet_name, destination.name AS to_wallet_name
    FROM transfers tr
    JOIN wallets source ON source.id = tr.from_wallet_id
    JOIN wallets destination ON destination.id = tr.to_wallet_id
    WHERE tr.id = ?
  `, requireId(id));
}

export async function createTransfer(db: SQLiteDatabase, input: TransferInput): Promise<TransferEntry> {
  const fromWalletId = requireId(input.fromWalletId, 'Source wallet ID');
  const toWalletId = requireId(input.toWalletId, 'Destination wallet ID');
  if (fromWalletId === toWalletId) throw new Error('Choose two different wallets.');
  const amount = requireRupiah(input.amount, 'Amount', true);
  const balance = await getWalletBalance(db, fromWalletId);
  if (balance === null) throw new Error('Source wallet not found.');
  if (balance < amount) throw new Error('Insufficient balance in source wallet.');
  const result = await db.runAsync(`
    INSERT INTO transfers (from_wallet_id, to_wallet_id, amount, description, date)
    VALUES (?, ?, ?, ?, ?)
  `, fromWalletId, toWalletId, amount, input.description.trim(), requireDate(input.date));
  const transfer = await getTransferEntry(db, result.lastInsertRowId);
  if (!transfer) throw new Error('Created transfer could not be loaded.');
  return transfer;
}

export async function deleteTransfer(db: SQLiteDatabase, id: number): Promise<boolean> {
  const transferId = requireId(id);
  const existing = await getTransferEntry(db, transferId);
  if (!existing) return false;
  await assertWalletBalanceAfter(db, existing.to_wallet_id, -existing.amount);
  const result = await db.runAsync('DELETE FROM transfers WHERE id = ?', transferId);
  return result.changes > 0;
}
