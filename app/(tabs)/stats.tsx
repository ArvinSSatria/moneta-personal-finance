import { differenceInCalendarDays, endOfMonth, format, parseISO } from 'date-fns';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { ChartNoAxesCombined, Check, ChevronRight, ListFilter, X } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText as Text } from '@/src/components/app-text';

import { EmptyState } from '@/src/components/empty-state';
import { AppButton, InlineMessage } from '@/src/components/form-controls';
import { MonthSelector } from '@/src/components/month-selector';
import { PageHeader, Screen, Surface } from '@/src/components/screen';
import { listBudgetUsage, type BudgetUsage } from '@/src/database/repositories/budgets';
import { getCategoryIncome, getCategorySpending, getLargestCategoryIncrease, getMonthlyTrends, getSpendingComparison, getUpcomingBills,
  type CategoryIncrease, type CategoryTotal, type MonthlyTrend, type SpendingComparison, type UpcomingBill } from '@/src/database/repositories/statistics';
import { useI18n } from '@/src/i18n';
import { statsSections, useStatsVisibilityStore, type StatsSection } from '@/src/stores/stats-visibility-store';
import { radius, spacing, typography } from '@/src/theme/tokens';
import { useTheme } from '@/src/theme/use-theme';
import { usePrivateRupiah } from '@/src/utils/use-private-rupiah';

