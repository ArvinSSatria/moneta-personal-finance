import { zodResolver } from '@hookform/resolvers/zod';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText as Text } from '@/src/components/app-text';
import { AppButton, ChoiceChip, Field, InlineMessage, Input } from '@/src/components/form-controls';
import { createCategory, getCategory, updateCategory } from '@/src/database/repositories/categories';
import { CategoryIcon } from '@/src/features/categories/category-icon';
import { categoryColors, categoryIcons, categorySchema, type CategoryFormValues } from '@/src/features/categories/category-schema';
import { useI18n } from '@/src/i18n';
import { radius, spacing, typography } from '@/src/theme/tokens';
import { useTheme } from '@/src/theme/use-theme';

const iconLabels: Record<typeof categoryIcons[number], [string, string]> = {
  Tag: ['Umum', 'General'], Utensils: ['Makanan', 'Food'], CarFront: ['Kendaraan', 'Vehicle'],
  ShoppingBag: ['Belanja', 'Shopping'], HeartPulse: ['Kesehatan', 'Health'], Gift: ['Hadiah', 'Gift'],
  BriefcaseBusiness: ['Pekerjaan', 'Work'], Store: ['Usaha', 'Business'], TrendingUp: ['Investasi', 'Investment'],
  CircleDollarSign: ['Uang', 'Money'], Receipt: ['Tagihan', 'Bills'], Clapperboard: ['Hiburan', 'Entertainment'],
  GraduationCap: ['Pendidikan', 'Education'], Sparkles: ['Perawatan', 'Care'], Ellipsis: ['Lainnya', 'Other'],
  Home: ['Rumah', 'Home'], Coffee: ['Kopi', 'Coffee'], Plane: ['Perjalanan', 'Travel'],
  Gamepad2: ['Permainan', 'Games'], Baby: ['Anak', 'Child'], PawPrint: ['Hewan', 'Pets'],
  Fuel: ['BBM', 'Fuel'], Shirt: ['Pakaian', 'Clothing'], BookOpen: ['Buku', 'Books'], Wallet: ['Dompet', 'Wallet'],
};

export function CategoryForm({ categoryId, onSaved }: { categoryId?: number; onSaved: () => void }) {
  const db = useSQLiteContext();
  const { colors } = useTheme();
  const { language } = useI18n();
  const [loading, setLoading] = useState(Boolean(categoryId));
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const { control, handleSubmit, reset, watch, setValue, formState: { errors, isSubmitting } } = useForm<CategoryFormValues>({
    resolver: zodResolver(categorySchema),
    defaultValues: { name: '', type: 'expense', icon: 'Tag', color: '#5385A5' },
  });
  const type = watch('type');
  const icon = watch('icon');
  const color = watch('color');

  useEffect(() => {
    if (!categoryId) return;
    let active = true;
    getCategory(db, categoryId).then((category) => {
      if (!active) return;
      if (!category || category.is_default) { setLoadError('Custom category not found.'); return; }
      reset({ name: category.name, type: category.type,
        icon: categoryIcons.includes(category.icon as typeof categoryIcons[number]) ? category.icon as typeof categoryIcons[number] : 'Tag',
        color: categoryColors.some((item) => item.value === category.color) ? category.color : '#5385A5' });
    }).catch((cause: unknown) => {
      if (active) setLoadError(cause instanceof Error ? cause.message : 'Could not load category.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [db, categoryId, reset]);

  const save = handleSubmit(async (values) => {
    setSaveError(null);
    try {
      if (categoryId) await updateCategory(db, categoryId, { name: values.name, icon: values.icon, color: values.color });
      else await createCategory(db, values);
      onSaved();
    } catch (cause) {
      setSaveError(cause instanceof Error ? cause.message : 'Could not save category.');
    }
  });

  if (loading) return <InlineMessage message="Loading category…" />;
  if (loadError) return <InlineMessage message={loadError} danger />;
  return (
    <View style={styles.form}>
      <Field label="Category name" error={errors.name?.message}>
        <Controller control={control} name="name" render={({ field: { onChange, onBlur, value } }) => (
          <Input value={value} onBlur={onBlur} onChangeText={onChange} placeholder="e.g. Hobbies" maxLength={40} accessibilityLabel="Category name" />
        )} />
      </Field>
      <Field label="Type" error={errors.type?.message}>
        <View style={styles.choices}>
          <ChoiceChip label="Expense" selected={type === 'expense'} onPress={() => { if (!categoryId) setValue('type', 'expense'); }} />
          <ChoiceChip label="Income" selected={type === 'income'} onPress={() => { if (!categoryId) setValue('type', 'income'); }} />
        </View>
        {categoryId ? <InlineMessage message="Type cannot be changed after creation." /> : null}
      </Field>
      <Field label="Icon" error={errors.icon?.message}>
        <View style={styles.iconChoices}>{categoryIcons.map((option) => {
          const selected = icon === option;
          const label = iconLabels[option][language === 'id' ? 0 : 1];
          return <Pressable key={option} accessibilityRole="button" accessibilityLabel={label}
            accessibilityState={{ selected }} onPress={() => setValue('icon', option)}
            style={[styles.iconChoice, { borderColor: selected ? colors.primary : colors.border, backgroundColor: selected ? colors.softPrimary : colors.surface }]}>
            <CategoryIcon name={option} color={selected ? colors.primary : colors.muted} size={22} />
            <Text numberOfLines={1} style={[styles.iconLabel, { color: selected ? colors.primary : colors.text }]}>{label}</Text>
          </Pressable>;
        })}</View>
      </Field>
      <Field label="Color" error={errors.color?.message}>
        <View style={styles.choices}>{categoryColors.map((option) => <ChoiceChip key={option.value} label={option.name} selected={color === option.value} onPress={() => setValue('color', option.value)} />)}</View>
      </Field>
      {saveError ? <InlineMessage message={saveError} danger /> : null}
      <AppButton title={categoryId ? 'Save category' : 'Create category'} onPress={save} loading={isSubmitting} />
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: spacing.lg }, choices: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  iconChoices: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  iconChoice: { width: 78, minHeight: 66, borderWidth: 1, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', gap: spacing.xs, padding: spacing.xs },
  iconLabel: { fontSize: typography.caption, textAlign: 'center' },
});
