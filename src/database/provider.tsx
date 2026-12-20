import { router } from 'expo-router';
import { SQLiteProvider, type SQLiteDatabase } from 'expo-sqlite';
import { Component, useCallback, useEffect, useRef, useState } from 'react';
import type { PropsWithChildren, ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/src/components/app-text';

import { DATABASE_NAME, migrateDatabase } from '@/src/database/migrations';
import { useDemoModeStore } from '@/src/features/demo/demo-mode';
import { seedDemoData } from '@/src/features/demo/seed-demo';
import { useI18n } from '@/src/i18n';
import { spacing } from '@/src/theme/tokens';
import { useTheme } from '@/src/theme/use-theme';

function DatabaseMessage({ error, onRetry }: { error?: Error; onRetry?: () => void }) {
  const { colors } = useTheme();
  const { t } = useI18n();
  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Text style={[styles.title, { color: colors.text }]}>{t(error ? 'Unable to open Moneta data' : 'Preparing Moneta…')}</Text>
      {error ? <Text style={[styles.detail, { color: colors.muted }]}>{t(error.message)}</Text> : null}
      {onRetry ? <Pressable accessibilityRole="button" onPress={onRetry}><Text style={[styles.retry, { color: colors.primary }]}>{t('Try again')}</Text></Pressable> : null}
    </View>
  );
}

class DatabaseErrorBoundary extends Component<{
  children: ReactNode;
  onRetry: () => void;
}, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return <DatabaseMessage error={this.state.error} onRetry={this.props.onRetry} />;
    }
    return this.props.children;
  }
}

function DatabaseReady({ children, onReady }: PropsWithChildren<{ onReady: () => void }>) {
  useEffect(onReady, [onReady]);
  return children;
}

function DatabaseSession({ children, demoEnabled, onSessionReady }: PropsWithChildren<{ demoEnabled: boolean; onSessionReady: () => void }>) {
  const [ready, setReady] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const onReady = useCallback(() => { setReady(true); onSessionReady(); }, [onSessionReady]);
  const initialize = useCallback(async (db: SQLiteDatabase) => {
    await migrateDatabase(db);
    if (demoEnabled) await seedDemoData(db);
  }, [demoEnabled]);

  return (
    <DatabaseErrorBoundary key={attempt} onRetry={() => { setReady(false); setAttempt((value) => value + 1); }}>
      <View style={styles.root}>
        <SQLiteProvider databaseName={demoEnabled ? 'moneta-demo.db' : DATABASE_NAME} onInit={initialize}>
          <DatabaseReady onReady={onReady}>{children}</DatabaseReady>
        </SQLiteProvider>
        {!ready && <View style={styles.loading}><DatabaseMessage /></View>}
      </View>
    </DatabaseErrorBoundary>
  );
}

export function MonetaDatabaseProvider({ children }: PropsWithChildren) {
  const demoEnabled = useDemoModeStore((state) => state.enabled);
  const [hydrated, setHydrated] = useState(useDemoModeStore.persist.hasHydrated());
  const lastMode = useRef<boolean | null>(null);
  const returnToProfile = useRef(false);
  if (hydrated && lastMode.current === null) lastMode.current = demoEnabled;
  else if (hydrated && lastMode.current !== demoEnabled) {
    lastMode.current = demoEnabled;
    returnToProfile.current = true;
  }
  const onSessionReady = useCallback(() => {
    if (!returnToProfile.current) return;
    returnToProfile.current = false;
    requestAnimationFrame(() => router.replace('/(tabs)/profile'));
  }, []);
  useEffect(() => {
    const unsubscribe = useDemoModeStore.persist.onFinishHydration(() => setHydrated(true));
    if (useDemoModeStore.persist.hasHydrated()) setHydrated(true);
    return unsubscribe;
  }, []);
  if (!hydrated) return <DatabaseMessage />;
  return <DatabaseSession key={demoEnabled ? 'demo' : 'personal'} demoEnabled={demoEnabled} onSessionReady={onSessionReady}>{children}</DatabaseSession>;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  loading: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: spacing.md },
  title: { fontSize: 20, fontWeight: '700', textAlign: 'center' },
  detail: { fontSize: 14, textAlign: 'center' },
  retry: { fontSize: 15, fontWeight: '700', padding: spacing.md },
});
