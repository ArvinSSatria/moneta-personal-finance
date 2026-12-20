import type { SQLiteDatabase } from 'expo-sqlite';
import { createDebt } from '@/src/database/repositories/planning';
import { createTransaction } from '@/src/database/repositories/transactions';
import { requireDate, requireId, requireRupiah, requireText } from '@/src/database/repositories/validation';

export type CreditPurchaseInput = {
  total: number;
  paidNow: number;
  walletId: number | null;
  categoryId: number;
  description: string;
  creditor: string;
  date: string;
  dueDate?: string | null;
};

export async function createCreditPurchase(db: SQLiteDatabase, input: CreditPurchaseInput): Promise<{ debtId: number; transactionId: number | null }> {
  const total = requireRupiah(input.total, 'Total price', true);
  const paidNow = requireRupiah(input.paidNow, 'Paid now');
  if (paidNow < 0 || paidNow >= total) throw new Error('Paid now must be less than the total price.');
  const categoryId = requireId(input.categoryId, 'Category ID');
  const category = await db.getFirstAsync<{ id: number }>('SELECT id FROM categories WHERE id = ? AND type = ?', categoryId, 'expense');
  if (!category) throw new Error('Choose an expense category.');
  const description = requireText(input.description, 'Description');
  const creditor = requireText(input.creditor, 'Creditor');
  const date = requireDate(input.date);
  const dueDate = input.dueDate ? requireDate(input.dueDate) : null;
  let transactionId: number | null = null;
  let debtId = 0;
  await db.withTransactionAsync(async () => {
    if (paidNow > 0) {
      const transaction = await createTransaction(db, { type: 'expense', amount: paidNow,
        categoryId, walletId: requireId(input.walletId ?? 0, 'Wallet ID'), description, date });
      transactionId = transaction.id;
    }
    debtId = await createDebt(db, { kind: 'payable', name: description.slice(0, 60), party: creditor.slice(0, 60),
      amount: total - paidNow, dueDate, purchaseCategoryId: categoryId });
  });
  return { debtId, transactionId };
}
