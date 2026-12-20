import { addDays, format, startOfMonth, subDays, subMonths } from 'date-fns';
import type { SQLiteDatabase } from 'expo-sqlite';

const SEED_KEY = 'demo_seeded_v1';
const BILL_SEED_KEY = 'demo_bills_seeded_v1';
const day = (date: Date) => format(date, 'yyyy-MM-dd');

async function seedDemoBills(db: SQLiteDatabase, now: Date): Promise<void> {
  if (await db.getFirstAsync('SELECT value FROM settings WHERE key = ?', BILL_SEED_KEY)) return;
  await db.withTransactionAsync(async () => {
    const existing = await db.getFirstAsync<{ count: number }>('SELECT COUNT(*) AS count FROM recurring_bills');
    if (!existing?.count) {
      const wallets = await db.getAllAsync<{ id: number; name: string }>('SELECT id, name FROM wallets');
      const categories = await db.getAllAsync<{ id: number; name: string; type: string }>("SELECT id, name, type FROM categories WHERE type = 'expense'");
      for (const [name, amount, category, wallet, daysAhead] of [
        ['Internet rumah Demo', 350000, 'Bills & Utilities', 'Bank Demo', 5],
        ['Langganan musik Demo', 49000, 'Entertainment', 'E-Wallet Demo', 10],
      ] as const) {
        const categoryId = categories.find((item) => item.name === category)?.id;
        const walletId = wallets.find((item) => item.name === wallet)?.id;
        if (!categoryId || !walletId) continue;
        const dueDate = day(addDays(now, daysAhead));
        await db.runAsync(`INSERT INTO recurring_bills
          (name, amount, category_id, wallet_id, frequency, anchor_day, next_due_date, reminder_days)
          VALUES (?, ?, ?, ?, 'monthly', ?, ?, NULL)`, name, amount, categoryId, walletId,
        Number(dueDate.slice(8, 10)), dueDate);
      }
    }
    await db.runAsync('INSERT INTO settings (key, value) VALUES (?, ?)', BILL_SEED_KEY, '1');
  });
}

