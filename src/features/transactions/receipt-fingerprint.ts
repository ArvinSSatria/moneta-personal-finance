import * as Crypto from 'expo-crypto';
import { File } from 'expo-file-system';
import type { SQLiteDatabase } from 'expo-sqlite';
import { getSetting, setSetting } from '@/src/database/repositories/settings';
import { getTransaction } from '@/src/database/repositories/transactions';

const key = (hash: string) => `receipt_fingerprint_${hash}`;

export async function fingerprintPhoto(uri: string | null): Promise<string | null> {
  if (!uri) return null;
  try {
    const file = new File(uri);
    if (!file.exists || file.size > 12 * 1024 * 1024) return null;
    const digest = await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, await file.arrayBuffer());
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
  } catch { return null; }
}

export async function findDuplicatePhoto(db: SQLiteDatabase, hash: string | null, excludeId?: number): Promise<number | null> {
  if (!hash) return null;
  const previous = Number(await getSetting(db, key(hash)));
  if (!Number.isSafeInteger(previous) || previous <= 0 || previous === excludeId) return null;
  return await getTransaction(db, previous) ? previous : null;
}

export async function rememberReceiptPhoto(db: SQLiteDatabase, hash: string | null, transactionId: number): Promise<void> {
  if (hash) await setSetting(db, key(hash), String(transactionId));
}

export async function forgetReceiptPhoto(db: SQLiteDatabase, hash: string | null, transactionId: number): Promise<void> {
  if (!hash || Number(await getSetting(db, key(hash))) !== transactionId) return;
  await db.runAsync('DELETE FROM settings WHERE key = ?', key(hash));
}
