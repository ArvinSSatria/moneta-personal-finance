import type { SQLiteDatabase } from 'expo-sqlite';

import { requireId, requireText } from '@/src/database/repositories/validation';
import type { Category, TransactionType } from '@/src/types/finance';

export type CategoryInput = Pick<Category, 'name' | 'type' | 'icon' | 'color'>;
export type CategoryUpdate = Pick<Category, 'name' | 'icon' | 'color'>;

export async function listCategories(db: SQLiteDatabase, type?: TransactionType): Promise<Category[]> {
  return type
    ? db.getAllAsync<Category>('SELECT * FROM categories WHERE type = ? ORDER BY is_default DESC, name COLLATE NOCASE', type)
    : db.getAllAsync<Category>('SELECT * FROM categories ORDER BY type, is_default DESC, name COLLATE NOCASE');
}

export async function getCategory(db: SQLiteDatabase, id: number): Promise<Category | null> {
  return db.getFirstAsync<Category>('SELECT * FROM categories WHERE id = ?', requireId(id));
}

export async function createCategory(db: SQLiteDatabase, input: CategoryInput): Promise<Category> {
  const result = await db.runAsync(
    'INSERT INTO categories (name, type, icon, color) VALUES (?, ?, ?, ?)',
    requireText(input.name, 'Category name'), input.type,
    requireText(input.icon, 'Category icon'), requireText(input.color, 'Category color'),
  );
  const category = await getCategory(db, result.lastInsertRowId);
  if (!category) throw new Error('Created category could not be loaded.');
  return category;
}

export async function updateCategory(db: SQLiteDatabase, id: number, input: CategoryUpdate): Promise<void> {
  const result = await db.runAsync(
    'UPDATE categories SET name = ?, icon = ?, color = ? WHERE id = ?',
    requireText(input.name, 'Category name'), requireText(input.icon, 'Category icon'),
    requireText(input.color, 'Category color'), requireId(id),
  );
  if (result.changes === 0) throw new Error('Category not found.');
}

export async function deleteCustomCategory(db: SQLiteDatabase, id: number): Promise<boolean> {
  const result = await db.runAsync('DELETE FROM categories WHERE id = ? AND is_default = 0', requireId(id));
  return result.changes > 0;
}
