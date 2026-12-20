import type { SQLiteDatabase } from 'expo-sqlite';

import { requireId, requireMonth, requireRupiah } from '@/src/database/repositories/validation';
import type { Budget } from '@/src/types/finance';

export type BudgetUsage = Budget & { category_name: string; category_color: string; category_is_default: 0 | 1; spent: number };

export async function listBudgetsForMonth(db: SQLiteDatabase, month: string): Promise<Budget[]> {
  return db.getAllAsync<Budget>('SELECT * FROM budgets WHERE month = ? ORDER BY category_id', requireMonth(month));
}

export async function listBudgetUsage(db: SQLiteDatabase, month: string): Promise<BudgetUsage[]> {
  const checked = requireMonth(month);
  const rows = await db.getAllAsync<BudgetUsage>(`
    SELECT b.*, c.name AS category_name, c.color AS category_color, c.is_default AS category_is_default,
      COALESCE((SELECT SUM(t.amount) FROM transactions t
        WHERE t.category_id = b.category_id AND t.type = 'expense'
          AND t.date >= b.month || '-01' AND t.date < date(b.month || '-01', '+1 month')), 0) AS spent
    FROM budgets b JOIN categories c ON c.id = b.category_id
    WHERE b.month = ? ORDER BY c.name COLLATE NOCASE
  `, checked);
  return rows.map((row) => ({ ...row, spent: requireRupiah(row.spent, 'Budget spending') }));
}

export async function setBudget(db: SQLiteDatabase, categoryId: number, month: string, amount: number): Promise<void> {
  await db.runAsync(`
    INSERT INTO budgets (category_id, month, amount) VALUES (?, ?, ?)
    ON CONFLICT(category_id, month) DO UPDATE SET amount = excluded.amount
  `, requireId(categoryId, 'Category ID'), requireMonth(month), requireRupiah(amount, 'Budget amount', true));
}

export async function deleteBudget(db: SQLiteDatabase, id: number): Promise<boolean> {
  const result = await db.runAsync('DELETE FROM budgets WHERE id = ?', requireId(id));
  return result.changes > 0;
}
