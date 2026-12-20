import type { SQLiteDatabase } from 'expo-sqlite';

import { DEFAULT_CATEGORIES } from '@/src/constants/default-categories';
import { SCHEMA_V1, SCHEMA_V2, SCHEMA_V3, SCHEMA_V4, SCHEMA_V5, SCHEMA_V6, SCHEMA_V7, SCHEMA_V8, SCHEMA_V9 } from '@/src/database/schema';

export const DATABASE_NAME = 'moneta.db';
export const LATEST_SCHEMA_VERSION = 9;

export async function migrateDatabase(db: SQLiteDatabase): Promise<void> {
  await db.execAsync('PRAGMA journal_mode = WAL');
  await db.execAsync('PRAGMA foreign_keys = ON');

  const foreignKeys = await db.getFirstAsync<{ foreign_keys: number }>('PRAGMA foreign_keys');
  if (foreignKeys?.foreign_keys !== 1) {
    throw new Error('SQLite foreign key enforcement could not be enabled.');
  }

  const versionRow = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const currentVersion = versionRow?.user_version ?? 0;

  if (currentVersion > LATEST_SCHEMA_VERSION) {
    throw new Error(`Database version ${currentVersion} is newer than this app supports.`);
  }

  if (currentVersion < 1) {
    // SQLiteProvider waits for onInit, so no screen can issue queries while this runs.
    // Use the same connection to preserve foreign key enforcement during migration.
    await db.withTransactionAsync(async () => {
      await db.execAsync(SCHEMA_V1);
      for (const category of DEFAULT_CATEGORIES) {
        await db.runAsync(
          'INSERT OR IGNORE INTO categories (name, type, icon, color, is_default) VALUES (?, ?, ?, ?, 1)',
          category.name, category.type, category.icon, category.color,
        );
      }
      await db.execAsync('PRAGMA user_version = 1');
    });
  }

  if (currentVersion < 2) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(SCHEMA_V2);
      await db.execAsync('PRAGMA user_version = 2');
    });
  }

  if (currentVersion < 3) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(SCHEMA_V3);
      await db.execAsync('PRAGMA user_version = 3');
    });
  }

  if (currentVersion < 4) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(SCHEMA_V4);
      await db.execAsync('PRAGMA user_version = 4');
    });
  }
  if (currentVersion < 5) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(SCHEMA_V5);
      await db.execAsync('PRAGMA user_version = 5');
    });
  }
  if (currentVersion < 6) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(SCHEMA_V6);
      await db.execAsync('PRAGMA user_version = 6');
    });
  }
  if (currentVersion < 7) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(SCHEMA_V7);
      await db.execAsync('PRAGMA user_version = 7');
    });
  }
  if (currentVersion < 8) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(SCHEMA_V8);
      await db.execAsync('PRAGMA user_version = 8');
    });
  }
  if (currentVersion < 9) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(SCHEMA_V9);
      await db.execAsync('PRAGMA user_version = 9');
    });
  }

  const violations = await db.getAllAsync('PRAGMA foreign_key_check');
  if (violations.length > 0) {
    throw new Error('Database foreign key check failed.');
  }
}
