import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { PropsWithChildren } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/src/components/app-text';
import { AppButton, Input } from '@/src/components/form-controls';
import { hasPin, verifyPin } from '@/src/features/security/pin';
import { useI18n } from '@/src/i18n';
import { spacing, typography } from '@/src/theme/tokens';
import { useTheme } from '@/src/theme/use-theme';

const SecurityContext = createContext<{ refresh: () => Promise<void> }>({ refresh: async () => {} });
export function useSecurity() { return useContext(SecurityContext); }

export function PinGate({ children }: PropsWithChildren) {
  const { colors } = useTheme();
  const { t } = useI18n();
  const [checking, setChecking] = useState(true);
  const [configured, setConfigured] = useState(false);
  const [locked, setLocked] = useState(false);
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [attempts, setAttempts] = useState(0);
  const [blockedUntil, setBlockedUntil] = useState(0);
  const refresh = useCallback(async () => {
    const enabled = await hasPin();
    setConfigured(enabled);
    if (!enabled) setLocked(false);
  }, []);
  useEffect(() => {
    let active = true;
    hasPin().then((enabled) => { if (active) { setConfigured(enabled); setLocked(enabled); } })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : String(cause)); })
      .finally(() => { if (active) setChecking(false); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background' && configured) { setLocked(true); setPin(''); }
    });
    return () => subscription.remove();
  }, [configured]);
  const unlock = async () => {
    if (Date.now() < blockedUntil) { setError('Wait 30 seconds before trying again.'); return; }
    try {
      if (await verifyPin(pin)) { setLocked(false); setPin(''); setError(null); setAttempts(0); return; }
      const next = attempts + 1;
      setAttempts(next); setPin('');
      if (next >= 5) { setBlockedUntil(Date.now() + 30000); setAttempts(0); setError('Too many attempts. Try again in 30 seconds.'); }
      else setError('Incorrect PIN.');
    } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
  };
  if (checking) return <View style={[styles.gate, { backgroundColor: colors.background, position: 'relative', flex: 1 }]}><Text style={{ color: colors.muted }}>{t('Checking security…')}</Text></View>;
  return <SecurityContext.Provider value={{ refresh }}>
    <View style={styles.root}>{children}
      {(locked || error && !configured) && <View style={[styles.gate, { backgroundColor: colors.background }]}>
        <Text style={[styles.title, { color: colors.text }]}>{t('Unlock Moneta')}</Text>
        <Text style={[styles.help, { color: colors.muted }]}>{t('Enter your app PIN to continue.')}</Text>
        {configured && <><Input value={pin} onChangeText={setPin} keyboardType="number-pad" secureTextEntry maxLength={6}
          autoFocus accessibilityLabel="App PIN" style={styles.input} onSubmitEditing={() => void unlock()} />
          <AppButton title="Unlock" onPress={() => void unlock()} disabled={pin.length < 4} /></>}
        {error && <Text style={[styles.help, { color: colors.expense }]}>{t(error)}</Text>}
        {!configured && error && <AppButton title="Try again" onPress={() => void hasPin().then((enabled) => { setConfigured(enabled); setLocked(enabled); setError(null); }).catch((cause: unknown) => setError(String(cause)))} />}
      </View>}
    </View>
  </SecurityContext.Provider>;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  gate: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 100, justifyContent: 'center', padding: spacing.xl, gap: spacing.lg },
  title: { fontSize: typography.title, fontWeight: '700', textAlign: 'center' },
  help: { fontSize: typography.body, textAlign: 'center' },
  input: { textAlign: 'center', fontSize: 24, letterSpacing: 8 },
});
