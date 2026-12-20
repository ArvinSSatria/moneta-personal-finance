import type { SQLiteDatabase } from 'expo-sqlite';

const KEY = 'excluded_wallet_ids';

export async function getExcludedWalletIds(db: SQLiteDatabase): Promise<Set<number>> {
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', KEY);
  if (!row) return new Set();
  try {
    const parsed: unknown = JSON.parse(row.value);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((id): id is number => Number.isSafeInteger(id) && id > 0));
  } catch {
    return new Set();
  }
}

export async function setExcludedWalletIds(db: SQLiteDatabase, ids: number[]): Promise<void> {
  if (ids.some((id) => !Number.isSafeInteger(id) || id <= 0)) throw new Error('Invalid wallet ID.');
  await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', KEY, JSON.stringify([...new Set(ids)]));
}
