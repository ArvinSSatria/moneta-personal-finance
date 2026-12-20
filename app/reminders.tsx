import DateTimePicker from '@react-native-community/datetimepicker';
import { useFocusEffect } from 'expo-router';
import { Clock3 } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Platform, Pressable, StyleSheet, Switch, View } from 'react-native';
import { AppText as Text } from '@/src/components/app-text';
import { BackLink } from '@/src/components/back-link';
import { AppButton, InlineMessage } from '@/src/components/form-controls';
import { PageHeader, Screen, Surface } from '@/src/components/screen';
import { DEFAULT_REMINDER, formatReminderTime, getDailyReminderSettings, saveDailyReminder } from '@/src/features/reminders/daily-reminder';
import { useI18n } from '@/src/i18n';
import { radius, spacing, typography } from '@/src/theme/tokens';
import { useTheme } from '@/src/theme/use-theme';

export default function RemindersScreen() {
  const { colors, scheme } = useTheme();
  const { language, t } = useI18n();
  const [enabled, setEnabled] = useState(DEFAULT_REMINDER.enabled);
  const [hour, setHour] = useState(DEFAULT_REMINDER.hour);
  const [minute, setMinute] = useState(DEFAULT_REMINDER.minute);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useFocusEffect(useCallback(() => {
    let active = true;
    getDailyReminderSettings().then((settings) => {
      if (active) { setEnabled(settings.enabled); setHour(settings.hour); setMinute(settings.minute); setError(null); }
    }).catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : String(cause)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []));
  const selectedTime = new Date();
  selectedTime.setHours(hour, minute, 0, 0);
  const save = async () => {
    setSaving(true); setError(null); setMessage(null);
    try {
      await saveDailyReminder({ enabled, hour, minute }, language);
      setMessage(enabled ? 'Daily reminder saved.' : 'Daily reminder turned off.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
      try {
        const saved = await getDailyReminderSettings();
        setEnabled(saved.enabled); setHour(saved.hour); setMinute(saved.minute);
      } catch { /* Keep the current selection so the user can try again. */ }
    }
    finally { setSaving(false); }
  };
  return <Screen>
    <BackLink label="Profile" />
    <PageHeader eyebrow="PREFERENCES" title="Daily reminder" subtitle="A gentle nudge to keep your records up to date." />
    {loading ? <InlineMessage message="Loading reminder…" /> : <Surface><View style={styles.stack}>
      <View style={styles.row}>
        <View style={styles.grow}>
          <Text style={[styles.label, { color: colors.text }]}>{t('Remind me every day')}</Text>
          <Text style={[styles.hint, { color: colors.muted }]}>{t('A local notification on this device.')}</Text>
        </View>
        <Switch value={enabled} onValueChange={(value) => { setEnabled(value); setMessage(null); }} trackColor={{ false: colors.border, true: colors.primary }} />
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={t('Reminder time')} accessibilityState={{ expanded: pickerOpen }}
        onPress={() => setPickerOpen((value) => !value)} style={[styles.timeRow, { borderColor: colors.border, backgroundColor: colors.softPrimary }]}>
        <Clock3 color={colors.primary} size={20} />
        <Text style={[styles.grow, styles.label, { color: colors.text }]}>{t('Reminder time')}</Text>
        <Text style={[styles.time, { color: colors.primary }]}>{formatReminderTime(hour, minute)}</Text>
      </Pressable>
      {pickerOpen && <View style={styles.pickerContainer}>
        <DateTimePicker value={selectedTime} mode="time" display={Platform.OS === 'ios' ? 'spinner' : 'default'} locale={language === 'id' ? 'id-ID' : 'en-GB'}
          themeVariant={scheme} textColor={colors.text} style={Platform.OS === 'ios' ? styles.picker : undefined}
          is24Hour onValueChange={(_, date) => {
            if (Platform.OS !== 'ios') setPickerOpen(false);
            if (!date) return;
            setHour(date.getHours()); setMinute(date.getMinutes()); setMessage(null);
          }} onDismiss={() => setPickerOpen(false)} />
        {Platform.OS === 'ios' && <Pressable onPress={() => setPickerOpen(false)} style={styles.done}>
          <Text style={[styles.hint, { color: colors.primary }]}>{t('Done')}</Text>
        </Pressable>}
      </View>}
      <Text style={[styles.hint, { color: colors.muted }]}>{t('The reminder follows your device time zone. Save changes after choosing a time.')}</Text>
      <AppButton title="Save reminder" onPress={() => void save()} loading={saving} />
    </View></Surface>}
    <Surface><View style={styles.stack}>
      <Text style={[styles.label, { color: colors.text }]}>{t('Message preview')}</Text>
      <Text style={[styles.hint, { color: colors.muted }]}>{t('Time to log your finances')}</Text>
      <Text style={[styles.hint, { color: colors.text }]}>{t("Hi, Moneters! Have you logged today's income and expenses? Take a moment to keep your records tidy.")}</Text>
    </View></Surface>
    {message && <InlineMessage message={message} />}
    {error && <InlineMessage message={error} danger />}
  </Screen>;
}
const styles = StyleSheet.create({
  stack: { gap: spacing.md }, row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md }, grow: { flex: 1 },
  label: { fontSize: typography.body, fontWeight: '600' }, hint: { fontSize: typography.label, lineHeight: 20 },
  timeRow: { minHeight: 54, borderWidth: 1, borderRadius: radius.md, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg },
  time: { fontSize: typography.body, fontWeight: '700', fontVariant: ['tabular-nums'] },
  pickerContainer: { width: '100%' }, picker: { width: '100%', height: 180 },
  done: { alignSelf: 'flex-end', padding: spacing.sm },
});
