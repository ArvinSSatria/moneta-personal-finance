import type { SQLiteDatabase } from 'expo-sqlite';
import { requireDate, requireId, requireRupiah } from '@/src/database/repositories/validation';
import { createTransaction } from '@/src/database/repositories/transactions';

export type SavingsGoal = { id: number; name: string; target_amount: number; target_date: string | null; saved: number };
export type Debt = { id: number; kind: 'payable' | 'receivable'; name: string; party: string; amount: number; due_date: string | null; paid: number; purchase_category_id: number | null };
export type PlanEvent = { id: number; amount: number; date: string; transaction_id?: number | null };

function name(value: string, label: string): string {
  const result = value.trim();
  if (!result || result.length > 60) throw new Error(`${label} must be 1–60 characters.`);
  return result;
}
function optionalDate(value: string | null): string | null { return value ? requireDate(value) : null; }

export function listGoals(db: SQLiteDatabase): Promise<SavingsGoal[]> {
  return db.getAllAsync<SavingsGoal>(`SELECT g.*, COALESCE(SUM(c.amount), 0) AS saved
    FROM savings_goals g LEFT JOIN goal_contributions c ON c.goal_id = g.id
    GROUP BY g.id ORDER BY g.id DESC`);
}
export async function createGoal(db: SQLiteDatabase, input: { name: string; targetAmount: number; targetDate: string | null }): Promise<number> {
  const result = await db.runAsync('INSERT INTO savings_goals (name, target_amount, target_date) VALUES (?, ?, ?)',
    name(input.name, 'Goal name'), requireRupiah(input.targetAmount, 'Target', true), optionalDate(input.targetDate));
  return result.lastInsertRowId;
}
export async function updateGoal(db: SQLiteDatabase, id: number, input: { name: string; targetAmount: number; targetDate: string | null }): Promise<void> {
  await db.runAsync('UPDATE savings_goals SET name = ?, target_amount = ?, target_date = ? WHERE id = ?',
    name(input.name, 'Goal name'), requireRupiah(input.targetAmount, 'Target', true), optionalDate(input.targetDate), requireId(id));
}
export async function addContribution(db: SQLiteDatabase, goalId: number, amount: number, date: string): Promise<void> {
  await db.runAsync('INSERT INTO goal_contributions (goal_id, amount, date) VALUES (?, ?, ?)',
    requireId(goalId), requireRupiah(amount, 'Contribution', true), requireDate(date));
}
export function listContributions(db: SQLiteDatabase, goalId: number): Promise<PlanEvent[]> {
  return db.getAllAsync<PlanEvent>('SELECT id, amount, date FROM goal_contributions WHERE goal_id = ? ORDER BY date DESC, id DESC', requireId(goalId));
}
export async function deleteContribution(db: SQLiteDatabase, id: number): Promise<void> {
  await db.runAsync('DELETE FROM goal_contributions WHERE id = ?', requireId(id));
}
export async function deleteGoal(db: SQLiteDatabase, id: number): Promise<void> {
  await db.runAsync('DELETE FROM savings_goals WHERE id = ?', requireId(id));
}

