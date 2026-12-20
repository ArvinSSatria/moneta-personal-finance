import { format } from 'date-fns';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/src/components/app-text';

import { BackLink } from '@/src/components/back-link';
import { AppButton, ChoiceChip, Field, InlineMessage, MoneyInput } from '@/src/components/form-controls';
import { PageHeader, Screen, Surface } from '@/src/components/screen';
import { getAsset, sellAsset } from '@/src/database/repositories/assets';
import { listWallets } from '@/src/database/repositories/wallets';
import { DateField } from '@/src/features/transactions/date-field';
import { useI18n } from '@/src/i18n';
import { spacing, typography } from '@/src/theme/tokens';
import { useTheme } from '@/src/theme/use-theme';
import type { Asset, Wallet } from '@/src/types/finance';
import { parseRupiahInput } from '@/src/utils/money';
import { usePrivateRupiah } from '@/src/utils/use-private-rupiah';

export default function SellAssetScreen() {
  const formatRupiah = usePrivateRupiah();
  const { id } = useLocalSearchParams<{ id: string }>();
  const assetId = Number(id);
  const db = useSQLiteContext();
  const { colors } = useTheme();
  const { t } = useI18n();
  const [asset, setAsset] = useState<Asset | null>(null);
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [walletId, setWalletId] = useState(0);
  const [priceText, setPriceText] = useState('');
  const [date, setDate] = useState(() => format(new Date(), 'yyyy-MM-dd'));
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(useCallback(() => {
    if (!Number.isSafeInteger(assetId) || assetId <= 0) { setError('Invalid asset ID.'); setLoading(false); return; }
    let active = true;
    setLoading(true);
    Promise.all([getAsset(db, assetId), listWallets(db)]).then(([row, nextWallets]) => {
      if (!active) return;
      setAsset(row);
      setWallets(nextWallets);
      setWalletId((current) => nextWallets.some((wallet) => wallet.id === current) ? current : nextWallets[0]?.id ?? 0);
      setPriceText(row ? String(row.current_value) : '');
      setError(row ? null : 'Asset not found.');
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : 'Could not load asset.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [db, assetId]));

  const price = parseRupiahInput(priceText);
  const difference = asset && price !== null ? price - asset.current_value : null;
  const save = async () => {
    if (saving) return;
    if (!walletId) { setError('Choose a wallet.'); return; }
    if (price === null || price <= 0) { setError('Enter a positive whole number in Rupiah.'); return; }
    setSaving(true);
    setError(null);
    try {
      await sellAsset(db, assetId, walletId, price, date);
      router.replace({ pathname: '/holdings/[id]', params: { id: String(assetId) } });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not sell asset.');
    } finally { setSaving(false); }
  };

  return <Screen>
    <BackLink label="Assets" />
    <PageHeader eyebrow="YOUR MONEY" title="Sell asset" subtitle="Record the proceeds in one wallet." />
    {loading ? <InlineMessage message="Loading asset…" /> : error && !asset ? <InlineMessage message={error} danger /> : asset ? <>
      <Surface><View style={styles.summary}>
        <Text style={[styles.label, { color: colors.muted }]}>{t('Recorded asset value')}</Text>
        <Text style={[styles.amount, { color: colors.text }]}>{formatRupiah(asset.current_value)}</Text>
      </View></Surface>
      <Field label="Sale price (IDR)">
        <MoneyInput value={priceText} onChangeText={setPriceText} accessibilityLabel="Sale price in Rupiah" />
      </Field>
      {wallets.length === 0 ? <>
        <InlineMessage message="Create a wallet to receive the sale proceeds." />
        <AppButton title="Create a wallet" onPress={() => router.push('/wallets/new')} secondary />
      </> : <Field label="Receive in wallet">
        <View style={styles.choices}>{wallets.map((wallet) =>
          <ChoiceChip key={wallet.id} label={wallet.name} translateLabel={false} selected={wallet.id === walletId}
            onPress={() => setWalletId(wallet.id)} />)}</View>
      </Field>}
      <Field label="Date"><DateField value={date} onChange={setDate} /></Field>
      {difference !== null && <Surface><View style={styles.difference}>
        <Text style={[styles.label, { color: colors.muted }]}>{t('Difference from recorded value')}</Text>
        <Text style={[styles.differenceValue, { color: difference < 0 ? colors.expense : colors.text }]}>
          {formatRupiah(Math.abs(difference), difference < 0 ? '−' : difference > 0 ? '+' : '')}
        </Text>
      </View></Surface>}
      <InlineMessage message="Sale proceeds increase the selected wallet, not income. The asset value becomes zero." />
      {asset.outstanding_debt > 0 && <InlineMessage message="The remaining loan stays on this asset until you update it." />}
      {error && <InlineMessage message={error} danger />}
      <AppButton title="Confirm sale" onPress={save} loading={saving} disabled={wallets.length === 0} />
    </> : null}
  </Screen>;
}

const styles = StyleSheet.create({
  summary: { gap: spacing.xs },
  label: { flex: 1, fontSize: typography.label },
  amount: { fontSize: 25, fontWeight: '600', fontVariant: ['tabular-nums'] },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  difference: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  differenceValue: { fontSize: typography.body, fontWeight: '600', fontVariant: ['tabular-nums'] },
});
