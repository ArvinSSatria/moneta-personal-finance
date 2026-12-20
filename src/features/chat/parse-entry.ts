import { format, subDays } from 'date-fns';

import type { SavingsGoal } from '@/src/database/repositories/planning';
import type { Category, TransactionType, Wallet } from '@/src/types/finance';

export type ChatDraft = {
  kind: TransactionType | 'saving';
  amount: number;
  date: string;
  description: string;
  walletId: number | null;
  categoryId: number | null;
  goalId: number | null;
  photoUri: string | null;
};

const categoryHints: Record<string, string[]> = {
  Salary: ['gaji', 'salary', 'upah'],
  Business: ['usaha', 'jualan', 'bisnis', 'business'],
  Investment: ['investasi', 'dividen', 'investment'],
  Gift: ['hadiah', 'gift'],
  'Food & Beverage': ['makan', 'minum', 'kopi', 'sarapan', 'mie', 'ayam', 'bakso', 'nasi', 'sate', 'soto', 'bakmi', 'martabak', 'roti', 'bubur', 'gorengan', 'burger', 'pizza', 'lunch', 'dinner', 'food'],
  Transportation: ['ongkos', 'transport', 'bensin', 'parkir', 'ojek', 'grab', 'gojek'],
  Shopping: ['belanja', 'beli', 'shopping'],
  'Bills & Utilities': ['tagihan', 'listrik', 'air', 'internet', 'pulsa', 'bill'],
  Entertainment: ['hiburan', 'nonton', 'bioskop', 'game'],
  Health: ['obat', 'dokter', 'klinik', 'health'],
  Education: ['sekolah', 'kuliah', 'buku', 'kursus'],
  'Personal Care': ['salon', 'perawatan', 'potong rambut'],
};

const hasPhrase = (text: string, phrase: string) =>
  new RegExp(`(^|[^\\p{L}\\p{N}])${phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=$|[^\\p{L}\\p{N}])`, 'u').test(text);

export function amountFrom(text: string): number | null {
  const match = text.match(/(?:^|[^\p{L}\p{N}])(?:rp\.?\s*)?(\d[\d.,]*)(?:\s*(million|thousand|juta|jt|ribu|rb|k))?(?=$|[^\p{L}\p{N}])/iu);
  if (!match) return null;
  const raw = match[1].replace(/[.,]$/, '');
  const unit = match[2]?.toLowerCase();
  const multiplier = unit === 'juta' || unit === 'jt' || unit === 'million' ? 1_000_000 : unit ? 1_000 : 1;
  const number = multiplier > 1 && /^[0-9]+[.,][0-9]{1,2}$/.test(raw)
    ? Number(raw.replace(',', '.'))
    : Number(raw.replace(/[.,]/g, ''));
  const amount = Math.round(number * multiplier);
  return Number.isSafeInteger(amount) && amount > 0 ? amount : null;
}

function mentionedId<T extends { id: number; name: string }>(text: string, options: T[]): number | null {
  const matches = options.filter((option) => hasPhrase(text, option.name.toLowerCase()))
    .sort((a, b) => b.name.length - a.name.length);
  return matches[0]?.id ?? (options.length === 1 ? options[0].id : null);
}

function matchingCategory(text: string, categories: Category[], kind: TransactionType): Category | null {
  return categories.filter((category) => category.type === kind).find((item) =>
    hasPhrase(text, item.name.toLowerCase()) || categoryHints[item.name]?.some((hint) => hasPhrase(text, hint))) ?? null;
}

function hasDescriptionBeyondAmount(text: string, wallets: Wallet[]): boolean {
  const withoutAmount = text.replace(/(?:^|[^\p{L}\p{N}])(?:rp\.?\s*)?\d[\d.,]*(?:\s*(?:million|thousand|juta|jt|ribu|rb|k))?(?=$|[^\p{L}\p{N}])/iu, ' ');
  const ignored = new Set(['dari', 'ke', 'di', 'untuk', 'pakai', 'via', 'hari', 'ini', 'kemarin', 'today', 'yesterday',
    ...wallets.flatMap((wallet) => wallet.name.toLocaleLowerCase().split(/[^\p{L}\p{N}]+/u))]);
  return withoutAmount.split(/[^\p{L}\p{N}]+/u).some((word) => word.length > 1 && !ignored.has(word));
}

