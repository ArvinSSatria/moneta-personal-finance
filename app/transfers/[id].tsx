import { parseISO } from 'date-fns';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/src/components/app-text';

import { BackLink } from '@/src/components/back-link';
import { InlineMessage } from '@/src/components/form-controls';
import { PageHeader, Screen, Surface } from '@/src/components/screen';
import { deleteTransfer, getTransferEntry, type TransferEntry } from '@/src/database/repositories/transfers';
import { useI18n } from '@/src/i18n';
import { spacing, typography } from '@/src/theme/tokens';
import { useTheme } from '@/src/theme/use-theme';
import { usePrivateRupiah } from '@/src/utils/use-private-rupiah';

function DetailLine({ label, value }: { label: string; value: string }) {
  const { colors } = useTheme();
  return <View style={styles.line}>
    <Text style={[styles.lineLabel, { color: colors.muted }]}>{label}</Text>
    <Text style={[styles.lineValue, { color: colors.text }]}>{value}</Text>
  </View>;
}

export default function TransferDetailScreen() {
  const formatRupiah = usePrivateRupiah();
  const { id } = useLocalSearchParams<{ id: string }>();
  const transferId = Number(id);
  const db = useSQLiteContext();
  const { colors } = useTheme();
  const { t, date } = useI18n();
  const [entry, setEntry] = useState<TransferEntry | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(useCallback(() => {
    if (!Number.isSafeInteger(transferId) || transferId <= 0) {
      setError('Invalid transfer ID.'); setLoading(false); return;
    }
    let active = true;
    setLoading(true);
    getTransferEntry(db, transferId).then((row) => {
      if (active) { setEntry(row); setError(row ? null : 'Transfer not found.'); }
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : 'Could not load transfer.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [db, transferId]));

  const confirmDelete = () => Alert.alert(t('Delete transfer?'), t('This transfer will be removed and wallet balances will be restored.'), [
    { text: t('Cancel'), style: 'cancel' },
    { text: t('Delete'), style: 'destructive', onPress: async () => {
      try { await deleteTransfer(db, transferId); router.replace('/activity'); }
      catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not delete transfer.'); }
    } },
  ]);

  return <Screen>
    <BackLink />
    <PageHeader eyebrow="ENTRY DETAILS" title="Transfer" subtitle="Money moved between your wallets." />
    {loading ? <InlineMessage message="Loading transfer…" /> : error ? <InlineMessage message={error} danger /> : entry ? <>
      <Surface><View style={styles.hero}>
        <Text style={[styles.type, { color: colors.primary }]}>{t('Transfer').toUpperCase()}</Text>
        <Text style={[styles.amount, { color: colors.text }]}>{formatRupiah(entry.amount)}</Text>
        <Text style={[styles.description, { color: colors.muted }]}>{entry.from_wallet_name} → {entry.to_wallet_name}</Text>
      </View></Surface>
      <Surface><View style={styles.details}>
        <DetailLine label={t('From wallet')} value={entry.from_wallet_name} />
        <DetailLine label={t('To wallet')} value={entry.to_wallet_name} />
        <DetailLine label={t('Date')} value={date(parseISO(entry.date), 'd MMMM yyyy')} />
        <DetailLine label={t('Description')} value={entry.description || '—'} />
      </View></Surface>
      <Pressable onPress={confirmDelete} accessibilityRole="button" style={styles.delete}>
        <Text style={[styles.deleteText, { color: colors.expense }]}>{t('Delete transfer')}</Text>
      </Pressable>
    </> : null}
  </Screen>;
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.lg },
  type: { fontSize: typography.caption, fontWeight: '700', letterSpacing: 1.4 },
  amount: { fontSize: 28, fontWeight: '600', fontVariant: ['tabular-nums'] },
  description: { fontSize: typography.body, textAlign: 'center' },
  details: { gap: spacing.lg },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md },
  lineLabel: { fontSize: typography.label },
  lineValue: { flex: 1, fontSize: typography.label, fontWeight: '600', textAlign: 'right' },
  delete: { alignItems: 'center', padding: spacing.lg },
  deleteText: { fontSize: typography.body, fontWeight: '700' },
});
