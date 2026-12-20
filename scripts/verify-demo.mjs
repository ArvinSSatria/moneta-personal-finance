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

function openDatabase() {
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
  return { database, db };
}

const { migrateDatabase } = load('src/database/migrations.ts');
const { seedDemoData } = load('src/features/demo/seed-demo.ts');
const { listWalletsWithBalances } = load('src/database/repositories/wallets.ts');
const personal = openDatabase();
const demo = openDatabase();
try {
  await migrateDatabase(personal.db);
  await migrateDatabase(demo.db);
  const personalWallet = await personal.db.runAsync('INSERT INTO wallets (name, initial_balance, type) VALUES (?, ?, ?)', 'My cash', 275000, 'cash');
  const personalCategory = await personal.db.getFirstAsync("SELECT id FROM categories WHERE name = 'Food & Beverage' AND type = 'expense'");
  await personal.db.runAsync('INSERT INTO transactions (date, type, amount, category_id, wallet_id, description) VALUES (?, ?, ?, ?, ?, ?)',
    '2026-12-13', 'expense', 25000, personalCategory.id, personalWallet.lastInsertRowId, 'Lunch');
  const now = new Date(2026, 11, 14);
  await seedDemoData(demo.db, now);
  const count = demo.database.prepare('SELECT COUNT(*) AS count FROM transactions').get().count;
  assert.ok(count >= 15);
  assert.equal(demo.database.prepare('SELECT COUNT(*) AS count FROM wallets').get().count, 3);
  assert.equal(demo.database.prepare('SELECT COUNT(*) AS count FROM budgets').get().count, 3);
  assert.equal(demo.database.prepare('SELECT COUNT(*) AS count FROM assets').get().count, 1);
  assert.equal(demo.database.prepare('SELECT COUNT(*) AS count FROM savings_goals').get().count, 1);
  assert.equal(demo.database.prepare('SELECT COUNT(*) AS count FROM debts').get().count, 1);
  assert.equal(demo.database.prepare('SELECT COUNT(*) AS count FROM recurring_bills').get().count, 2);
  assert.ok((await listWalletsWithBalances(demo.db)).every((wallet) => wallet.balance >= 0));
  await seedDemoData(demo.db, now);
  assert.equal(demo.database.prepare('SELECT COUNT(*) AS count FROM transactions').get().count, count);
  assert.equal(demo.database.prepare('SELECT COUNT(*) AS count FROM recurring_bills').get().count, 2);
  demo.database.exec("DELETE FROM recurring_bills; DELETE FROM settings WHERE key = 'demo_bills_seeded_v1'");
  await seedDemoData(demo.db, now);
  assert.equal(demo.database.prepare('SELECT COUNT(*) AS count FROM recurring_bills').get().count, 2);
  assert.equal(demo.database.prepare('SELECT COUNT(*) AS count FROM transactions').get().count, count);
  assert.equal(personal.database.prepare('SELECT COUNT(*) AS count FROM wallets').get().count, 1);
  assert.equal(personal.database.prepare('SELECT COUNT(*) AS count FROM transactions').get().count, 1);
  assert.equal(personal.database.prepare('SELECT COUNT(*) AS count FROM recurring_bills').get().count, 0);
  assert.equal((await listWalletsWithBalances(personal.db))[0].balance, 250000);
  assert.equal(demo.database.prepare('PRAGMA foreign_key_check').all().length, 0);
  console.log('Demo data is isolated, complete, non-negative, and seeded once: OK');
} finally {
  personal.database.close();
  demo.database.close();
}
