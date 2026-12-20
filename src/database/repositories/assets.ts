import type { SQLiteDatabase } from 'expo-sqlite';
import { format } from 'date-fns';

import { requireDate, requireId, requireRupiah, requireText } from '@/src/database/repositories/validation';
import { assertWalletBalanceAfter, getWallet, listWalletsWithBalances } from '@/src/database/repositories/wallets';
import { getExcludedWalletIds } from '@/src/database/repositories/balance-settings';
import type { Asset, AssetType } from '@/src/types/finance';

export type AssetInput = {
  name: string;
  type: AssetType;
  currentValue: number;
  purchasePrice?: number | null;
  ownedSince?: string | null;
  outstandingDebt: number;
  note: string;
};

export type AssetValueEvent = {
  id: number;
  asset_id: number;
  kind: 'initial' | 'valuation' | 'sale';
  old_value: number | null;
  new_value: number;
  date: string;
  created_at: string;
};

export type AssetSale = {
  id: number;
  asset_id: number;
  wallet_id: number;
  wallet_name: string;
  sale_price: number;
  date: string;
  created_at: string;
};

export type AssetSummary = {
  assetCount: number;
  totalValue: number;
  totalDebt: number;
  netAssets: number;
  walletBalance: number;
  netWorth: number;
};

const assetTypes: AssetType[] = ['property', 'vehicle', 'investment', 'other'];

function validate(input: AssetInput) {
  const name = requireText(input.name, 'Asset name');
  if (name.length > 40) throw new Error('Asset name must be 40 characters or less.');
  if (!assetTypes.includes(input.type)) throw new Error('Choose an asset type.');
  const currentValue = requireRupiah(input.currentValue, 'Asset value');
  const purchasePrice = input.purchasePrice == null ? null : requireRupiah(input.purchasePrice, 'Purchase price');
  const ownedSince = input.ownedSince == null ? null : requireDate(input.ownedSince);
  const outstandingDebt = requireRupiah(input.outstandingDebt, 'Outstanding debt');
  if (currentValue < 0 || outstandingDebt < 0 || (purchasePrice !== null && purchasePrice < 0)) throw new Error('Asset values cannot be negative.');
  const note = input.note.trim();
  if (note.length > 160) throw new Error('Note must be 160 characters or less.');
  return { name, type: input.type, currentValue, purchasePrice, ownedSince, outstandingDebt, note };
}

export async function listAssets(db: SQLiteDatabase): Promise<Asset[]> {
  return db.getAllAsync<Asset>('SELECT * FROM assets ORDER BY updated_at DESC, id DESC');
}

export async function getAsset(db: SQLiteDatabase, id: number): Promise<Asset | null> {
  return db.getFirstAsync<Asset>('SELECT * FROM assets WHERE id = ?', requireId(id));
}

export async function createAsset(db: SQLiteDatabase, input: AssetInput): Promise<Asset> {
  const checked = validate(input);
  let assetId = 0;
  await db.withTransactionAsync(async () => {
    const result = await db.runAsync(`
      INSERT INTO assets (name, type, current_value, purchase_price, owned_since, outstanding_debt, note)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `, checked.name, checked.type, checked.currentValue, checked.purchasePrice, checked.ownedSince,
      checked.outstandingDebt, checked.note);
    assetId = result.lastInsertRowId;
    await db.runAsync(`
      INSERT INTO asset_value_events (asset_id, kind, old_value, new_value, date)
      VALUES (?, 'initial', NULL, ?, ?)
    `, assetId, checked.currentValue, checked.ownedSince ?? format(new Date(), 'yyyy-MM-dd'));
  });
  const asset = await getAsset(db, assetId);
  if (!asset) throw new Error('Created asset could not be loaded.');
  return asset;
}

export async function updateAsset(db: SQLiteDatabase, id: number, input: AssetInput): Promise<void> {
  const checked = validate(input);
  const assetId = requireId(id);
  await db.withTransactionAsync(async () => {
    const current = await getAsset(db, assetId);
    if (!current) throw new Error('Asset not found.');
    if (current.sold_at && checked.currentValue !== 0) throw new Error('Sold asset value must stay at zero.');
    await db.runAsync(`
      UPDATE assets SET name = ?, type = ?, current_value = ?, purchase_price = ?, owned_since = ?,
        outstanding_debt = ?, note = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?
    `, checked.name, checked.type, checked.currentValue, checked.purchasePrice, checked.ownedSince,
      checked.outstandingDebt, checked.note, assetId);
    if (current.current_value !== checked.currentValue) {
      await db.runAsync(`
        INSERT INTO asset_value_events (asset_id, kind, old_value, new_value, date)
        VALUES (?, 'valuation', ?, ?, ?)
      `, assetId, current.current_value, checked.currentValue, format(new Date(), 'yyyy-MM-dd'));
    }
  });
}

export async function deleteAsset(db: SQLiteDatabase, id: number): Promise<boolean> {
  const assetId = requireId(id);
  const current = await getAsset(db, assetId);
  if (current?.sold_at) throw new Error('Undo the sale before deleting this asset.');
  const result = await db.runAsync('DELETE FROM assets WHERE id = ?', assetId);
  return result.changes > 0;
}