export function inferCategory(text: string, categories: Category[], kind: TransactionType): Category | null {
  return matchingCategory(text.toLocaleLowerCase(), categories, kind);
}

export function parseLocalEntry(text: string, wallets: Wallet[], categories: Category[], goals: SavingsGoal[], now = new Date()): ChatDraft | null {
  const normalized = text.toLocaleLowerCase().trim();
  const amount = amountFrom(normalized);
  if (!amount) return null;
  if (['transfer', 'pindah', 'utang', 'piutang', 'pinjam', 'borrow', 'lend'].some((word) => hasPhrase(normalized, word))) return null;

  const saving = ['nabung', 'menabung', 'tabung', 'saving', 'save'].some((word) => hasPhrase(normalized, word));
  const income = ['pemasukan', 'pendapatan', 'gaji', 'salary', 'bonus', 'dapat', 'terima', 'menerima', 'dibayar', 'penjualan', 'jual', 'dikasih', 'income'].some((word) => hasPhrase(normalized, word));
  const expense = ['pengeluaran', 'beli', 'bayar', 'belanja', 'makan', 'minum', 'kopi', 'sarapan', 'ongkos', 'parkir', 'bensin', 'ojek', 'tagihan', 'listrik', 'internet', 'pulsa', 'obat', 'nonton', 'sekolah', 'kursus', 'salon', 'expense', 'spent', 'paid', 'lunch', 'dinner', 'breakfast', 'food', 'coffee', 'shopping', 'transport'].some((word) => hasPhrase(normalized, word));
  const looksLikeQuestion = /\?/.test(normalized) || ['saldo', 'balance', 'anggaran', 'budget', 'sisa', 'berapa', 'laporan', 'statistik', 'statistics'].some((word) => hasPhrase(normalized, word));
  const kind: ChatDraft['kind'] | null = saving ? 'saving' : income && !expense ? 'income'
    : expense && !income ? 'expense' : !income && !expense && !looksLikeQuestion && hasDescriptionBeyondAmount(normalized, wallets) ? 'expense' : null;
  if (!kind) return null;

  const date = format(/\b(kemarin|yesterday)\b/u.test(normalized) ? subDays(now, 1) : now, 'yyyy-MM-dd');
  const category = kind === 'saving' ? null : matchingCategory(normalized, categories, kind);

  return {
    kind,
    amount,
    date,
    description: text.trim().slice(0, 160),
    walletId: kind === 'saving' ? null : mentionedId(normalized, wallets),
    categoryId: category?.id ?? null,
    goalId: kind === 'saving' ? mentionedId(normalized, goals) : null,
    photoUri: null,
  };
}

export function reviseDraft(text: string, draft: ChatDraft, wallets: Wallet[], categories: Category[], goals: SavingsGoal[], now = new Date()): ChatDraft | null {
  const normalized = text.toLocaleLowerCase().trim();
  const amount = amountFrom(normalized);
  const date = /\b(kemarin|yesterday)\b/u.test(normalized) ? format(subDays(now, 1), 'yyyy-MM-dd')
    : /\b(hari ini|today)\b/u.test(normalized) ? format(now, 'yyyy-MM-dd') : null;
  const walletId = draft.kind === 'saving' ? null : mentionedId(normalized, wallets.length === 1 ? [] : wallets);
  const goalId = draft.kind === 'saving' ? mentionedId(normalized, goals.length === 1 ? [] : goals) : null;
  const categoryId = draft.kind === 'saving' ? null : matchingCategory(normalized, categories, draft.kind)?.id ?? null;
  if (!amount && !date && !walletId && !goalId && !categoryId) return null;
  return { ...draft, ...(amount ? { amount } : {}), ...(date ? { date } : {}),
    ...(walletId ? { walletId } : {}), ...(goalId ? { goalId } : {}), ...(categoryId ? { categoryId } : {}) };
}
