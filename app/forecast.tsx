import { parseISO } from 'date-fns';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { CalendarClock, ChevronRight, HandCoins } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/src/components/app-text';
import { BackLink } from '@/src/components/back-link';
import { AppButton, ChoiceChip, InlineMessage } from '@/src/components/form-controls';
import { PageHeader, Screen, Surface } from '@/src/components/screen';
import { getCashFlowForecast, type CashFlowForecast } from '@/src/features/forecast/cash-flow';
import { useI18n } from '@/src/i18n';
import { spacing, typography } from '@/src/theme/tokens';
import { useTheme } from '@/src/theme/use-theme';
import { usePrivateRupiah } from '@/src/utils/use-private-rupiah';

export default function ForecastScreen() {
  const db = useSQLiteContext();
  const { days } = useLocalSearchParams<{ days?: string }>();
  const { colors } = useTheme();
  const { t, date } = useI18n();
  const money = usePrivateRupiah();
  const [selectedDays, setSelectedDays] = useState<7 | 30>(days === '7' ? 7 : 30);
  const [forecast, setForecast] = useState<CashFlowForecast | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);

  useFocusEffect(useCallback(() => {
    let active = true;
    setLoading(true); setError(null);
    getCashFlowForecast(db).then((result) => { if (active) setForecast(result); })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : String(cause)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [db, refresh]));

  const period = selectedDays === 7 ? forecast?.seven : forecast?.thirty;
  return <Screen>
    <BackLink fallback="/" />
    <PageHeader eyebrow="PLAN" title="Balance forecast" subtitle="See whether recorded funds cover upcoming due dates." />
    <View style={styles.choices}>
      <ChoiceChip label="7 days" selected={selectedDays === 7} onPress={() => setSelectedDays(7)} />
      <ChoiceChip label="30 days" selected={selectedDays === 30} onPress={() => setSelectedDays(30)} />
    </View>
    {loading ? <InlineMessage message="Loading forecast…" /> : error ? <>
      <InlineMessage message={error} danger />
      <AppButton title="Try again" secondary onPress={() => setRefresh((value) => value + 1)} />
    </> : forecast && period ? <>
      {forecast.walletCount === 0 ? <InlineMessage message="Create a wallet to see a balance forecast." /> : <>
        <Surface><View style={styles.stack}>
          <Text style={[styles.label, { color: colors.muted }]}>{t('Starting balance in all wallets')}</Text>
          <Text style={[styles.largeAmount, { color: colors.text }]}>{money(forecast.startingBalance)}</Text>
          <View style={[styles.divider, { borderColor: colors.border }]} />
          <View style={styles.metric}><Text style={[styles.label, { color: colors.muted }]}>{t('Scheduled bills')}</Text>
            <Text style={[styles.value, { color: colors.text }]}>{money(period.billTotal)}</Text></View>
          <View style={styles.metric}><Text style={[styles.label, { color: colors.muted }]}>{t('Dated debts')}</Text>
            <Text style={[styles.value, { color: colors.text }]}>{money(period.debtTotal)}</Text></View>
          <View style={[styles.result, { backgroundColor: period.shortfall ? colors.softExpense : colors.softIncome }]}>
            <Text style={[styles.label, { color: colors.muted }]}>{t('Estimated balance after dues')}</Text>
            <Text style={[styles.resultAmount, { color: period.shortfall ? colors.expense : colors.income }]}>{money(period.projectedBalance)}</Text>
            {period.shortfall > 0 ? <Text style={[styles.notice, { color: colors.expense }]}>
              {t('Short by {amount}', { amount: money(period.shortfall) })}
              {period.firstShortfallDate ? ` · ${date(parseISO(period.firstShortfallDate), 'd MMM yyyy')}` : ''}
            </Text> : <Text style={[styles.notice, { color: colors.income }]}>{t('Enough for planned dues')}</Text>}
          </View>
        </View></Surface>

        {period.walletShortfalls.length > 0 && <Surface><View style={styles.stack}>
          <Text style={[styles.heading, { color: colors.text }]}>{t('Wallets needing funds')}</Text>
          {period.walletShortfalls.map((wallet) => <View key={wallet.walletId} style={styles.metric}>
            <View style={styles.flex}><Text style={[styles.label, { color: colors.text }]}>{wallet.walletName}</Text>
              <Text style={[styles.label, { color: colors.muted }]}>{t('By {date}', { date: date(parseISO(wallet.firstDate), 'd MMM yyyy') })}</Text></View>
            <Text style={[styles.value, { color: colors.expense }]}>{t('Short by {amount}', { amount: money(wallet.amount) })}</Text>
          </View>)}
          <Text style={[styles.label, { color: colors.muted }]}>{t('You may need to move money between wallets before paying these bills.')}</Text>
        </View></Surface>}

        <Surface><View style={styles.stack}>
          <Text style={[styles.heading, { color: colors.text }]}>{t('Planned due dates')}</Text>
          {period.obligations.length === 0 ? <Text style={[styles.label, { color: colors.muted }]}>{t('No dated bills or debts in this period.')}</Text>
            : period.obligations.map((item) => <Pressable key={item.key} onPress={() => router.push(item.kind === 'bill' ? '/bills' : '/debts')}
              accessibilityRole="button" style={[styles.obligation, { borderTopColor: colors.border }]}>
              {item.kind === 'bill' ? <CalendarClock color={colors.primary} size={20} /> : <HandCoins color={colors.primary} size={20} />}
              <View style={styles.flex}>
                <Text style={[styles.itemName, { color: colors.text }]} numberOfLines={1}>{item.name}</Text>
                <Text style={[styles.label, { color: item.overdue ? colors.expense : colors.muted }]}>
                  {item.overdue ? `${t('Overdue')} · ` : ''}{date(parseISO(item.dueDate), 'd MMM yyyy')}
                  {item.walletName ? ` · ${item.walletName}` : ''}
                </Text>
              </View>
              <Text style={[styles.value, { color: colors.text }]}>{money(item.amount)}</Text>
              <ChevronRight color={colors.muted} size={16} />
            </Pressable>)}
        </View></Surface>
        {forecast.undatedDebtCount > 0 && <Pressable onPress={() => router.push('/debts')} accessibilityRole="button">
          <Text style={[styles.label, { color: colors.primary }]}>{t('{count} debts without a due date are not included. Add a date to forecast them.', { count: forecast.undatedDebtCount })}</Text>
        </Pressable>}
        <InlineMessage message="This is a plan, not a transaction. Future-dated transactions, receivables, and everyday spending are not included. Nothing is deducted until you record a payment." />
      </>}
    </> : null}
  </Screen>;
}

const styles = StyleSheet.create({
  choices: { flexDirection: 'row', gap: spacing.sm },
  stack: { gap: spacing.md },
  flex: { flex: 1, minWidth: 0 },
  heading: { fontSize: 18, fontWeight: '700' },
  label: { fontSize: typography.label, lineHeight: 19 },
  largeAmount: { fontSize: 27, fontWeight: '700', fontVariant: ['tabular-nums'] },
  value: { fontSize: typography.label, fontWeight: '700', fontVariant: ['tabular-nums'] },
  divider: { borderTopWidth: 1 },
  metric: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.md },
  result: { borderRadius: 14, padding: spacing.md, gap: spacing.xs },
  resultAmount: { fontSize: 24, fontWeight: '700', fontVariant: ['tabular-nums'] },
  notice: { fontSize: typography.label, fontWeight: '600' },
  obligation: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderTopWidth: 1, paddingTop: spacing.md },
  itemName: { fontSize: typography.body, fontWeight: '600' },
});
