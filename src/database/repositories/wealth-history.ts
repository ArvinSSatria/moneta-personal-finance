import { addMonths, format, parseISO } from 'date-fns';
import type { SQLiteDatabase } from 'expo-sqlite';

import { requireMonth, requireRupiah } from '@/src/database/repositories/validation';
import type { AssetType, WalletType } from '@/src/types/finance';

export type MonthlyWealth = {
  month: string;
  digitalWallets: number;
  bankAndCash: number;
  investments: number;
  otherAssets: number;
};

type WalletBalance = { id: number; type: WalletType; balance: number };
type AssetValue = { type: AssetType; value: number };

export async function getMonthlyWealthHistory(db: SQLiteDatabase, endingMonth: string, excludedWalletIds: Set<number>): Promise<MonthlyWealth[]> {
  const endMonth = parseISO(`${requireMonth(endingMonth)}-01`);
  const result: MonthlyWealth[] = [];
  for (let index = -5; index <= 0; index += 1) {
    const monthDate = addMonths(endMonth, index);
    const month = format(monthDate, 'yyyy-MM');
    const endDate = format(addMonths(monthDate, 1), 'yyyy-MM-dd');
    const [wallets, assets] = await Promise.all([
      db.getAllAsync<WalletBalance>(`
        SELECT w.id, w.type, w.initial_balance
          + COALESCE((SELECT SUM(CASE WHEN t.type = 'income' THEN t.amount ELSE -t.amount END)
              FROM transactions t WHERE t.wallet_id = w.id AND t.date < ?), 0)
          + COALESCE((SELECT SUM(tr.amount) FROM transfers tr WHERE tr.to_wallet_id = w.id AND tr.date < ?), 0)
          - COALESCE((SELECT SUM(tr.amount) FROM transfers tr WHERE tr.from_wallet_id = w.id AND tr.date < ?), 0)
          + COALESCE((SELECT SUM(s.sale_price) FROM asset_sales s WHERE s.wallet_id = w.id AND s.date < ?), 0) AS balance
        FROM wallets w WHERE substr(w.created_at, 1, 10) < ?
      `, endDate, endDate, endDate, endDate, endDate),
      db.getAllAsync<AssetValue>(`
        SELECT a.type, COALESCE(SUM(COALESCE((
          SELECT e.new_value FROM asset_value_events e
          WHERE e.asset_id = a.id AND e.date < ?
          ORDER BY e.date DESC, e.id DESC LIMIT 1
        ), 0)), 0) AS value
        FROM assets a GROUP BY a.type
      `, endDate),
    ]);
    const included = wallets.filter((wallet) => !excludedWalletIds.has(wallet.id));
    const digitalWallets = included.filter((wallet) => wallet.type === 'ewallet').reduce((sum, wallet) => sum + wallet.balance, 0);
    const bankAndCash = included.filter((wallet) => wallet.type !== 'ewallet').reduce((sum, wallet) => sum + wallet.balance, 0);
    const investments = assets.filter((asset) => asset.type === 'investment').reduce((sum, asset) => sum + asset.value, 0);
    const otherAssets = assets.filter((asset) => asset.type !== 'investment').reduce((sum, asset) => sum + asset.value, 0);
    result.push({ month,
      digitalWallets: requireRupiah(digitalWallets, 'Digital wallet value'),
      bankAndCash: requireRupiah(bankAndCash, 'Bank and cash value'),
      investments: requireRupiah(investments, 'Investment value'),
      otherAssets: requireRupiah(otherAssets, 'Other asset value') });
  }
  return result;
}
