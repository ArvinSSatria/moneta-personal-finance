import type { LucideIcon } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/src/components/app-text';

import { Surface } from '@/src/components/screen';
import { useI18n } from '@/src/i18n';
import { radius, spacing, typography } from '@/src/theme/tokens';
import { useTheme } from '@/src/theme/use-theme';

export function EmptyState({ icon: Icon, title, description, embedded = false }: { icon: LucideIcon; title: string; description: string; embedded?: boolean }) {
  const { colors } = useTheme();
  const { t } = useI18n();
  const content = (
    <View style={styles.container}>
        <View style={[styles.icon, { backgroundColor: colors.softPrimary }]}><Icon color={colors.primary} size={26} strokeWidth={1.8} /></View>
        <Text style={[styles.title, { color: colors.text }]}>{t(title)}</Text>
        <Text style={[styles.description, { color: colors.muted }]}>{t(description)}</Text>
    </View>
  );
  return embedded ? content : <Surface>{content}</Surface>;
}

const styles = StyleSheet.create({
  container: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm },
  icon: { width: 56, height: 56, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 18, fontWeight: '700', textAlign: 'center' },
  description: { fontSize: typography.body, lineHeight: 22, textAlign: 'center' },
});
