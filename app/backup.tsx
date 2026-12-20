import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { Alert, Platform, StyleSheet, View } from 'react-native';
import { BackLink } from '@/src/components/back-link';
import { AppButton, InlineMessage } from '@/src/components/form-controls';
import { PageHeader, Screen, Surface } from '@/src/components/screen';
import { exportBackup, pickBackup, restoreBackup } from '@/src/features/backup/backup';
import { syncBillReminders } from '@/src/features/bills/bill-reminders';
import { exportExcel } from '@/src/features/backup/export-excel';
import { useDemoModeStore } from '@/src/features/demo/demo-mode';
import { syncEmergencyFundReminder } from '@/src/features/goals/emergency-fund';
import { useI18n } from '@/src/i18n';
import { spacing } from '@/src/theme/tokens';

export default function ExportDataScreen() {
  const db = useSQLiteContext();
  const { t, language } = useI18n();
  const demoEnabled = useDemoModeStore((state) => state.enabled);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = async (task: () => Promise<void>, success: string) => {
    setBusy(true); setError(null); setMessage(null);
    try { await task(); setMessage(success); }
    catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
    finally { setBusy(false); }
  };
  const restore = async () => {
    setBusy(true); setError(null); setMessage(null);
    try {
      const backup = await pickBackup();
      setBusy(false);
      if (!backup) return;
      if (Platform.OS === 'web') {
        if (!window.confirm(t('Current Moneta data and photos will be replaced with this backup.'))) return;
        await run(async () => {
          await restoreBackup(db, backup);
          await syncBillReminders(db, language).catch(() => {});
          await syncEmergencyFundReminder(db, language).catch(() => {});
        }, 'Backup restored. Reopen Home to refresh the data.');
        return;
      }
      Alert.alert(t('Restore backup?'), t('Current Moneta data and photos will be replaced with this backup.'), [
        { text: t('Cancel'), style: 'cancel' },
        { text: t('Restore'), style: 'destructive', onPress: () => void run(async () => {
          await restoreBackup(db, backup);
          await syncBillReminders(db, language).catch(() => {});
          await syncEmergencyFundReminder(db, language).catch(() => {});
        }, 'Backup restored. Reopen Home to refresh the data.') },
      ]);
    } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); setBusy(false); }
  };
  if (demoEnabled) return <Screen><BackLink label="Profile" />
    <PageHeader eyebrow="Security & data" title="Export data" />
    <InlineMessage message="Turn off demo data to manage backups or reset personal records." />
  </Screen>;
  return <Screen>
    <BackLink label="Profile" />
    <PageHeader eyebrow="Security & data" title="Export data" subtitle="Save or restore a copy of your Moneta data." />
    <Surface><View style={styles.stack}>
      <InlineMessage message="JSON includes your photos and can be restored. Excel is a readable workbook without photo files." />
      <InlineMessage message="Exported files contain financial data. Save them somewhere private. Browser exports download to this device." />
      <AppButton title="Export JSON" onPress={() => void run(() => exportBackup(db), 'JSON export ready to save.')} disabled={busy} />
      <AppButton title="Export Excel (.xlsx)" onPress={() => void run(() => exportExcel(db), 'Excel export ready to save.')} disabled={busy} secondary />
      <AppButton title="Restore from JSON" onPress={() => void restore()} disabled={busy} secondary />
    </View></Surface>
    {message && <InlineMessage message={message} />}
    {error && <InlineMessage message={error} danger />}
  </Screen>;
}
const styles = StyleSheet.create({ stack: { gap: spacing.md } });
