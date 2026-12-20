import { format, parseISO } from 'date-fns';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { ReceiptText, SlidersHorizontal, X } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText as Text } from '@/src/components/app-text';

import { EmptyState } from '@/src/components/empty-state';
import { AppButton, ChoiceChip, Field, InlineMessage, Input } from '@/src/components/form-controls';
import { PageHeader, Screen } from '@/src/components/screen';
import { listCategories } from '@/src/database/repositories/categories';
import { listWallets } from '@/src/database/repositories/wallets';
import { listActivityEntries, type ActivityEntry, type ActivityFilters, type ActivityType } from '@/src/database/repositories/activity';
import { activityDateRange, type PeriodFilter, type PeriodSelection } from '@/src/features/activity/activity-period';
import { DateField } from '@/src/features/transactions/date-field';
import { TransactionRow } from '@/src/features/transactions/transaction-row';
import { useI18n } from '@/src/i18n';
import { radius, spacing, typography } from '@/src/theme/tokens';
import { useTheme } from '@/src/theme/use-theme';
import type { Category, Wallet } from '@/src/types/finance';

type TypeFilter = ActivityType | 'all';
type SortFilter = NonNullable<ActivityFilters['sort']>;
type FilterSelection = PeriodSelection & { type: TypeFilter; categoryId: number; walletId: number; sort: SortFilter };
const PAGE_SIZE = 50;
const initialDate = () => format(new Date(), 'yyyy-MM-dd');
const defaultFilters = (): FilterSelection => ({ type: 'all', categoryId: 0, walletId: 0, period: 'all', sort: 'newest',
  selectedDate: initialDate(), selectedMonth: initialDate(), dateFrom: initialDate(), dateTo: initialDate() });

