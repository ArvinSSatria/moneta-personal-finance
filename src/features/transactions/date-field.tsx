import { addMonths, format, isSameDay, parseISO, startOfMonth } from 'date-fns';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/src/components/app-text';

import { calendarDays } from '@/src/features/transactions/calendar-grid';
import { useI18n } from '@/src/i18n';
import { radius, spacing, typography } from '@/src/theme/tokens';
import { useTheme } from '@/src/theme/use-theme';

export function DateField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const { colors, scheme } = useTheme();
  const { date: formatDate, t } = useI18n();
  const parsed = parseISO(value);
  const selected = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  const [open, setOpen] = useState(false);
  const [visibleMonth, setVisibleMonth] = useState(() => startOfMonth(selected));
  const days = calendarDays(visibleMonth);
  const today = new Date();

  const toggle = () => {
    if (!open) setVisibleMonth(startOfMonth(selected));
    setOpen(!open);
  };

  return (
    <View style={styles.container}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('Change date')} accessibilityState={{ expanded: open }} onPress={toggle}
        style={[styles.input, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.inputValue, { color: colors.text }]}>{formatDate(selected, 'dd MMMM yyyy')}</Text>
        <Text style={[styles.action, { color: colors.primary }]}>{t('Change')}</Text>
      </Pressable>
      {open && <View style={[styles.calendar, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={styles.header}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('Previous month')} onPress={() => setVisibleMonth((month) => addMonths(month, -1))}
            style={[styles.arrowButton, { backgroundColor: colors.softPrimary }]}>
            <ChevronLeft size={19} strokeWidth={2} color={colors.primary} />
          </Pressable>
          <Text style={[styles.monthTitle, { color: colors.text }]}>{formatDate(visibleMonth, 'MMMM yyyy')}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={t('Next month')} onPress={() => setVisibleMonth((month) => addMonths(month, 1))}
            style={[styles.arrowButton, { backgroundColor: colors.softPrimary }]}>
            <ChevronRight size={19} strokeWidth={2} color={colors.primary} />
          </Pressable>
        </View>

        <View style={styles.weekdays}>
          {Array.from({ length: 7 }, (_, index) => (
            <View key={index} style={styles.weekdayCell}>
              <Text style={[styles.weekdayText, { color: colors.muted }]}>{formatDate(new Date(2024, 0, 7 + index), 'EEE').toUpperCase()}</Text>
            </View>
          ))}
        </View>

        <View style={styles.days}>
          {days.map((day, index) => {
            if (day === null) return <View key={`empty-${index}`} style={styles.dayCell} />;
            const cellDate = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), day);
            const isSelected = isSameDay(cellDate, selected);
            const isToday = isSameDay(cellDate, today);
            return <View key={day} style={styles.dayCell}>
              <Pressable accessibilityRole="button" accessibilityLabel={formatDate(cellDate, 'EEEE, d MMMM yyyy')} accessibilityState={{ selected: isSelected }}
                onPress={() => onChange(format(cellDate, 'yyyy-MM-dd'))} style={styles.dayButton}>
                <View style={[styles.dayBubble, isSelected && { backgroundColor: colors.primary }, !isSelected && isToday && { borderWidth: 1, borderColor: colors.primary }]}>
                  <Text style={[styles.dayText, { color: isSelected ? (scheme === 'dark' ? '#101923' : '#FFFFFF') : isToday ? colors.primary : colors.text, fontWeight: isSelected || isToday ? '700' : '500' }]}>{day}</Text>
                </View>
              </Pressable>
            </View>;
          })}
        </View>
        <View style={[styles.footer, { borderTopColor: colors.border }]}>
          <Pressable accessibilityRole="button" onPress={() => setOpen(false)} style={styles.doneButton}>
            <Text style={[styles.action, { color: colors.primary }]}>{t('Done')}</Text>
          </Pressable>
        </View>
      </View>}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.sm },
  input: { minHeight: 52, borderWidth: 1, borderRadius: radius.md, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: spacing.lg },
  inputValue: { fontSize: typography.body },
  action: { fontSize: typography.label, fontWeight: '700' },
  calendar: { borderWidth: 1, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingTop: spacing.lg, overflow: 'hidden' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.xs, marginBottom: spacing.lg },
  arrowButton: { width: 42, height: 42, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  monthTitle: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '600' },
  weekdays: { flexDirection: 'row', marginBottom: spacing.xs },
  weekdayCell: { width: '14.285714%', height: 28, alignItems: 'center', justifyContent: 'center' },
  weekdayText: { fontSize: 10, fontWeight: '600', letterSpacing: 0.3, textAlign: 'center' },
  days: { flexDirection: 'row', flexWrap: 'wrap' },
  dayCell: { width: '14.285714%', height: 42, alignItems: 'center', justifyContent: 'center' },
  dayButton: { width: '100%', height: 42, alignItems: 'center', justifyContent: 'center' },
  dayBubble: { width: 34, height: 34, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  dayText: { fontSize: 15, fontVariant: ['tabular-nums'], textAlign: 'center' },
  footer: { borderTopWidth: 1, flexDirection: 'row', justifyContent: 'flex-end', marginTop: spacing.sm, paddingVertical: spacing.xs },
  doneButton: { minWidth: 64, minHeight: 42, alignItems: 'center', justifyContent: 'center' },
});
