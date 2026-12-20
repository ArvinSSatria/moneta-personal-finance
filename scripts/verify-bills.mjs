import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import typescript from 'typescript';

const nodeRequire = createRequire(import.meta.url);
const cache = new Map();
function load(relativePath) {
  if (cache.has(relativePath)) return cache.get(relativePath);
  const code = typescript.transpileModule(readFileSync(resolve(relativePath), 'utf8'), {
    compilerOptions: { module: typescript.ModuleKind.CommonJS, target: typescript.ScriptTarget.ES2022 },
  }).outputText;
  const module = { exports: {} };
  const localRequire = (name) => name.startsWith('@/') ? load(`${name.slice(2)}.ts`) : nodeRequire(name);
  new Function('require', 'module', 'exports', code)(localRequire, module, module.exports);
  cache.set(relativePath, module.exports);
  return module.exports;
}
const { migrateDatabase } = load('src/database/migrations.ts');
const bills = load('src/database/repositories/bills.ts');
const wallets = load('src/database/repositories/wallets.ts');
const transactions = load('src/database/repositories/transactions.ts');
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
  assert.equal(database.prepare('PRAGMA user_version').get().user_version, 9);
  const walletId = Number(database.prepare('INSERT INTO wallets (name, initial_balance, type) VALUES (?, ?, ?)').run('Cash', 100000, 'cash').lastInsertRowid);
  const expenseCategoryId = Number(database.prepare("SELECT id FROM categories WHERE name = 'Bills & Utilities' AND type = 'expense'").get().id);
  const incomeCategoryId = Number(database.prepare("SELECT id FROM categories WHERE type = 'income' LIMIT 1").get().id);
  const input = { name: 'Internet', amount: 40000, categoryId: expenseCategoryId, walletId,
    frequency: 'monthly', nextDueDate: '2027-01-31', reminderDays: 1 };
  await assert.rejects(bills.createBill(db, { ...input, categoryId: incomeCategoryId }));
  await assert.rejects(bills.createBill(db, { ...input, reminderDays: 31 }));
  assert.equal((await bills.listBills(db)).length, 0);
  const billId = await bills.createBill(db, input);
  assert.throws(() => database.prepare('UPDATE categories SET type = ? WHERE id = ?').run('income', expenseCategoryId));
  assert.equal(await wallets.getWalletBalance(db, walletId), 100000);
  assert.equal(bills.nextBillDate('2027-01-31', 'monthly', 31), '2027-02-28');
  assert.equal(bills.nextBillDate('2027-02-28', 'monthly', 31), '2027-03-31');
  assert.equal(bills.nextBillDate('2026-12-14', 'weekly', 14), '2026-12-21');
  assert.equal(bills.nextBillDate('2026-12-14', 'once', 14), null);
  const first = await bills.payBill(db, billId, walletId, '2027-01-30');
  assert.equal((await transactions.getTransactionEntry(db, first)).linked_bill_id, billId);
  assert.equal(await wallets.getWalletBalance(db, walletId), 60000);
  assert.equal((await bills.getBill(db, billId)).next_due_date, '2027-02-28');
  assert.equal((await bills.listBillPayments(db, billId))[0].due_date, '2027-01-31');
  await assert.rejects(transactions.updateTransaction(db, first, { type: 'expense', amount: 1000,
    categoryId: expenseCategoryId, walletId, description: 'Changed', date: '2027-01-30' }));
  await assert.rejects(transactions.deleteTransaction(db, first));
  const second = await bills.payBill(db, billId, walletId, '2027-02-28');
  assert.equal(await wallets.getWalletBalance(db, walletId), 20000);
  assert.equal((await bills.getBill(db, billId)).next_due_date, '2027-03-31');
  await assert.rejects(bills.payBill(db, billId, walletId, '2027-03-31'), wallets.InsufficientWalletBalanceError);
  assert.equal((await bills.listBillPayments(db, billId)).length, 2);
  assert.equal((await bills.getBill(db, billId)).next_due_date, '2027-03-31');
  await bills.setBillActive(db, billId, false);
  await assert.rejects(bills.payBill(db, billId, walletId, '2027-03-31'));
  await bills.updateBill(db, billId, { ...input, nextDueDate: '2027-03-31' });
  assert.equal((await bills.getBill(db, billId)).active, 0);
  await bills.setBillActive(db, billId, true);
  await bills.deleteBill(db, billId);
  assert.ok(await transactions.getTransaction(db, first));
  assert.ok(await transactions.getTransaction(db, second));
  assert.equal(await wallets.getWalletBalance(db, walletId), 20000);
  const onceId = await bills.createBill(db, { ...input, name: 'One-off fee', amount: 10000,
    frequency: 'once', nextDueDate: '2027-04-15', reminderDays: null });
  await bills.payBill(db, onceId, walletId, '2027-04-14');
  assert.equal((await bills.getBill(db, onceId)).active, 0);
  await assert.rejects(bills.setBillActive(db, onceId, true));
  await assert.rejects(bills.payBill(db, onceId, walletId, '2027-04-15'));
  assert.equal(database.prepare('PRAGMA foreign_key_check').all().length, 0);
  console.log('Bills, payment balance, schedules, and transaction links: OK');
} finally { database.close(); }
