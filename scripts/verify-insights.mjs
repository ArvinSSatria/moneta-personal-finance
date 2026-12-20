import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import typescript from 'typescript';

const nodeRequire = createRequire(import.meta.url);
const cache = new Map();
const scheduled = [];
let nextNotificationId = 1;
const notifications = {
  IosAuthorizationStatus: { PROVISIONAL: 3 }, SchedulableTriggerInputTypes: { MONTHLY: 'monthly' },
  getPermissionsAsync: async () => ({ granted: true }),
  getAllScheduledNotificationsAsync: async () => scheduled,
  scheduleNotificationAsync: async ({ content, trigger }) => {
    const identifier = String(nextNotificationId++);
    scheduled.push({ identifier, content, trigger });
    return identifier;
  },
  cancelScheduledNotificationAsync: async (identifier) => {
    const index = scheduled.findIndex((item) => item.identifier === identifier);
    if (index >= 0) scheduled.splice(index, 1);
  },
};
function load(relativePath) {
  if (cache.has(relativePath)) return cache.get(relativePath);
  const code = typescript.transpileModule(readFileSync(resolve(relativePath), 'utf8'), {
    compilerOptions: { module: typescript.ModuleKind.CommonJS, target: typescript.ScriptTarget.ES2022 },
  }).outputText;
  const module = { exports: {} };
  const localRequire = (name) => name === 'expo-notifications' ? notifications
    : name === 'expo-crypto' ? { CryptoDigestAlgorithm: { SHA256: 'SHA-256' }, digest: async () => new Uint8Array([1, 2, 3]).buffer }
    : name === 'expo-file-system' ? { File: class { exists = true; size = 3; async arrayBuffer() { return new Uint8Array([1, 2, 3]).buffer; } } }
    : name === 'react-native' ? { Platform: { OS: 'ios' } }
    : name === '@/src/features/demo/demo-mode' ? { useDemoModeStore: { getState: () => ({ enabled: false }) } }
    : name.startsWith('@/') ? load(`${name.slice(2)}.ts`) : nodeRequire(name);
  new Function('require', 'module', 'exports', code)(localRequire, module, module.exports);
  cache.set(relativePath, module.exports);
  return module.exports;
}

const { migrateDatabase } = load('src/database/migrations.ts');
const { createTransaction, findPotentialDuplicate } = load('src/database/repositories/transactions.ts');
const { getLargestCategoryIncrease, getUpcomingBills } = load('src/database/repositories/statistics.ts');
const { saveEmergencyFundSettings, syncEmergencyFundReminder } = load('src/features/goals/emergency-fund.ts');
const { fingerprintPhoto, findDuplicatePhoto, rememberReceiptPhoto, forgetReceiptPhoto } = load('src/features/transactions/receipt-fingerprint.ts');
const { buildCashFlowForecast } = load('src/features/forecast/cash-flow.ts');
const { listWalletsWithBalances, listWalletsWithBalancesAsOf } = load('src/database/repositories/wallets.ts');
const database = new DatabaseSync(':memory:');
const db = {
  execAsync: async (sql) => database.exec(sql),
  getFirstAsync: async (sql, ...args) => database.prepare(sql).get(...args) ?? null,
  getAllAsync: async (sql, ...args) => database.prepare(sql).all(...args),
  runAsync: async (sql, ...args) => {
    const result = database.prepare(sql).run(...args);
    return { lastInsertRowId: Number(result.lastInsertRowid), changes: Number(result.changes) };
  },
  withTransactionAsync: async (task) => {
    database.exec('BEGIN');
    try { await task(); database.exec('COMMIT'); } catch (error) { database.exec('ROLLBACK'); throw error; }
  },
};