export function listDebts(db: SQLiteDatabase): Promise<Debt[]> {
  return db.getAllAsync<Debt>(`SELECT d.*, COALESCE(SUM(p.amount), 0) AS paid
    FROM debts d LEFT JOIN debt_payments p ON p.debt_id = d.id
    GROUP BY d.id ORDER BY d.id DESC`);
}
export async function createDebt(db: SQLiteDatabase, input: { kind: 'payable' | 'receivable'; name: string; party: string; amount: number; dueDate: string | null; purchaseCategoryId?: number | null }): Promise<number> {
  if (input.kind !== 'payable' && input.kind !== 'receivable') throw new Error('Invalid debt type.');
  if (input.purchaseCategoryId && input.kind !== 'payable') throw new Error('Credit purchases must be debts you owe.');
  const result = await db.runAsync('INSERT INTO debts (kind, name, party, amount, due_date, purchase_category_id) VALUES (?, ?, ?, ?, ?, ?)',
    input.kind, name(input.name, 'Debt name'), name(input.party, 'Person'), requireRupiah(input.amount, 'Amount', true),
    optionalDate(input.dueDate), input.purchaseCategoryId ? requireId(input.purchaseCategoryId, 'Category ID') : null);
  return result.lastInsertRowId;
}
export async function updateDebt(db: SQLiteDatabase, id: number, input: { kind: 'payable' | 'receivable'; name: string; party: string; amount: number; dueDate: string | null }): Promise<void> {
  if (input.kind !== 'payable' && input.kind !== 'receivable') throw new Error('Invalid debt type.');
  const existing = (await listDebts(db)).find((item) => item.id === requireId(id));
  if (!existing) throw new Error('Debt not found.');
  if (existing.purchase_category_id && input.kind !== 'payable') throw new Error('Credit purchases must be debts you owe.');
  const amount = requireRupiah(input.amount, 'Amount', true);
  if (amount < existing.paid) throw new Error('Original amount cannot be less than payments already recorded.');
  await db.runAsync('UPDATE debts SET kind = ?, name = ?, party = ?, amount = ?, due_date = ? WHERE id = ?',
    input.kind, name(input.name, 'Debt name'), name(input.party, 'Person'), amount, optionalDate(input.dueDate), id);
}
export async function addDebtPayment(db: SQLiteDatabase, debtId: number, amount: number, date: string): Promise<void> {
  const debt = (await listDebts(db)).find((item) => item.id === requireId(debtId));
  const value = requireRupiah(amount, 'Payment', true);
  if (!debt) throw new Error('Debt not found.');
  if (debt.purchase_category_id) throw new Error('Choose a wallet to pay this credit purchase.');
  if (value > debt.amount - debt.paid) throw new Error('Payment exceeds remaining amount.');
  await db.runAsync('INSERT INTO debt_payments (debt_id, amount, date) VALUES (?, ?, ?)', debtId, value, requireDate(date));
}
export async function payCreditPurchase(db: SQLiteDatabase, debtId: number, walletId: number, amount: number, date: string): Promise<number> {
  const id = requireId(debtId);
  const value = requireRupiah(amount, 'Payment', true);
  const checkedDate = requireDate(date);
  let transactionId = 0;
  await db.withTransactionAsync(async () => {
    const debt = (await listDebts(db)).find((item) => item.id === id);
    if (!debt || !debt.purchase_category_id || debt.kind !== 'payable') throw new Error('Credit purchase not found.');
    if (value > debt.amount - debt.paid) throw new Error('Payment exceeds remaining amount.');
    const transaction = await createTransaction(db, { type: 'expense', amount: value, categoryId: debt.purchase_category_id,
      walletId: requireId(walletId, 'Wallet ID'), description: `Cicilan ${debt.name}`, date: checkedDate });
    transactionId = transaction.id;
    await db.runAsync('INSERT INTO debt_payments (debt_id, amount, date, transaction_id) VALUES (?, ?, ?, ?)',
      id, value, checkedDate, transactionId);
  });
  return transactionId;
}
export function listDebtPayments(db: SQLiteDatabase, debtId: number): Promise<PlanEvent[]> {
  return db.getAllAsync<PlanEvent>('SELECT id, amount, date, transaction_id FROM debt_payments WHERE debt_id = ? ORDER BY date DESC, id DESC', requireId(debtId));
}
export async function deleteDebtPayment(db: SQLiteDatabase, id: number): Promise<void> {
  const paymentId = requireId(id);
  await db.withTransactionAsync(async () => {
    const payment = await db.getFirstAsync<{ transaction_id: number | null }>('SELECT transaction_id FROM debt_payments WHERE id = ?', paymentId);
    if (!payment) return;
    await db.runAsync('DELETE FROM debt_payments WHERE id = ?', paymentId);
    if (payment.transaction_id) await db.runAsync('DELETE FROM transactions WHERE id = ?', payment.transaction_id);
  });
}
export async function deleteDebt(db: SQLiteDatabase, id: number): Promise<void> {
  await db.runAsync('DELETE FROM debts WHERE id = ?', requireId(id));
}
