import { format } from 'date-fns';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/src/components/app-text';

import { BackLink } from '@/src/components/back-link';
import { AppButton, ChoiceChip, Field, InlineMessage, MoneyInput } from '@/src/components/form-controls';
import { MonthSelector } from '@/src/components/month-selector';
import { PageHeader, Screen, Surface } from '@/src/components/screen';
import { deleteBudget, listBudgetUsage, setBudget, type BudgetUsage } from '@/src/database/repositories/budgets';
import { listCategories } from '@/src/database/repositories/categories';
import { useI18n } from '@/src/i18n';
import { radius, spacing, typography } from '@/src/theme/tokens';
import { useTheme } from '@/src/theme/use-theme';
import type { Category } from '@/src/types/finance';
import { parseRupiahInput } from '@/src/utils/money';
import { usePrivateRupiah } from '@/src/utils/use-private-rupiah';

export default function BudgetsScreen() {
  const formatRupiah = usePrivateRupiah();
  const db = useSQLiteContext();
  const { colors } = useTheme();
  const { t, categoryName } = useI18n();
  const [month, setMonth] = useState(() => format(new Date(), 'yyyy-MM'));
  const [categories, setCategories] = useState<Category[]>([]);
  const [budgets, setBudgets] = useState<BudgetUsage[]>([]);
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [amountText, setAmountText] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);

  useFocusEffect(useCallback(() => {
    let active = true;
    setLoading(true);
    setError(null);
    Promise.all([listCategories(db, 'expense'), listBudgetUsage(db, month)])
      .then(([nextCategories, nextBudgets]) => {
        if (active) { setCategories(nextCategories); setBudgets(nextBudgets); }
      })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load budgets.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [db, month, refresh]));

  const selectCategory = (id: number) => {
    setCategoryId(id);
    setAmountText(String(budgets.find((budget) => budget.category_id === id)?.amount ?? ''));
    setFormError(null);
  };

  const save = async () => {
    const amount = parseRupiahInput(amountText);
    if (!categoryId) { setFormError('Choose an expense category.'); return; }
    if (amount === null || amount <= 0) { setFormError('Enter a positive whole number in Rupiah.'); return; }
    setSaving(true);
    setFormError(null);
    try {
      await setBudget(db, categoryId, month, amount);
      setCategoryId(null);
      setAmountText('');
      setRefresh((value) => value + 1);
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : 'Could not save budget.');
    } finally { setSaving(false); }
  };

  const confirmDelete = (budget: BudgetUsage) => Alert.alert(t('Delete budget?'), t('Delete the {category} budget for this month?', { category: categoryName(budget.category_name, Boolean(budget.category_is_default)) }), [
    { text: t('Cancel'), style: 'cancel' },
    { text: t('Delete'), style: 'destructive', onPress: async () => {
      try {
        await deleteBudget(db, budget.id);
        if (categoryId === budget.category_id) { setCategoryId(null); setAmountText(''); }
        setRefresh((value) => value + 1);
      } catch (cause) { Alert.alert(t('Could not delete budget'), cause instanceof Error ? t(cause.message) : t('Please try again.')); }
    } },
  ]);

  const totalLimit = budgets.reduce((sum, budget) => sum + budget.amount, 0);
  const totalSpent = budgets.reduce((sum, budget) => sum + budget.spent, 0);

  return (
    <Screen>
      <BackLink />
      <PageHeader eyebrow="PLAN" title="Monthly budgets" subtitle="Set a spending limit for each expense category." />
      <MonthSelector month={month} onChange={(next) => { setMonth(next); setCategoryId(null); setAmountText(''); setFormError(null); }} />
      {loading ? <InlineMessage message="Loading budgets…" /> : error ? <>
        <InlineMessage message={error} danger />
        <AppButton title="Try again" onPress={() => setRefresh((value) => value + 1)} secondary />
      </> : <>
        {budgets.length > 0 ? <Surface>
          <Text style={[styles.heading, { color: colors.text }]}>{t('Budgeted categories')}</Text>
          <Text style={[styles.summary, { color: colors.muted }]}>{t('{spent} spent of {limit} planned', { spent: formatRupiah(totalSpent), limit: formatRupiah(totalLimit) })}</Text>
          {budgets.map((budget) => {
            const ratio = budget.spent / budget.amount;
            const over = ratio > 1;
            return <View key={budget.id} style={[styles.budget, { borderTopColor: colors.border }]}>
              <View style={styles.row}>
                <Text style={[styles.name, { color: colors.text }]}>{categoryName(budget.category_name, Boolean(budget.category_is_default))}</Text>
                <Text style={[styles.percent, { color: over ? colors.expense : colors.muted }]}>{Math.round(ratio * 100)}%</Text>
              </View>
              <Text style={[styles.summary, { color: colors.muted }]}>{t('{spent} of {limit}', { spent: formatRupiah(budget.spent), limit: formatRupiah(budget.amount) })}</Text>
              <View style={[styles.track, { backgroundColor: colors.border }]}><View style={[styles.fill, { backgroundColor: over ? colors.expense : colors.primary, width: `${Math.min(ratio * 100, 100)}%` }]} /></View>
              <View style={styles.actions}>
                <Pressable onPress={() => selectCategory(budget.category_id)} accessibilityRole="button"><Text style={[styles.action, { color: colors.primary }]}>{t('Edit')}</Text></Pressable>
                <Pressable onPress={() => confirmDelete(budget)} accessibilityRole="button"><Text style={[styles.action, { color: colors.expense }]}>{t('Delete')}</Text></Pressable>
              </View>
            </View>;
          })}
        </Surface> : <InlineMessage message="No budgets for this month yet. Choose a category below to create one." />}

        <Surface>
          <Text style={[styles.heading, { color: colors.text }]}>{t(categoryId && budgets.some((budget) => budget.category_id === categoryId) ? 'Edit budget' : 'Set a budget')}</Text>
          <Field label="Expense category">
            <View style={styles.chips}>{categories.map((category) => <ChoiceChip key={category.id} label={categoryName(category.name, Boolean(category.is_default))} translateLabel={false} selected={category.id === categoryId} onPress={() => selectCategory(category.id)} />)}</View>
          </Field>
          <View style={styles.fieldGap}>
            <Field label="Monthly limit (IDR)">
              <MoneyInput value={amountText} onChangeText={setAmountText} accessibilityLabel="Monthly budget in Rupiah" />
            </Field>
          </View>
          {formError ? <View style={styles.fieldGap}><InlineMessage message={formError} danger /></View> : null}
          <View style={styles.fieldGap}><AppButton title="Save budget" onPress={save} loading={saving} /></View>
        </Surface>
      </>}
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 18, fontWeight: '700', marginBottom: spacing.sm },
  summary: { fontSize: typography.label, lineHeight: 20 },
  budget: { borderTopWidth: 1, marginTop: spacing.lg, paddingTop: spacing.lg, gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  name: { fontSize: typography.body, fontWeight: '700' },
  percent: { fontSize: typography.label, fontWeight: '600', fontVariant: ['tabular-nums'] },
  track: { height: 8, borderRadius: radius.pill, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.pill },
  actions: { flexDirection: 'row', gap: spacing.lg, marginTop: spacing.xs },
  action: { fontSize: typography.label, fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  fieldGap: { marginTop: spacing.lg },
});
