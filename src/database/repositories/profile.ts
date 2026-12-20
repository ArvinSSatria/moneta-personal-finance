import type { SQLiteDatabase } from 'expo-sqlite';

export type Profile = { name: string; photoUri: string | null };

export async function getProfile(db: SQLiteDatabase): Promise<Profile> {
  const rows = await db.getAllAsync<{ key: string; value: string }>(
    'SELECT key, value FROM settings WHERE key IN (?, ?)', 'profile_name', 'profile_photo_uri');
  const settings = new Map(rows.map((row) => [row.key, row.value]));
  return { name: settings.get('profile_name')?.trim() || 'Arvin', photoUri: settings.get('profile_photo_uri') || null };
}

export async function saveProfile(db: SQLiteDatabase, profile: Profile): Promise<void> {
  const name = profile.name.trim();
  if (!name || name.length > 40) throw new Error('Enter a name of up to 40 characters.');
  await db.withTransactionAsync(async () => {
    await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', 'profile_name', name);
    await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', 'profile_photo_uri', profile.photoUri ?? '');
  });
}
