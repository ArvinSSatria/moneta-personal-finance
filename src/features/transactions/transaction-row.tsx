import { parseISO } from 'date-fns';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/src/components/app-text';

import { Surface } from '@/src/components/screen';
import { CategoryIcon } from '@/src/features/categories/category-icon';
import { ArrowLeftRight } from 'lucide-react-native';
import { useI18n } from '@/src/i18n';
import type { ActivityEntry } from '@/src/database/repositories/activity';
import { radius, spacing, typography } from '@/src/theme/tokens';
import { useTheme } from '@/src/theme/use-theme';
import { usePrivateRupiah } from '@/src/utils/use-private-rupiah';

export function TransactionRow({ entry, showDate = false }: { entry: ActivityEntry; showDate?: boolean }) {
  const formatRupiah = usePrivateRupiah();
  const { colors } = useTheme();
  const { t, date, categoryName } = useI18n();
  const positive = entry.type === 'income';
  const transfer = entry.type === 'transfer';
  const sale = entry.kind === 'asset_sale';
  const localizedCategory = entry.category_name ? categoryName(entry.category_name, Boolean(entry.category_is_default)) : '';
  const transferFlow = `${entry.from_wallet_name} → ${entry.to_wallet_name}`;
  const title = sale ? t('Sale of {name}', { name: entry.from_wallet_name ?? '' })
    : transfer ? (entry.description || t('Transfer')) : (entry.description || localizedCategory);
  const meta = transfer ? transferFlow : `${localizedCategory} · ${entry.wallet_name}`;
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: sale ? '/holdings/[id]' : transfer ? '/transfers/[id]' : '/transactions/[id]', params: { id: String(entry.id) } })}>
      <Surface>
        <View style={styles.row}>
          <View style={[styles.marker, { backgroundColor: `${transfer ? colors.primary : entry.category_color ?? colors.primary}1F` }]}>
            {transfer ? <ArrowLeftRight color={colors.primary} size={18} strokeWidth={1.9} />
              : <CategoryIcon name={entry.category_icon} color={entry.category_color ?? colors.primary} size={18} />}
          </View>
          <View style={styles.details}>
            <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>{title}</Text>
            <Text style={[styles.meta, { color: colors.muted }]} numberOfLines={1}>
              {showDate ? `${date(parseISO(entry.date), 'd MMM')} · ` : ''}{meta}
            </Text>
          </View>
          <Text style={[styles.amount, { color: transfer ? colors.primary : positive ? colors.income : colors.expense }]}>
            {formatRupiah(entry.amount, transfer ? '↔ ' : positive ? '+' : '−')}
          </Text>
        </View>
      </Surface>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  marker: { width: 36, height: 36, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  details: { flex: 1, gap: spacing.xs },
  title: { fontSize: typography.body, fontWeight: '700' },
  meta: { fontSize: typography.caption },
  amount: { fontSize: typography.label, fontWeight: '600', fontVariant: ['tabular-nums'] },
});
