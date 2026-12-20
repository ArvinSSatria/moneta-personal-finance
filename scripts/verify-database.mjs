import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import typescript from 'typescript';

const nodeRequire = createRequire(import.meta.url);
const sourceCache = new Map();

function loadTypeScript(relativePath) {
  if (sourceCache.has(relativePath)) return sourceCache.get(relativePath);
  const source = readFileSync(resolve(relativePath), 'utf8');
  const compiled = typescript.transpileModule(source, {
    compilerOptions: { module: typescript.ModuleKind.CommonJS, target: typescript.ScriptTarget.ES2022 },
  }).outputText;
  const module = { exports: {} };
  const localRequire = (name) => name.startsWith('@/')
    ? loadTypeScript(`${name.slice(2)}.ts`)
    : nodeRequire(name);
  new Function('require', 'module', 'exports', compiled)(localRequire, module, module.exports);
  sourceCache.set(relativePath, module.exports);
  return module.exports;
}

const { migrateDatabase } = loadTypeScript('src/database/migrations.ts');
const transactions = loadTypeScript('src/database/repositories/transactions.ts');
const transfers = loadTypeScript('src/database/repositories/transfers.ts');
const activity = loadTypeScript('src/database/repositories/activity.ts');
const { activityDateRange } = loadTypeScript('src/features/activity/activity-period.ts');
const assets = loadTypeScript('src/database/repositories/assets.ts');
const wealthHistory = loadTypeScript('src/database/repositories/wealth-history.ts');
const wallets = loadTypeScript('src/database/repositories/wallets.ts');
const balanceSettings = loadTypeScript('src/database/repositories/balance-settings.ts');
const profile = loadTypeScript('src/database/repositories/profile.ts');
const planning = loadTypeScript('src/database/repositories/planning.ts');
const creditPurchases = loadTypeScript('src/database/repositories/credit-purchases.ts');
const categories = loadTypeScript('src/database/repositories/categories.ts');
const { getDashboardSummary } = loadTypeScript('src/database/repositories/dashboard.ts');
const { getMonthlyTrends, getCategorySpending, getCategoryIncome, getSpendingComparison } = loadTypeScript('src/database/repositories/statistics.ts');
const { setBudget, listBudgetUsage, deleteBudget } = loadTypeScript('src/database/repositories/budgets.ts');
const { transactionSchema } = loadTypeScript('src/features/transactions/transaction-schema.ts');
const { walletSchema } = loadTypeScript('src/features/wallets/wallet-schema.ts');
const database = new DatabaseSync(':memory:');
function removeV8Columns() {
  database.exec('DROP TRIGGER trg_categories_protect_bill_type; DROP TABLE bill_payments; DROP TABLE recurring_bills; DROP INDEX idx_debt_payments_transaction; ALTER TABLE debt_payments DROP COLUMN transaction_id; ALTER TABLE debts DROP COLUMN purchase_category_id');
}
const adapter = {
  execAsync: async (sql) => { database.exec(sql); },
  getFirstAsync: async (sql, ...params) => database.prepare(sql).get(...params) ?? null,
  getAllAsync: async (sql, ...params) => database.prepare(sql).all(...params),
  runAsync: async (sql, ...params) => {
    const result = database.prepare(sql).run(...params);
    return { lastInsertRowId: Number(result.lastInsertRowid), changes: Number(result.changes) };
  },
  withTransactionAsync: async (task) => {
    database.exec('BEGIN');
    try { await task(); database.exec('COMMIT'); }
    catch (error) { database.exec('ROLLBACK'); throw error; }
  },
};

