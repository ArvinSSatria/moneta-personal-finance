import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type { SQLiteDatabase } from 'expo-sqlite';
import { Platform } from 'react-native';
import { LATEST_SCHEMA_VERSION } from '@/src/database/migrations';
import { DEFAULT_CATEGORIES } from '@/src/constants/default-categories';
import { removeStoredPhoto } from '@/src/utils/photos';
import { clearChatHistory, loadChatHistory, saveChatHistory, type ChatHistory } from '@/src/features/chat/chat-history';

const TABLES = ['categories', 'wallets', 'transactions', 'budgets', 'settings', 'transfers', 'assets',
  'asset_value_events', 'asset_sales', 'savings_goals', 'goal_contributions', 'debts', 'debt_payments',
  'recurring_bills', 'bill_payments'] as const;
type Row = Record<string, string | number | null>;
type Backup = { format: 'moneta-backup'; version: 1; schemaVersion: number; createdAt: string;
  tables: Record<string, Row[]>; photos: Record<string, { extension: string; data: string }>; chat?: ChatHistory };
const photoDirectory = new Directory(Paths.document, 'moneta-photos');

async function downloadWebFile(filename: string, content: BlobPart, mimeType: string): Promise<void> {
  const file = new globalThis.File([content], filename, { type: mimeType });
  const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
  if (typeof nav.share === 'function' && typeof nav.canShare === 'function' && nav.canShare({ files: [file] })) {
    try { await nav.share({ files: [file], title: filename }); }
    catch (error) { if (!(error instanceof Error) || error.name !== 'AbortError') throw error; }
    return;
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

async function uriToBase64(uri: string): Promise<string> {
  const response = await fetch(uri);
  if (!response.ok) throw new Error('A saved photo could not be added to the backup.');
  const blob = await response.blob();
  return await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('A saved photo could not be added to the backup.'));
    reader.onload = () => {
      const result = String(reader.result);
      const comma = result.indexOf(',');
      if (comma < 0) reject(new Error('A saved photo could not be added to the backup.'));
      else resolve(result.slice(comma + 1));
    };
    reader.readAsDataURL(blob);
  });
}
function photoUris(tables: Backup['tables'], chat?: ChatHistory): string[] {
  const uris = new Set<string>();
  for (const row of tables.transactions) if (typeof row.photo_uri === 'string' && row.photo_uri) uris.add(row.photo_uri);
  for (const row of tables.settings) if (row.key === 'profile_photo_uri' && typeof row.value === 'string' && row.value) uris.add(row.value);
  for (const message of chat?.messages ?? []) if (message.imageUri) uris.add(message.imageUri);
  if (chat?.draft?.photoUri) uris.add(chat.draft.photoUri);
  return [...uris];
}
function extension(uri: string): string { return uri.match(/\.(jpg|jpeg|png|heic|webp)(?:\?|$)/i)?.[1]?.toLowerCase() ?? 'jpg'; }

export async function exportBackup(db: SQLiteDatabase): Promise<void> {
  const tables: Backup['tables'] = {};
  for (const table of TABLES) tables[table] = await db.getAllAsync<Row>(`SELECT * FROM ${table}`);
  const chat = await loadChatHistory();
  const photos: Backup['photos'] = {};
  for (const uri of photoUris(tables, chat)) {
    if (Platform.OS === 'web') {
      photos[uri] = { extension: extension(uri), data: await uriToBase64(uri) };
      continue;
    }
    const file = new File(uri);
    if (!file.exists) throw new Error('A saved photo is missing. Remove it before creating a complete backup.');
    photos[uri] = { extension: extension(uri), data: await file.base64() };
  }
  const backup: Backup = { format: 'moneta-backup', version: 1, schemaVersion: LATEST_SCHEMA_VERSION,
    createdAt: new Date().toISOString(), tables, photos, chat };
  const filename = `Moneta-${new Date().toISOString().slice(0, 10)}.json`;
  if (Platform.OS === 'web') {
    await downloadWebFile(filename, JSON.stringify(backup), 'application/json');
    return;
  }
  const file = new File(Paths.cache, filename);
  file.create({ overwrite: true });
  await file.write(JSON.stringify(backup));
  try { await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'Simpan cadangan Moneta' }); }
  finally { if (file.exists) file.delete(); }
}

