import type { SQLiteDatabase } from 'expo-sqlite';

import { requireDate, requireId } from '@/src/database/repositories/validation';
import type { TransactionType } from '@/src/types/finance';

export type ActivityType = TransactionType | 'transfer';
export type ActivityEntry = {
  id: number;
  kind: 'transaction' | 'transfer' | 'asset_sale';
  type: ActivityType;
  amount: number;
  date: string;
  description: string;
  category_id: number | null;
  category_name: string | null;
  category_color: string | null;
  category_icon: string | null;
  category_is_default: 0 | 1 | null;
  wallet_name: string | null;
  from_wallet_name: string | null;
  to_wallet_name: string | null;
};

export type ActivityFilters = {
  type?: ActivityType;
  categoryId?: number;
  walletId?: number;
  dateFrom?: string;
  dateTo?: string;
  search?: string;
  sort?: 'newest' | 'oldest' | 'highest' | 'lowest';
  limit?: number;
  offset?: number;
};

const SORT_SQL = {
  newest: 'date DESC, id DESC, kind DESC',
  oldest: 'date ASC, id ASC, kind ASC',
  highest: 'amount DESC, date DESC, id DESC, kind DESC',
  lowest: 'amount ASC, date DESC, id DESC, kind DESC',
} as const;

export async function listActivityEntries(db: SQLiteDatabase, filters: ActivityFilters = {}): Promise<ActivityEntry[]> {
  const limit = filters.limit ?? 50;
  const offset = filters.offset ?? 0;
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 500) throw new Error('Limit must be between 1 and 500.');
  if (!Number.isSafeInteger(offset) || offset < 0) throw new Error('Offset must be non-negative.');
  const categoryId = filters.categoryId == null ? null : requireId(filters.categoryId, 'Category ID');
  const walletId = filters.walletId == null ? null : requireId(filters.walletId, 'Wallet ID');
  const from = filters.dateFrom == null ? null : requireDate(filters.dateFrom);
  const to = filters.dateTo == null ? null : requireDate(filters.dateTo);
  const sort = SORT_SQL[filters.sort ?? 'newest'];
  return db.getAllAsync<ActivityEntry>(`
    WITH activity AS (
      SELECT 'transaction' AS kind, t.id, t.type, t.amount, t.date, t.description,
        t.category_id, c.name AS category_name, c.color AS category_color, c.icon AS category_icon,
        c.is_default AS category_is_default, w.name AS wallet_name, t.wallet_id,
        NULL AS from_wallet_id, NULL AS to_wallet_id,
        NULL AS from_wallet_name, NULL AS to_wallet_name
      FROM transactions t
      JOIN categories c ON c.id = t.category_id
      JOIN wallets w ON w.id = t.wallet_id
      UNION ALL
      SELECT 'transfer' AS kind, tr.id, 'transfer' AS type, tr.amount, tr.date, tr.description,
        NULL AS category_id, NULL AS category_name, NULL AS category_color, NULL AS category_icon,
        NULL AS category_is_default, NULL AS wallet_name, NULL AS wallet_id,
        tr.from_wallet_id, tr.to_wallet_id,
        source.name AS from_wallet_name, destination.name AS to_wallet_name
      FROM transfers tr
      JOIN wallets source ON source.id = tr.from_wallet_id
      JOIN wallets destination ON destination.id = tr.to_wallet_id
      UNION ALL
      SELECT 'asset_sale' AS kind, a.id, 'transfer' AS type, s.sale_price AS amount, s.date,
        '' AS description, NULL AS category_id, NULL AS category_name, NULL AS category_color, NULL AS category_icon,
        NULL AS category_is_default, NULL AS wallet_name, NULL AS wallet_id,
        NULL AS from_wallet_id, s.wallet_id AS to_wallet_id,
        a.name AS from_wallet_name, w.name AS to_wallet_name
      FROM asset_sales s
      JOIN assets a ON a.id = s.asset_id
      JOIN wallets w ON w.id = s.wallet_id
    )
    SELECT * FROM activity
    WHERE (? IS NULL OR type = ?)
      AND (? IS NULL OR category_id = ?)
      AND (? IS NULL OR wallet_id = ? OR from_wallet_id = ? OR to_wallet_id = ?)
      AND (? IS NULL OR date >= ?)
      AND (? IS NULL OR date <= ?)
      AND instr(lower(description || ' ' || COALESCE(category_name, '') || ' ' ||
        COALESCE(wallet_name, '') || ' ' || COALESCE(from_wallet_name, '') || ' ' ||
        COALESCE(to_wallet_name, '')), lower(?)) > 0
    ORDER BY ${sort} LIMIT ? OFFSET ?
  `, filters.type ?? null, filters.type ?? null, categoryId, categoryId,
    walletId, walletId, walletId, walletId, from, from, to, to, filters.search?.trim() ?? '', limit, offset);
}
