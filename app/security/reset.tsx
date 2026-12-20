import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { BackLink } from '@/src/components/back-link';
import { AppButton, Field, InlineMessage, Input } from '@/src/components/form-controls';
import { PageHeader, Screen, Surface } from '@/src/components/screen';
import { resetFinancialData } from '@/src/features/backup/backup';
import { syncBillReminders } from '@/src/features/bills/bill-reminders';
import { useDemoModeStore } from '@/src/features/demo/demo-mode';
import { syncEmergencyFundReminder } from '@/src/features/goals/emergency-fund';
import { useI18n } from '@/src/i18n';
import { spacing } from '@/src/theme/tokens';

export default function ResetDataScreen() {
  const db = useSQLiteContext();
  const { t, language } = useI18n();
  const demoEnabled = useDemoModeStore((state) => state.enabled);
  const [resetText, setResetText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reset = () => Alert.alert(t('Reset all data?'), t('All financial data, profile details, and saved photos will be deleted. Your app PIN stays enabled.'), [
    { text: t('Cancel'), style: 'cancel' },
    { text: t('Delete all data'), style: 'destructive', onPress: () => {
      setBusy(true); setError(null);
      void resetFinancialData(db).then(async () => {
        await syncBillReminders(db, language).catch(() => {});
        await syncEmergencyFundReminder(db, language).catch(() => {});
        setResetText(''); router.replace('/');
      })
        .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : String(cause)))
        .finally(() => setBusy(false));
    } },
  ]);
  if (demoEnabled) return <Screen><BackLink label="Profile" />
    <PageHeader eyebrow="Security & data" title="Reset data" />
    <InlineMessage message="Turn off demo data to manage backups or reset personal records." />
  </Screen>;
  return <Screen>
    <BackLink label="Profile" />
    <PageHeader eyebrow="Security & data" title="Reset data" subtitle="Clear local Moneta records and start over." />
    <Surface><View style={styles.stack}>
      <InlineMessage message="This deletes all local financial data and photos. Export a JSON backup first if you may need them later. Your PIN remains active." />
      <Field label="Type RESET to continue"><Input value={resetText} onChangeText={setResetText} autoCapitalize="characters" placeholder="RESET" /></Field>
      <AppButton title="Delete all data" onPress={reset} disabled={busy || resetText.trim().toUpperCase() !== 'RESET'} loading={busy} secondary />
    </View></Surface>
    {error && <InlineMessage message={error} danger />}
  </Screen>;
}
const styles = StyleSheet.create({ stack: { gap: spacing.md } });
