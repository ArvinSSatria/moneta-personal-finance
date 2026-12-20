import type { SQLiteDatabase } from 'expo-sqlite';

import { requireDate, requireId, requireRupiah } from '@/src/database/repositories/validation';
import { assertWalletBalanceAfter } from '@/src/database/repositories/wallets';
import type { Transaction, TransactionType } from '@/src/types/finance';

export type TransactionInput = {
  type: TransactionType;
  amount: number;
  categoryId: number;
  walletId: number;
  description: string;
  photoUri?: string | null;
  date: string;
};

export type TransactionPage = { limit?: number; offset?: number; walletId?: number };

export type TransactionEntry = Transaction & {
  category_name: string;
  category_color: string;
  category_is_default: 0 | 1;
  wallet_name: string;
  linked_bill_id?: number | null;
  linked_debt_id?: number | null;
};

export type DuplicateCandidate = Pick<Transaction, 'id' | 'type' | 'amount' | 'date' | 'description' | 'wallet_id' | 'category_id' | 'photo_uri'>;

export function duplicateKey(input: Pick<TransactionInput, 'type' | 'amount' | 'date' | 'description' | 'walletId' | 'categoryId'>): string {
  return [input.type, input.amount, input.date, input.description.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim(),
    input.walletId, input.categoryId].join('|');
}

export async function findPotentialDuplicate(db: SQLiteDatabase, input: TransactionInput, excludeId?: number): Promise<DuplicateCandidate | null> {
  const rows = await db.getAllAsync<DuplicateCandidate>(`
    SELECT id, type, amount, date, description, wallet_id, category_id, photo_uri
    FROM transactions WHERE type = ? AND amount = ? AND date = ? AND id <> ?
    ORDER BY id DESC LIMIT 100`, input.type, requireRupiah(input.amount, 'Amount', true), requireDate(input.date), excludeId ?? -1);
  const normalized = duplicateKey(input).split('|')[3];
  return rows.find((row) => {
    const previous = duplicateKey({ type: row.type, amount: row.amount, date: row.date, description: row.description,
      walletId: row.wallet_id, categoryId: row.category_id }).split('|')[3];
    if (normalized && previous && normalized === previous) return true;
    return !normalized && !previous && row.wallet_id === input.walletId && row.category_id === input.categoryId;
  }) ?? null;
}

export type TransactionFilters = {
  type?: TransactionType;
  categoryId?: number;
  dateFrom?: string;
  dateTo?: string;
  search?: string;
  sort?: 'newest' | 'oldest' | 'highest' | 'lowest';
  limit?: number;
  offset?: number;
};

const SORT_SQL = {
  newest: 't.date DESC, t.id DESC',
  oldest: 't.date ASC, t.id ASC',
  highest: 't.amount DESC, t.date DESC, t.id DESC',
  lowest: 't.amount ASC, t.date DESC, t.id DESC',
} as const;

export async function listTransactionEntries(db: SQLiteDatabase, filters: TransactionFilters = {}): Promise<TransactionEntry[]> {
  const limit = filters.limit ?? 50;
  const offset = filters.offset ?? 0;
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 500) throw new Error('Limit must be between 1 and 500.');
  if (!Number.isSafeInteger(offset) || offset < 0) throw new Error('Offset must be non-negative.');
  const categoryId = filters.categoryId == null ? null : requireId(filters.categoryId, 'Category ID');
  const from = filters.dateFrom == null ? null : requireDate(filters.dateFrom);
  const to = filters.dateTo == null ? null : requireDate(filters.dateTo);
  const sort = SORT_SQL[filters.sort ?? 'newest'];
  return db.getAllAsync<TransactionEntry>(`
    SELECT t.*, c.name AS category_name, c.color AS category_color, c.is_default AS category_is_default, w.name AS wallet_name
    FROM transactions t
    JOIN categories c ON c.id = t.category_id
    JOIN wallets w ON w.id = t.wallet_id
    WHERE (? IS NULL OR t.type = ?)
      AND (? IS NULL OR t.category_id = ?)
      AND (? IS NULL OR t.date >= ?)
      AND (? IS NULL OR t.date <= ?)
      AND instr(lower(t.description), lower(?)) > 0
    ORDER BY ${sort} LIMIT ? OFFSET ?
  `, filters.type ?? null, filters.type ?? null, categoryId, categoryId,
    from, from, to, to, filters.search?.trim() ?? '', limit, offset);
}