export default function ActivityScreen() {
  const db = useSQLiteContext();
  const routeParams = useLocalSearchParams<{ type?: string; categoryId?: string; month?: string }>();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const { t, date, categoryName } = useI18n();
  const [entries, setEntries] = useState<ActivityEntry[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [type, setType] = useState<TypeFilter>('all');
  const [categoryId, setCategoryId] = useState(0);
  const [walletId, setWalletId] = useState(0);
  const [period, setPeriod] = useState<PeriodFilter>('all');
  const [selectedDate, setSelectedDate] = useState(initialDate);
  const [selectedMonth, setSelectedMonth] = useState(initialDate);
  const [dateFrom, setDateFrom] = useState(initialDate);
  const [dateTo, setDateTo] = useState(initialDate);
  const [sort, setSort] = useState<SortFilter>('newest');
  const [draftFilters, setDraftFilters] = useState<FilterSelection>(defaultFilters);
  const [filterError, setFilterError] = useState<string | null>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const sheetOffset = useRef(new Animated.Value(760)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);
  const requestVersion = useRef(0);

  useEffect(() => {
    if (routeParams.type !== 'expense' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(routeParams.month ?? '')) return;
    const nextCategory = Number(routeParams.categoryId);
    if (!Number.isSafeInteger(nextCategory) || nextCategory <= 0) return;
    setType('expense'); setCategoryId(nextCategory);
    setPeriod('month'); setSelectedMonth(`${routeParams.month}-01`);
  }, [routeParams.type, routeParams.categoryId, routeParams.month]);

  useEffect(() => {
    if (!filterOpen) return;
    Animated.parallel([
      Animated.timing(sheetOffset, { toValue: 0, duration: 360, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }),
      Animated.timing(backdropOpacity, { toValue: 1, duration: 250, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]).start();
  }, [filterOpen, sheetOffset, backdropOpacity]);

  const openFilter = () => {
    setDraftFilters({ type, categoryId, walletId, period, sort, selectedDate, selectedMonth, dateFrom, dateTo });
    setFilterError(null);
    sheetOffset.setValue(760);
    backdropOpacity.setValue(0);
    setFilterOpen(true);
  };
  const closeFilter = () => {
    Animated.parallel([
      Animated.timing(sheetOffset, { toValue: 760, duration: 360, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }),
      Animated.timing(backdropOpacity, { toValue: 0, duration: 250, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]).start(({ finished }) => { if (finished) setFilterOpen(false); });
  };
  const applyFilter = () => {
    if (draftFilters.period === 'range' && draftFilters.dateFrom > draftFilters.dateTo) {
      setFilterError('Start date must be on or before end date.');
      return;
    }
    setType(draftFilters.type);
    setCategoryId(draftFilters.type === 'transfer' ? 0 : draftFilters.categoryId);
    setWalletId(draftFilters.walletId);
    setPeriod(draftFilters.period);
    setSelectedDate(draftFilters.selectedDate);
    setSelectedMonth(draftFilters.selectedMonth);
    setDateFrom(draftFilters.dateFrom);
    setDateTo(draftFilters.dateTo);
    setSort(draftFilters.sort);
    closeFilter();
  };

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 250);
    return () => clearTimeout(timer);
  }, [search]);

  const filters: ActivityFilters = {
    type: type === 'all' ? undefined : type,
    categoryId: categoryId || undefined,
    walletId: walletId || undefined,
    search: debouncedSearch,
    sort,
    ...activityDateRange({ period, selectedDate, selectedMonth, dateFrom, dateTo }),
  };

  useFocusEffect(useCallback(() => {
    let active = true;
    requestVersion.current += 1;
    setLoading(true);
    setLoadingMore(false);
    setLoadMoreError(null);
    setError(null);
    setEntries([]);
    Promise.all([listActivityEntries(db, { ...filters, limit: PAGE_SIZE }), listCategories(db), listWallets(db)])
      .then(([rows, nextCategories, nextWallets]) => {
        if (active) { setEntries(rows); setCategories(nextCategories); setWallets(nextWallets); setHasMore(rows.length === PAGE_SIZE); setError(null); }
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Could not load activity.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; requestVersion.current += 1; };
  // The filter primitives below intentionally define the refresh cycle.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, type, categoryId, walletId, period, selectedDate, selectedMonth, dateFrom, dateTo, sort, debouncedSearch, refresh]));

  const loadMore = async () => {
    if (loadingMore || !hasMore) return;
    const version = requestVersion.current;
    setLoadingMore(true);
    setLoadMoreError(null);
    try {
      const rows = await listActivityEntries(db, { ...filters, limit: PAGE_SIZE, offset: entries.length });
      if (version === requestVersion.current) {
        setEntries((current) => [...current, ...rows]);
        setHasMore(rows.length === PAGE_SIZE);
      }
    } catch (cause) {
      if (version === requestVersion.current) setLoadMoreError(cause instanceof Error ? cause.message : 'Could not load more activity.');
    } finally { if (version === requestVersion.current) setLoadingMore(false); }
  };

  const visibleCategories = categories.filter((category) => draftFilters.type === 'all' || category.type === draftFilters.type);
  const activeFilterCount = Number(type !== 'all') + Number(period !== 'all') + Number(categoryId !== 0) + Number(walletId !== 0) + Number(sort !== 'newest');
  const periodLabel = period === 'day' ? date(parseISO(selectedDate), 'd MMM yyyy')
    : period === 'month' ? date(parseISO(selectedMonth), 'MMMM yyyy')
    : period === 'range' ? `${date(parseISO(dateFrom), 'd MMM yyyy')} – ${date(parseISO(dateTo), 'd MMM yyyy')}`
    : period === 'today' ? t('Today') : period === 'yesterday' ? t('Yesterday')
    : period === 'this-week' ? t('This week') : period === 'last-week' ? t('Last week')
    : period === 'this-month' ? t('This month') : period === 'last-month' ? t('Last month') : null;
  return (
    <Screen>
      <PageHeader eyebrow="HISTORY" title="Activity" subtitle="Every money movement, all in one place." />
      <Input value={search} onChangeText={setSearch} placeholder="Search activity" accessibilityLabel="Search activity" />
      <View style={styles.results}>
        <View style={styles.resultsHeader}>
          <View style={styles.resultsHeading}>
            <Text style={[styles.resultsTitle, { color: colors.text }]}>{t('Entries')}</Text>
            {periodLabel && <Text numberOfLines={1} style={[styles.periodSummary, { color: colors.muted }]}>{periodLabel}</Text>}
          </View>
          <Pressable onPress={openFilter} accessibilityRole="button" accessibilityLabel={t('Filter & sort')}
            style={[styles.filterButton, { backgroundColor: activeFilterCount ? colors.softPrimary : colors.surface,
              borderColor: activeFilterCount ? colors.primary : colors.border }]}>
            <SlidersHorizontal color={colors.primary} size={17} />
            <Text style={[styles.filterButtonText, { color: colors.primary }]}>{t('Filter & sort')}</Text>
            {activeFilterCount > 0 && <View style={[styles.filterBadge, { backgroundColor: colors.primary }]}>
              <Text style={[styles.filterBadgeText, { color: colors.surface }]}>{activeFilterCount}</Text>
            </View>}
          </Pressable>
        </View>
        {loading ? <InlineMessage message="Loading transactions…" /> : error ? <>
          <InlineMessage message={error} danger />
          <AppButton title="Try again" onPress={() => setRefresh((value) => value + 1)} secondary />
        </> : entries.length === 0 ? (
          <EmptyState icon={ReceiptText} title="No entries found" description="Try another filter, or add your first entry." />
        ) : entries.map((entry, index) => (
          <View key={`${entry.kind}-${entry.id}`} style={styles.resultItem}>
            {(sort === 'newest' || sort === 'oldest') && (index === 0 || entries[index - 1].date !== entry.date) ? (
              <Text style={[styles.dateHeading, { color: colors.muted }]}>{date(parseISO(entry.date), 'EEEE, d MMMM yyyy')}</Text>
            ) : null}
            <TransactionRow entry={entry} />
          </View>
        ))}
        {loadMoreError && !loading ? <InlineMessage message={loadMoreError} danger /> : null}
        {hasMore && !loading && !error ? <AppButton title="Load more" onPress={loadMore} loading={loadingMore} secondary /> : null}
        {!loading && !error && entries.length === 0 ? <AppButton title="Add transaction" onPress={() => router.push('/add')} secondary /> : null}
      </View>
      <Modal visible={filterOpen} transparent animationType="none" onRequestClose={closeFilter}>
        <View style={styles.modal}>
          <Animated.View style={[styles.backdrop, { opacity: backdropOpacity }]} />
          <Pressable style={styles.backdropTap} onPress={closeFilter} accessibilityLabel={t('Close')} />
          <Animated.View style={[styles.sheet, { backgroundColor: colors.surface,
            paddingBottom: Math.max(insets.bottom, spacing.lg), transform: [{ translateY: sheetOffset }] }]}>
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: colors.text }]}>{t('Filter & sort')}</Text>
              <Pressable onPress={closeFilter} accessibilityRole="button" accessibilityLabel={t('Close')} style={styles.closeButton}>
                <X color={colors.text} size={20} />
              </Pressable>
            </View>
            <ScrollView style={styles.filterList} contentContainerStyle={styles.filterListContent} keyboardShouldPersistTaps="handled">
              <View style={styles.filterBlock}>
                <Text style={[styles.filterLabel, { color: colors.text }]}>{t('Type')}</Text>
                <View style={styles.choices}>{(['all', 'expense', 'income', 'transfer'] as const).map((option) =>
                  <ChoiceChip key={option} label={option === 'all' ? 'All' : option === 'expense' ? 'Expense' : option === 'income' ? 'Income' : 'Transfer'}
                    selected={draftFilters.type === option} onPress={() => setDraftFilters((current) => ({ ...current, type: option, categoryId: 0 }))} />)}</View>
              </View>
              <View style={styles.filterBlock}>
                <Text style={[styles.filterLabel, { color: colors.text }]}>{t('Period')}</Text>
                <View style={styles.choices}>
                  <ChoiceChip label="All time" selected={draftFilters.period === 'all'} onPress={() => setDraftFilters((current) => ({ ...current, period: 'all' }))} />
                  <ChoiceChip label="Today" selected={draftFilters.period === 'today'} onPress={() => setDraftFilters((current) => ({ ...current, period: 'today' }))} />
                  <ChoiceChip label="Yesterday" selected={draftFilters.period === 'yesterday'} onPress={() => setDraftFilters((current) => ({ ...current, period: 'yesterday' }))} />
                  <ChoiceChip label="This week" selected={draftFilters.period === 'this-week'} onPress={() => setDraftFilters((current) => ({ ...current, period: 'this-week' }))} />
                  <ChoiceChip label="Last week" selected={draftFilters.period === 'last-week'} onPress={() => setDraftFilters((current) => ({ ...current, period: 'last-week' }))} />
                  <ChoiceChip label="This month" selected={draftFilters.period === 'this-month'} onPress={() => setDraftFilters((current) => ({ ...current, period: 'this-month' }))} />
                  <ChoiceChip label="Last month" selected={draftFilters.period === 'last-month'} onPress={() => setDraftFilters((current) => ({ ...current, period: 'last-month' }))} />
                  <ChoiceChip label="Specific day" selected={draftFilters.period === 'day'} onPress={() => setDraftFilters((current) => ({ ...current, period: 'day' }))} />
                  <ChoiceChip label="Specific month" selected={draftFilters.period === 'month'} onPress={() => setDraftFilters((current) => ({ ...current, period: 'month' }))} />
                  <ChoiceChip label="Date range" selected={draftFilters.period === 'range'} onPress={() => setDraftFilters((current) => ({ ...current, period: 'range' }))} />
                </View>
                {draftFilters.period === 'day' && <Field label="Choose date">
                  <DateField value={draftFilters.selectedDate} onChange={(selectedDate) => setDraftFilters((current) => ({ ...current, selectedDate }))} />
                </Field>}
                {draftFilters.period === 'month' && <Field label="Choose month">
                  <DateField value={draftFilters.selectedMonth} onChange={(selectedMonth) => setDraftFilters((current) => ({ ...current, selectedMonth }))} />
                  <Text style={[styles.dateHint, { color: colors.muted }]}>{t('Choose any day in the month you want to view.')}</Text>
                </Field>}
                {draftFilters.period === 'range' && <>
                  <Field label="Start date"><DateField value={draftFilters.dateFrom} onChange={(dateFrom) => {
                    setDraftFilters((current) => ({ ...current, dateFrom })); setFilterError(null);
                  }} /></Field>
                  <Field label="End date"><DateField value={draftFilters.dateTo} onChange={(dateTo) => {
                    setDraftFilters((current) => ({ ...current, dateTo })); setFilterError(null);
                  }} /></Field>
                  {filterError && <InlineMessage message={filterError} danger />}
                </>}
              </View>
              <View style={styles.filterBlock}>
                <Text style={[styles.filterLabel, { color: colors.text }]}>{t('Wallet')}</Text>
                <View style={styles.choices}>
                  <ChoiceChip label="All wallets" selected={draftFilters.walletId === 0}
                    onPress={() => setDraftFilters((current) => ({ ...current, walletId: 0 }))} />
                  {wallets.map((wallet) => <ChoiceChip key={wallet.id} label={wallet.name} translateLabel={false}
                    selected={draftFilters.walletId === wallet.id}
                    onPress={() => setDraftFilters((current) => ({ ...current, walletId: wallet.id }))} />)}
                </View>
              </View>
              {draftFilters.type !== 'transfer' && <View style={styles.filterBlock}>
                <Text style={[styles.filterLabel, { color: colors.text }]}>{t('Category')}</Text>
                <View style={styles.choices}>
                  <ChoiceChip label="All categories" selected={draftFilters.categoryId === 0} onPress={() => setDraftFilters((current) => ({ ...current, categoryId: 0 }))} />
                  {visibleCategories.map((category) => <ChoiceChip key={category.id} label={categoryName(category.name, Boolean(category.is_default))} translateLabel={false}
                    selected={draftFilters.categoryId === category.id} onPress={() => setDraftFilters((current) => ({ ...current, categoryId: category.id }))} />)}
                </View>
              </View>}
              <View style={styles.filterBlock}>
                <Text style={[styles.filterLabel, { color: colors.text }]}>{t('Sort')}</Text>
                <View style={styles.choices}>
                  <ChoiceChip label="Newest" selected={draftFilters.sort === 'newest'} onPress={() => setDraftFilters((current) => ({ ...current, sort: 'newest' }))} />
                  <ChoiceChip label="Oldest" selected={draftFilters.sort === 'oldest'} onPress={() => setDraftFilters((current) => ({ ...current, sort: 'oldest' }))} />
                  <ChoiceChip label="Highest" selected={draftFilters.sort === 'highest'} onPress={() => setDraftFilters((current) => ({ ...current, sort: 'highest' }))} />
                  <ChoiceChip label="Lowest" selected={draftFilters.sort === 'lowest'} onPress={() => setDraftFilters((current) => ({ ...current, sort: 'lowest' }))} />
                </View>
              </View>
            </ScrollView>
            <View style={styles.sheetActions}>
              <Pressable onPress={() => { setDraftFilters(defaultFilters()); setFilterError(null); }}
                accessibilityRole="button" style={[styles.resetButton, { borderColor: colors.border }]}>
                <Text style={[styles.actionText, { color: colors.primary }]}>{t('Reset filters')}</Text>
              </Pressable>
              <Pressable onPress={applyFilter} accessibilityRole="button" style={[styles.applyButton, { backgroundColor: colors.primary }]}>
                <Text style={[styles.actionText, { color: colors.surface }]}>{t('Show entries')}</Text>
              </Pressable>
            </View>
          </Animated.View>
        </View>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  filterBlock: { gap: spacing.sm },
  filterLabel: { fontSize: typography.label, fontWeight: '700' },
  dateHint: { fontSize: typography.caption, lineHeight: 18 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  results: { gap: spacing.md },
  resultsHeader: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  resultsHeading: { flex: 1, minWidth: 0, gap: 2 },
  resultsTitle: { fontSize: 19, fontWeight: '700' },
  periodSummary: { fontSize: typography.caption },
  filterButton: { minHeight: 40, borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: spacing.md,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs },
  filterButtonText: { fontSize: typography.label, fontWeight: '700' },
  filterBadge: { width: 19, height: 19, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  filterBadgeText: { fontSize: 11, fontWeight: '700' },
  resultItem: { gap: spacing.sm },
  dateHeading: { fontSize: typography.label, fontWeight: '700', marginTop: spacing.sm },
  modal: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(0, 0, 0, 0.42)' },
  backdropTap: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  sheet: { maxHeight: '85%', borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg,
    paddingTop: spacing.xl, paddingHorizontal: spacing.xl, gap: spacing.lg },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sheetTitle: { fontSize: typography.title, fontWeight: '700' },
  closeButton: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  filterList: { flexShrink: 1 },
  filterListContent: { gap: spacing.lg, paddingBottom: spacing.sm },
  sheetActions: { flexDirection: 'row', gap: spacing.md },
  resetButton: { minHeight: 48, flex: 1, borderWidth: 1, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  applyButton: { minHeight: 48, flex: 1, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  actionText: { fontSize: typography.label, fontWeight: '700' },
});
