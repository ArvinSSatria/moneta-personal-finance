import type { PropsWithChildren, ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { AppText as Text } from '@/src/components/app-text';
import { fontFamilies } from '@/src/theme/fonts';
import type { TextInputProps } from 'react-native';

import { useI18n } from '@/src/i18n';
import { radius, spacing, typography } from '@/src/theme/tokens';
import { useTheme } from '@/src/theme/use-theme';
import { formatRupiahInput, normalizeRupiahInput } from '@/src/utils/money';

export function Field({ label, error, children }: PropsWithChildren<{ label: string; error?: string }>) {
  const { colors } = useTheme();
  const { t } = useI18n();
  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: colors.text }]}>{t(label)}</Text>
      {children}
      {error ? <Text style={[styles.error, { color: colors.expense }]}>{t(error)}</Text> : null}
    </View>
  );
}

export function Input(props: TextInputProps) {
  const { colors } = useTheme();
  const { t } = useI18n();
  return (
    <TextInput
      {...props}
      placeholder={props.placeholder ? t(props.placeholder) : undefined}
      accessibilityLabel={props.accessibilityLabel ? t(props.accessibilityLabel) : undefined}
      placeholderTextColor={colors.muted}
      selectionColor={colors.primary}
      style={[styles.input, { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border }, props.style, { fontFamily: fontFamilies.regular }]}
    />
  );
}

export function MoneyInput({ value, onChangeText, allowNegative = false, ...props }: TextInputProps & { value: string; onChangeText: (value: string) => void; allowNegative?: boolean }) {
  return <Input {...props} value={formatRupiahInput(value)}
    onChangeText={(text) => onChangeText(normalizeRupiahInput(text, allowNegative))}
    keyboardType={allowNegative ? 'numbers-and-punctuation' : 'number-pad'} placeholder="Rp0" />;
}

export function ChoiceChip({ label, selected, onPress, translateLabel = true, leading }: { label: string; selected: boolean; onPress: () => void; translateLabel?: boolean; leading?: ReactNode }) {
  const { colors } = useTheme();
  const { t } = useI18n();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress}
      style={[styles.chip, { backgroundColor: selected ? colors.softPrimary : colors.surface, borderColor: selected ? colors.primary : colors.border }]}>
      {leading}
      <Text style={[styles.chipText, { color: selected ? colors.primary : colors.text }]}>{translateLabel ? t(label) : label}</Text>
    </Pressable>
  );
}

export function AppButton({ title, onPress, disabled, loading, secondary }: {
  title: string; onPress: () => void; disabled?: boolean; loading?: boolean; secondary?: boolean;
}) {
  const { colors, scheme } = useTheme();
  const { t } = useI18n();
  const primaryText = scheme === 'dark' ? '#101923' : '#FFFFFF';
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: disabled || loading }} disabled={disabled || loading}
      onPress={onPress} style={[styles.button, { backgroundColor: secondary ? colors.surface : colors.primary, borderColor: secondary ? colors.border : colors.primary, opacity: disabled ? 0.5 : 1 }]}>
      {loading ? <ActivityIndicator color={secondary ? colors.primary : primaryText} /> : <Text style={[styles.buttonText, { color: secondary ? colors.primary : primaryText }]}>{t(title)}</Text>}
    </Pressable>
  );
}

export function InlineMessage({ message, danger = false }: { message: string; danger?: boolean }) {
  const { colors } = useTheme();
  const { t } = useI18n();
  return <Text style={[styles.message, { color: danger ? colors.expense : colors.muted }]}>{t(message)}</Text>;
}

const styles = StyleSheet.create({
  field: { gap: spacing.sm },
  label: { fontSize: typography.label, fontWeight: '700' },
  error: { fontSize: typography.caption, lineHeight: 18 },
  input: { borderWidth: 1, borderRadius: radius.md, minHeight: 52, paddingHorizontal: spacing.lg, fontSize: typography.body },
  chip: { borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  chipText: { fontSize: typography.label, fontWeight: '600' },
  button: { minHeight: 54, borderWidth: 1, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.lg },
  buttonText: { fontSize: typography.body, fontWeight: '700' },
  message: { fontSize: typography.label, lineHeight: 20 },
});
