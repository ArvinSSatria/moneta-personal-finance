import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type { SQLiteDatabase } from 'expo-sqlite';
import { Platform } from 'react-native';
import { createXlsx, type Sheet } from '@/src/features/backup/xlsx';
import { listWalletsWithBalances } from '@/src/database/repositories/wallets';

type DataRow = Record<string, string | number | null>;
async function sheet(db: SQLiteDatabase, name: string, headers: string[], keys: string[], sql: string): Promise<Sheet> {
  const rows = await db.getAllAsync<DataRow>(sql);
  return { name, headers, rows: rows.map((row) => keys.map((key) => row[key] ?? null)) };
}
export async function exportExcel(db: SQLiteDatabase): Promise<void> {
  const sheets = await Promise.all([
    sheet(db, 'Transaksi', ['ID', 'Tanggal', 'Jenis', 'Nominal IDR', 'Kategori', 'Dompet', 'Deskripsi', 'Foto'],
      ['id', 'date', 'type', 'amount', 'category', 'wallet', 'description', 'photo'],
      `SELECT t.id, t.date, t.type, t.amount, c.name AS category, w.name AS wallet, t.description,
       CASE WHEN t.photo_uri IS NULL THEN '' ELSE 'Ada foto (tersimpan di cadangan JSON)' END AS photo
       FROM transactions t JOIN categories c ON c.id=t.category_id JOIN wallets w ON w.id=t.wallet_id ORDER BY t.date DESC, t.id DESC`),
    listWalletsWithBalances(db).then((wallets): Sheet => ({ name: 'Dompet',
      headers: ['ID', 'Nama', 'Jenis', 'Saldo awal IDR', 'Saldo sekarang IDR'],
      rows: wallets.map((wallet) => [wallet.id, wallet.name, wallet.type, wallet.initial_balance, wallet.balance]) })),
    sheet(db, 'Pindah saldo', ['ID', 'Tanggal', 'Dari', 'Ke', 'Nominal IDR', 'Deskripsi'],
      ['id', 'date', 'from_wallet', 'to_wallet', 'amount', 'description'],
      `SELECT t.id, t.date, a.name AS from_wallet, b.name AS to_wallet, t.amount, t.description FROM transfers t
       JOIN wallets a ON a.id=t.from_wallet_id JOIN wallets b ON b.id=t.to_wallet_id ORDER BY t.date DESC`),
    sheet(db, 'Aset', ['ID', 'Nama', 'Jenis', 'Harga beli IDR', 'Nilai sekarang IDR', 'Sisa pinjaman IDR', 'Dimiliki sejak', 'Terjual pada', 'Catatan'],
      ['id', 'name', 'type', 'purchase_price', 'current_value', 'outstanding_debt', 'owned_since', 'sold_at', 'note'],
      'SELECT id, name, type, purchase_price, current_value, outstanding_debt, owned_since, sold_at, note FROM assets ORDER BY id'),
    sheet(db, 'Riwayat aset', ['ID', 'Aset', 'Tanggal', 'Jenis', 'Nilai lama IDR', 'Nilai baru IDR'],
      ['id', 'asset', 'date', 'kind', 'old_value', 'new_value'],
      `SELECT e.id, a.name AS asset, e.date, e.kind, e.old_value, e.new_value FROM asset_value_events e
       JOIN assets a ON a.id=e.asset_id ORDER BY e.date DESC, e.id DESC`),
    sheet(db, 'Penjualan aset', ['ID', 'Aset', 'Tanggal', 'Dompet tujuan', 'Harga jual IDR'],
      ['id', 'asset', 'date', 'wallet', 'sale_price'],
      `SELECT s.id, a.name AS asset, s.date, w.name AS wallet, s.sale_price FROM asset_sales s
       JOIN assets a ON a.id=s.asset_id JOIN wallets w ON w.id=s.wallet_id ORDER BY s.date DESC`),
    sheet(db, 'Anggaran', ['ID', 'Bulan', 'Kategori', 'Batas IDR'], ['id', 'month', 'category', 'amount'],
      'SELECT b.id, b.month, c.name AS category, b.amount FROM budgets b JOIN categories c ON c.id=b.category_id ORDER BY b.month DESC'),
    sheet(db, 'Target tabungan', ['ID', 'Nama', 'Target IDR', 'Terkumpul IDR', 'Tanggal target'],
      ['id', 'name', 'target_amount', 'saved', 'target_date'],
      `SELECT g.id, g.name, g.target_amount, COALESCE(SUM(c.amount),0) AS saved, g.target_date FROM savings_goals g
       LEFT JOIN goal_contributions c ON c.goal_id=g.id GROUP BY g.id ORDER BY g.id`),
    sheet(db, 'Setoran tabungan', ['ID', 'Target', 'Tanggal', 'Nominal IDR'], ['id', 'goal', 'date', 'amount'],
      `SELECT c.id, g.name AS goal, c.date, c.amount FROM goal_contributions c
       JOIN savings_goals g ON g.id=c.goal_id ORDER BY c.date DESC`),
    sheet(db, 'Utang piutang', ['ID', 'Jenis', 'Nama', 'Pihak', 'Nominal awal IDR', 'Dibayar IDR', 'Sisa IDR', 'Jatuh tempo'],
      ['id', 'kind', 'name', 'party', 'amount', 'paid', 'remaining', 'due_date'],
      `SELECT d.id, d.kind, d.name, d.party, d.amount, COALESCE(SUM(p.amount),0) AS paid,
       d.amount-COALESCE(SUM(p.amount),0) AS remaining, d.due_date FROM debts d
       LEFT JOIN debt_payments p ON p.debt_id=d.id GROUP BY d.id ORDER BY d.id`),
    sheet(db, 'Pembayaran', ['ID', 'Utang piutang', 'Tanggal', 'Nominal IDR'], ['id', 'debt', 'date', 'amount'],
      `SELECT p.id, d.name AS debt, p.date, p.amount FROM debt_payments p
       JOIN debts d ON d.id=p.debt_id ORDER BY p.date DESC`),
    sheet(db, 'Tagihan rutin', ['ID', 'Nama', 'Nominal IDR', 'Kategori', 'Dompet', 'Frekuensi', 'Jatuh tempo berikutnya', 'Aktif'],
      ['id', 'name', 'amount', 'category', 'wallet', 'frequency', 'next_due_date', 'active'],
      `SELECT b.id, b.name, b.amount, c.name AS category, w.name AS wallet, b.frequency, b.next_due_date, b.active
       FROM recurring_bills b JOIN categories c ON c.id=b.category_id JOIN wallets w ON w.id=b.wallet_id ORDER BY b.next_due_date`),
    sheet(db, 'Pembayaran tagihan', ['ID', 'Tagihan', 'Jatuh tempo', 'Dibayar', 'Nominal IDR', 'Dompet'],
      ['id', 'bill', 'due_date', 'paid_date', 'amount', 'wallet'],
      `SELECT p.id, b.name AS bill, p.due_date, p.paid_date, t.amount, w.name AS wallet FROM bill_payments p
       JOIN recurring_bills b ON b.id=p.bill_id JOIN transactions t ON t.id=p.transaction_id
       JOIN wallets w ON w.id=t.wallet_id ORDER BY p.paid_date DESC`),
    sheet(db, 'Kategori', ['ID', 'Nama', 'Jenis'], ['id', 'name', 'type'],
      'SELECT id, name, type FROM categories ORDER BY type, name'),
  ]);
  const filename = `Moneta-${new Date().toISOString().slice(0, 10)}.xlsx`;
  const data = createXlsx(sheets);
  if (Platform.OS === 'web') {
    const buffer = new ArrayBuffer(data.byteLength);
    new Uint8Array(buffer).set(data);
    const browserFile = new globalThis.File([buffer], filename, { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const nav = navigator as Navigator & { canShare?: (shareData: ShareData) => boolean };
    if (typeof nav.share === 'function' && typeof nav.canShare === 'function' && nav.canShare({ files: [browserFile] })) {
      await nav.share({ files: [browserFile], title: filename });
    } else {
      const url = URL.createObjectURL(browserFile);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
    }
    return;
  }
  const file = new File(Paths.cache, filename);
  file.create({ overwrite: true });
  await file.write(data);
  try { await Sharing.shareAsync(file.uri, { mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', dialogTitle: 'Ekspor data Moneta' }); }
  finally { if (file.exists) file.delete(); }
}