export async function seedDemoData(db: SQLiteDatabase, now = new Date()): Promise<void> {
  const seeded = await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', SEED_KEY);
  if (seeded) { await seedDemoBills(db, now); return; }

  const currentMonth = startOfMonth(now);
  const previousMonth = subMonths(currentMonth, 1);
  const twoMonthsAgo = subMonths(currentMonth, 2);
  const today = day(now);
  const recent = (days: number) => day(subDays(now, days));
  const monthDay = (month: Date, offset: number) => day(addDays(month, offset));
  const currentMonthDay = (offset: number) => monthDay(currentMonth, Math.min(offset, now.getDate() - 1));

  await db.withTransactionAsync(async () => {
    const existingWallets = await db.getFirstAsync<{ count: number }>('SELECT COUNT(*) AS count FROM wallets');
    if (existingWallets?.count) {
      await db.runAsync('INSERT INTO settings (key, value) VALUES (?, ?)', SEED_KEY, '1');
      return;
    }
    const wallets = new Map<string, number>();
    for (const [name, balance, type] of [
      ['Cash Demo', 1200000, 'cash'], ['Bank Demo', 8000000, 'bank'], ['E-Wallet Demo', 500000, 'ewallet'],
    ] as const) {
      const result = await db.runAsync('INSERT INTO wallets (name, initial_balance, type) VALUES (?, ?, ?)', name, balance, type);
      wallets.set(name, result.lastInsertRowId);
    }
    const categories = await db.getAllAsync<{ id: number; name: string; type: string }>('SELECT id, name, type FROM categories');
    const categoryId = (name: string, type: 'income' | 'expense') => {
      const category = categories.find((item) => item.name === name && item.type === type);
      if (!category) throw new Error(`Demo category is missing: ${name}.`);
      return category.id;
    };
    const records: Array<[string, 'income' | 'expense', number, string, string, string]> = [
      [monthDay(twoMonthsAgo, 3), 'income', 6500000, 'Salary', 'Bank Demo', 'Gaji bulanan'],
      [monthDay(twoMonthsAgo, 7), 'expense', 1900000, 'Bills & Utilities', 'Bank Demo', 'Sewa rumah'],
      [monthDay(twoMonthsAgo, 12), 'expense', 340000, 'Food & Beverage', 'Cash Demo', 'Belanja mingguan'],
      [monthDay(previousMonth, 3), 'income', 6500000, 'Salary', 'Bank Demo', 'Gaji bulanan'],
      [monthDay(previousMonth, 6), 'expense', 1900000, 'Bills & Utilities', 'Bank Demo', 'Sewa rumah'],
      [monthDay(previousMonth, 10), 'expense', 470000, 'Food & Beverage', 'Bank Demo', 'Belanja bulanan'],
      [monthDay(previousMonth, 15), 'expense', 85000, 'Transportation', 'E-Wallet Demo', 'Transportasi'],
      [monthDay(previousMonth, 20), 'expense', 210000, 'Entertainment', 'Bank Demo', 'Bioskop dan makan'],
      [currentMonthDay(2), 'income', 6500000, 'Salary', 'Bank Demo', 'Gaji bulanan'],
      [currentMonthDay(4), 'expense', 1900000, 'Bills & Utilities', 'Bank Demo', 'Sewa rumah'],
      [recent(9), 'expense', 420000, 'Food & Beverage', 'Bank Demo', 'Belanja dapur'],
      [recent(7), 'expense', 78000, 'Transportation', 'E-Wallet Demo', 'Naik transportasi'],
      [recent(5), 'expense', 290000, 'Shopping', 'Bank Demo', 'Belanja online'],
      [recent(3), 'income', 250000, 'Gift', 'Cash Demo', 'Hadiah keluarga'],
      [recent(2), 'expense', 125000, 'Health', 'Cash Demo', 'Apotek'],
      [today, 'expense', 28000, 'Food & Beverage', 'E-Wallet Demo', 'Kopi pagi'],
    ];
    for (const [date, type, amount, category, wallet, description] of records) {
      await db.runAsync('INSERT INTO transactions (date, type, amount, category_id, wallet_id, description) VALUES (?, ?, ?, ?, ?, ?)',
        date, type, amount, categoryId(category, type), wallets.get(wallet)!, description);
    }
    await db.runAsync('INSERT INTO transfers (from_wallet_id, to_wallet_id, amount, description, date) VALUES (?, ?, ?, ?, ?)',
      wallets.get('Bank Demo')!, wallets.get('Cash Demo')!, 200000, 'Isi dompet tunai', recent(6));
    for (const [category, amount] of [['Food & Beverage', 1200000], ['Transportation', 450000], ['Shopping', 700000]] as const) {
      await db.runAsync('INSERT INTO budgets (category_id, amount, month) VALUES (?, ?, ?)',
        categoryId(category, 'expense'), amount, format(currentMonth, 'yyyy-MM'));
    }
    const asset = await db.runAsync(`INSERT INTO assets (name, type, current_value, purchase_price, outstanding_debt, note, owned_since)
      VALUES (?, ?, ?, ?, ?, ?, ?)`, 'Laptop Demo', 'other', 6500000, 7500000, 0, 'Contoh aset pribadi', monthDay(previousMonth, 11));
    await db.runAsync(`INSERT INTO asset_value_events (asset_id, kind, old_value, new_value, date) VALUES (?, 'initial', NULL, ?, ?)`,
      asset.lastInsertRowId, 6500000, monthDay(previousMonth, 11));
    const goal = await db.runAsync('INSERT INTO savings_goals (name, target_amount, target_date) VALUES (?, ?, ?)',
      'Liburan Demo', 10000000, day(addDays(now, 180)));
    await db.runAsync('INSERT INTO goal_contributions (goal_id, amount, date) VALUES (?, ?, ?)', goal.lastInsertRowId, 2000000, recent(4));
    await db.runAsync('INSERT INTO debts (kind, name, party, amount, due_date) VALUES (?, ?, ?, ?, ?)',
      'payable', 'Cicilan perangkat Demo', 'Toko Elektronik', 1800000, day(addDays(now, 60)));
    await db.runAsync('INSERT INTO settings (key, value) VALUES (?, ?)', 'profile_name', 'Moneta Demo');
    await db.runAsync('INSERT INTO settings (key, value) VALUES (?, ?)', SEED_KEY, '1');
  });
  await seedDemoBills(db, now);
}
