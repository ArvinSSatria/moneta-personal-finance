import { addDays, addMonths, format, getDaysInMonth, parseISO } from 'date-fns';
import type { SQLiteDatabase } from 'expo-sqlite';

import { requireMonth, requireRupiah } from '@/src/database/repositories/validation';

export type MonthlyTrend = { month: string; income: number; expense: number };
export type CategoryTotal = { categoryId: number; name: string; color: string; isDefault: 0 | 1; amount: number };
export type CategorySpending = CategoryTotal;
export type CategoryIncrease = { categoryId: number; name: string; isDefault: 0 | 1; current: number; previous: number; increase: number };
export type UpcomingBill = { id: number; name: string; amount: number; next_due_date: string };
export type SpendingComparison = {
  current: number;
  previous: number;
  currentThrough: string;
  previousThrough: string;
};

export async function getSpendingComparison(db: SQLiteDatabase, month: string, today = new Date()): Promise<SpendingComparison> {
  const checked = requireMonth(month);
  const currentStart = parseISO(`${checked}-01`);
  const previousStart = addMonths(currentStart, -1);
  const selectedDay = checked === format(today, 'yyyy-MM') ? today.getDate() : getDaysInMonth(currentStart);
  const currentDay = Math.min(selectedDay, getDaysInMonth(currentStart));
  const previousDay = Math.min(selectedDay, getDaysInMonth(previousStart));
  const currentThrough = format(addDays(currentStart, currentDay - 1), 'yyyy-MM-dd');
  const previousThrough = format(addDays(previousStart, previousDay - 1), 'yyyy-MM-dd');
  const row = await db.getFirstAsync<{ current: number; previous: number }>(`
    SELECT
      COALESCE(SUM(CASE WHEN date >= ? AND date <= ? THEN amount ELSE 0 END), 0) AS current,
      COALESCE(SUM(CASE WHEN date >= ? AND date <= ? THEN amount ELSE 0 END), 0) AS previous
    FROM transactions
    WHERE type = 'expense' AND date >= ? AND date <= ?
  `, format(currentStart, 'yyyy-MM-dd'), currentThrough,
    format(previousStart, 'yyyy-MM-dd'), previousThrough,
    format(previousStart, 'yyyy-MM-dd'), currentThrough);
  return {
    current: requireRupiah(row?.current ?? 0, 'Current spending'),
    previous: requireRupiah(row?.previous ?? 0, 'Previous spending'),
    currentThrough,
    previousThrough,
  };
}

export async function getMonthlyTrends(db: SQLiteDatabase, endingMonth: string): Promise<MonthlyTrend[]> {
  const checked = requireMonth(endingMonth);
  const endDate = parseISO(`${checked}-01`);
  const start = format(addMonths(endDate, -5), 'yyyy-MM-dd');
  const end = format(addMonths(endDate, 1), 'yyyy-MM-dd');
  const rows = await db.getAllAsync<{ month: string; income: number; expense: number }>(`
    SELECT substr(date, 1, 7) AS month,
      COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) AS income,
      COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) AS expense
    FROM transactions WHERE date >= ? AND date < ?
    GROUP BY substr(date, 1, 7)
  `, start, end);
  const totals = new Map(rows.map((row) => [row.month, row]));
  return Array.from({ length: 6 }, (_, index) => {
    const month = format(addMonths(endDate, index - 5), 'yyyy-MM');
    const row = totals.get(month);
    return {
      month,
      income: requireRupiah(row?.income ?? 0, 'Monthly income'),
      expense: requireRupiah(row?.expense ?? 0, 'Monthly expense'),
    };
  });
}

export async function getCategorySpending(db: SQLiteDatabase, month: string): Promise<CategorySpending[]> {
  return getCategoryTotals(db, month, 'expense');
}

export async function getCategoryIncome(db: SQLiteDatabase, month: string): Promise<CategoryTotal[]> {
  return getCategoryTotals(db, month, 'income');
}

