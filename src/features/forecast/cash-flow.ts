import { addDays, format } from 'date-fns';
import type { SQLiteDatabase } from 'expo-sqlite';
import { listBills, nextBillDate, type Bill } from '@/src/database/repositories/bills';
import { listDebts, type Debt } from '@/src/database/repositories/planning';
import { listWalletsWithBalancesAsOf, type WalletWithBalance } from '@/src/database/repositories/wallets';

export type ForecastObligation = {
  key: string; kind: 'bill' | 'debt'; id: number; name: string; amount: number;
  dueDate: string; effectiveDate: string; overdue: boolean;
  walletId: number | null; walletName: string | null;
};
export type WalletShortfall = { walletId: number; walletName: string; amount: number; firstDate: string };
export type ForecastPeriod = {
  days: 7 | 30; billTotal: number; debtTotal: number; projectedBalance: number;
  shortfall: number; firstShortfallDate: string | null; walletShortfalls: WalletShortfall[];
  obligations: ForecastObligation[];
};
export type CashFlowForecast = {
  asOf: string; startingBalance: number; walletCount: number; undatedDebtCount: number;
  seven: ForecastPeriod; thirty: ForecastPeriod;
};

export function buildCashFlowForecast(wallets: WalletWithBalance[], bills: Bill[], debts: Debt[], today = new Date()): CashFlowForecast {
  const asOf = format(today, 'yyyy-MM-dd');
  const lastDay = format(addDays(today, 30), 'yyyy-MM-dd');
  const obligations: ForecastObligation[] = [];
  for (const bill of bills) {
    if (!bill.active) continue;
    let due = bill.next_due_date;
    if (due < asOf) {
      obligations.push({ key: `bill-${bill.id}-${due}`, kind: 'bill', id: bill.id, name: bill.name,
        amount: bill.amount, dueDate: due, effectiveDate: asOf, overdue: true,
        walletId: bill.wallet_id, walletName: bill.wallet_name });
      continue; // The next cycle is only known after this overdue bill is marked paid.
    }
    while (due <= lastDay) {
      obligations.push({ key: `bill-${bill.id}-${due}`, kind: 'bill', id: bill.id, name: bill.name,
        amount: bill.amount, dueDate: due, effectiveDate: due, overdue: false,
        walletId: bill.wallet_id, walletName: bill.wallet_name });
      const next = nextBillDate(due, bill.frequency, bill.anchor_day);
      if (!next || next <= due) break;
      due = next;
    }
  }
  let undatedDebtCount = 0;
  for (const debt of debts) {
    const remaining = Math.max(0, debt.amount - debt.paid);
    if (debt.kind !== 'payable' || remaining === 0) continue;
    if (!debt.due_date) { undatedDebtCount += 1; continue; }
    if (debt.due_date > lastDay) continue;
    obligations.push({ key: `debt-${debt.id}`, kind: 'debt', id: debt.id, name: debt.name,
      amount: remaining, dueDate: debt.due_date, effectiveDate: debt.due_date < asOf ? asOf : debt.due_date,
      overdue: debt.due_date < asOf, walletId: null, walletName: null });
  }
  obligations.sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate) || a.dueDate.localeCompare(b.dueDate) || a.key.localeCompare(b.key));
  const startingBalance = wallets.reduce((sum, wallet) => sum + wallet.balance, 0);

  const period = (days: 7 | 30): ForecastPeriod => {
    const through = format(addDays(today, days), 'yyyy-MM-dd');
    const due = obligations.filter((item) => item.effectiveDate <= through);
    const billTotal = due.filter((item) => item.kind === 'bill').reduce((sum, item) => sum + item.amount, 0);
    const debtTotal = due.filter((item) => item.kind === 'debt').reduce((sum, item) => sum + item.amount, 0);
    let remaining = startingBalance;
    let firstShortfallDate: string | null = null;
    const walletBalances = new Map(wallets.map((wallet) => [wallet.id, wallet.balance]));
    const walletShortfalls = new Map<number, WalletShortfall>();
    for (const item of due) {
      remaining -= item.amount;
      if (remaining < 0 && !firstShortfallDate) firstShortfallDate = item.effectiveDate;
      if (item.walletId !== null) {
        const next = (walletBalances.get(item.walletId) ?? 0) - item.amount;
        walletBalances.set(item.walletId, next);
        if (next < 0) walletShortfalls.set(item.walletId, {
          walletId: item.walletId, walletName: item.walletName ?? '', amount: -next,
          firstDate: walletShortfalls.get(item.walletId)?.firstDate ?? item.effectiveDate,
        });
      }
    }
    return { days, billTotal, debtTotal, projectedBalance: Math.max(0, remaining), shortfall: Math.max(0, -remaining),
      firstShortfallDate, walletShortfalls: [...walletShortfalls.values()], obligations: due };
  };
  return { asOf, startingBalance, walletCount: wallets.length, undatedDebtCount, seven: period(7), thirty: period(30) };
}

export async function getCashFlowForecast(db: SQLiteDatabase, today = new Date()): Promise<CashFlowForecast> {
  const [wallets, bills, debts] = await Promise.all([listWalletsWithBalancesAsOf(db, format(today, 'yyyy-MM-dd')), listBills(db), listDebts(db)]);
  return buildCashFlowForecast(wallets, bills, debts, today);
}
