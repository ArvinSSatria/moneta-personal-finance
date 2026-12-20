import { format } from 'date-fns';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppButton, ChoiceChip, Field, InlineMessage, Input, MoneyInput } from '@/src/components/form-controls';
import { createAsset, getAsset, updateAsset } from '@/src/database/repositories/assets';
import { DateField } from '@/src/features/transactions/date-field';
import { assetTypes } from '@/src/features/assets/asset-types';
import { spacing } from '@/src/theme/tokens';
import type { AssetType } from '@/src/types/finance';
import { parseRupiahInput } from '@/src/utils/money';

export function AssetForm({ assetId, onSaved }: { assetId?: number; onSaved: () => void }) {
  const db = useSQLiteContext();
  const [name, setName] = useState('');
  const [type, setType] = useState<AssetType>('property');
  const [ownedSince, setOwnedSince] = useState<string | null>(() => assetId ? null : format(new Date(), 'yyyy-MM-dd'));
  const [purchaseText, setPurchaseText] = useState('');
  const [valueText, setValueText] = useState('');
  const [debtText, setDebtText] = useState('0');
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(Boolean(assetId));
  const [sold, setSold] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!assetId) return;
    let active = true;
    getAsset(db, assetId).then((asset) => {
      if (!active) return;
      if (!asset) { setLoadError('Asset not found.'); return; }
      setName(asset.name);
      setType(asset.type);
      setOwnedSince(asset.owned_since);
      setPurchaseText(asset.purchase_price === null ? '' : String(asset.purchase_price));
      setValueText(String(asset.current_value));
      setDebtText(String(asset.outstanding_debt));
      setNote(asset.note);
      setSold(Boolean(asset.sold_at));
    }).catch((cause: unknown) => {
      if (active) setLoadError(cause instanceof Error ? cause.message : 'Could not load asset.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [db, assetId]);

  const save = async () => {
    if (saving) return;
    const purchasePrice = purchaseText === '' ? null : parseRupiahInput(purchaseText);
    const currentValue = parseRupiahInput(valueText);
    const outstandingDebt = parseRupiahInput(debtText || '0');
    if (!name.trim()) { setError('Enter an asset name.'); return; }
    if (currentValue === null || outstandingDebt === null || (purchaseText !== '' && purchasePrice === null)) {
      setError('Enter whole numbers in Rupiah.'); return;
    }
    setSaving(true);
    setError(null);
    try {
      const input = { name, type, purchasePrice, ownedSince, currentValue, outstandingDebt, note };
      if (assetId) await updateAsset(db, assetId, input);
      else await createAsset(db, input);
      onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save asset.');
    } finally { setSaving(false); }
  };

  if (loading) return <InlineMessage message="Loading asset…" />;
  if (loadError) return <InlineMessage message={loadError} danger />;

  return <View style={styles.form}>
    <Field label="Asset name">
      <Input value={name} onChangeText={setName} placeholder="e.g. Home or Car" maxLength={40} accessibilityLabel="Asset name" />
    </Field>
    <Field label="Asset type">
      <View style={styles.choices}>{assetTypes.map((option) =>
        <ChoiceChip key={option.type} label={option.label} selected={type === option.type} onPress={() => setType(option.type)} />)}</View>
    </Field>
    <Field label="Owned since (optional)">
      {ownedSince ? <>
        <DateField value={ownedSince} onChange={setOwnedSince} />
        <AppButton title="Clear ownership date" onPress={() => setOwnedSince(null)} secondary />
      </> : <AppButton title="Set ownership date" onPress={() => setOwnedSince(format(new Date(), 'yyyy-MM-dd'))} secondary />}
    </Field>
    <Field label="Purchase price (optional)">
      <MoneyInput value={purchaseText} onChangeText={setPurchaseText} accessibilityLabel="Purchase price in Rupiah" />
    </Field>
    <Field label="Current value (IDR)">
      <MoneyInput value={valueText} onChangeText={setValueText} accessibilityLabel="Current asset value in Rupiah" editable={!sold} />
      {sold && <InlineMessage message="Sold asset value stays at zero. Undo the sale to update it." />}
    </Field>
    <Field label="Remaining loan (IDR)">
      <MoneyInput value={debtText} onChangeText={setDebtText} accessibilityLabel="Remaining loan in Rupiah" />
      <InlineMessage message="Leave this at zero if the asset has no loan." />
    </Field>
    <Field label="Note (optional)">
      <Input value={note} onChangeText={setNote} placeholder="Add a short note" maxLength={160} accessibilityLabel="Asset note" />
    </Field>
    {error && <InlineMessage message={error} danger />}
    <AppButton title={assetId ? 'Save asset' : 'Add asset'} onPress={save} loading={saving} />
  </View>;
}

const styles = StyleSheet.create({
  form: { gap: spacing.lg },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