export async function getLargestCategoryIncrease(db: SQLiteDatabase, month: string, today = new Date()): Promise<CategoryIncrease | null> {
  const checked = requireMonth(month);
  const currentStart = parseISO(`${checked}-01`);
  const previousStart = addMonths(currentStart, -1);
  const selectedDay = checked === format(today, 'yyyy-MM') ? today.getDate() : getDaysInMonth(currentStart);
  const currentThrough = format(addDays(currentStart, Math.min(selectedDay, getDaysInMonth(currentStart)) - 1), 'yyyy-MM-dd');
  const previousThrough = format(addDays(previousStart, Math.min(selectedDay, getDaysInMonth(previousStart)) - 1), 'yyyy-MM-dd');
  const row = await db.getFirstAsync<CategoryIncrease>(`
    SELECT c.id AS categoryId, c.name, c.is_default AS isDefault,
      COALESCE(SUM(CASE WHEN t.date >= ? AND t.date <= ? THEN t.amount ELSE 0 END), 0) AS current,
      COALESCE(SUM(CASE WHEN t.date >= ? AND t.date <= ? THEN t.amount ELSE 0 END), 0) AS previous,
      COALESCE(SUM(CASE WHEN t.date >= ? AND t.date <= ? THEN t.amount ELSE 0 END), 0) -
      COALESCE(SUM(CASE WHEN t.date >= ? AND t.date <= ? THEN t.amount ELSE 0 END), 0) AS increase
    FROM transactions t JOIN categories c ON c.id = t.category_id
    WHERE t.type = 'expense' AND t.date >= ? AND t.date <= ?
    GROUP BY c.id, c.name, c.is_default HAVING increase > 0
    ORDER BY increase DESC, current DESC LIMIT 1`,
    format(currentStart, 'yyyy-MM-dd'), currentThrough,
    format(previousStart, 'yyyy-MM-dd'), previousThrough,
    format(currentStart, 'yyyy-MM-dd'), currentThrough,
    format(previousStart, 'yyyy-MM-dd'), previousThrough,
    format(previousStart, 'yyyy-MM-dd'), currentThrough);
  return row ? { ...row, current: requireRupiah(row.current, 'Current spending'),
    previous: requireRupiah(row.previous, 'Previous spending'), increase: requireRupiah(row.increase, 'Spending increase') } : null;
}

export async function getUpcomingBills(db: SQLiteDatabase, today = new Date()): Promise<UpcomingBill[]> {
  const current = format(today, 'yyyy-MM-dd');
  const from = format(addDays(today, -30), 'yyyy-MM-dd');
  const through = format(addDays(today, 30), 'yyyy-MM-dd');
  return db.getAllAsync<UpcomingBill>(`
    SELECT id, name, amount, next_due_date FROM recurring_bills
    WHERE active = 1 AND next_due_date >= ? AND next_due_date <= ?
    ORDER BY ABS(julianday(next_due_date) - julianday(?)) ASC, next_due_date ASC, id ASC LIMIT 3`, from, through, current);
}

async function getCategoryTotals(db: SQLiteDatabase, month: string, type: 'income' | 'expense'): Promise<CategoryTotal[]> {
  const start = `${requireMonth(month)}-01`;
  const end = format(addMonths(parseISO(start), 1), 'yyyy-MM-dd');
  const rows = await db.getAllAsync<CategoryTotal>(`
    SELECT c.id AS categoryId, c.name, c.color, c.is_default AS isDefault, SUM(t.amount) AS amount
    FROM transactions t JOIN categories c ON c.id = t.category_id
    WHERE t.type = ? AND t.date >= ? AND t.date < ?
    GROUP BY c.id, c.name, c.color, c.is_default
    ORDER BY amount DESC, c.name COLLATE NOCASE
  `, type, start, end);
  return rows.map((row) => ({ ...row, amount: requireRupiah(row.amount, 'Category total') }));
}
