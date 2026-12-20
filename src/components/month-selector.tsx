import { addMonths, format, parseISO } from 'date-fns';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/src/components/app-text';

import { radius, spacing, typography } from '@/src/theme/tokens';
import { useI18n } from '@/src/i18n';
import { useTheme } from '@/src/theme/use-theme';

export function MonthSelector({ month, onChange, detail }: { month: string; onChange: (month: string) => void; detail?: string }) {
  const { colors } = useTheme();
  const { date, t } = useI18n();
  const move = (offset: number) => onChange(format(addMonths(parseISO(`${month}-01`), offset), 'yyyy-MM'));
  return (
    <View style={styles.row}>
      <Pressable onPress={() => move(-1)} accessibilityRole="button" accessibilityLabel={t('Previous month')} style={[styles.button, { borderColor: colors.border }]}>
        <ChevronLeft color={colors.text} size={21} />
      </Pressable>
      <View style={styles.copy}>
        <Text style={[styles.label, { color: colors.text }]}>{date(parseISO(`${month}-01`), 'MMMM yyyy')}</Text>
        {detail ? <Text style={[styles.detail, { color: colors.muted }]}>{detail}</Text> : null}
      </View>
      <Pressable onPress={() => move(1)} accessibilityRole="button" accessibilityLabel={t('Next month')} style={[styles.button, { borderColor: colors.border }]}>
        <ChevronRight color={colors.text} size={21} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  button: { width: 42, height: 42, borderWidth: 1, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  label: { flex: 1, textAlign: 'center', fontSize: typography.body, fontWeight: '700' },
  copy: { flex: 1, alignItems: 'center', gap: spacing.xs },
  detail: { textAlign: 'center', fontSize: typography.caption },
});
