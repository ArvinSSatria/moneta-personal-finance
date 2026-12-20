import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { ChevronRight, Gem } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/src/components/app-text';

import { BackLink } from '@/src/components/back-link';
import { EmptyState } from '@/src/components/empty-state';
import { AppButton, InlineMessage } from '@/src/components/form-controls';
import { PageHeader, Screen, Surface } from '@/src/components/screen';
import { getAssetSummary, listAssets, type AssetSummary } from '@/src/database/repositories/assets';
import { assetTypes } from '@/src/features/assets/asset-types';
import { useI18n } from '@/src/i18n';
import { radius, spacing, typography } from '@/src/theme/tokens';
import { useTheme } from '@/src/theme/use-theme';
import type { Asset } from '@/src/types/finance';
import { usePrivateRupiah } from '@/src/utils/use-private-rupiah';

export default function AssetsScreen() {
  const formatRupiah = usePrivateRupiah();
  const db = useSQLiteContext();
  const { colors, scheme } = useTheme();
  const { t } = useI18n();
  const [assets, setAssets] = useState<Asset[]>([]);
  const [summary, setSummary] = useState<AssetSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(useCallback(() => {
    let active = true;
    setLoading(true);
    Promise.all([listAssets(db), getAssetSummary(db)]).then(([rows, nextSummary]) => {
      if (active) { setAssets(rows); setSummary(nextSummary); setError(null); }
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : 'Could not load assets.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [db]));

  return <Screen>
    <BackLink label="Profile" />
    <PageHeader eyebrow="YOUR MONEY" title="Assets" subtitle="Track the value of what you own." />
    {loading ? <InlineMessage message="Loading assets…" /> : error ? <InlineMessage message={error} danger /> : summary ? <>
      <View style={[styles.hero, { backgroundColor: colors.primary }]}>
        <Text style={[styles.heroLabel, { color: scheme === 'dark' ? '#101923' : '#FFFFFF' }]}>{t('NET WORTH')}</Text>
        <Text adjustsFontSizeToFit minimumFontScale={0.6} numberOfLines={1}
          style={[styles.heroValue, { color: scheme === 'dark' ? '#101923' : '#FFFFFF' }]}>{formatRupiah(summary.netWorth)}</Text>
        <Text style={[styles.heroHint, { color: scheme === 'dark' ? '#101923' : '#FFFFFF' }]}>{t('Wallet balance + asset value − remaining loans')}</Text>
      </View>
      <Surface><View style={styles.summary}>
        <SummaryLine label={t('Wallet balance')} value={summary.walletBalance} />
        <SummaryLine label={t('Asset value')} value={summary.totalValue} />
        <SummaryLine label={t('Remaining loans')} value={summary.totalDebt} negative last />
      </View></Surface>
      <InlineMessage message="Asset values are separate from wallet balances and do not count as income." />
      <AppButton title="Add asset" onPress={() => router.push('/holdings/new')} />
      <Text style={[styles.heading, { color: colors.text }]}>{t('Your assets')}</Text>
      {assets.length === 0 ? <EmptyState icon={Gem} title="No assets yet" description="Add a home, vehicle, investment, or another valuable item." />
        : assets.map((asset) => {
          const option = assetTypes.find((item) => item.type === asset.type) ?? assetTypes[3];
          const Icon = option.Icon;
          return <Pressable key={asset.id} accessibilityRole="button" accessibilityLabel={asset.name}
            onPress={() => router.push({ pathname: '/holdings/[id]', params: { id: String(asset.id) } })}>
            <Surface><View style={styles.assetRow}>
              <View style={[styles.icon, { backgroundColor: colors.softPrimary }]}><Icon color={colors.primary} size={21} /></View>
              <View style={styles.assetInfo}>
                <Text style={[styles.assetName, { color: colors.text }]} numberOfLines={1}>{asset.name}</Text>
                <Text style={[styles.assetType, { color: colors.muted }]}>{t(option.label)}{asset.sold_at ? ` · ${t('Sold')}` : ''}</Text>
                {asset.purchase_price !== null && <Text style={[styles.assetDebt, { color: colors.muted }]}>
                  {t('Purchase price')}: {formatRupiah(asset.purchase_price)}
                </Text>}
                {asset.outstanding_debt > 0 && <Text style={[styles.assetDebt, { color: colors.muted }]}>{t('Remaining loan')}: {formatRupiah(asset.outstanding_debt)}</Text>}
              </View>
              <View style={styles.assetValueBlock}>
                <View style={styles.assetValueText}>
                  <Text style={[styles.assetValueLabel, { color: colors.muted }]}>{t('Current value')}</Text>
                  <Text style={[styles.assetValue, { color: colors.text }]} numberOfLines={1}>{formatRupiah(asset.current_value)}</Text>
                </View>
                <ChevronRight color={colors.muted} size={18} />
              </View>
            </View></Surface>
          </Pressable>;
        })}
    </> : null}
  </Screen>;
}

function SummaryLine({ label, value, negative = false, last = false }: { label: string; value: number; negative?: boolean; last?: boolean }) {
  const formatRupiah = usePrivateRupiah();
  const { colors } = useTheme();
  return <View style={[styles.summaryLine, !last && { borderBottomWidth: 1, borderBottomColor: colors.border }]}>
    <Text style={[styles.summaryLabel, { color: colors.muted }]}>{label}</Text>
    <Text style={[styles.summaryValue, { color: colors.text }]}>{formatRupiah(value, negative ? '−' : '')}</Text>
  </View>;
}

const styles = StyleSheet.create({
  hero: { borderRadius: radius.lg, padding: spacing.lg, gap: spacing.sm },
  heroLabel: { fontSize: typography.caption, fontWeight: '700', letterSpacing: 1.2, opacity: 0.82 },
  heroValue: { fontSize: 30, fontWeight: '600', fontVariant: ['tabular-nums'] },
  heroHint: { fontSize: typography.label, opacity: 0.85 },
  summary: { gap: 0 },
  summaryLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, minHeight: 48 },
  summaryLabel: { flex: 1, fontSize: typography.label },
  summaryValue: { fontSize: typography.label, fontWeight: '600', fontVariant: ['tabular-nums'], textAlign: 'right' },
  heading: { fontSize: 19, fontWeight: '700' },
  assetRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  icon: { width: 38, height: 38, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  assetInfo: { flex: 1, gap: spacing.xs },
  assetName: { fontSize: typography.body, fontWeight: '600' },
  assetType: { fontSize: typography.label },
  assetDebt: { fontSize: typography.caption },
  assetValueBlock: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, maxWidth: '48%' },
  assetValueText: { alignItems: 'flex-end', gap: spacing.xs, minWidth: 0 },
  assetValueLabel: { fontSize: typography.caption, textAlign: 'right' },
  assetValue: { fontSize: typography.label, fontWeight: '600', fontVariant: ['tabular-nums'] },
});
