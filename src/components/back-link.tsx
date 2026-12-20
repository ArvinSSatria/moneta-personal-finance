import { router, type Href } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { Pressable, StyleSheet } from 'react-native';
import { AppText as Text } from '@/src/components/app-text';

import { spacing, typography } from '@/src/theme/tokens';
import { useI18n } from '@/src/i18n';
import { useTheme } from '@/src/theme/use-theme';

export function BackLink({ label = 'Back', translateLabel = true, fallback = '/' }: { label?: string; translateLabel?: boolean; fallback?: Href }) {
  const { colors } = useTheme();
  const { t } = useI18n();
  return (
    <Pressable accessibilityRole="button" onPress={() => router.canGoBack() ? router.back() : router.replace(fallback)} style={styles.link}>
      <ArrowLeft color={colors.primary} size={20} />
      <Text style={[styles.label, { color: colors.primary }]} numberOfLines={1}>{translateLabel ? t(label) : label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  link: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, alignSelf: 'flex-start', minHeight: 32 },
  label: { fontSize: typography.body, fontWeight: '600' },
});
