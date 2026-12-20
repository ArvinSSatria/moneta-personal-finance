import { addMonths, format, parseISO } from 'date-fns';
import type { SQLiteDatabase } from 'expo-sqlite';

import { requireMonth, requireRupiah } from '@/src/database/repositories/validation';

type DashboardRow = {
  wallet_count: number;
  opening_balance: number;
  net_transactions: number;
  asset_sales: number;
  month_income: number;
  month_expense: number;
  month_transaction_count: number;
};

export type DashboardSummary = {
  walletCount: number;
  totalBalance: number;
  monthIncome: number;
  monthExpense: number;
  monthNet: number;
  monthTransactionCount: number;
};

export async function getDashboardSummary(db: SQLiteDatabase, month: string): Promise<DashboardSummary> {
  const checkedMonth = requireMonth(month);
  const start = `${checkedMonth}-01`;
  const nextMonth = format(addMonths(parseISO(start), 1), 'yyyy-MM-dd');

  const row = await db.getFirstAsync<DashboardRow>(`
    WITH month_totals AS (
      SELECT
        COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) AS month_income,
        COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) AS month_expense,
        COUNT(*) AS month_transaction_count
      FROM transactions
      WHERE date >= ? AND date < ?
    )
    SELECT
      (SELECT COUNT(*) FROM wallets) AS wallet_count,
      (SELECT COALESCE(SUM(initial_balance), 0) FROM wallets) AS opening_balance,
      (SELECT COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE -amount END), 0) FROM transactions) AS net_transactions,
      (SELECT COALESCE(SUM(sale_price), 0) FROM asset_sales) AS asset_sales,
      month_income, month_expense, month_transaction_count
    FROM month_totals
  `, start, nextMonth);

  if (!row) throw new Error('Could not calculate the dashboard summary.');
  const opening = requireRupiah(row.opening_balance, 'Opening balance');
  const movement = requireRupiah(row.net_transactions, 'Net transactions');
  const assetSales = requireRupiah(row.asset_sales, 'Asset sales');
  const income = requireRupiah(row.month_income, 'Monthly income');
  const expense = requireRupiah(row.month_expense, 'Monthly expense');
  return {
    walletCount: row.wallet_count,
    totalBalance: requireRupiah(opening + movement + assetSales, 'Total balance'),
    monthIncome: income,
    monthExpense: expense,
    monthNet: requireRupiah(income - expense, 'Monthly net'),
    monthTransactionCount: row.month_transaction_count,
  };
}
