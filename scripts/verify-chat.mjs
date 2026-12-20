import assert from 'node:assert/strict';

import { inferCategory, parseLocalEntry, reviseDraft } from '../src/features/chat/parse-entry.ts';
import { parseReceipt } from '../src/features/chat/parse-receipt.ts';

const wallets = [{ id: 1, name: 'BCA' }, { id: 2, name: 'Cash' }];
const categories = [
  { id: 1, name: 'Food & Beverage', type: 'expense' },
  { id: 2, name: 'Salary', type: 'income' },
  { id: 3, name: 'Bills & Utilities', type: 'expense' },
];
const goals = [{ id: 1, name: 'Dana darurat' }];
const now = new Date(2026, 11, 14);
const parse = (text) => parseLocalEntry(text, wallets, categories, goals, now);

assert.deepEqual(
  (({ kind, amount, date, walletId, categoryId }) => ({ kind, amount, date, walletId, categoryId }))(parse('Makan siang Rp35.000 dari BCA')),
  { kind: 'expense', amount: 35_000, date: '2026-12-14', walletId: 1, categoryId: 1 },
);
assert.deepEqual(
  (({ kind, amount, date, walletId, categoryId }) => ({ kind, amount, date, walletId, categoryId }))(parse('Gaji 2 juta ke BCA kemarin')),
  { kind: 'income', amount: 2_000_000, date: '2026-12-13', walletId: 1, categoryId: 2 },
);
assert.deepEqual(
  (({ kind, amount, goalId, walletId }) => ({ kind, amount, goalId, walletId }))(parse('Nabung 100 ribu untuk Dana darurat')),
  { kind: 'saving', amount: 100_000, goalId: 1, walletId: null },
);
assert.equal(parse('Makan siang tanpa nominal'), null);
assert.equal(parse('35 ribu'), null);
for (const text of ['Mie ayam 15 ribu', 'Mie ayam 15rb', 'Mie ayam 15 rb']) {
  const entry = parse(text);
  assert.equal(entry?.kind, 'expense', text);
  assert.equal(entry?.amount, 15_000, text);
  assert.equal(entry?.categoryId, 1, text);
}
assert.equal(parse('Sepatu 100rb')?.kind, 'expense');
assert.equal(parse('15rb dari BCA'), null);
assert.equal(parse('Transfer 100rb ke BCA'), null);
assert.equal(parse('Saldo 100rb?'), null);
assert.equal(parse('Menerima 100rb dari BCA')?.kind, 'income');
assert.equal(parse('Lunch 35k')?.walletId, null);
assert.deepEqual(
  (({ kind, amount, walletId, categoryId }) => ({ kind, amount, walletId, categoryId }))(parse('Pulsa 25rb dari Cash')),
  { kind: 'expense', amount: 25_000, walletId: 2, categoryId: 3 },
);
assert.equal(reviseDraft('ubah jadi 50 ribu', parse('Makan siang 35 ribu dari BCA'), wallets, categories, goals, now)?.amount, 50_000);
assert.equal(reviseDraft('pakai Cash', parse('Makan siang 35 ribu dari BCA'), wallets, categories, goals, now)?.walletId, 2);
assert.deepEqual(parseReceipt(['TOKO MAJU', '14/12/2026', 'Subtotal Rp30.000', 'PPN Rp3.000',
  'GRAND TOTAL Rp33.000', 'TUNAI Rp50.000', 'KEMBALIAN Rp17.000']),
{ amount: 33_000, merchant: 'TOKO MAJU', date: '2026-12-14' });
assert.equal(parseReceipt(['WARUNG SARI', 'TOTAL', '25.000']).amount, 25_000);
assert.equal(parseReceipt(['TOKO ABC', 'TOTAL RP 35.000,00']).amount, 35_000);
assert.equal(inferCategory('ISI PULSA 25.000', categories, 'expense')?.id, 3);
assert.equal(parseReceipt(['TOKO ABC', '2026-12-14', 'TOTAL Rp20.000']).date, '2026-12-14');

console.log('Local chatbot parsing: OK');
