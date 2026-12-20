import { parseISO } from 'date-fns';
import { router } from 'expo-router';
import { ArrowDownLeft, ArrowUpRight, CalendarClock, ChartPie, ChevronRight, Eye, EyeOff, Gem, MessageCircle, ReceiptText, Wallet } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/src/components/app-text';

import { EmptyState } from '@/src/components/empty-state';
import { AppButton, InlineMessage } from '@/src/components/form-controls';
import { PageHeader, Screen, Surface } from '@/src/components/screen';
import { TransactionRow } from '@/src/features/transactions/transaction-row';
import { useBalanceVisibility } from '@/src/features/dashboard/balance-visibility';
import { useDashboard } from '@/src/features/dashboard/use-dashboard';
import { useDemoModeStore } from '@/src/features/demo/demo-mode';
import { useI18n } from '@/src/i18n';
import { radius, spacing, typography } from '@/src/theme/tokens';
import { useTheme } from '@/src/theme/use-theme';
import { usePrivateRupiah } from '@/src/utils/use-private-rupiah';

export default function HomeScreen() {
  const { colors, scheme } = useTheme();
  const { t, date } = useI18n();
  const demoEnabled = useDemoModeStore((state) => state.enabled);
  const { summary, recent, assetValue, profile, budgets, debts, bills, forecast, monthLabel, loading, error, retry } = useDashboard();
  const upcomingBills = bills.filter((bill) => bill.active).slice(0, 2);
  const balanceVisible = useBalanceVisibility((state) => state.visible);
  const toggleBalanceVisibility = useBalanceVisibility((state) => state.toggle);
  const formatRupiah = usePrivateRupiah();
  const balanceText = '#FFFFFF';
  const budgetLimit = budgets.reduce((sum, budget) => sum + budget.amount, 0);
  const budgetSpent = budgets.reduce((sum, budget) => sum + budget.spent, 0);
  const budgetRatio = budgetLimit > 0 ? budgetSpent / budgetLimit : 0;
  const overBudgetCount = budgets.filter((budget) => budget.spent > budget.amount).length;
  const debtTotal = debts.filter((debt) => debt.kind === 'payable').reduce((sum, debt) => sum + Math.max(0, debt.amount - debt.paid), 0);
  const receivableTotal = debts.filter((debt) => debt.kind === 'receivable').reduce((sum, debt) => sum + Math.max(0, debt.amount - debt.paid), 0);

  return (
    <View style={styles.homeRoot}>
    <Screen>
      <PageHeader eyebrow="MONETA" title={t('Hi, {name}!', { name: profile.name })} subtitle="A calm place to understand your finances." />
      {demoEnabled && <Pressable onPress={() => router.push('/profile')} accessibilityRole="button"
        style={[styles.demoBanner, { backgroundColor: colors.softPrimary }]}>
        <Text style={[styles.demoBannerText, { color: colors.primary }]}>{t('Demo data is on. Tap to return to your personal data.')}</Text>
        <ChevronRight color={colors.primary} size={18} />
      </Pressable>}
      {loading && !summary ? <InlineMessage message="Loading your dashboard…" /> : error ? (
        <View style={styles.errorState}>
          <InlineMessage message={error} danger />
          <AppButton title="Try again" onPress={retry} secondary />
        </View>
      ) : summary ? <>
        <View style={styles.balance}>
          <View pointerEvents="none" style={styles.balanceAccent} />
          <View pointerEvents="none" style={styles.balanceRing} />
          <View style={styles.balanceTop}>
            <View style={styles.balanceIdentity}>
              <View style={styles.balanceIcon}><Wallet color={balanceText} size={18} /></View>
              <Text style={[styles.balanceLabel, { color: balanceText }]}>{t('TOTAL BALANCE')}</Text>
            </View>
            <Pressable onPress={toggleBalanceVisibility} accessibilityRole="button"
              accessibilityLabel={t(balanceVisible ? 'Hide balance' : 'Show balance')}
              hitSlop={8} style={styles.balanceToggle}>
              {balanceVisible ? <Eye color={balanceText} size={19} /> : <EyeOff color={balanceText} size={19} />}
            </Pressable>
          </View>
          <Text adjustsFontSizeToFit minimumFontScale={0.65} numberOfLines={1} style={[styles.balanceValue, { color: balanceText }]}>
            {summary.walletCount > 0 ? formatRupiah(summary.totalBalance) : '—'}
          </Text>
          <View style={styles.balanceFooter}>
            <Text style={[styles.balanceHint, { color: balanceText }]}>
              {summary.walletCount > 0 ? t(summary.includedWalletCount === 1 ? 'Across {count} wallet' : 'Across {count} wallets', { count: summary.includedWalletCount }) : t('Create a wallet to begin tracking your balance.')}
            </Text>
            <Text style={[styles.balanceCurrency, { color: balanceText }]}>IDR</Text>
          </View>
        </View>

        {summary.walletCount === 0 ? <AppButton title="Create a wallet" onPress={() => router.push('/wallets/new')} /> : null}

        {forecast && forecast.walletCount > 0 && <View style={styles.forecastSection}>
          <View style={styles.sectionHeading}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>{t('Balance forecast')}</Text>
            <Pressable onPress={() => router.push('/forecast')} accessibilityRole="button" accessibilityLabel={t('View forecast details')} style={styles.viewAll}>
              <Text style={[styles.viewAllText, { color: colors.primary }]}>{t('Details')}</Text>
              <ChevronRight color={colors.primary} size={18} />
            </Pressable>
          </View>
          <Surface compact><View style={styles.forecastContent}>
            {([forecast.seven, forecast.thirty] as const).map((period, index) => <View key={period.days}>
              {index > 0 && <View style={[styles.forecastDivider, { borderColor: colors.border }]} />}
              <Pressable onPress={() => router.push({ pathname: '/forecast', params: { days: String(period.days) } })}
                accessibilityRole="button" style={styles.forecastRow}>
                <View style={[styles.forecastDot, { backgroundColor: period.shortfall > 0 ? colors.expense : period.walletShortfalls.length ? colors.primary : colors.income }]} />
                <View style={styles.forecastCopy}>
                  <Text style={[styles.forecastLabel, { color: colors.text }]}>{t('{count} days', { count: period.days })}</Text>
                  <Text numberOfLines={2} style={[styles.forecastStatus, { color: period.shortfall > 0 ? colors.expense : period.walletShortfalls.length ? colors.primary : colors.muted }]}>
                    {period.shortfall > 0 ? t('Short by {amount}', { amount: formatRupiah(period.shortfall) })
                      : period.walletShortfalls.length ? t('Wallet needs funds') : t('Dues covered')}
                  </Text>
                </View>
                <Text adjustsFontSizeToFit minimumFontScale={0.65} numberOfLines={1}
                  style={[styles.forecastAmount, { color: period.shortfall > 0 ? colors.expense : colors.text }]}>{formatRupiah(period.projectedBalance)}</Text>
                <ChevronRight color={colors.muted} size={17} />
              </Pressable>
            </View>)}
            <Text style={[styles.forecastHint, { color: colors.muted }]}>{t('Plan from all wallets, scheduled bills, and dated debts.')}</Text>
          </View></Surface>
        </View>}

        <View style={styles.sectionHeading}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>{t('This month')}</Text>
          <Text style={[styles.period, { color: colors.muted }]}>{monthLabel}</Text>
        </View>
        <View style={styles.summaryRow}>
          <View style={[styles.summary, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={[styles.summaryIcon, { backgroundColor: colors.softIncome }]}><ArrowDownLeft color={colors.income} size={19} /></View>
            <Text style={[styles.summaryLabel, { color: colors.muted }]}>{t('Income')}</Text>
            <Text adjustsFontSizeToFit minimumFontScale={0.7} numberOfLines={1} style={[styles.summaryValue, { color: colors.income }]}>{formatRupiah(summary.monthIncome)}</Text>
          </View>
          <View style={[styles.summary, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={[styles.summaryIcon, { backgroundColor: colors.softExpense }]}><ArrowUpRight color={colors.expense} size={19} /></View>
            <Text style={[styles.summaryLabel, { color: colors.muted }]}>{t('Expenses')}</Text>
            <Text adjustsFontSizeToFit minimumFontScale={0.7} numberOfLines={1} style={[styles.summaryValue, { color: colors.expense }]}>{formatRupiah(summary.monthExpense)}</Text>
          </View>
        </View>
        <Surface>
          <View style={styles.monthNet}>
            <View style={styles.netCopy}>
              <Text style={[styles.netLabel, { color: colors.muted }]}>{t('Monthly net')}</Text>
              <Text style={[styles.netHint, { color: colors.muted }]}>{t(summary.monthTransactionCount === 1 ? '{count} transaction this month' : '{count} transactions this month', { count: summary.monthTransactionCount })}</Text>
            </View>
            <Text adjustsFontSizeToFit minimumFontScale={0.7} numberOfLines={1} style={[styles.netValue, { color: summary.monthNet >= 0 ? colors.income : colors.expense }]}>
              {formatRupiah(summary.monthNet)}
            </Text>
          </View>
        </Surface>

        <View style={styles.sectionHeading}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>{t('Upcoming bills')}</Text>
          <Pressable onPress={() => router.push('/bills')} accessibilityRole="button" accessibilityLabel={t('View bills')} style={styles.viewAll}>
            <Text style={[styles.viewAllText, { color: colors.primary }]}>{t('View all')}</Text>
            <ChevronRight color={colors.primary} size={18} />
          </Pressable>
        </View>
        <Surface compact>{upcomingBills.length ? <View style={styles.billList}>{upcomingBills.map((bill) =>
          <Pressable key={bill.id} onPress={() => router.push('/bills')} accessibilityRole="button" style={styles.billRow}>
            <CalendarClock color={colors.primary} size={19} />
            <View style={styles.billName}><Text style={[styles.billTitle, { color: colors.text }]} numberOfLines={1}>{bill.name}</Text>
              <Text style={[styles.billDate, { color: colors.muted }]}>{date(parseISO(bill.next_due_date), 'd MMM yyyy')}</Text></View>
            <Text style={[styles.billAmount, { color: colors.text }]}>{formatRupiah(bill.amount)}</Text>
            <ChevronRight color={colors.muted} size={17} />
          </Pressable>)}</View> : <Pressable onPress={() => router.push('/bills')} accessibilityRole="button" style={styles.billRow}>
            <CalendarClock color={colors.primary} size={19} />
            <Text style={[styles.billName, styles.billDate, { color: colors.muted }]}>{t('Add a bill to track upcoming due dates.')}</Text>
            <ChevronRight color={colors.primary} size={17} />
          </Pressable>}</Surface>

        <View style={styles.sectionHeading}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>{t('Recent activity')}</Text>
          <Pressable onPress={() => router.push('/activity')} accessibilityRole="button" accessibilityLabel="View all activity" style={styles.viewAll}>
            <Text style={[styles.viewAllText, { color: colors.primary }]}>{t('View all')}</Text>
            <ChevronRight color={colors.primary} size={18} />
          </Pressable>
        </View>
        {recent.length > 0 ? <View style={styles.recentList}>{recent.map((entry) => <TransactionRow key={`${entry.kind}-${entry.id}`} entry={entry} showDate />)}</View>
          : <EmptyState icon={ReceiptText} title="No transactions yet" description="Add your first income or expense to see it here." />}

        <View style={styles.sectionHeading}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>{t('Wealth composition')}</Text>
          <Pressable onPress={() => router.push('/balances')} accessibilityRole="button" accessibilityLabel={t('View all balances')} style={styles.viewAll}>
            <Text style={[styles.viewAllText, { color: colors.primary }]}>{t('View all')}</Text>
            <ChevronRight color={colors.primary} size={18} />
          </Pressable>
        </View>
        <View style={styles.walletGrid}>
            <Pressable onPress={() => router.push({ pathname: '/balances', params: { section: 'wallets' } })} accessibilityRole="button"
              accessibilityLabel={t('Wallets')} style={[styles.walletCard, { backgroundColor: colors.softPrimary }]}>
              <View style={[styles.walletIcon, { backgroundColor: colors.surface }]}><Wallet color={colors.primary} size={18} /></View>
              <Text style={[styles.walletName, { color: colors.muted }]}>{t('Wallets')}</Text>
              <Text style={[styles.walletAmount, { color: colors.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{formatRupiah(summary.totalBalance)}</Text>
            </Pressable>
            <Pressable onPress={() => router.push({ pathname: '/balances', params: { section: 'assets' } })} accessibilityRole="button"
              accessibilityLabel={t('Assets')} style={[styles.walletCard, { backgroundColor: colors.softIncome }]}>
              <View style={[styles.walletIcon, { backgroundColor: colors.surface }]}><Gem color={colors.income} size={18} /></View>
              <Text style={[styles.walletName, { color: colors.muted }]}>{t('Assets')}</Text>
              <Text style={[styles.walletAmount, { color: colors.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{formatRupiah(assetValue)}</Text>
            </Pressable>
        </View>

        <View style={styles.sectionHeading}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>{t('Debts and receivables')}</Text>
          <Pressable onPress={() => router.push('/debts')} accessibilityRole="button" accessibilityLabel={t('View debts and receivables')} style={styles.viewAll}>
            <Text style={[styles.viewAllText, { color: colors.primary }]}>{t('View all')}</Text>
            <ChevronRight color={colors.primary} size={18} />
          </Pressable>
        </View>
        <View style={styles.summaryRow}>
          <Pressable onPress={() => router.push('/debts')} accessibilityRole="button"
            style={[styles.summary, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={[styles.summaryIcon, { backgroundColor: colors.softExpense }]}><ArrowUpRight color={colors.expense} size={19} /></View>
            <Text style={[styles.summaryLabel, { color: colors.muted }]}>{t('My debts')}</Text>
            <Text adjustsFontSizeToFit minimumFontScale={0.7} numberOfLines={1} style={[styles.summaryValue, { color: colors.text }]}>{formatRupiah(debtTotal)}</Text>
          </Pressable>
          <Pressable onPress={() => router.push('/debts')} accessibilityRole="button"
            style={[styles.summary, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={[styles.summaryIcon, { backgroundColor: colors.softIncome }]}><ArrowDownLeft color={colors.income} size={19} /></View>
            <Text style={[styles.summaryLabel, { color: colors.muted }]}>{t('My receivables')}</Text>
            <Text adjustsFontSizeToFit minimumFontScale={0.7} numberOfLines={1} style={[styles.summaryValue, { color: colors.text }]}>{formatRupiah(receivableTotal)}</Text>
          </Pressable>
        </View>

        <View style={styles.sectionHeading}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>{t('Budgets')}</Text>
          <Pressable onPress={() => router.push('/budgets')} accessibilityRole="button" accessibilityLabel={t('View all budgets')} style={styles.viewAll}>
            <Text style={[styles.viewAllText, { color: colors.primary }]}>{t('View all')}</Text>
            <ChevronRight color={colors.primary} size={18} />
          </Pressable>
        </View>
        <Surface>
          <View style={styles.budgetSummaryRow}>
            <View style={[styles.budgetIcon, { backgroundColor: colors.softPrimary }]}>
              <ChartPie color={colors.primary} size={19} strokeWidth={1.9} />
            </View>
            <Text style={[styles.note, { color: colors.muted }]}>
              {budgets.length > 0
                ? t(budgets.length === 1 ? '{spent} spent of {limit} planned across {count} category.' : '{spent} spent of {limit} planned across {count} categories.', { spent: formatRupiah(budgetSpent), limit: formatRupiah(budgetLimit), count: budgets.length })
                : t('Set a monthly limit for an expense category to track your plan.')}
            </Text>
          </View>
          {budgets.length > 0 ? <>
            <View style={[styles.budgetTrack, { backgroundColor: colors.border }]}><View style={[styles.budgetFill, { backgroundColor: budgetRatio > 1 ? colors.expense : colors.primary, width: `${Math.min(budgetRatio * 100, 100)}%` }]} /></View>
            <Text style={[styles.budgetStatus, { color: overBudgetCount > 0 ? colors.expense : colors.muted }]}>{overBudgetCount > 0 ? t(overBudgetCount === 1 ? '{count} category over budget' : '{count} categories over budget', { count: overBudgetCount }) : t('{percent}% of planned spending used', { percent: Math.round(budgetRatio * 100) })}</Text>
          </> : null}
        </Surface>
      </> : null}
    </Screen>
    <Pressable onPress={() => router.push('/assistant')} accessibilityRole="button" accessibilityLabel={t('Open chatbot')}
      style={[styles.chatButton, { backgroundColor: colors.primary }]}>
      <MessageCircle color={scheme === 'dark' ? '#101923' : '#FFFFFF'} size={25} />
    </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  homeRoot: { flex: 1 },
  demoBanner: { minHeight: 44, borderRadius: radius.md, paddingHorizontal: spacing.md,
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  demoBannerText: { flex: 1, fontSize: typography.label, fontWeight: '600', lineHeight: 19 },
  chatButton: { position: 'absolute', right: spacing.xl, bottom: spacing.lg, width: 56, height: 56, borderRadius: radius.pill,
    alignItems: 'center', justifyContent: 'center', shadowColor: '#000000', shadowOpacity: 0.18,
    shadowRadius: 9, shadowOffset: { width: 0, height: 4 }, elevation: 6 },
  errorState: { gap: spacing.lg },
  balance: { borderRadius: radius.lg, padding: spacing.lg, minHeight: 166, justifyContent: 'space-between', overflow: 'hidden', backgroundColor: '#124A62' },
  balanceAccent: { position: 'absolute', width: 250, height: 250, borderRadius: 125, top: -145, right: -65, backgroundColor: '#197484', opacity: 0.45 },
  balanceRing: { position: 'absolute', width: 216, height: 216, borderRadius: 108, top: -120, right: -24, borderWidth: 1, borderColor: 'rgba(255,255,255,0.11)' },
  balanceTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  balanceIdentity: { flexDirection: 'row', alignItems: 'center', flex: 1, gap: spacing.sm },
  balanceIcon: { width: 32, height: 32, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.14)' },
  balanceLabel: { opacity: 0.9, fontSize: typography.caption, fontWeight: '600', letterSpacing: 1.3 },
  balanceToggle: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  balanceValue: { fontSize: 31, fontWeight: '600', fontVariant: ['tabular-nums'], letterSpacing: -0.6 },
  balanceFooter: { borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.18)', paddingTop: spacing.sm, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  balanceHint: { flex: 1, opacity: 0.85, fontSize: typography.label },
  balanceCurrency: { opacity: 0.72, fontSize: typography.caption, fontWeight: '600', letterSpacing: 1.5 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  sectionTitle: { fontSize: 19, fontWeight: '700' },
  forecastSection: { gap: spacing.sm },
  forecastContent: { paddingVertical: spacing.xs },
  forecastRow: { minHeight: 65, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  forecastDot: { width: 8, height: 8, borderRadius: radius.pill },
  forecastCopy: { flex: 1, minWidth: 0, gap: 2 },
  forecastLabel: { fontSize: typography.body, fontWeight: '700' },
  forecastAmount: { maxWidth: '42%', fontSize: typography.body, fontWeight: '700', fontVariant: ['tabular-nums'], textAlign: 'right' },
  forecastStatus: { fontSize: typography.caption, lineHeight: 17 },
  forecastDivider: { borderTopWidth: 1 },
  forecastHint: { paddingTop: spacing.sm, fontSize: typography.caption, lineHeight: 17 },
  period: { fontSize: typography.label, fontWeight: '600' },
  summaryRow: { flexDirection: 'row', gap: spacing.md },
  summary: { flex: 1, minWidth: 0, borderWidth: 1, borderRadius: radius.md, padding: spacing.lg, gap: spacing.sm },
  summaryIcon: { width: 34, height: 34, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  summaryLabel: { fontSize: typography.label },
  summaryValue: { fontSize: 18, fontWeight: '600', fontVariant: ['tabular-nums'] },
  monthNet: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  netCopy: { flex: 1, gap: spacing.xs },
  netLabel: { fontSize: typography.body, fontWeight: '700' },
  netHint: { fontSize: typography.caption },
  netValue: { maxWidth: '52%', fontSize: 18, fontWeight: '600', fontVariant: ['tabular-nums'], textAlign: 'right' },
  viewAll: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.xs },
  viewAllText: { fontSize: typography.label, fontWeight: '700' },
  recentList: { gap: spacing.md },
  billList: { gap: spacing.sm },
  billRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  billName: { flex: 1, minWidth: 0 },
  billTitle: { fontSize: typography.body, fontWeight: '600' },
  billDate: { fontSize: typography.caption },
  billAmount: { fontSize: typography.label, fontWeight: '700' },
  walletGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  walletCard: { width: '47%', minHeight: 116, borderRadius: radius.md, padding: spacing.md, gap: spacing.xs },
  walletIcon: { width: 30, height: 30, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.xs },
  walletName: { fontSize: typography.label },
  walletAmount: { fontSize: typography.body, fontWeight: '600', fontVariant: ['tabular-nums'] },
  budgetSummaryRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  budgetIcon: { width: 36, height: 36, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  note: { flex: 1, fontSize: typography.label, lineHeight: 19 },
  budgetTrack: { height: 8, borderRadius: radius.pill, overflow: 'hidden', marginTop: spacing.md },
  budgetFill: { height: '100%', borderRadius: radius.pill },
  budgetStatus: { fontSize: typography.label, fontWeight: '600', marginTop: spacing.sm },
});
