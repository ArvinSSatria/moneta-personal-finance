import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/src/components/app-text';

import { Surface } from '@/src/components/screen';
import { listCategories } from '@/src/database/repositories/categories';
import { listWallets } from '@/src/database/repositories/wallets';
import { useI18n } from '@/src/i18n';
import { spacing, typography } from '@/src/theme/tokens';
import { useTheme } from '@/src/theme/use-theme';

type Summary = { categories: number; wallets: number };

export function DatabaseSummary() {
  const db = useSQLiteContext();
  const { colors } = useTheme();
  const { t } = useI18n();
  const [summary, setSummary] = useState<Summary | null>(null);
  const [error, setError] = useState(false);

  useFocusEffect(useCallback(() => {
    let active = true;
    Promise.all([listCategories(db), listWallets(db)])
      .then(([categories, wallets]) => {
        if (active) { setSummary({ categories: categories.length, wallets: wallets.length }); setError(false); }
      })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [db]));

  return (
    <Surface>
      <View style={styles.content}>
        <Text style={[styles.heading, { color: colors.text }]}>{t('Local storage')}</Text>
        <Text style={[styles.description, { color: colors.muted }]}>{t('Financial data stays on this device.')}</Text>
        <View style={[styles.divider, { backgroundColor: colors.border }]} />
        <Text style={[styles.detail, { color: error ? colors.expense : colors.text }]}>
          {error ? t('Could not read local data.') : summary ? t('{categories} categories ready · {wallets} wallets', summary) : t('Checking local data…')}
        </Text>
      </View>
    </Surface>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.sm },
  heading: { fontSize: 16, fontWeight: '700' },
  description: { fontSize: typography.body, lineHeight: 22 },
  divider: { height: 1, marginVertical: spacing.xs },
  detail: { fontSize: typography.label, fontWeight: '600' },
});
