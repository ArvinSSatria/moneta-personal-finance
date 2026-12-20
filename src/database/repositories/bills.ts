import { addMonths, addWeeks, format, getDaysInMonth, parseISO } from 'date-fns';
import type { SQLiteDatabase } from 'expo-sqlite';
import { createTransaction } from '@/src/database/repositories/transactions';
import { requireDate, requireId, requireRupiah, requireText } from '@/src/database/repositories/validation';

export type BillFrequency = 'once' | 'weekly' | 'monthly';
export type Bill = {
  id: number; name: string; amount: number; category_id: number; wallet_id: number;
  frequency: BillFrequency; anchor_day: number; next_due_date: string; reminder_days: number | null;
  active: number; payment_count: number; category_name: string; category_is_default: number; wallet_name: string;
};
export type BillPayment = { id: number; bill_id: number; due_date: string; paid_date: string; transaction_id: number; amount: number; wallet_name: string };
export type BillInput = { name: string; amount: number; categoryId: number; walletId: number;
  frequency: BillFrequency; nextDueDate: string; reminderDays: number | null };

function checkedInput(input: BillInput) {
  const name = requireText(input.name, 'Bill name');
  if (name.length > 60) throw new Error('Bill name must be 60 characters or less.');
  const amount = requireRupiah(input.amount, 'Amount', true);
  const categoryId = requireId(input.categoryId, 'Category ID');
  const walletId = requireId(input.walletId, 'Wallet ID');
  if (!['once', 'weekly', 'monthly'].includes(input.frequency)) throw new Error('Choose a bill frequency.');
  const nextDueDate = requireDate(input.nextDueDate);
  const reminderDays = input.reminderDays;
  if (reminderDays !== null && (!Number.isInteger(reminderDays) || reminderDays < 0 || reminderDays > 30)) {
    throw new Error('Reminder days must be between 0 and 30.');
  }
  return { name, amount, categoryId, walletId, frequency: input.frequency, nextDueDate, reminderDays };
}

export function nextBillDate(dueDate: string, frequency: BillFrequency, anchorDay: number): string | null {
  requireDate(dueDate);
  if (frequency === 'once') return null;
  if (frequency === 'weekly') return format(addWeeks(parseISO(dueDate), 1), 'yyyy-MM-dd');
  if (frequency !== 'monthly' || !Number.isInteger(anchorDay) || anchorDay < 1 || anchorDay > 31) throw new Error('Invalid bill schedule.');
  const nextMonth = addMonths(parseISO(`${dueDate.slice(0, 7)}-01`), 1);
  return format(new Date(nextMonth.getFullYear(), nextMonth.getMonth(), Math.min(anchorDay, getDaysInMonth(nextMonth))), 'yyyy-MM-dd');
}

export function listBills(db: SQLiteDatabase): Promise<Bill[]> {
  return db.getAllAsync<Bill>(`SELECT b.*, (SELECT COUNT(*) FROM bill_payments p WHERE p.bill_id = b.id) AS payment_count,
    c.name AS category_name, c.is_default AS category_is_default, w.name AS wallet_name
    FROM recurring_bills b JOIN categories c ON c.id = b.category_id JOIN wallets w ON w.id = b.wallet_id
    ORDER BY b.active DESC, b.next_due_date ASC, b.id DESC`);
}
export function getBill(db: SQLiteDatabase, id: number): Promise<Bill | null> {
  return db.getFirstAsync<Bill>(`SELECT b.*, (SELECT COUNT(*) FROM bill_payments p WHERE p.bill_id = b.id) AS payment_count,
    c.name AS category_name, c.is_default AS category_is_default, w.name AS wallet_name
    FROM recurring_bills b JOIN categories c ON c.id = b.category_id JOIN wallets w ON w.id = b.wallet_id WHERE b.id = ?`, requireId(id));
}
export async function createBill(db: SQLiteDatabase, input: BillInput): Promise<number> {
  const value = checkedInput(input);
  const result = await db.runAsync(`INSERT INTO recurring_bills
    (name, amount, category_id, wallet_id, frequency, anchor_day, next_due_date, reminder_days)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, value.name, value.amount, value.categoryId, value.walletId,
    value.frequency, Number(value.nextDueDate.slice(8, 10)), value.nextDueDate, value.reminderDays);
  return result.lastInsertRowId;
}
export async function updateBill(db: SQLiteDatabase, id: number, input: BillInput): Promise<void> {
  const value = checkedInput(input);
  const result = await db.runAsync(`UPDATE recurring_bills SET name = ?, amount = ?, category_id = ?, wallet_id = ?,
    frequency = ?, anchor_day = ?, next_due_date = ?, reminder_days = ? WHERE id = ?`,
    value.name, value.amount, value.categoryId, value.walletId, value.frequency,
    Number(value.nextDueDate.slice(8, 10)), value.nextDueDate, value.reminderDays, requireId(id));
  if (!result.changes) throw new Error('Bill not found.');
}
export async function setBillActive(db: SQLiteDatabase, id: number, active: boolean): Promise<void> {
  if (active) {
    const bill = await getBill(db, id);
    if (!bill) throw new Error('Bill not found.');
    if (bill.frequency === 'once' && bill.payment_count > 0) throw new Error('A completed one-time bill cannot be resumed.');
  }
  const result = await db.runAsync('UPDATE recurring_bills SET active = ? WHERE id = ?', active ? 1 : 0, requireId(id));
  if (!result.changes) throw new Error('Bill not found.');
}
export function listBillPayments(db: SQLiteDatabase, billId: number): Promise<BillPayment[]> {
  return db.getAllAsync<BillPayment>(`SELECT p.*, t.amount, w.name AS wallet_name FROM bill_payments p
    JOIN transactions t ON t.id = p.transaction_id JOIN wallets w ON w.id = t.wallet_id
    WHERE p.bill_id = ? ORDER BY p.paid_date DESC, p.id DESC`, requireId(billId));
}
export async function payBill(db: SQLiteDatabase, billId: number, walletId: number, paidDate: string): Promise<number> {
  const id = requireId(billId);
  const paid = requireDate(paidDate);
  const wallet = requireId(walletId, 'Wallet ID');
  let transactionId = 0;
  await db.withTransactionAsync(async () => {
    const bill = await getBill(db, id);
    if (!bill || !bill.active) throw new Error('This bill is no longer active.');
    const transaction = await createTransaction(db, { type: 'expense', amount: bill.amount,
      categoryId: bill.category_id, walletId: wallet, description: bill.name, date: paid });
    transactionId = transaction.id;
    await db.runAsync('INSERT INTO bill_payments (bill_id, due_date, paid_date, transaction_id) VALUES (?, ?, ?, ?)',
      id, bill.next_due_date, paid, transactionId);
    const next = nextBillDate(bill.next_due_date, bill.frequency, bill.anchor_day);
    await db.runAsync('UPDATE recurring_bills SET next_due_date = ?, active = ? WHERE id = ?',
      next ?? bill.next_due_date, next ? 1 : 0, id);
  });
  return transactionId;
}
export async function deleteBill(db: SQLiteDatabase, id: number): Promise<void> {
  await db.runAsync('DELETE FROM recurring_bills WHERE id = ?', requireId(id));
}
