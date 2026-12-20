import { parseISO } from 'date-fns';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Alert, Image, Modal, Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/src/components/app-text';

import { BackLink } from '@/src/components/back-link';
import { AppButton, InlineMessage } from '@/src/components/form-controls';
import { PageHeader, Screen, Surface } from '@/src/components/screen';
import { deleteTransaction, getTransactionEntry, type TransactionEntry } from '@/src/database/repositories/transactions';
import { photoReferencedByChat } from '@/src/features/chat/chat-history';
import { useI18n } from '@/src/i18n';
import { spacing, typography } from '@/src/theme/tokens';
import { useTheme } from '@/src/theme/use-theme';
import { usePrivateRupiah } from '@/src/utils/use-private-rupiah';
import { removeStoredPhoto } from '@/src/utils/photos';

function DetailLine({ label, value }: { label: string; value: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.line}>
      <Text style={[styles.lineLabel, { color: colors.muted }]}>{label}</Text>
      <Text style={[styles.lineValue, { color: colors.text }]}>{value}</Text>
    </View>
  );
}

export default function TransactionDetailScreen() {
  const formatRupiah = usePrivateRupiah();
  const { id } = useLocalSearchParams<{ id: string }>();
  const transactionId = Number(id);
  const db = useSQLiteContext();
  const { colors } = useTheme();
  const { t, date, categoryName } = useI18n();
  const [entry, setEntry] = useState<TransactionEntry | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [photoOpen, setPhotoOpen] = useState(false);

  useFocusEffect(useCallback(() => {
    if (!Number.isSafeInteger(transactionId) || transactionId <= 0) {
      setError('Invalid transaction ID.'); setLoading(false); return;
    }
    let active = true;
    setLoading(true);
    getTransactionEntry(db, transactionId).then((row) => {
      if (active) { setEntry(row); setError(row ? null : 'Transaction not found.'); }
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : 'Could not load transaction.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [db, transactionId]));

  const confirmDelete = () => Alert.alert(t('Delete transaction?'), t('This entry will be removed from your local history.'), [
    { text: t('Cancel'), style: 'cancel' },
    { text: t('Delete'), style: 'destructive', onPress: async () => {
      try {
        await deleteTransaction(db, transactionId);
        if (!await photoReferencedByChat(entry?.photo_uri)) removeStoredPhoto(entry?.photo_uri);
        router.replace('/activity');
      }
      catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not delete transaction.'); }
    } },
  ]);

  return (
    <Screen>
      <BackLink />
      <PageHeader eyebrow="ENTRY DETAILS" title="Transaction" subtitle="Review this money movement." />
      {loading ? <InlineMessage message="Loading transaction…" /> : error ? <InlineMessage message={error} danger /> : entry ? (
        <>
          <Surface>
            <View style={styles.hero}>
              <Text style={[styles.type, { color: entry.type === 'income' ? colors.income : colors.expense }]}>{t(entry.type === 'income' ? 'Income' : 'Expense').toUpperCase()}</Text>
              <Text style={[styles.amount, { color: colors.text }]}>{formatRupiah(entry.amount, entry.type === 'income' ? '+' : '−')}</Text>
              <Text style={[styles.description, { color: colors.muted }]}>{entry.description || categoryName(entry.category_name, Boolean(entry.category_is_default))}</Text>
            </View>
          </Surface>
          <Surface>
            <View style={styles.details}>
              <DetailLine label={t('Category')} value={categoryName(entry.category_name, Boolean(entry.category_is_default))} />
              <DetailLine label={t('Wallet')} value={entry.wallet_name} />
              <DetailLine label={t('Date')} value={date(parseISO(entry.date), 'd MMMM yyyy')} />
              <DetailLine label={t('Description')} value={entry.description || '—'} />
            </View>
          </Surface>
          {entry.photo_uri ? <Pressable accessibilityRole="button" accessibilityLabel={t('View attached photo')} onPress={() => setPhotoOpen(true)}>
            <Image source={{ uri: entry.photo_uri }} style={[styles.photo, { backgroundColor: colors.softPrimary }]} resizeMode="cover" />
          </Pressable> : null}
          <Modal visible={photoOpen} transparent animationType="fade" onRequestClose={() => setPhotoOpen(false)}>
            <Pressable style={styles.photoBackdrop} onPress={() => setPhotoOpen(false)} accessibilityRole="button" accessibilityLabel={t('Close photo')}>
              {entry.photo_uri ? <Image source={{ uri: entry.photo_uri }} style={styles.fullPhoto} resizeMode="contain" /> : null}
              <Text style={styles.closePhoto}>{t('Close')}</Text>
            </Pressable>
          </Modal>
          {entry.linked_bill_id ? <>
            <InlineMessage message="This payment is managed from Bills & recurring transactions." />
            <AppButton title="View bills" secondary onPress={() => router.push('/bills')} />
          </> : entry.linked_debt_id ? <>
            <InlineMessage message="This installment is managed from Debts and receivables." />
            <AppButton title="View debts and receivables" secondary onPress={() => router.push('/debts')} />
          </> : <>
            <AppButton title="Edit transaction" onPress={() => router.push({ pathname: '/transactions/[id]/edit', params: { id: String(transactionId) } })} />
            <Pressable onPress={confirmDelete} accessibilityRole="button" style={styles.delete}><Text style={[styles.deleteText, { color: colors.expense }]}>{t('Delete transaction')}</Text></Pressable>
          </>}
        </>
      ) : null}
    </Screen>
  );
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
  photo: { width: '100%', height: 210, borderRadius: 18 },
  photoBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', justifyContent: 'center', alignItems: 'center', padding: spacing.lg },
  fullPhoto: { width: '100%', height: '78%' },
  closePhoto: { color: '#fff', fontSize: typography.body, fontWeight: '600', padding: spacing.md },
});
