import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import typescript from 'typescript';
import { unzipSync, strFromU8 } from 'fflate';

const files = new Map();
const localStorage = new Map();
const paths = { document: { uri: 'file:///document/' }, cache: { uri: 'file:///cache/' } };
class Directory {
  constructor(base, name) { this.uri = `${base.uri}${name}/`; }
  create() {}
}
class File {
  constructor(base, name) { this.uri = name ? `${base.uri}${name}` : base; }
  get exists() { return files.has(this.uri); }
  get size() { return files.get(this.uri)?.length ?? 0; }
  create() { files.set(this.uri, Buffer.alloc(0)); }
  async write(value, options) { files.set(this.uri, Buffer.from(value, options?.encoding === 'base64' ? 'base64' : 'utf8')); }
  async text() { return files.get(this.uri).toString('utf8'); }
  async base64() { return files.get(this.uri).toString('base64'); }
  async copy(destination) { files.set(destination.uri, Buffer.from(files.get(this.uri))); }
  delete() { files.delete(this.uri); }
}
let sharedContent;
let sharedWorkbook;
const mocks = {
  'expo-file-system': { File, Directory, Paths: paths },
  'expo-document-picker': { getDocumentAsync: async () => ({ canceled: true }) },
  'expo-sharing': { shareAsync: async (uri) => {
    if (uri.endsWith('.xlsx')) sharedWorkbook = files.get(uri);
    else sharedContent = JSON.parse(files.get(uri).toString('utf8'));
  } },
  'expo-image-picker': {},
  'react-native': { Platform: { OS: 'ios' } },
  '@react-native-async-storage/async-storage': {
    getItem: async (key) => localStorage.get(key) ?? null,
    setItem: async (key, value) => { localStorage.set(key, value); },
    removeItem: async (key) => { localStorage.delete(key); },
  },
};
const nodeRequire = createRequire(import.meta.url);
const cache = new Map();
function load(relativePath) {
  if (cache.has(relativePath)) return cache.get(relativePath);
  const code = typescript.transpileModule(readFileSync(resolve(relativePath), 'utf8'), {
    compilerOptions: { module: typescript.ModuleKind.CommonJS, target: typescript.ScriptTarget.ES2022 },
  }).outputText;
  const module = { exports: {} };
  const localRequire = (name) => name.startsWith('@/') ? load(`${name.slice(2)}.ts`) : mocks[name] ?? nodeRequire(name);
  new Function('require', 'module', 'exports', code)(localRequire, module, module.exports);
  cache.set(relativePath, module.exports);
  return module.exports;
}
const { migrateDatabase } = load('src/database/migrations.ts');
const { exportBackup, restoreBackup, resetFinancialData, validateBackup } = load('src/features/backup/backup.ts');
const { createBill, payBill } = load('src/database/repositories/bills.ts');
const { loadChatHistory, saveChatHistory } = load('src/features/chat/chat-history.ts');
const { photoReferencedByChat } = load('src/features/chat/chat-history.ts');
const { storePhoto, removeStoredPhoto } = load('src/utils/photos.ts');
const { exportExcel } = load('src/features/backup/export-excel.ts');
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
  const photo = new File('file:///document/moneta-photos/receipt.jpg');
  photo.create(); await photo.write('photo bytes');
  database.prepare('INSERT INTO wallets (name, initial_balance, type) VALUES (?, ?, ?)').run('Cash', 100000, 'cash');
  const expenseCategoryId = database.prepare("SELECT id FROM categories WHERE type = 'expense' LIMIT 1").get().id;
  database.prepare('INSERT INTO transactions (type, amount, category_id, wallet_id, description, date, photo_uri) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run('expense', 1000, expenseCategoryId, 1, 'Receipt', '2026-12-13', photo.uri);
  database.prepare('INSERT INTO settings (key, value) VALUES (?, ?)').run('profile_photo_uri', photo.uri);
  const backedChatPhoto = new File('file:///document/moneta-photos/backed-chat.jpg');
  backedChatPhoto.create(); await backedChatPhoto.write('backed chat image');
  await saveChatHistory({ messages: [{ id: 77, role: 'user', text: 'Foto struk',
    createdAt: '2026-12-12T09:00:00.000Z', imageUri: backedChatPhoto.uri }], draft: null });
  const billId = await createBill(db, { name: 'Internet', amount: 5000, categoryId: expenseCategoryId,
    walletId: 1, frequency: 'monthly', nextDueDate: '2026-12-14', reminderDays: 1 });
  await payBill(db, billId, 1, '2026-12-14');
  await exportBackup(db);
  assert.equal(sharedContent.format, 'moneta-backup');
  assert.equal(sharedContent.tables.recurring_bills.length, 1);
  assert.equal(sharedContent.tables.bill_payments.length, 1);
  assert.equal(sharedContent.chat.messages.length, 1);
  assert.equal(sharedContent.photos[backedChatPhoto.uri].data, Buffer.from('backed chat image').toString('base64'));
  assert.equal(sharedContent.photos[photo.uri].data, Buffer.from('photo bytes').toString('base64'));
  assert.throws(() => validateBackup({ ...sharedContent, format: 'other' }));
  const missingChatPhoto = structuredClone(sharedContent);
  missingChatPhoto.chat.messages[0].imageUri = 'file:///missing.jpg';
  assert.throws(() => validateBackup(missingChatPhoto));
  const invalidChat = structuredClone(sharedContent);
  invalidChat.chat.messages[0].role = 'system';
  assert.throws(() => validateBackup(invalidChat));
  database.exec('DELETE FROM bill_payments; DELETE FROM recurring_bills; DELETE FROM transactions');
  const chatPhoto = new File('file:///document/moneta-photos/chat-receipt.jpg');
  chatPhoto.create(); await chatPhoto.write('chat photo');
  const transactionPhoto = await storePhoto(chatPhoto.uri, true);
  assert.notEqual(transactionPhoto, chatPhoto.uri);
  assert.equal(files.get(transactionPhoto).toString('utf8'), 'chat photo');
  removeStoredPhoto(transactionPhoto);
  await saveChatHistory({ messages: [{ id: 1, role: 'user', text: 'Makan 15 ribu', createdAt: '2026-12-13T09:00:00.000Z', imageUri: chatPhoto.uri }], draft: null });
  assert.equal((await loadChatHistory()).messages.length, 1);
  assert.equal(await photoReferencedByChat(chatPhoto.uri), true);
  await restoreBackup(db, validateBackup(sharedContent));
  assert.equal(database.prepare('SELECT COUNT(*) AS count FROM bill_payments').get().count, 1);
  const recoveredChat = (await loadChatHistory()).messages;
  assert.equal(recoveredChat.length, 1);
  assert.equal(recoveredChat[0].id, 77);
  assert.equal(files.get(recoveredChat[0].imageUri).toString('utf8'), 'backed chat image');
  const legacy = structuredClone(sharedContent);
  legacy.schemaVersion = 8;
  delete legacy.tables.recurring_bills;
  delete legacy.tables.bill_payments;
  delete legacy.chat;
  delete legacy.photos[backedChatPhoto.uri];
  await restoreBackup(db, validateBackup(legacy));
  assert.equal(database.prepare('SELECT COUNT(*) AS count FROM recurring_bills').get().count, 0);
  assert.equal((await loadChatHistory()).messages.length, 0);
  assert.equal(files.has(chatPhoto.uri), false);
  const restored = database.prepare('SELECT * FROM transactions').get();
  assert.equal(restored.description, 'Receipt');
  assert.notEqual(restored.photo_uri, photo.uri);
  assert.equal(files.get(restored.photo_uri).toString('utf8'), 'photo bytes');
  assert.equal(database.prepare("SELECT value FROM settings WHERE key = 'profile_photo_uri'").get().value, restored.photo_uri);
  const invalid = structuredClone(sharedContent);
  invalid.tables.transactions[0].wallet_id = 9999;
  await assert.rejects(restoreBackup(db, validateBackup(invalid)));
  assert.equal(database.prepare('SELECT wallet_id FROM transactions').get().wallet_id, 1);
  assert.equal((await loadChatHistory()).messages.length, 0);
  await exportExcel(db);
  const workbook = unzipSync(sharedWorkbook);
  assert.ok(workbook['[Content_Types].xml']);
  assert.match(strFromU8(workbook['xl/workbook.xml']), /Transaksi/);
  assert.match(strFromU8(workbook['xl/worksheets/sheet1.xml']), /Receipt/);
  await saveChatHistory({ messages: [{ id: 2, role: 'assistant', text: 'Halo', createdAt: '2026-12-14T09:00:00.000Z' }], draft: null });
  await resetFinancialData(db);
  assert.equal((await loadChatHistory()).messages.length, 0);
  assert.equal(database.prepare('SELECT COUNT(*) AS count FROM transactions').get().count, 0);
  assert.equal(database.prepare('SELECT COUNT(*) AS count FROM wallets').get().count, 0);
  assert.equal(database.prepare('SELECT COUNT(*) AS count FROM categories').get().count, 14);
  assert.equal(files.has(restored.photo_uri), false);
  console.log('Backup, Excel workbook, restore rollback, and data reset: OK');
} finally { database.close(); }