try {
  await migrateDatabase(db);
  const walletId = Number((await db.runAsync("INSERT INTO wallets (name, initial_balance, type) VALUES ('Bank', 1000000, 'bank')")).lastInsertRowId);
  const food = Number((await db.getFirstAsync("SELECT id FROM categories WHERE name = 'Food & Beverage' AND type = 'expense'")).id);
  const transport = Number((await db.getFirstAsync("SELECT id FROM categories WHERE name = 'Transportation' AND type = 'expense'")).id);
  const base = { type: 'expense', walletId, categoryId: food, photoUri: null };
  await createTransaction(db, { ...base, amount: 10000, description: 'Lunch', date: '2026-11-05' });
  await createTransaction(db, { ...base, amount: 50000, description: 'Lunch', date: '2026-12-05' });
  const receipt = await createTransaction(db, { ...base, amount: 25000, description: 'Toko Satu', date: '2026-12-12' });
  await createTransaction(db, { ...base, categoryId: transport, amount: 80000, description: 'Bus', date: '2026-11-10' });
  await createTransaction(db, { ...base, categoryId: transport, amount: 50000, description: 'Bus', date: '2026-12-10' });

  const duplicateInput = { ...base, amount: 25000, description: 'TOKO, SATU!', date: '2026-12-12' };
  assert.equal((await findPotentialDuplicate(db, duplicateInput))?.id, receipt.id);
  assert.equal(await findPotentialDuplicate(db, duplicateInput, receipt.id), null);
  assert.equal(await findPotentialDuplicate(db, { ...duplicateInput, description: 'Toko Dua' }), null);
  assert.equal(await findPotentialDuplicate(db, { ...duplicateInput, date: '2026-12-13' }), null);
  const photoHash = await fingerprintPhoto('file:///receipt.jpg');
  await rememberReceiptPhoto(db, photoHash, receipt.id);
  assert.equal(await findDuplicatePhoto(db, photoHash), receipt.id);
  assert.equal(await findDuplicatePhoto(db, photoHash, receipt.id), null);
  await forgetReceiptPhoto(db, photoHash, receipt.id);
  assert.equal(await findDuplicatePhoto(db, photoHash), null);

  const increase = await getLargestCategoryIncrease(db, '2026-12', new Date(2026, 11, 16));
  assert.equal(increase.categoryId, food);
  assert.equal(increase.current, 75000);
  assert.equal(increase.previous, 10000);
  assert.equal(increase.increase, 65000);

  const bill = await db.runAsync(`INSERT INTO recurring_bills
    (name, amount, category_id, wallet_id, frequency, anchor_day, next_due_date)
    VALUES ('Internet', 100000, ?, ?, 'monthly', 20, '2026-12-20')`, food, walletId);
  assert.deepEqual((await getUpcomingBills(db, new Date(2026, 11, 16))).map((item) => item.id), [bill.lastInsertRowId]);
  assert.equal((await getUpcomingBills(db, new Date(2027, 1, 1))).length, 0);

  const emergency = await db.runAsync("INSERT INTO savings_goals (name, target_amount) VALUES ('Dana darurat', 100000)");
  await saveEmergencyFundSettings(db, { goalId: emergency.lastInsertRowId, reminderDay: 15 }, 'id');
  assert.equal(scheduled.length, 1);
  assert.equal(scheduled[0].trigger.type, 'monthly');
  assert.equal(scheduled[0].trigger.day, 15);
  await db.runAsync('INSERT INTO goal_contributions (goal_id, amount, date) VALUES (?, 100000, ?)', emergency.lastInsertRowId, '2026-12-16');
  await syncEmergencyFundReminder(db, 'id');
  assert.equal(scheduled.length, 0);
  await saveEmergencyFundSettings(db, { goalId: null, reminderDay: null }, 'id');

  const forecast = buildCashFlowForecast([
    { id: 1, name: 'Bank', balance: 1000000 }, { id: 2, name: 'Cash', balance: 0 },
  ], [
    { id: 1, name: 'Internet', active: 1, amount: 300000, wallet_id: 1, wallet_name: 'Bank',
      frequency: 'weekly', anchor_day: 18, next_due_date: '2026-12-18' },
    { id: 2, name: 'Cash bill', active: 1, amount: 50000, wallet_id: 2, wallet_name: 'Cash',
      frequency: 'once', anchor_day: 19, next_due_date: '2026-12-19' },
  ], [
    { id: 1, kind: 'payable', name: 'Loan', amount: 300000, paid: 100000, due_date: '2026-12-20' },
    { id: 2, kind: 'payable', name: 'No date', amount: 500000, paid: 0, due_date: null },
    { id: 3, kind: 'receivable', name: 'Owed to me', amount: 100000, paid: 0, due_date: '2026-12-17' },
  ], new Date(2026, 11, 16));
  assert.equal(forecast.seven.projectedBalance, 450000);
  assert.equal(forecast.seven.shortfall, 0);
  assert.equal(forecast.seven.walletShortfalls[0].walletName, 'Cash');
  assert.equal(forecast.seven.walletShortfalls[0].amount, 50000);
  assert.equal(forecast.thirty.billTotal, 1550000);
  assert.equal(forecast.thirty.debtTotal, 200000);
  assert.equal(forecast.thirty.projectedBalance, 0);
  assert.equal(forecast.thirty.shortfall, 750000);
  assert.equal(forecast.thirty.firstShortfallDate, '2027-01-01');
  assert.equal(forecast.undatedDebtCount, 1);
  const overdue = buildCashFlowForecast([{ id: 1, name: 'Bank', balance: 100000 }], [
    { id: 1, name: 'Old bill', active: 1, amount: 30000, wallet_id: 1, wallet_name: 'Bank',
      frequency: 'weekly', anchor_day: 1, next_due_date: '2026-11-01' },
  ], [], new Date(2026, 11, 16));
  assert.equal(overdue.thirty.obligations.length, 1);
  assert.equal(overdue.thirty.obligations[0].overdue, true);
  const incomeCategory = Number((await db.getFirstAsync("SELECT id FROM categories WHERE type = 'income' LIMIT 1")).id);
  await createTransaction(db, { type: 'income', amount: 100000, categoryId: incomeCategory, walletId,
    description: 'Future salary', date: '2027-01-20' });
  const allDated = (await listWalletsWithBalances(db))[0].balance;
  const asOfToday = (await listWalletsWithBalancesAsOf(db, '2026-12-16'))[0].balance;
  assert.equal(allDated - asOfToday, 100000);
  console.log('Duplicate detection, monthly insights, emergency reminders, and balance forecast: OK');
} finally { database.close(); }
