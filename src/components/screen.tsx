import type { PropsWithChildren, RefObject } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { AppText as Text } from '@/src/components/app-text';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useI18n } from '@/src/i18n';
import { useTheme } from '@/src/theme/use-theme';
import { radius, spacing, typography } from '@/src/theme/tokens';

export function Screen({ children, scrollRef }: PropsWithChildren<{ scrollRef?: RefObject<ScrollViewInstance | null> }>) {
  const { colors } = useTheme();
  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.safe}>
        <ScrollView ref={scrollRef} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function PageHeader({ eyebrow, title, subtitle }: { eyebrow: string; title: string; subtitle?: string }) {
  const { colors } = useTheme();
  const { t } = useI18n();
  return (
    <View style={styles.header}>
      <Text style={[styles.eyebrow, { color: colors.primary }]}>{t(eyebrow).toUpperCase()}</Text>
      <Text style={[styles.title, { color: colors.text }]}>{t(title)}</Text>
      {subtitle ? <Text style={[styles.subtitle, { color: colors.muted }]}>{t(subtitle)}</Text> : null}
    </View>
  );
}

export function Surface({ children, compact = false }: PropsWithChildren<{ compact?: boolean }>) {
  const { colors } = useTheme();
  return <View style={[styles.surface, compact && styles.compactSurface, { backgroundColor: colors.surface, borderColor: colors.border }]}>{children}</View>;
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { paddingHorizontal: spacing.xl, paddingTop: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.lg },
  header: { gap: spacing.sm },
  eyebrow: { fontSize: typography.caption, fontWeight: '700', letterSpacing: 1.4 },
  title: { fontSize: typography.display, fontWeight: '700', letterSpacing: -0.5, lineHeight: 36 },
  subtitle: { fontSize: typography.body, lineHeight: 22 },
  surface: { borderWidth: 1, borderRadius: radius.lg, padding: spacing.lg },
  compactSurface: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
});
