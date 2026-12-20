import { format } from 'date-fns';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/src/components/app-text';

import { BackLink } from '@/src/components/back-link';
import { AppButton, Field, InlineMessage, MoneyInput } from '@/src/components/form-controls';
import { PageHeader, Screen, Surface } from '@/src/components/screen';
import { getAsset, recordAssetValue } from '@/src/database/repositories/assets';
import { DateField } from '@/src/features/transactions/date-field';
import { useI18n } from '@/src/i18n';
import { spacing, typography } from '@/src/theme/tokens';
import { useTheme } from '@/src/theme/use-theme';
import type { Asset } from '@/src/types/finance';
import { parseRupiahInput } from '@/src/utils/money';
import { usePrivateRupiah } from '@/src/utils/use-private-rupiah';

export default function UpdateAssetValueScreen() {
  const formatRupiah = usePrivateRupiah();
  const { id } = useLocalSearchParams<{ id: string }>();
  const assetId = Number(id);
  const db = useSQLiteContext();
  const { colors } = useTheme();
  const { t } = useI18n();
  const [asset, setAsset] = useState<Asset | null>(null);
  const [valueText, setValueText] = useState('');
  const [date, setDate] = useState(() => format(new Date(), 'yyyy-MM-dd'));
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(useCallback(() => {
    if (!Number.isSafeInteger(assetId) || assetId <= 0) { setError('Invalid asset ID.'); setLoading(false); return; }
    let active = true;
    setLoading(true);
    getAsset(db, assetId).then((row) => {
      if (!active) return;
      setAsset(row);
      setError(row ? null : 'Asset not found.');
      if (row) setValueText(String(row.current_value));
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : 'Could not load asset.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [db, assetId]));

  const save = async () => {
    if (saving) return;
    const value = parseRupiahInput(valueText);
    if (value === null) { setError('Enter whole numbers in Rupiah.'); return; }
    setSaving(true);
    setError(null);
    try {
      await recordAssetValue(db, assetId, value, date);
      router.replace({ pathname: '/holdings/[id]', params: { id: String(assetId) } });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not update asset value.');
    } finally { setSaving(false); }
  };

  return <Screen>
    <BackLink label="Assets" />
    <PageHeader eyebrow="YOUR MONEY" title="Update value" subtitle="Record a new value without creating income or expense." />
    {loading ? <InlineMessage message="Loading asset…" /> : error && !asset ? <InlineMessage message={error} danger /> : asset ? <>
      <Surface><View style={styles.summary}>
        <Text style={[styles.label, { color: colors.muted }]}>{t('Current value')}</Text>
        <Text style={[styles.amount, { color: colors.text }]}>{formatRupiah(asset.current_value)}</Text>
      </View></Surface>
      <Field label="New value (IDR)">
        <MoneyInput value={valueText} onChangeText={setValueText} accessibilityLabel="New asset value in Rupiah" />
      </Field>
      <Field label="Date"><DateField value={date} onChange={setDate} /></Field>
      {error && <InlineMessage message={error} danger />}
      <AppButton title="Save value" onPress={save} loading={saving} />
    </> : null}
  </Screen>;
}

const styles = StyleSheet.create({
  summary: { gap: spacing.xs },
  label: { fontSize: typography.label },
  amount: { fontSize: 25, fontWeight: '600', fontVariant: ['tabular-nums'] },
});