function isRow(value: unknown): value is Row {
  return value !== null && typeof value === 'object' && !Array.isArray(value) &&
    Object.values(value).every((item) => item === null || typeof item === 'string' || (typeof item === 'number' && Number.isFinite(item)));
}
function isChatHistory(value: unknown): value is ChatHistory {
  if (!value || typeof value !== 'object') return false;
  const chat = value as Partial<ChatHistory>;
  if (!Array.isArray(chat.messages) || !chat.messages.every((item) => {
    if (!item || typeof item !== 'object') return false;
    const message = item as Partial<ChatHistory['messages'][number]>;
    return typeof message.id === 'number' && Number.isFinite(message.id) &&
      (message.role === 'user' || message.role === 'assistant') && typeof message.text === 'string' &&
      typeof message.createdAt === 'string' && !Number.isNaN(Date.parse(message.createdAt)) &&
      (message.imageUri === undefined || typeof message.imageUri === 'string') &&
      (message.transactionId === undefined || Number.isSafeInteger(message.transactionId) && message.transactionId > 0) &&
      (message.goalId === undefined || Number.isSafeInteger(message.goalId) && message.goalId > 0);
  })) return false;
  if (chat.draft === null) return true;
  if (!chat.draft || typeof chat.draft !== 'object') return false;
  const draft = chat.draft;
  return (draft.kind === 'expense' || draft.kind === 'income' || draft.kind === 'saving') &&
    Number.isSafeInteger(draft.amount) && draft.amount >= 0 &&
    typeof draft.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(draft.date) &&
    typeof draft.description === 'string' &&
    (draft.walletId === null || Number.isSafeInteger(draft.walletId) && draft.walletId > 0) &&
    (draft.categoryId === null || Number.isSafeInteger(draft.categoryId) && draft.categoryId > 0) &&
    (draft.goalId === null || Number.isSafeInteger(draft.goalId) && draft.goalId > 0) &&
    (draft.photoUri === null || typeof draft.photoUri === 'string');
}
export function validateBackup(value: unknown): Backup {
  if (!value || typeof value !== 'object') throw new Error('Invalid Moneta backup file.');
  const backup = value as Partial<Backup>;
  if (backup.format !== 'moneta-backup' || backup.version !== 1 || typeof backup.schemaVersion !== 'number' || ![7, 8, LATEST_SCHEMA_VERSION].includes(backup.schemaVersion) ||
    typeof backup.createdAt !== 'string' || !backup.tables || !backup.photos || typeof backup.photos !== 'object') {
    throw new Error('This backup format or version is not supported.');
  }
  for (const table of TABLES) {
    if (backup.schemaVersion < 9 && (table === 'recurring_bills' || table === 'bill_payments') && backup.tables[table] === undefined) continue;
    if (!Array.isArray(backup.tables[table]) || !backup.tables[table].every(isRow)) {
    throw new Error(`Invalid backup table: ${table}.`);
    }
  }
  for (const photo of Object.values(backup.photos as Backup['photos'])) if (!photo || !/^(jpg|jpeg|png|heic|webp)$/.test(photo.extension) ||
    typeof photo.data !== 'string' || !/^[A-Za-z0-9+/]*={0,2}$/.test(photo.data)) throw new Error('Invalid backup photo.');
  if (backup.chat !== undefined && !isChatHistory(backup.chat)) throw new Error('Invalid backup chat history.');
  for (const uri of photoUris(backup.tables, backup.chat)) if (!backup.photos[uri]) throw new Error('A backup photo is missing.');
  return { ...backup, tables: { ...backup.tables, recurring_bills: backup.tables.recurring_bills ?? [],
    bill_payments: backup.tables.bill_payments ?? [] } } as Backup;
}

export async function pickBackup(): Promise<Backup | null> {
  if (Platform.OS === 'web') {
    return await new Promise((resolve, reject) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.json,application/json';
      input.oncancel = () => resolve(null);
      input.onchange = () => {
        const selected = input.files?.[0];
        if (!selected) { resolve(null); return; }
        if (selected.size > 100 * 1024 * 1024) { reject(new Error('Backup file is too large.')); return; }
        void selected.text().then((text) => resolve(validateBackup(JSON.parse(text) as unknown))).catch(reject);
      };
      input.click();
    });
  }
  const result = await DocumentPicker.getDocumentAsync({ type: 'application/json', copyToCacheDirectory: true });
  if (result.canceled) return null;
  const file = new File(result.assets[0].uri);
  if (file.size > 100 * 1024 * 1024) throw new Error('Backup file is too large.');
  return validateBackup(JSON.parse(await file.text()) as unknown);
}

