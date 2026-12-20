import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/src/components/app-text';

import { BackLink } from '@/src/components/back-link';
import { AppButton, InlineMessage } from '@/src/components/form-controls';
import { PageHeader, Screen, Surface } from '@/src/components/screen';
import { deleteCustomCategory, listCategories } from '@/src/database/repositories/categories';
import { CategoryIcon } from '@/src/features/categories/category-icon';
import { useI18n } from '@/src/i18n';
import { radius, spacing, typography } from '@/src/theme/tokens';
import { useTheme } from '@/src/theme/use-theme';
import type { Category, TransactionType } from '@/src/types/finance';

export default function CategoriesScreen() {
  const db = useSQLiteContext();
  const { colors } = useTheme();
  const { t, categoryName } = useI18n();
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);

  useFocusEffect(useCallback(() => {
    let active = true;
    setLoading(true);
    listCategories(db).then((rows) => { if (active) { setCategories(rows); setError(null); } })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load categories.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [db, refresh]));

  const confirmDelete = (category: Category) => Alert.alert(t('Delete category?'), t('Delete {name}? Categories used by transactions, budgets, credit purchases, or bills cannot be deleted.', { name: category.name }), [
    { text: t('Cancel'), style: 'cancel' },
    { text: t('Delete'), style: 'destructive', onPress: async () => {
      try { await deleteCustomCategory(db, category.id); setRefresh((value) => value + 1); }
      catch { Alert.alert(t('Cannot delete category'), t('This category is used by transactions, budgets, credit purchases, or bills.')); }
    } },
  ]);

  const section = (type: TransactionType, title: string) => (
    <View style={styles.section}>
      <Text style={[styles.heading, { color: colors.text }]}>{t(title)}</Text>
      {categories.filter((category) => category.type === type).map((category) => (
        <Surface key={category.id}>
          <View style={styles.row}>
            <View style={[styles.marker, { backgroundColor: `${category.color}1F` }]}>
              <CategoryIcon name={category.icon} color={category.color} />
            </View>
            <View style={styles.info}>
              <Text style={[styles.name, { color: colors.text }]}>{categoryName(category.name, Boolean(category.is_default))}</Text>
              <Text style={[styles.kind, { color: colors.muted }]}>{t(category.is_default ? 'Built in' : 'Custom')}</Text>
            </View>
            {!category.is_default ? <View style={styles.actions}>
              <Pressable onPress={() => router.push({ pathname: '/categories/[id]/edit', params: { id: String(category.id) } })} accessibilityRole="button"><Text style={[styles.action, { color: colors.primary }]}>{t('Edit')}</Text></Pressable>
              <Pressable onPress={() => confirmDelete(category)} accessibilityRole="button"><Text style={[styles.action, { color: colors.expense }]}>{t('Delete')}</Text></Pressable>
            </View> : null}
          </View>
        </Surface>
      ))}
    </View>
  );

  return (
    <Screen>
      <BackLink label="Profile" />
      <PageHeader eyebrow="ORGANIZE" title="Categories" subtitle="Use built-in categories or create your own." />
      <AppButton title="Add category" onPress={() => router.push('/categories/new')} />
      {loading ? <InlineMessage message="Loading categories…" /> : error ? <InlineMessage message={error} danger /> : <>
        {section('expense', 'Expenses')}
        {section('income', 'Income')}
      </>}
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.md },
  heading: { fontSize: 19, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  marker: { width: 38, height: 38, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  info: { flex: 1, gap: spacing.xs },
  name: { fontSize: typography.body, fontWeight: '700' },
  kind: { fontSize: typography.caption },
  actions: { flexDirection: 'row', gap: spacing.md },
  action: { fontSize: typography.label, fontWeight: '700' },
});