export async function getTransactionEntry(db: SQLiteDatabase, id: number): Promise<TransactionEntry | null> {
  return db.getFirstAsync<TransactionEntry>(`
    SELECT t.*, c.name AS category_name, c.color AS category_color, c.is_default AS category_is_default, w.name AS wallet_name,
      (SELECT p.bill_id FROM bill_payments p WHERE p.transaction_id = t.id) AS linked_bill_id,
      (SELECT p.debt_id FROM debt_payments p WHERE p.transaction_id = t.id) AS linked_debt_id
    FROM transactions t
    JOIN categories c ON c.id = t.category_id
    JOIN wallets w ON w.id = t.wallet_id
    WHERE t.id = ?
  `, requireId(id));
}

export async function listTransactions(db: SQLiteDatabase, page: TransactionPage = {}): Promise<Transaction[]> {
  const limit = page.limit ?? 50;
  const offset = page.offset ?? 0;
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 500) throw new Error('Limit must be between 1 and 500.');
  if (!Number.isSafeInteger(offset) || offset < 0) throw new Error('Offset must be non-negative.');
  const walletId = page.walletId == null ? null : requireId(page.walletId, 'Wallet ID');
  return db.getAllAsync<Transaction>(
    'SELECT * FROM transactions WHERE (? IS NULL OR wallet_id = ?) ORDER BY date DESC, id DESC LIMIT ? OFFSET ?',
    walletId, walletId, limit, offset,
  );
}

export async function getTransaction(db: SQLiteDatabase, id: number): Promise<Transaction | null> {
  return db.getFirstAsync<Transaction>('SELECT * FROM transactions WHERE id = ?', requireId(id));
}

export async function createTransaction(db: SQLiteDatabase, input: TransactionInput): Promise<Transaction> {
  const amount = requireRupiah(input.amount, 'Amount', true);
  const walletId = requireId(input.walletId, 'Wallet ID');
  if (input.type === 'expense') await assertWalletBalanceAfter(db, walletId, -amount);
  const result = await db.runAsync(
    'INSERT INTO transactions (type, amount, category_id, wallet_id, description, date, photo_uri) VALUES (?, ?, ?, ?, ?, ?, ?)',
    input.type, amount,
    requireId(input.categoryId, 'Category ID'), walletId,
    input.description.trim(), requireDate(input.date), input.photoUri ?? null,
  );
  const transaction = await getTransaction(db, result.lastInsertRowId);
  if (!transaction) throw new Error('Created transaction could not be loaded.');
  return transaction;
}

export async function updateTransaction(db: SQLiteDatabase, id: number, input: TransactionInput): Promise<void> {
  const transactionId = requireId(id);
  if (await db.getFirstAsync('SELECT id FROM bill_payments WHERE transaction_id = ?', transactionId)) {
    throw new Error('This payment belongs to a bill and cannot be edited here.');
  }
  if (await db.getFirstAsync('SELECT id FROM debt_payments WHERE transaction_id = ?', transactionId)) {
    throw new Error('Edit this installment from Debts and receivables.');
  }
  const existing = await getTransaction(db, transactionId);
  if (!existing) throw new Error('Transaction not found.');
  const amount = requireRupiah(input.amount, 'Amount', true);
  const walletId = requireId(input.walletId, 'Wallet ID');
  const changes = new Map<number, number>();
  changes.set(existing.wallet_id, existing.type === 'expense' ? existing.amount : -existing.amount);
  changes.set(walletId, (changes.get(walletId) ?? 0) + (input.type === 'income' ? amount : -amount));
  for (const [affectedWalletId, change] of changes) if (change < 0) await assertWalletBalanceAfter(db, affectedWalletId, change);
  const result = await db.runAsync(`
    UPDATE transactions SET type = ?, amount = ?, category_id = ?, wallet_id = ?,
      description = ?, date = ?, photo_uri = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    WHERE id = ?
  `, input.type, amount,
    requireId(input.categoryId, 'Category ID'), walletId,
    input.description.trim(), requireDate(input.date), input.photoUri ?? null, transactionId);
  if (result.changes === 0) throw new Error('Transaction not found.');
}

export async function deleteTransaction(db: SQLiteDatabase, id: number): Promise<boolean> {
  const transactionId = requireId(id);
  if (await db.getFirstAsync('SELECT id FROM bill_payments WHERE transaction_id = ?', transactionId)) {
    throw new Error('This payment belongs to a bill and cannot be deleted here.');
  }
  if (await db.getFirstAsync('SELECT id FROM debt_payments WHERE transaction_id = ?', transactionId)) {
    throw new Error('Delete this installment from Debts and receivables.');
  }
  const existing = await getTransaction(db, transactionId);
  if (!existing) return false;
  if (existing.type === 'income') await assertWalletBalanceAfter(db, existing.wallet_id, -existing.amount);
  const result = await db.runAsync('DELETE FROM transactions WHERE id = ?', transactionId);
  return result.changes > 0;
}