export default function StatsScreen() {
  const formatRupiah = usePrivateRupiah();
  const db = useSQLiteContext();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const { t, date, categoryName } = useI18n();
  const visible = useStatsVisibilityStore((state) => state.visible);
  const setVisible = useStatsVisibilityStore((state) => state.setVisible);
  const showAll = useStatsVisibilityStore((state) => state.showAll);
  const [filterOpen, setFilterOpen] = useState(false);
  const sheetOffset = useRef(new Animated.Value(680)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;
  const [month, setMonth] = useState(() => format(new Date(), 'yyyy-MM'));
  const [trends, setTrends] = useState<MonthlyTrend[]>([]);
  const [expenseCategories, setExpenseCategories] = useState<CategoryTotal[]>([]);
  const [incomeCategories, setIncomeCategories] = useState<CategoryTotal[]>([]);
  const [comparison, setComparison] = useState<SpendingComparison | null>(null);
  const [budgets, setBudgets] = useState<BudgetUsage[]>([]);
  const [categoryIncrease, setCategoryIncrease] = useState<CategoryIncrease | null>(null);
  const [upcomingBills, setUpcomingBills] = useState<UpcomingBill[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    if (!filterOpen) return;
    Animated.parallel([
      Animated.timing(sheetOffset, { toValue: 0, duration: 400, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }),
      Animated.timing(backdropOpacity, { toValue: 1, duration: 240, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]).start();
  }, [filterOpen, sheetOffset, backdropOpacity]);

  const openFilter = () => {
    sheetOffset.setValue(680);
    backdropOpacity.setValue(0);
    setFilterOpen(true);
  };
  const closeFilter = () => {
    Animated.parallel([
      Animated.timing(sheetOffset, { toValue: 680, duration: 400, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }),
      Animated.timing(backdropOpacity, { toValue: 0, duration: 240, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]).start(({ finished }) => { if (finished) setFilterOpen(false); });
  };

  useFocusEffect(useCallback(() => {
    let active = true;
    setLoading(true);
    setError(null);
    Promise.all([getMonthlyTrends(db, month), getCategorySpending(db, month), getCategoryIncome(db, month), getSpendingComparison(db, month),
      listBudgetUsage(db, month), getLargestCategoryIncrease(db, month), getUpcomingBills(db)])
      .then(([nextTrends, nextExpenses, nextIncome, nextComparison, nextBudgets, nextIncrease, nextBills]) => {
        if (active) { setTrends(nextTrends); setExpenseCategories(nextExpenses); setIncomeCategories(nextIncome); setComparison(nextComparison);
          setBudgets(nextBudgets); setCategoryIncrease(nextIncrease); setUpcomingBills(nextBills); }
      })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load statistics.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [db, month, refresh]));

  const current = trends.at(-1);
  const previous = trends.at(-2);
  const expenseChange = (current?.expense ?? 0) - (previous?.expense ?? 0);
  const max = Math.max(1, ...trends.flatMap((item) => [item.income, item.expense]));
  const monthlySavings = (current?.income ?? 0) - (current?.expense ?? 0);
  const savingsRate = current?.income ? Math.round(monthlySavings / current.income * 100) : null;
  const maxSavings = Math.max(1, ...trends.map((item) => Math.abs(item.income - item.expense)));
  const allVisible = statsSections.every(({ key }) => visible[key]);
  const anyVisible = statsSections.some(({ key }) => visible[key]);

  return (
    <Screen>
      <View style={styles.headerRow}>
        <View style={styles.headerCopy}><PageHeader eyebrow="INSIGHTS" title="Statistics" subtitle="See how your money moves over time." /></View>
        <Pressable onPress={openFilter} accessibilityRole="button" accessibilityLabel={t('Filter statistics')}
          style={[styles.filterButton, { borderColor: allVisible ? colors.border : colors.primary, backgroundColor: allVisible ? colors.surface : colors.softPrimary }]}>
          <ListFilter color={colors.primary} size={20} />
        </Pressable>
      </View>
      <MonthSelector month={month} onChange={setMonth} detail={t('Monthly · {range} · {days} days left', {
        range: `${date(parseISO(`${month}-01`), 'd')}–${date(endOfMonth(parseISO(`${month}-01`)), 'd MMM')}`,
        days: Math.max(0, differenceInCalendarDays(endOfMonth(parseISO(`${month}-01`)), new Date())),
      })} />
      {loading ? <InlineMessage message="Loading statistics…" /> : error ? <>
        <InlineMessage message={error} danger />
        <AppButton title="Try again" onPress={() => setRefresh((value) => value + 1)} secondary />
      </> : <>
        {!anyVisible && <Surface><InlineMessage message="Choose sections to display from the filter." /></Surface>}
        <View style={styles.overviewGrid}>
          <SummaryCard label="Saved" value={formatRupiah(monthlySavings)} delta={previous ? monthlySavings - (previous.income - previous.expense) : null}
            previousValue={previous ? previous.income - previous.expense : null}
            positiveGood colors={colors} formatRupiah={formatRupiah} t={t} />
          <SummaryCard label="Savings ratio" value={savingsRate === null ? '—' : `${savingsRate}%`}
            delta={previous && previous.income ? (monthlySavings / current!.income * 100) - ((previous.income - previous.expense) / previous.income * 100) : null}
            unit="points"
            colors={colors} formatRupiah={formatRupiah} t={t} />
          <SummaryCard label="Income" value={formatRupiah(current?.income ?? 0)}
            delta={previous ? (current?.income ?? 0) - previous.income : null} previousValue={previous?.income ?? null}
            colors={colors} formatRupiah={formatRupiah} t={t} />
          <SummaryCard label="Expenses" value={formatRupiah(current?.expense ?? 0)}
            delta={previous ? (current?.expense ?? 0) - previous.expense : null} previousValue={previous?.expense ?? null}
            positiveGood={false} colors={colors} formatRupiah={formatRupiah} t={t} />
        </View>
        <StatsHighlights current={current} comparison={comparison} budgets={budgets} visible={visible} />
        {visible.actionable && <Surface>
          <Text style={[styles.heading, { color: colors.text }]}>{t('Monthly insights')}</Text>
          <Text style={[styles.caption, { color: colors.muted }]}>{t('Biggest spending increase compared with the same days last month.')}</Text>
          {categoryIncrease ? <Pressable onPress={() => router.push({ pathname: '/activity', params: {
            type: 'expense', categoryId: String(categoryIncrease.categoryId), month } })}
            accessibilityRole="button" accessibilityLabel={t('View category activity')} style={styles.insightRow}>
            <View style={styles.insightCopy}>
              <Text style={[styles.insightLabel, { color: colors.text }]}>{categoryName(categoryIncrease.name, Boolean(categoryIncrease.isDefault))}</Text>
              <Text style={[styles.caption, { color: colors.muted }]}>{t('{current} vs {previous} before', {
                current: formatRupiah(categoryIncrease.current), previous: formatRupiah(categoryIncrease.previous) })}</Text>
            </View>
            <Text style={[styles.value, { color: colors.expense }]}>+{formatRupiah(categoryIncrease.increase)}</Text>
            <ChevronRight color={colors.muted} size={16} />
          </Pressable> : <Text style={[styles.caption, styles.insightEmpty, { color: colors.muted }]}>{t('No spending category increased in this period.')}</Text>}
          <View style={[styles.insightDivider, { borderColor: colors.border }]} />
          <Text style={[styles.subheading, { color: colors.text }]}>{t('Upcoming and overdue bills')}</Text>
          {upcomingBills.length ? upcomingBills.map((bill) => <Pressable key={bill.id} onPress={() => router.push('/bills')}
            accessibilityRole="button" style={styles.insightRow}>
            <View style={styles.insightCopy}>
              <Text style={[styles.insightLabel, { color: colors.text }]} numberOfLines={1}>{bill.name}</Text>
              <Text style={[styles.caption, { color: colors.muted }]}>{bill.next_due_date < format(new Date(), 'yyyy-MM-dd')
                ? t('Overdue') : date(parseISO(bill.next_due_date), 'd MMM yyyy')}</Text>
            </View>
            <Text style={[styles.value, { color: colors.text }]}>{formatRupiah(bill.amount)}</Text>
            <ChevronRight color={colors.muted} size={16} />
          </Pressable>) : <Text style={[styles.caption, styles.insightEmpty, { color: colors.muted }]}>{t('No upcoming bills are recorded.')}</Text>}
        </Surface>}
        {visible.trends && <Surface>
          <Text style={[styles.heading, { color: colors.text }]}>{t('Income and expenses')}</Text>
          <Text style={[styles.caption, { color: colors.muted }]}>{t('Last six months through {month}', { month: date(parseISO(`${month}-01`), 'MMMM yyyy') })}</Text>
          {trends.some((item) => item.income > 0 || item.expense > 0) ? <>
            <View style={styles.legend}>
              <View style={[styles.dot, { backgroundColor: colors.income }]} /><Text style={[styles.legendText, { color: colors.muted }]}>{t('Income')}</Text>
              <View style={[styles.dot, { backgroundColor: colors.expense }]} /><Text style={[styles.legendText, { color: colors.muted }]}>{t('Expenses')}</Text>
            </View>
            <View style={styles.chart}>
              {trends.map((item) => <View key={item.month} style={styles.column} accessibilityLabel={`${date(parseISO(`${item.month}-01`), 'MMMM yyyy')}: ${t('Income')} ${formatRupiah(item.income)}, ${t('Expenses')} ${formatRupiah(item.expense)}`}>
                <View style={styles.barPair}>
                  <View style={[styles.bar, { height: Math.max(item.income > 0 ? 3 : 0, item.income / max * 116), backgroundColor: colors.income }]} />
                  <View style={[styles.bar, { height: Math.max(item.expense > 0 ? 3 : 0, item.expense / max * 116), backgroundColor: colors.expense }]} />
                </View>
                <Text style={[styles.month, { color: colors.muted }]}>{date(parseISO(`${item.month}-01`), 'MMM')}</Text>
              </View>)}
            </View>
          </> : <InlineMessage message="Add transactions to see a six-month chart." />}
        </Surface>}

        {visible.monthly && <Surface>
          <Text style={[styles.heading, { color: colors.text }]}>{t('This month')}</Text>
          <View style={styles.metric}><Text style={[styles.caption, { color: colors.muted }]}>{t('Income')}</Text><Text style={[styles.value, { color: colors.income }]}>{formatRupiah(current?.income ?? 0)}</Text></View>
          <View style={styles.metric}><Text style={[styles.caption, { color: colors.muted }]}>{t('Expenses')}</Text><Text style={[styles.value, { color: colors.expense }]}>{formatRupiah(current?.expense ?? 0)}</Text></View>
          <View style={styles.metric}>
            <Text style={[styles.metricLabel, { color: colors.muted }]} numberOfLines={1}>
              {t(expenseChange > 0 ? 'Spending increased' : expenseChange < 0 ? 'Spending decreased' : 'Spending unchanged')}
            </Text>
            <Text style={[styles.value, { color: expenseChange > 0 ? colors.expense : expenseChange < 0 ? colors.income : colors.text }]}>
              {formatRupiah(Math.abs(expenseChange))}
            </Text>
          </View>
        </Surface>}

        {visible.savings && <Surface>
          <Text style={[styles.heading, { color: colors.text }]}>{t('Net savings')}</Text>
          <Text style={[styles.savingsValue, { color: monthlySavings >= 0 ? colors.income : colors.expense }]}>{formatRupiah(monthlySavings)}</Text>
          <Text style={[styles.caption, { color: colors.muted }]}>{t('Income minus expenses this month. Transfers between wallets are excluded.')}</Text>
          <View style={[styles.savingsRate, { borderTopColor: colors.border }]}>
            <Text style={[styles.caption, { color: colors.muted }]}>{t('Savings rate')}</Text>
            <Text style={[styles.value, { color: colors.text }]}>{savingsRate === null ? '—' : `${savingsRate}%`}</Text>
          </View>
          <Text style={[styles.subheading, { color: colors.text }]}>{t('Savings over six months')}</Text>
          {trends.map((item) => {
            const savings = item.income - item.expense;
            return <View key={item.month} style={styles.savingsRow}>
              <Text style={[styles.savingsMonth, { color: colors.muted }]}>{date(parseISO(`${item.month}-01`), 'MMM yyyy')}</Text>
              <View style={[styles.savingsTrack, { backgroundColor: colors.border }]}>
                <View style={[styles.savingsFill, { backgroundColor: savings >= 0 ? colors.income : colors.expense, width: `${Math.abs(savings) / maxSavings * 100}%` }]} />
              </View>
              <Text style={[styles.savingsAmount, { color: savings >= 0 ? colors.text : colors.expense }]} numberOfLines={1}>{formatRupiah(savings)}</Text>
            </View>;
          })}
        </Surface>}
        {visible.incomeCategories && <CategoryBreakdown title="Income by category" categories={incomeCategories} emptyTitle="No income this month" emptyDescription="Income categories will appear after you add transactions." />}
        {visible.expenseCategories && <CategoryBreakdown title="Spending by category" categories={expenseCategories} emptyTitle="No expenses this month" emptyDescription="Expense categories will appear after you add transactions." />}
      </>}
      <Modal visible={filterOpen} transparent animationType="none" onRequestClose={closeFilter}>
        <View style={styles.modal}>
          <Animated.View style={[styles.backdrop, { opacity: backdropOpacity }]} />
          <Pressable style={styles.backdropTap} onPress={closeFilter} accessibilityLabel={t('Close')} />
          <Animated.View style={[styles.sheet, { backgroundColor: colors.surface, paddingBottom: Math.max(insets.bottom, spacing.lg), transform: [{ translateY: sheetOffset }] }]}>
            <View style={styles.sheetHeader}>
              <View style={styles.sheetHeading}>
                <Text style={[styles.sheetTitle, { color: colors.text }]}>{t('Filter statistics')}</Text>
                <Text style={[styles.caption, { color: colors.muted }]}>{t('Choose what appears on this page.')}</Text>
              </View>
              <Pressable onPress={closeFilter} accessibilityRole="button" accessibilityLabel={t('Close')} style={styles.closeButton}>
                <X color={colors.text} size={20} />
              </Pressable>
            </View>
            <ScrollView style={styles.filterList}>
              {statsSections.map(({ key, label }) => <Pressable key={key} onPress={() => setVisible(key, !visible[key])}
                accessibilityRole="checkbox" accessibilityState={{ checked: visible[key] }}
                style={[styles.filterOption, { borderTopColor: colors.border }]}>
                <Text style={[styles.filterLabel, { color: colors.text }]}>{t(label)}</Text>
                <View style={[styles.checkbox, { borderColor: visible[key] ? colors.primary : colors.border, backgroundColor: visible[key] ? colors.primary : colors.surface }]}>
                  {visible[key] && <Check color={colors.surface} size={15} />}
                </View>
              </Pressable>)}
            </ScrollView>
            <View style={styles.sheetActions}>
              <Pressable onPress={showAll} accessibilityRole="button" style={styles.showAllButton}>
                <Text style={[styles.actionText, { color: colors.primary }]}>{t('Show all')}</Text>
              </Pressable>
              <Pressable onPress={closeFilter} accessibilityRole="button" style={[styles.doneButton, { backgroundColor: colors.primary }]}>
                <Text style={[styles.actionText, { color: colors.surface }]}>{t('Done')}</Text>
              </Pressable>
            </View>
          </Animated.View>
        </View>
      </Modal>
    </Screen>
  );
}

function StatsHighlights({ current, comparison, budgets, visible }: {
  current?: MonthlyTrend;
  comparison: SpendingComparison | null;
  budgets: BudgetUsage[];
  visible: Record<StatsSection, boolean>;
}) {
  const formatRupiah = usePrivateRupiah();
  const { colors } = useTheme();
  const { t, date, categoryName } = useI18n();
  const income = current?.income ?? 0;
  const expense = current?.expense ?? 0;
  const difference = income - expense;
  const spendingDifference = comparison ? comparison.current - comparison.previous : 0;

  return <>
    {visible.overview && <Surface>
      <Text style={[styles.heading, { color: colors.text }]}>{t('At a glance')}</Text>
      <Text style={[styles.highlightText, { color: colors.text }]}>
        {income === 0 && expense === 0 ? t('No income or expenses recorded for this month yet.')
          : difference > 0 ? t('Income exceeds expenses by {amount} this month.', { amount: formatRupiah(difference) })
          : difference < 0 ? t('Expenses exceed income by {amount} this month.', { amount: formatRupiah(-difference) })
          : t('Income and expenses are equal this month.')}
      </Text>
      <Text style={[styles.caption, { color: colors.muted }]}>{t('Based on recorded income and expense transactions. Transfers are excluded.')}</Text>
    </Surface>}

    {visible.comparison && comparison && <Surface>
      <Text style={[styles.heading, { color: colors.text }]}>{t('Spending comparison')}</Text>
      <Text style={[styles.caption, { color: colors.muted }]}>
        {t('Through {current} vs {previous}', {
          current: date(parseISO(comparison.currentThrough), 'd MMM yyyy'),
          previous: date(parseISO(comparison.previousThrough), 'd MMM yyyy'),
        })}
      </Text>
      <View style={styles.comparisonValues}>
        <Text style={[styles.comparisonValue, { color: colors.text }]}>{formatRupiah(comparison.current)}</Text>
        <Text style={[styles.caption, { color: colors.muted }]}>{t('This period')}</Text>
      </View>
      <Text style={[styles.caption, { color: spendingDifference > 0 ? colors.expense : colors.muted }]}>
        {comparison.current === 0 && comparison.previous === 0 ? t('No expenses recorded in either period.')
          : spendingDifference > 0 ? t('{amount} more than the previous period.', { amount: formatRupiah(spendingDifference) })
          : spendingDifference < 0 ? t('{amount} less than the previous period.', { amount: formatRupiah(-spendingDifference) })
          : t('The same as the previous period.')}
      </Text>
    </Surface>}

    {visible.budgets && <Surface>
      <Text style={[styles.heading, { color: colors.text }]}>{t('Budgeted categories')}</Text>
      {budgets.length === 0 ? <Text style={[styles.caption, { color: colors.muted }]}>{t('No budgets for the selected month yet.')}</Text>
        : budgets.map((budget) => {
          const percent = Math.round(budget.spent / budget.amount * 100);
          const barColor = percent > 100 ? colors.expense : budget.category_color;
          return <View key={budget.id} style={[styles.budgetCategory, { borderTopColor: colors.border }]}>
            <View style={styles.budgetCategoryHeading}>
              <Text style={[styles.budgetCategoryName, { color: colors.text }]} numberOfLines={2}>
                {categoryName(budget.category_name, Boolean(budget.category_is_default))}
              </Text>
              <Text style={[styles.budgetCategoryPercent, { color: percent > 100 ? colors.expense : colors.text }]}>{percent}%</Text>
            </View>
            <Text style={[styles.caption, { color: colors.muted }]}>
              {t('{spent} of {limit}', { spent: formatRupiah(budget.spent), limit: formatRupiah(budget.amount) })}
            </Text>
            <View style={[styles.track, { backgroundColor: colors.border }]}>
              <View style={[styles.fill, { backgroundColor: barColor, width: `${Math.min(percent, 100)}%` }]} />
            </View>
          </View>;
        })}
    </Surface>}
  </>;
}

function CategoryBreakdown({ title, categories, emptyTitle, emptyDescription }: {
  title: string; categories: CategoryTotal[]; emptyTitle: string; emptyDescription: string;
}) {
  const formatRupiah = usePrivateRupiah();
  const { colors } = useTheme();
  const { t, categoryName } = useI18n();
  const total = categories.reduce((sum, item) => sum + item.amount, 0);
  return <Surface>
    <Text style={[styles.heading, { color: colors.text }]}>{t(title)}</Text>
    {categories.length === 0 ? <EmptyState embedded icon={ChartNoAxesCombined} title={emptyTitle} description={emptyDescription} />
      : categories.map((item) => {
        const share = total > 0 ? item.amount / total : 0;
        return <View key={item.categoryId} style={styles.category}>
          <View style={styles.categoryLabels}>
            <Text style={[styles.categoryName, { color: colors.text }]}>{categoryName(item.name, Boolean(item.isDefault))}</Text>
            <Text style={[styles.caption, { color: colors.muted }]}>{Math.round(share * 100)}%</Text>
          </View>
          <Text style={[styles.caption, { color: colors.text }]}>{formatRupiah(item.amount)}</Text>
          <View style={[styles.track, { backgroundColor: colors.border }]}><View style={[styles.fill, { backgroundColor: item.color, width: `${share * 100}%` }]} /></View>
        </View>;
      })}
  </Surface>;
}

function SummaryCard({ label, value, delta, previousValue = null, positiveGood = true, unit = 'percent', colors, formatRupiah, t }: {
  label: string; value: string; delta: number | null; previousValue?: number | null; positiveGood?: boolean; unit?: 'percent' | 'points';
  colors: ReturnType<typeof useTheme>['colors']; formatRupiah: (value: number) => string;
  t: (source: string, values?: Record<string, string | number>) => string;
}) {
  const good = delta !== null && (delta >= 0) === positiveGood;
  const change = delta === null || (unit === 'percent' && (previousValue === null || previousValue === 0)) ? null
    : unit === 'points' ? `${Math.abs(delta).toFixed(1).replace('.', ',')} ${t('points')}`
      : `${Math.round(Math.abs(delta) / Math.abs(previousValue!) * 100)}%`;
  const direction = delta === null ? '' : delta > 0 ? '▲' : delta < 0 ? '▼' : '';
  return <View style={[styles.summarySurface, { backgroundColor: colors.surface, borderColor: colors.border }]}><View style={styles.summaryCard}>
    <Text style={[styles.summaryLabel, { color: colors.muted }]}>{t(label).toLocaleUpperCase()}</Text>
    <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[styles.summaryValue, { color: colors.text }]}>{value}</Text>
    {change === null ? <Text style={[styles.summaryCompare, { color: colors.muted }]}>{t('vs previous period')}</Text>
      : <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.72} style={[styles.summaryCompare, { color: good ? colors.income : colors.expense }]}>
        {delta === 0 ? t('No change') : `${direction} ${change}`} <Text style={{ color: colors.muted }}>{t('vs previous period')}</Text>
      </Text>}
  </View></View>;
}

const styles = StyleSheet.create({
  headerRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  headerCopy: { flex: 1 },
  filterButton: { width: 44, height: 44, borderWidth: 1, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  modal: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(0, 0, 0, 0.42)' },
  backdropTap: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  sheet: { maxHeight: '85%', borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, paddingTop: spacing.xl, paddingHorizontal: spacing.xl, gap: spacing.lg },
  sheetHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  sheetHeading: { flex: 1, gap: spacing.xs },
  sheetTitle: { fontSize: typography.title, fontWeight: '700' },
  closeButton: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  filterList: { flexGrow: 0 },
  filterOption: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderTopWidth: 1 },
  filterLabel: { flex: 1, fontSize: typography.body, lineHeight: 21 },
  checkbox: { width: 24, height: 24, borderWidth: 1, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  sheetActions: { flexDirection: 'row', gap: spacing.md },
  showAllButton: { minHeight: 48, flex: 1, alignItems: 'center', justifyContent: 'center' },
  doneButton: { minHeight: 48, flex: 1, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  actionText: { fontSize: typography.body, fontWeight: '700' },
  heading: { fontSize: 18, fontWeight: '700', marginBottom: spacing.sm },
  overviewGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: spacing.md },
  summarySurface: { width: '48%', minHeight: 108, borderWidth: 1, borderRadius: radius.lg, paddingHorizontal: spacing.md, paddingTop: spacing.md, paddingBottom: spacing.md },
  summaryCard: { flex: 1, justifyContent: 'center', gap: spacing.sm },
  summaryLabel: { fontSize: typography.caption, fontWeight: '700', letterSpacing: 0.35 },
  summaryValue: { fontSize: 17, fontWeight: '700', fontVariant: ['tabular-nums'] },
  summaryCompare: { fontSize: 11, lineHeight: 15, fontWeight: '600' },
  insightRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm },
  insightCopy: { flex: 1, gap: spacing.xs },
  insightLabel: { fontSize: typography.body, fontWeight: '600' },
  insightEmpty: { marginTop: spacing.sm },
  insightDivider: { borderTopWidth: 1, marginTop: spacing.md },
  highlightText: { fontSize: typography.body, lineHeight: 23, fontWeight: '600', marginBottom: spacing.sm },
  comparisonValues: { marginTop: spacing.md, marginBottom: spacing.sm },
  comparisonValue: { fontSize: 21, fontWeight: '600', fontVariant: ['tabular-nums'] },
  budgetCategory: { borderTopWidth: 1, paddingTop: spacing.md, marginTop: spacing.md, gap: spacing.sm },
  budgetCategoryHeading: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  budgetCategoryName: { flex: 1, fontSize: typography.label, fontWeight: '600' },
  budgetCategoryPercent: { fontSize: typography.label, fontWeight: '600', fontVariant: ['tabular-nums'] },
  caption: { fontSize: typography.label, lineHeight: 19 },
  legend: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.lg },
  dot: { width: 9, height: 9, borderRadius: radius.pill },
  legendText: { fontSize: typography.caption, marginRight: spacing.md },
  chart: { height: 150, flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm, marginTop: spacing.lg },
  column: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: spacing.sm },
  barPair: { height: 116, flexDirection: 'row', alignItems: 'flex-end', gap: 3 },
  bar: { width: 10, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  month: { fontSize: typography.caption },
  metric: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, marginTop: spacing.md },
  metricLabel: { flex: 1, fontSize: typography.label, lineHeight: 19 },
  value: { fontSize: typography.body, fontWeight: '600', fontVariant: ['tabular-nums'], textAlign: 'right' },
  savingsValue: { fontSize: 28, fontWeight: '600', fontVariant: ['tabular-nums'], marginBottom: spacing.xs },
  savingsRate: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 1, paddingTop: spacing.md, marginTop: spacing.lg },
  subheading: { fontSize: typography.label, fontWeight: '600', marginTop: spacing.lg, marginBottom: spacing.sm },
  savingsRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 34 },
  savingsMonth: { width: 66, fontSize: typography.caption },
  savingsTrack: { flex: 1, height: 7, borderRadius: radius.pill, overflow: 'hidden' },
  savingsFill: { height: '100%', borderRadius: radius.pill },
  savingsAmount: { width: 100, fontSize: typography.caption, fontVariant: ['tabular-nums'], textAlign: 'right' },
  category: { gap: spacing.sm, marginTop: spacing.lg },
  categoryLabels: { flexDirection: 'row', justifyContent: 'space-between' },
  categoryName: { fontSize: typography.body, fontWeight: '600' },
  track: { height: 7, borderRadius: radius.pill, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.pill },
});