export async function listAssetValueEvents(db: SQLiteDatabase, assetId: number): Promise<AssetValueEvent[]> {
  return db.getAllAsync<AssetValueEvent>(`
    SELECT * FROM asset_value_events WHERE asset_id = ? ORDER BY date DESC, id DESC
  `, requireId(assetId));
}

export async function getAssetSale(db: SQLiteDatabase, assetId: number): Promise<AssetSale | null> {
  return db.getFirstAsync<AssetSale>(`
    SELECT s.*, w.name AS wallet_name FROM asset_sales s
    JOIN wallets w ON w.id = s.wallet_id WHERE s.asset_id = ?
  `, requireId(assetId));
}

export async function recordAssetValue(db: SQLiteDatabase, assetId: number, value: number, date: string): Promise<void> {
  const id = requireId(assetId);
  const checkedValue = requireRupiah(value, 'Asset value');
  if (checkedValue < 0) throw new Error('Asset values cannot be negative.');
  const checkedDate = requireDate(date);
  await db.withTransactionAsync(async () => {
    const asset = await getAsset(db, id);
    if (!asset) throw new Error('Asset not found.');
    if (asset.sold_at) throw new Error('Undo the sale before updating this asset.');
    if (asset.current_value === checkedValue) throw new Error('Enter a different current value.');
    await db.runAsync(`UPDATE assets SET current_value = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`, checkedValue, id);
    await db.runAsync(`
      INSERT INTO asset_value_events (asset_id, kind, old_value, new_value, date)
      VALUES (?, 'valuation', ?, ?, ?)
    `, id, asset.current_value, checkedValue, checkedDate);
  });
}

export async function sellAsset(db: SQLiteDatabase, assetId: number, walletId: number, salePrice: number, date: string): Promise<void> {
  const id = requireId(assetId);
  const destinationId = requireId(walletId, 'Wallet ID');
  const price = requireRupiah(salePrice, 'Sale price', true);
  const checkedDate = requireDate(date);
  await db.withTransactionAsync(async () => {
    const asset = await getAsset(db, id);
    if (!asset) throw new Error('Asset not found.');
    if (asset.sold_at) throw new Error('This asset has already been sold.');
    if (!await getWallet(db, destinationId)) throw new Error('Wallet not found.');
    await db.runAsync(`INSERT INTO asset_sales (asset_id, wallet_id, sale_price, date) VALUES (?, ?, ?, ?)`, id, destinationId, price, checkedDate);
    await db.runAsync(`
      UPDATE assets SET current_value = 0, sold_at = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?
    `, checkedDate, id);
    await db.runAsync(`
      INSERT INTO asset_value_events (asset_id, kind, old_value, new_value, date)
      VALUES (?, 'sale', ?, 0, ?)
    `, id, asset.current_value, checkedDate);
  });
}

export async function undoAssetSale(db: SQLiteDatabase, assetId: number): Promise<void> {
  const id = requireId(assetId);
  await db.withTransactionAsync(async () => {
    const sale = await getAssetSale(db, id);
    if (!sale) throw new Error('Sale not found.');
    const event = await db.getFirstAsync<AssetValueEvent>(`
      SELECT * FROM asset_value_events WHERE asset_id = ? AND kind = 'sale' ORDER BY id DESC LIMIT 1
    `, id);
    if (!event || event.old_value === null) throw new Error('Could not restore asset value.');
    await assertWalletBalanceAfter(db, sale.wallet_id, -sale.sale_price);
    await db.runAsync('DELETE FROM asset_sales WHERE id = ?', sale.id);
    await db.runAsync('DELETE FROM asset_value_events WHERE id = ?', event.id);
    await db.runAsync(`
      UPDATE assets SET current_value = ?, sold_at = NULL,
        updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?
    `, event.old_value, id);
  });
}

export async function getAssetSummary(db: SQLiteDatabase): Promise<AssetSummary> {
  const row = await db.getFirstAsync<{ asset_count: number; total_value: number; total_debt: number }>(`
    SELECT COUNT(*) AS asset_count, COALESCE(SUM(current_value), 0) AS total_value,
      COALESCE(SUM(outstanding_debt), 0) AS total_debt FROM assets
  `);
  const [wallets, excluded] = await Promise.all([listWalletsWithBalances(db), getExcludedWalletIds(db)]);
  const totalValue = requireRupiah(row?.total_value ?? 0, 'Total asset value');
  const totalDebt = requireRupiah(row?.total_debt ?? 0, 'Total asset debt');
  const walletBalance = requireRupiah(wallets.filter((wallet) => !excluded.has(wallet.id)).reduce((sum, wallet) => sum + wallet.balance, 0), 'Wallet balance');
  const netAssets = requireRupiah(totalValue - totalDebt, 'Net asset value');
  return {
    assetCount: row?.asset_count ?? 0,
    totalValue,
    totalDebt,
    netAssets,
    walletBalance,
    netWorth: requireRupiah(walletBalance + netAssets, 'Net worth'),
  };
}
