import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import typescript from 'typescript';

const nodeRequire = createRequire(import.meta.url);
const scheduled = new Map();
let nextId = 0;
let allowed = true;
let requested = 0;
let demoEnabled = false;
const mocks = {
  'react-native': { Platform: { OS: 'ios' } },
  'expo-notifications': {
    IosAuthorizationStatus: { PROVISIONAL: 3 }, SchedulableTriggerInputTypes: { DATE: 'date' },
    getPermissionsAsync: async () => ({ granted: allowed }),
    requestPermissionsAsync: async () => { requested++; return { granted: allowed }; },
    getAllScheduledNotificationsAsync: async () => [...scheduled.entries()].map(([identifier, value]) => ({ identifier, ...value })),
    scheduleNotificationAsync: async (value) => { const id = String(++nextId); scheduled.set(id, value); return id; },
    cancelScheduledNotificationAsync: async (id) => { scheduled.delete(id); },
  },
  '@/src/features/demo/demo-mode': { useDemoModeStore: { getState: () => ({ enabled: demoEnabled }) } },
};
const cache = new Map();
function load(relativePath) {
  if (cache.has(relativePath)) return cache.get(relativePath);
  const code = typescript.transpileModule(readFileSync(resolve(relativePath), 'utf8'), {
    compilerOptions: { module: typescript.ModuleKind.CommonJS, target: typescript.ScriptTarget.ES2022 },
  }).outputText;
  const module = { exports: {} };
  const localRequire = (name) => mocks[name] ?? (name.startsWith('@/') ? load(`${name.slice(2)}.ts`) : nodeRequire(name));
  new Function('require', 'module', 'exports', code)(localRequire, module, module.exports);
  cache.set(relativePath, module.exports);
  return module.exports;
}
const { migrateDatabase } = load('src/database/migrations.ts');
const { createBill, updateBill, setBillActive } = load('src/database/repositories/bills.ts');
const { ensureBillReminderPermission, syncBillReminders } = load('src/features/bills/bill-reminders.ts');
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
  const walletId = Number(database.prepare('INSERT INTO wallets (name, initial_balance, type) VALUES (?, ?, ?)').run('Cash', 100000, 'cash').lastInsertRowid);
  const categoryId = Number(database.prepare("SELECT id FROM categories WHERE type = 'expense' LIMIT 1").get().id);
  const input = { name: 'Internet', amount: 20000, categoryId, walletId,
    frequency: 'monthly', nextDueDate: '2030-02-15', reminderDays: 1 };
  await createBill(db, { ...input, name: 'Old bill', nextDueDate: '2020-01-01' });
  const billId = await createBill(db, input);
  await ensureBillReminderPermission('id');
  assert.equal(requested, 0);
  await syncBillReminders(db, 'id');
  assert.equal(scheduled.size, 1);
  const first = [...scheduled.values()][0];
  assert.equal(first.trigger.date.getHours(), 9);
  assert.equal(first.trigger.date.getDate(), 14);
  assert.equal(first.content.data.scope, 'personal');
  await updateBill(db, billId, { ...input, nextDueDate: '2030-03-20' });
  await syncBillReminders(db, 'id');
  assert.equal(scheduled.size, 1);
  assert.equal([...scheduled.values()][0].trigger.date.getDate(), 19);
  await setBillActive(db, billId, false);
  await syncBillReminders(db, 'id');
  assert.equal(scheduled.size, 0);
  allowed = false;
  await assert.rejects(ensureBillReminderPermission('id'));
  assert.equal(requested, 1);
  demoEnabled = true;
  await assert.rejects(ensureBillReminderPermission('id'));
  await syncBillReminders(db, 'id');
  assert.equal(scheduled.size, 0);
  console.log('Bill reminder permission, scheduling, and cancellation: OK');
} finally { database.close(); }
