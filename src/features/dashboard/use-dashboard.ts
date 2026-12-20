import { format } from 'date-fns';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';

import { getDashboardSummary, type DashboardSummary } from '@/src/database/repositories/dashboard';
import { listBudgetUsage, type BudgetUsage } from '@/src/database/repositories/budgets';
import { listBills, type Bill } from '@/src/database/repositories/bills';
import { listActivityEntries, type ActivityEntry } from '@/src/database/repositories/activity';
import { listAssets } from '@/src/database/repositories/assets';
import { getExcludedWalletIds } from '@/src/database/repositories/balance-settings';
import { getProfile, type Profile } from '@/src/database/repositories/profile';
import { listDebts, type Debt } from '@/src/database/repositories/planning';
import { listWalletsWithBalances, listWalletsWithBalancesAsOf } from '@/src/database/repositories/wallets';
import { buildCashFlowForecast, type CashFlowForecast } from '@/src/features/forecast/cash-flow';
import { useI18n } from '@/src/i18n';

export function useDashboard() {
  const db = useSQLiteContext();
  const { language, date } = useI18n();
  const [summary, setSummary] = useState<(DashboardSummary & { includedWalletCount: number }) | null>(null);
  const [recent, setRecent] = useState<ActivityEntry[]>([]);
  const [assetValue, setAssetValue] = useState(0);
  const [profile, setProfile] = useState<Profile>({ name: 'Arvin', photoUri: null });
  const [budgets, setBudgets] = useState<BudgetUsage[]>([]);
  const [bills, setBills] = useState<Bill[]>([]);
  const [debts, setDebts] = useState<Debt[]>([]);
  const [monthLabel, setMonthLabel] = useState('');
  const [forecast, setForecast] = useState<CashFlowForecast | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);

  useFocusEffect(useCallback(() => {
    let active = true;
    const now = new Date();
    const month = format(now, 'yyyy-MM');
    setLoading(true);
    setError(null);
    Promise.all([getDashboardSummary(db, month), listActivityEntries(db, { limit: 3 }), listBudgetUsage(db, month),
      listWalletsWithBalances(db), listWalletsWithBalancesAsOf(db, format(now, 'yyyy-MM-dd')),
      getExcludedWalletIds(db), listAssets(db), getProfile(db), listDebts(db), listBills(db)])
      .then(([nextSummary, nextRecent, nextBudgets, nextWallets, forecastWallets, excluded, nextAssets, nextProfile, nextDebts, nextBills]) => {
        if (active) {
          const includedWallets = nextWallets.filter((wallet) => !excluded.has(wallet.id));
          setSummary({ ...nextSummary,
            totalBalance: includedWallets.reduce((sum, wallet) => sum + wallet.balance, 0),
            includedWalletCount: includedWallets.length });
          setRecent(nextRecent);
          setAssetValue(nextAssets.reduce((sum, asset) => sum + asset.current_value, 0));
          setProfile(nextProfile);
          setBudgets(nextBudgets);
          setDebts(nextDebts);
          setBills(nextBills);
          setForecast(buildCashFlowForecast(forecastWallets, nextBills, nextDebts, now));
          setMonthLabel(date(now, 'MMMM yyyy'));
          setError(null);
        }
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Could not load dashboard.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [db, refresh, language]));

  return { summary, recent, assetValue, profile, budgets, debts, bills, forecast, monthLabel, loading, error, retry: () => setRefresh((value) => value + 1) };
}