export async function restoreBackup(db: SQLiteDatabase, backup: Backup): Promise<void> {
  backup = validateBackup(backup);
  if (Platform.OS !== 'web') photoDirectory.create({ idempotent: true, intermediates: true });
  const oldPhotoUris = photoUris({ transactions: await db.getAllAsync<Row>('SELECT photo_uri FROM transactions'),
    settings: await db.getAllAsync<Row>("SELECT key, value FROM settings WHERE key = 'profile_photo_uri'") });
  const files: string[] = [];
  const remap = new Map<string, string>();
  let restoredChat: ChatHistory | null = null;
  try {
    for (const [uri, photo] of Object.entries(backup.photos)) {
      if (Platform.OS === 'web') {
        const mime = photo.extension === 'jpg' ? 'jpeg' : photo.extension;
        remap.set(uri, `data:image/${mime};base64,${photo.data}`);
        continue;
      }
      const file = new File(photoDirectory, `restore-${Date.now()}-${Math.random().toString(36).slice(2)}.${photo.extension}`);
      file.create(); await file.write(photo.data, { encoding: 'base64' });
      files.push(file.uri); remap.set(uri, file.uri);
    }
    const tables: Backup['tables'] = {};
    for (const table of TABLES) tables[table] = backup.tables[table].map((row) => ({ ...row }));
    for (const row of tables.transactions) if (typeof row.photo_uri === 'string' && row.photo_uri) row.photo_uri = remap.get(row.photo_uri) ?? null;
    for (const row of tables.settings) if (row.key === 'profile_photo_uri' && typeof row.value === 'string' && row.value) row.value = remap.get(row.value) ?? '';
    restoredChat = backup.chat ? {
      messages: backup.chat.messages.map((message) => ({ ...message,
        ...(message.imageUri ? { imageUri: remap.get(message.imageUri) ?? message.imageUri } : {}) })),
      draft: backup.chat.draft ? { ...backup.chat.draft,
        photoUri: backup.chat.draft.photoUri ? remap.get(backup.chat.draft.photoUri) ?? backup.chat.draft.photoUri : null } : null,
    } : null;
    await db.withTransactionAsync(async () => {
      for (const table of [...TABLES].reverse()) await db.execAsync(`DELETE FROM ${table}`);
      for (const table of TABLES) {
        const allowed = new Set((await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${table})`)).map((column) => column.name));
        for (const row of tables[table]) {
          const columns = Object.keys(row);
          if (!columns.length || columns.some((column) => !allowed.has(column))) throw new Error(`Invalid columns in ${table}.`);
          await db.runAsync(`INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`, ...columns.map((column) => row[column]));
        }
      }
      const violations = await db.getAllAsync('PRAGMA foreign_key_check');
      if (violations.length) throw new Error('Backup contains broken references.');
    });
  } catch (error) { for (const uri of files) removeStoredPhoto(uri); throw error; }
  for (const uri of oldPhotoUris) removeStoredPhoto(uri);
  await clearChatHistory();
  if (restoredChat) await saveChatHistory(restoredChat);
}

export async function resetFinancialData(db: SQLiteDatabase): Promise<void> {
  const oldPhotoUris = photoUris({ transactions: await db.getAllAsync<Row>('SELECT photo_uri FROM transactions'),
    settings: await db.getAllAsync<Row>("SELECT key, value FROM settings WHERE key = 'profile_photo_uri'") });
  await db.withTransactionAsync(async () => {
    for (const table of [...TABLES].reverse()) await db.execAsync(`DELETE FROM ${table}`);
    for (const category of DEFAULT_CATEGORIES) await db.runAsync(
      'INSERT INTO categories (name, type, icon, color, is_default) VALUES (?, ?, ?, ?, 1)',
      category.name, category.type, category.icon, category.color);
    const violations = await db.getAllAsync('PRAGMA foreign_key_check');
    if (violations.length) throw new Error('Could not reset data.');
  });
  for (const uri of oldPhotoUris) removeStoredPhoto(uri);
  await clearChatHistory();
}