try {
  const validEntry = { type: 'expense', amountText: '125000', categoryId: 1, walletId: 1,
    description: '', date: '2026-12-13' };
  assert.equal(transactionSchema.safeParse(validEntry).success, true);
  assert.equal(transactionSchema.safeParse({ ...validEntry, amountText: '125.50' }).success, false);
  assert.equal(transactionSchema.safeParse({ ...validEntry, date: '2026-02-30' }).success, false);
  assert.equal(walletSchema.safeParse({ name: 'Cash', initialBalanceText: '-5000', type: 'cash' }).success, false);
  const periodSelection = { period: 'all', selectedDate: '2026-12-13', selectedMonth: '2026-02-14',
    dateFrom: '2026-11-30', dateTo: '2026-12-01' };
  const referenceDay = new Date(2026, 11, 14);
  assert.deepEqual(activityDateRange({ ...periodSelection, period: 'today' }, referenceDay), { dateFrom: '2026-12-14', dateTo: '2026-12-14' });
  assert.deepEqual(activityDateRange({ ...periodSelection, period: 'this-week' }, referenceDay), { dateFrom: '2026-12-14', dateTo: '2026-12-20' });
  assert.deepEqual(activityDateRange({ ...periodSelection, period: 'last-week' }, referenceDay), { dateFrom: '2026-12-07', dateTo: '2026-12-13' });
  assert.deepEqual(activityDateRange({ ...periodSelection, period: 'day' }, referenceDay), { dateFrom: '2026-12-13', dateTo: '2026-12-13' });
  assert.deepEqual(activityDateRange({ ...periodSelection, period: 'month' }, referenceDay), { dateFrom: '2026-02-01', dateTo: '2026-02-28' });
  assert.deepEqual(activityDateRange({ ...periodSelection, period: 'range' }, referenceDay), { dateFrom: '2026-11-30', dateTo: '2026-12-01' });

  await migrateDatabase(adapter);
  assert.deepEqual(await getDashboardSummary(adapter, '2026-12'), {
    walletCount: 0, totalBalance: 0, monthIncome: 0, monthExpense: 0, monthNet: 0, monthTransactionCount: 0,
  });
  assert.equal(database.prepare('PRAGMA user_version').get().user_version, 9);
  assert.equal((await profile.getProfile(adapter)).name, 'Arvin');
  await profile.saveProfile(adapter, { name: 'Arvin Test', photoUri: 'file:///profile.jpg' });
  assert.deepEqual(await profile.getProfile(adapter), { name: 'Arvin Test', photoUri: 'file:///profile.jpg' });
  assert.equal(database.prepare('SELECT COUNT(*) AS count FROM categories').get().count, 14);
  assert.equal(database.prepare('SELECT COUNT(*) AS count FROM wallets').get().count, 0);
  await planning.createGoal(adapter, { name: 'Emergency fund', targetAmount: 1000000, targetDate: '2027-12-31' });
  const goal = (await planning.listGoals(adapter))[0];
  await planning.addContribution(adapter, goal.id, 250000, '2026-12-13');
  assert.equal((await planning.listGoals(adapter))[0].saved, 250000);
  await planning.updateGoal(adapter, goal.id, { name: 'Holiday', targetAmount: 2000000, targetDate: null });
  assert.equal((await planning.listGoals(adapter))[0].target_amount, 2000000);
  assert.equal((await planning.listContributions(adapter, goal.id)).length, 1);
  await planning.deleteContribution(adapter, (await planning.listContributions(adapter, goal.id))[0].id);
  assert.equal((await planning.listGoals(adapter))[0].saved, 0);
  await planning.deleteGoal(adapter, goal.id);
  await planning.createDebt(adapter, { kind: 'payable', name: 'Laptop', party: 'Bank', amount: 500000, dueDate: null });
  const debt = (await planning.listDebts(adapter))[0];
  await planning.addDebtPayment(adapter, debt.id, 200000, '2026-12-13');
  assert.equal((await planning.listDebts(adapter))[0].paid, 200000);
  await assert.rejects(planning.updateDebt(adapter, debt.id, { kind: 'payable', name: 'Laptop', party: 'Bank', amount: 100000, dueDate: null }));
  await planning.updateDebt(adapter, debt.id, { kind: 'receivable', name: 'Laptop', party: 'Friend', amount: 600000, dueDate: null });
  assert.equal((await planning.listDebts(adapter))[0].kind, 'receivable');
  await assert.rejects(planning.addDebtPayment(adapter, debt.id, 400001, '2026-12-13'));
  await planning.deleteDebtPayment(adapter, (await planning.listDebtPayments(adapter, debt.id))[0].id);
  assert.equal((await planning.listDebts(adapter))[0].paid, 0);
  await planning.deleteDebt(adapter, debt.id);

  const wallet = database.prepare('INSERT INTO wallets (name, initial_balance, type) VALUES (?, ?, ?)').run('Cash', 100000, 'cash');
  await migrateDatabase(adapter);
  assert.equal(database.prepare('SELECT COUNT(*) AS count FROM categories').get().count, 14);
  assert.equal(database.prepare('SELECT initial_balance FROM wallets WHERE id = ?').get(wallet.lastInsertRowid).initial_balance, 100000);

  const incomeCategory = database.prepare("SELECT id FROM categories WHERE name = 'Salary'").get().id;
  const expenseCategory = database.prepare("SELECT id FROM categories WHERE name = 'Food & Beverage'").get().id;
  const creditInput = { total: 5000000, paidNow: 50000, walletId: Number(wallet.lastInsertRowid),
    categoryId: Number(expenseCategory), description: 'Laptop', creditor: 'Electronics store', date: '2026-12-13' };
  await assert.rejects(creditPurchases.createCreditPurchase(adapter, { ...creditInput, paidNow: 150000 }), wallets.InsufficientWalletBalanceError);
  assert.equal((await planning.listDebts(adapter)).length, 0);
  const credit = await creditPurchases.createCreditPurchase(adapter, creditInput);
  assert.equal(await wallets.getWalletBalance(adapter, Number(wallet.lastInsertRowid)), 50000);
  assert.equal((await planning.listDebts(adapter))[0].amount, 4950000);
  await assert.rejects(planning.addDebtPayment(adapter, credit.debtId, 1000, '2026-12-13'));
  const installmentId = await planning.payCreditPurchase(adapter, credit.debtId, Number(wallet.lastInsertRowid), 25000, '2026-12-14');
  assert.equal((await transactions.getTransactionEntry(adapter, installmentId)).linked_debt_id, credit.debtId);
  assert.equal(await wallets.getWalletBalance(adapter, Number(wallet.lastInsertRowid)), 25000);
  assert.equal((await planning.listDebts(adapter))[0].paid, 25000);
  await assert.rejects(planning.payCreditPurchase(adapter, credit.debtId, Number(wallet.lastInsertRowid), 26000, '2026-12-14'), wallets.InsufficientWalletBalanceError);
  assert.equal((await planning.listDebtPayments(adapter, credit.debtId)).length, 1);
  await assert.rejects(transactions.deleteTransaction(adapter, installmentId));
  await planning.deleteDebtPayment(adapter, (await planning.listDebtPayments(adapter, credit.debtId))[0].id);
  assert.equal((await planning.listDebts(adapter))[0].paid, 0);
  assert.equal(await wallets.getWalletBalance(adapter, Number(wallet.lastInsertRowid)), 50000);
  assert.equal(await transactions.getTransaction(adapter, installmentId), null);
  const finalInstallment = await planning.payCreditPurchase(adapter, credit.debtId, Number(wallet.lastInsertRowid), 10000, '2026-12-15');
  await planning.deleteDebt(adapter, credit.debtId);
  assert.ok(await transactions.getTransaction(adapter, finalInstallment));
  assert.equal(await wallets.getWalletBalance(adapter, Number(wallet.lastInsertRowid)), 40000);
  await transactions.deleteTransaction(adapter, finalInstallment);
  assert.equal(await wallets.getWalletBalance(adapter, Number(wallet.lastInsertRowid)), 50000);
  await transactions.deleteTransaction(adapter, credit.transactionId);
  assert.equal(await wallets.getWalletBalance(adapter, Number(wallet.lastInsertRowid)), 100000);
  const unpaid = await creditPurchases.createCreditPurchase(adapter, { ...creditInput, paidNow: 0, walletId: null });
  assert.equal(unpaid.transactionId, null);
  assert.equal(await wallets.getWalletBalance(adapter, Number(wallet.lastInsertRowid)), 100000);
  await planning.deleteDebt(adapter, unpaid.debtId);
  const insertTransaction = database.prepare('INSERT INTO transactions (type, amount, category_id, wallet_id, date) VALUES (?, ?, ?, ?, ?)');
  assert.throws(() => insertTransaction.run('expense', 1000, incomeCategory, wallet.lastInsertRowid, '2026-12-13'));
  assert.throws(() => insertTransaction.run('expense', 1000.5, expenseCategory, wallet.lastInsertRowid, '2026-12-13'));
  insertTransaction.run('expense', 1000, expenseCategory, wallet.lastInsertRowid, '2026-12-13');
  assert.throws(() => database.prepare('DELETE FROM wallets WHERE id = ?').run(wallet.lastInsertRowid));
  assert.throws(() => database.prepare('INSERT INTO budgets (category_id, amount, month) VALUES (?, ?, ?)').run(incomeCategory, 1000, '2026-12'));
  assert.equal(database.prepare('PRAGMA foreign_key_check').all().length, 0);

  const custom = await categories.createCategory(adapter, { name: 'Hobbies', type: 'expense', icon: 'Tag', color: '#5385A5' });
  assert.equal(custom.is_default, 0);
  const added = await transactions.createTransaction(adapter, { type: 'expense', amount: 5000,
    categoryId: custom.id, walletId: Number(wallet.lastInsertRowid), description: 'Books', date: '2026-12-13', photoUri: 'file:///receipt.jpg' });
  assert.equal((await transactions.getTransactionEntry(adapter, added.id)).photo_uri, 'file:///receipt.jpg');
  assert.equal(await wallets.getWalletBalance(adapter, Number(wallet.lastInsertRowid)), 94000);
  await assert.rejects(transactions.createTransaction(adapter, { type: 'expense', amount: 100000,
    categoryId: custom.id, walletId: Number(wallet.lastInsertRowid), description: 'Too expensive', date: '2026-12-13' }),
  (error) => error instanceof wallets.InsufficientWalletBalanceError && error.available === 94000 && error.required === 100000);
  assert.equal(await wallets.getWalletBalance(adapter, Number(wallet.lastInsertRowid)), 94000);
  const filtered = await transactions.listTransactionEntries(adapter, { search: 'book', categoryId: custom.id });
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].id, added.id);
  assert.equal((await transactions.listTransactionEntries(adapter)).length, 2);
  assert.equal((await transactions.listTransactionEntries(adapter, { limit: 1, offset: 1 })).length, 1);
  assert.equal((await transactions.listTransactionEntries(adapter, { search: 'not present' })).length, 0);
  await assert.rejects(categories.deleteCustomCategory(adapter, custom.id), 'Used category should be protected by foreign key');
  await transactions.updateTransaction(adapter, added.id, { type: 'expense', amount: 7000,
    categoryId: custom.id, walletId: Number(wallet.lastInsertRowid), description: 'Books', date: '2026-12-13', photoUri: 'file:///updated.jpg' });
  assert.equal((await transactions.getTransaction(adapter, added.id)).photo_uri, 'file:///updated.jpg');
  assert.equal(await wallets.getWalletBalance(adapter, Number(wallet.lastInsertRowid)), 92000);
  await assert.rejects(transactions.updateTransaction(adapter, added.id, { type: 'expense', amount: 100000,
    categoryId: custom.id, walletId: Number(wallet.lastInsertRowid), description: 'Too expensive', date: '2026-12-13' }),
  wallets.InsufficientWalletBalanceError);
  assert.equal(await wallets.getWalletBalance(adapter, Number(wallet.lastInsertRowid)), 92000);
  assert.equal(await transactions.deleteTransaction(adapter, added.id), true);
  assert.equal(await categories.deleteCustomCategory(adapter, custom.id), true);
  assert.equal(await wallets.getWalletBalance(adapter, Number(wallet.lastInsertRowid)), 99000);

  const bank = await wallets.createWallet(adapter, { name: 'Bank', initialBalance: 200000, type: 'bank' });
  await transactions.createTransaction(adapter, { type: 'income', amount: 50000, categoryId: Number(incomeCategory),
    walletId: bank.id, description: 'Salary', date: '2026-12-01' });
  await transactions.createTransaction(adapter, { type: 'expense', amount: 3000, categoryId: Number(expenseCategory),
    walletId: bank.id, description: 'Lunch', date: '2026-11-30' });
  const temporaryExpense = await transactions.createTransaction(adapter, { type: 'expense', amount: 220000,
    categoryId: Number(expenseCategory), walletId: bank.id, description: 'Temporary', date: '2026-12-01' });
  const bankIncome = (await transactions.listTransactions(adapter, { walletId: bank.id })).find((entry) => entry.type === 'income');
  await assert.rejects(transactions.deleteTransaction(adapter, bankIncome.id), wallets.InsufficientWalletBalanceError);
  await transactions.deleteTransaction(adapter, temporaryExpense.id);
  assert.equal((await activity.listActivityEntries(adapter, { dateFrom: '2026-12-01', dateTo: '2026-12-01' })).length, 1);
  assert.equal((await activity.listActivityEntries(adapter, { dateFrom: '2026-11-30', dateTo: '2026-12-01' })).length, 2);
  assert.deepEqual(await getDashboardSummary(adapter, '2026-12'), {
    walletCount: 2, totalBalance: 346000, monthIncome: 50000, monthExpense: 1000,
    monthNet: 49000, monthTransactionCount: 2,
  });
  assert.deepEqual(await getDashboardSummary(adapter, '2026-11'), {
    walletCount: 2, totalBalance: 346000, monthIncome: 0, monthExpense: 3000,
    monthNet: -3000, monthTransactionCount: 1,
  });
  assert.deepEqual((await wallets.listWalletsWithBalances(adapter)).map(({ name, balance }) => [name, balance]), [
    ['Cash', 99000], ['Bank', 247000],
  ]);
  const transfer = await transfers.createTransfer(adapter, { fromWalletId: Number(wallet.lastInsertRowid),
    toWalletId: bank.id, amount: 20000, description: 'Move to bank', date: '2026-12-13' });
  assert.equal(transfer.from_wallet_name, 'Cash');
  assert.equal(transfer.to_wallet_name, 'Bank');
  assert.deepEqual((await wallets.listWalletsWithBalances(adapter)).map(({ name, balance }) => [name, balance]), [
    ['Cash', 79000], ['Bank', 267000],
  ]);
  assert.equal(await wallets.getWalletBalance(adapter, bank.id), 267000);
  await assert.rejects(wallets.updateWallet(adapter, Number(wallet.lastInsertRowid), { name: 'Cash', initialBalance: 0, type: 'cash' }),
    wallets.InsufficientWalletBalanceError);
  const bankTemporaryExpense = await transactions.createTransaction(adapter, { type: 'expense', amount: 250000,
    categoryId: Number(expenseCategory), walletId: bank.id, description: 'Temporary', date: '2026-12-13' });
  await assert.rejects(transfers.deleteTransfer(adapter, transfer.id), wallets.InsufficientWalletBalanceError);
  await transactions.deleteTransaction(adapter, bankTemporaryExpense.id);
  assert.equal((await activity.listActivityEntries(adapter, { type: 'transfer' })).length, 1);
  assert.equal((await activity.listActivityEntries(adapter, { limit: 2 })).length, 2);
  assert.equal((await activity.listActivityEntries(adapter, { search: 'Move to bank' }))[0].kind, 'transfer');
  await assert.rejects(transfers.createTransfer(adapter, { fromWalletId: bank.id,
    toWalletId: bank.id, amount: 1000, description: '', date: '2026-12-13' }));
  await assert.rejects(transfers.createTransfer(adapter, { fromWalletId: Number(wallet.lastInsertRowid),
    toWalletId: bank.id, amount: 80000, description: '', date: '2026-12-13' }));
  assert.throws(() => database.prepare('INSERT INTO transfers (from_wallet_id, to_wallet_id, amount, date) VALUES (?, ?, ?, ?)')
    .run(bank.id, bank.id, 1000, '2026-12-13'));
  assert.deepEqual(await getDashboardSummary(adapter, '2026-12'), {
    walletCount: 2, totalBalance: 346000, monthIncome: 50000, monthExpense: 1000,
    monthNet: 49000, monthTransactionCount: 2,
  });
  const trends = await getMonthlyTrends(adapter, '2026-12');
  assert.deepEqual(trends.map(({ month, income, expense }) => [month, income, expense]), [
    ['2026-07', 0, 0], ['2026-08', 0, 0], ['2026-09', 0, 0], ['2026-10', 0, 0],
    ['2026-11', 0, 3000], ['2026-12', 50000, 1000],
  ]);
  assert.deepEqual((await getCategorySpending(adapter, '2026-12')).map(({ name, amount }) => [name, amount]), [['Food & Beverage', 1000]]);
  assert.deepEqual((await getCategoryIncome(adapter, '2026-12')).map(({ name, amount }) => [name, amount]), [['Salary', 50000]]);
  assert.deepEqual(await getCategoryIncome(adapter, '2026-11'), []);
  assert.deepEqual(await getSpendingComparison(adapter, '2026-12', new Date(2026, 11, 14)), {
    current: 1000, previous: 0, currentThrough: '2026-12-14', previousThrough: '2026-11-14',
  });
  assert.deepEqual(await getSpendingComparison(adapter, '2026-12', new Date(2026, 11, 30)), {
    current: 1000, previous: 3000, currentThrough: '2026-12-30', previousThrough: '2026-11-30',
  });
  await setBudget(adapter, Number(expenseCategory), '2026-12', 800);
  let usage = await listBudgetUsage(adapter, '2026-12');
  assert.equal(usage.length, 1);
  assert.equal(usage[0].spent, 1000);
  assert.equal(usage[0].amount, 800);
  await setBudget(adapter, Number(expenseCategory), '2026-12', 2000);
  usage = await listBudgetUsage(adapter, '2026-12');
  assert.equal(usage.length, 1);
  assert.equal(usage[0].amount, 2000);
  await assert.rejects(setBudget(adapter, Number(incomeCategory), '2026-12', 1000));
  await transactions.createTransaction(adapter, { type: 'expense', amount: 4000, categoryId: Number(expenseCategory),
    walletId: bank.id, description: 'January lunch', date: '2027-01-01' });
  assert.equal((await listBudgetUsage(adapter, '2026-12'))[0].spent, 1000);
  assert.equal((await getCategorySpending(adapter, '2027-01'))[0].amount, 4000);
  await setBudget(adapter, Number(expenseCategory), '2027-01', 3000);
  assert.equal((await listBudgetUsage(adapter, '2027-01'))[0].spent, 4000);
  assert.equal((await getMonthlyTrends(adapter, '2027-01'))[5].expense, 4000);
  assert.equal(await transfers.deleteTransfer(adapter, transfer.id), true);
  assert.deepEqual((await wallets.listWalletsWithBalances(adapter)).map(({ name, balance }) => [name, balance]), [
    ['Cash', 99000], ['Bank', 243000],
  ]);
  const home = await assets.createAsset(adapter, { name: 'Home', type: 'property', ownedSince: '2020-01-01',
    currentValue: 200000000, outstandingDebt: 100000000, note: 'Mortgage' });
  database.prepare('UPDATE wallets SET created_at = ?').run('2026-11-01T00:00:00.000Z');
  const combinedGrowth = await wealthHistory.getMonthlyWealthHistory(adapter, '2026-12', new Set());
  assert.equal(combinedGrowth.at(-1).bankAndCash, 346000);
  assert.equal(combinedGrowth.at(-1).otherAssets, 200000000);
  assert.equal((await wealthHistory.getMonthlyWealthHistory(adapter, '2026-12', new Set([bank.id]))).at(-1).bankAndCash, 99000);
  assert.equal(home.purchase_price, null);
  assert.equal(home.owned_since, '2020-01-01');
  assert.equal((await assets.listAssetValueEvents(adapter, home.id)).length, 1);
  assert.equal((await assets.listAssets(adapter)).length, 1);
  assert.deepEqual(await assets.getAssetSummary(adapter), {
    assetCount: 1, totalValue: 200000000, totalDebt: 100000000,
    netAssets: 100000000, walletBalance: 342000, netWorth: 100342000,
  });
  await assets.updateAsset(adapter, home.id, { name: 'Home', type: 'property',
    purchasePrice: 180000000, ownedSince: '2020-01-01', currentValue: 220000000, outstandingDebt: 90000000, note: '' });
  assert.equal((await assets.getAsset(adapter, home.id)).purchase_price, 180000000);
  assert.equal((await assets.listAssetValueEvents(adapter, home.id)).length, 2);
  assert.equal((await assets.getAssetSummary(adapter)).netWorth, 130342000);
  assert.deepEqual([...await balanceSettings.getExcludedWalletIds(adapter)], []);
  await balanceSettings.setExcludedWalletIds(adapter, [bank.id]);
  assert.deepEqual([...await balanceSettings.getExcludedWalletIds(adapter)], [bank.id]);
  assert.equal((await assets.getAssetSummary(adapter)).walletBalance, 99000);
  assert.equal((await assets.getAssetSummary(adapter)).netWorth, 130099000);
  await balanceSettings.setExcludedWalletIds(adapter, []);
  assert.equal((await assets.getAssetSummary(adapter)).netWorth, 130342000);
  assert.deepEqual(await getDashboardSummary(adapter, '2026-12'), {
    walletCount: 2, totalBalance: 342000, monthIncome: 50000, monthExpense: 1000,
    monthNet: 49000, monthTransactionCount: 2,
  });
  await assert.rejects(assets.createAsset(adapter, { name: 'Bad', type: 'vehicle',
    currentValue: -1, outstandingDebt: 0, note: '' }));
  await assets.recordAssetValue(adapter, home.id, 210000000, '2026-12-31');
  assert.equal((await assets.listAssetValueEvents(adapter, home.id)).length, 3);
  assert.equal((await wealthHistory.getMonthlyWealthHistory(adapter, '2026-12', new Set())).at(-1).otherAssets, 210000000);
  await assert.rejects(assets.recordAssetValue(adapter, home.id, 210000000, '2026-12-31'));
  await assets.sellAsset(adapter, home.id, bank.id, 215000000, '2026-12-31');
  assert.equal((await wealthHistory.getMonthlyWealthHistory(adapter, '2026-12', new Set())).at(-1).otherAssets, 0);
  assert.equal((await assets.getAsset(adapter, home.id)).current_value, 0);
  assert.equal((await assets.getAsset(adapter, home.id)).sold_at, '2026-12-31');
  assert.equal((await assets.getAssetSale(adapter, home.id)).sale_price, 215000000);
  assert.equal(await wallets.getWalletBalance(adapter, bank.id), 215243000);
  assert.equal((await activity.listActivityEntries(adapter, { type: 'transfer' })).some((entry) => entry.kind === 'asset_sale'), true);
  assert.deepEqual(await getDashboardSummary(adapter, '2026-12'), {
    walletCount: 2, totalBalance: 215342000, monthIncome: 50000, monthExpense: 1000,
    monthNet: 49000, monthTransactionCount: 2,
  });
  assert.equal((await getCategorySpending(adapter, '2026-12'))[0].amount, 1000);
  assert.equal((await getCategoryIncome(adapter, '2026-12'))[0].amount, 50000);
  assert.equal((await listBudgetUsage(adapter, '2026-12'))[0].spent, 1000);
  await assert.rejects(assets.sellAsset(adapter, home.id, bank.id, 1000, '2026-12-14'));
  await assert.rejects(assets.deleteAsset(adapter, home.id));
  await assets.undoAssetSale(adapter, home.id);
  assert.equal((await assets.getAsset(adapter, home.id)).current_value, 210000000);
  assert.equal((await assets.getAsset(adapter, home.id)).sold_at, null);
  assert.equal(await wallets.getWalletBalance(adapter, bank.id), 243000);
  assert.equal((await assets.listAssetValueEvents(adapter, home.id)).length, 3);
  assert.equal(await assets.deleteAsset(adapter, home.id), true);
  assert.equal((await assets.getAssetSummary(adapter)).netWorth, 342000);
  const legacyAsset = await assets.createAsset(adapter, { name: 'Car', type: 'vehicle',
    currentValue: 50000000, outstandingDebt: 0, note: '' });
  database.exec('DROP TRIGGER trg_categories_protect_bill_type; DROP TABLE bill_payments; DROP TABLE recurring_bills; DROP TABLE debt_payments; DROP TABLE debts; DROP TABLE goal_contributions; DROP TABLE savings_goals; PRAGMA user_version = 6');
  await migrateDatabase(adapter);
  assert.equal(database.prepare('PRAGMA user_version').get().user_version, 9);
  assert.equal(database.prepare('SELECT COUNT(*) AS count FROM transactions').get().count, 4);
  removeV8Columns();
  database.exec('ALTER TABLE transactions DROP COLUMN photo_uri; PRAGMA user_version = 5');
  await migrateDatabase(adapter);
  assert.equal(database.prepare('PRAGMA user_version').get().user_version, 9);
  assert.equal(database.prepare('SELECT photo_uri FROM transactions LIMIT 1').get().photo_uri, null);
  removeV8Columns();
  database.exec(`DROP TABLE asset_sales; DROP TABLE asset_value_events;
    ALTER TABLE assets DROP COLUMN sold_at; ALTER TABLE assets DROP COLUMN owned_since;
    ALTER TABLE transactions DROP COLUMN photo_uri; PRAGMA user_version = 4`);
  await migrateDatabase(adapter);
  assert.equal(database.prepare('PRAGMA user_version').get().user_version, 9);
  assert.equal((await assets.listAssetValueEvents(adapter, legacyAsset.id)).length, 1);
  assert.equal((await assets.getAsset(adapter, legacyAsset.id)).current_value, 50000000);
  removeV8Columns();
  database.exec(`DROP TABLE asset_sales; DROP TABLE asset_value_events;
    ALTER TABLE assets DROP COLUMN sold_at; ALTER TABLE assets DROP COLUMN owned_since;
    ALTER TABLE assets DROP COLUMN purchase_price; ALTER TABLE transactions DROP COLUMN photo_uri; PRAGMA user_version = 3`);
  await migrateDatabase(adapter);
  assert.equal(database.prepare('PRAGMA user_version').get().user_version, 9);
  assert.equal((await assets.getAsset(adapter, legacyAsset.id)).purchase_price, null);
  assert.equal((await assets.getAsset(adapter, legacyAsset.id)).current_value, 50000000);
  assert.equal(await assets.deleteAsset(adapter, legacyAsset.id), true);
  await assert.rejects(getMonthlyTrends(adapter, '2027-13'));
  await assert.rejects(listBudgetUsage(adapter, '2027-00'));
  assert.equal(await deleteBudget(adapter, usage[0].id), true);
  assert.deepEqual(await listBudgetUsage(adapter, '2026-12'), []);
  removeV8Columns();
  database.exec('DROP TABLE asset_sales; DROP TABLE asset_value_events; DROP TABLE assets; ALTER TABLE transactions DROP COLUMN photo_uri; PRAGMA user_version = 2');
  await migrateDatabase(adapter);
  assert.equal(database.prepare('PRAGMA user_version').get().user_version, 9);
  assert.equal(database.prepare('SELECT COUNT(*) AS count FROM assets').get().count, 0);
  removeV8Columns();
  database.exec('DROP TABLE asset_sales; DROP TABLE asset_value_events; DROP TABLE assets; DROP TABLE transfers; ALTER TABLE transactions DROP COLUMN photo_uri; PRAGMA user_version = 1');
  await migrateDatabase(adapter);
  assert.equal(database.prepare('PRAGMA user_version').get().user_version, 9);
  assert.equal(database.prepare('SELECT COUNT(*) AS count FROM transactions').get().count, 4);
  assert.equal(database.prepare('SELECT COUNT(*) AS count FROM wallets').get().count, 2);
  assert.equal(database.prepare('SELECT COUNT(*) AS count FROM transfers').get().count, 0);
  assert.equal(database.prepare('SELECT COUNT(*) AS count FROM assets').get().count, 0);
  console.log('Database migrations, transfers, asset history and sales, CRUD, dashboard, statistics, and budgets: OK');
} finally {
  database.close();
}
