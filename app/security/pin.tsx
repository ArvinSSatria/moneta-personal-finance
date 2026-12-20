import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { BackLink } from '@/src/components/back-link';
import { AppButton, Field, InlineMessage, Input } from '@/src/components/form-controls';
import { PageHeader, Screen, Surface } from '@/src/components/screen';
import { hasPin, removePin, savePin, validPin } from '@/src/features/security/pin';
import { useSecurity } from '@/src/features/security/pin-gate';
import { useI18n } from '@/src/i18n';
import { spacing } from '@/src/theme/tokens';

export default function AppPinScreen() {
  const { t } = useI18n();
  const security = useSecurity();
  const [pinEnabled, setPinEnabled] = useState(false);
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useFocusEffect(useCallback(() => { void hasPin().then(setPinEnabled).catch((cause: unknown) => setError(String(cause))); }, []));
  const run = async (task: () => Promise<void>, success: string) => {
    setBusy(true); setError(null); setMessage(null);
    try { await task(); setMessage(success); }
    catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
    finally { setBusy(false); }
  };
  const saveNewPin = () => void run(async () => {
    if (!validPin(newPin)) throw new Error('Use a 4–6 digit PIN.');
    if (newPin !== confirmPin) throw new Error('PIN confirmation does not match.');
    await savePin(newPin, pinEnabled ? currentPin : undefined);
    await security.refresh();
    setPinEnabled(true); setCurrentPin(''); setNewPin(''); setConfirmPin('');
  }, pinEnabled ? 'PIN changed.' : 'App PIN enabled.');
  const turnOffPin = () => Alert.alert(t('Turn off app PIN?'), t('Moneta will open without a PIN.'), [
    { text: t('Cancel'), style: 'cancel' },
    { text: t('Turn off PIN'), style: 'destructive', onPress: () => void run(async () => {
      await removePin(currentPin); await security.refresh(); setPinEnabled(false);
      setCurrentPin(''); setNewPin(''); setConfirmPin('');
    }, 'App PIN turned off.') },
  ]);
  const pinInput = (value: string, onChange: (value: string) => void, label: string) => <Field label={label}>
    <Input value={value} onChangeText={(text) => onChange(text.replace(/\D/g, ''))} keyboardType="number-pad" secureTextEntry maxLength={6} accessibilityLabel={label} />
  </Field>;
  return <Screen>
    <BackLink label="Profile" />
    <PageHeader eyebrow="Security & data" title="App PIN" subtitle="Lock Moneta when you reopen it." />
    <Surface><View style={styles.stack}>
      <InlineMessage message={pinEnabled ? 'App PIN is on. Enter the current PIN to change or turn it off.' : 'Use a 4–6 digit PIN to lock Moneta when you reopen it.'} />
      <InlineMessage message="Keep your PIN safe. It locks the app screen but does not encrypt exported files." />
      {pinEnabled && pinInput(currentPin, setCurrentPin, 'Current PIN')}
      {pinInput(newPin, setNewPin, pinEnabled ? 'New PIN' : 'Create PIN')}
      {pinInput(confirmPin, setConfirmPin, 'Confirm PIN')}
      <AppButton title={pinEnabled ? 'Change PIN' : 'Enable PIN'} onPress={saveNewPin} loading={busy} />
      {pinEnabled && <AppButton title="Turn off PIN" onPress={turnOffPin} disabled={busy} secondary />}
    </View></Surface>
    {message && <InlineMessage message={message} />}
    {error && <InlineMessage message={error} danger />}
  </Screen>;
}
const styles = StyleSheet.create({ stack: { gap: spacing.md } });
