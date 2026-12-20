import { format } from 'date-fns';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/src/components/app-text';

import { AppButton, ChoiceChip, Field, InlineMessage, Input, MoneyInput } from '@/src/components/form-controls';
import { createTransfer } from '@/src/database/repositories/transfers';
import { listWalletsWithBalances, type WalletWithBalance } from '@/src/database/repositories/wallets';
import { DateField } from '@/src/features/transactions/date-field';
import { useI18n } from '@/src/i18n';
import { spacing, typography } from '@/src/theme/tokens';
import { useTheme } from '@/src/theme/use-theme';
import { parseRupiahInput } from '@/src/utils/money';
import { usePrivateRupiah } from '@/src/utils/use-private-rupiah';

export function TransferForm({ onSaved, onCreateWallet }: { onSaved: (id: number) => void; onCreateWallet: () => void }) {
  const formatRupiah = usePrivateRupiah();
  const db = useSQLiteContext();
  const { colors } = useTheme();
  const { t } = useI18n();
  const [wallets, setWallets] = useState<WalletWithBalance[]>([]);
  const [fromWalletId, setFromWalletId] = useState(0);
  const [toWalletId, setToWalletId] = useState(0);
  const [amountText, setAmountText] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(() => format(new Date(), 'yyyy-MM-dd'));
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(useCallback(() => {
    let active = true;
    setLoading(true);
    listWalletsWithBalances(db).then((rows) => {
      if (!active) return;
      setWallets(rows);
      setFromWalletId((current) => rows.some((wallet) => wallet.id === current) ? current : rows[0]?.id ?? 0);
      setToWalletId((current) => rows.some((wallet) => wallet.id === current) ? current : rows[1]?.id ?? 0);
      setError(null);
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : 'Could not load wallets.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [db]));

  const source = wallets.find((wallet) => wallet.id === fromWalletId);
  const amount = parseRupiahInput(amountText);
  const save = async () => {
    if (saving) return;
    if (!fromWalletId || !toWalletId || fromWalletId === toWalletId) { setError('Choose two different wallets.'); return; }
    if (amount === null || amount <= 0) { setError('Enter a positive whole number in Rupiah.'); return; }
    if (description.trim().length > 160) { setError('Description must be 160 characters or less.'); return; }
    setSaving(true);
    setError(null);
    try {
      const transfer = await createTransfer(db, { fromWalletId, toWalletId, amount, description, date });
      onSaved(transfer.id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save transfer.');
    } finally { setSaving(false); }
  };

  if (loading) return <InlineMessage message="Loading wallets…" />;
  if (error && wallets.length === 0) return <InlineMessage message={error} danger />;
  if (wallets.length < 2) return <View style={styles.form}>
    <InlineMessage message="Create at least two wallets to transfer money." />
    <AppButton title="Create a wallet" onPress={onCreateWallet} />
  </View>;

  return <View style={styles.form}>
    <Field label="From wallet">
      <View style={styles.choices}>{wallets.map((wallet) =>
        <ChoiceChip key={wallet.id} label={wallet.name} translateLabel={false} selected={wallet.id === fromWalletId}
          onPress={() => { setFromWalletId(wallet.id); if (wallet.id === toWalletId) setToWalletId(wallets.find((item) => item.id !== wallet.id)?.id ?? 0); }} />)}</View>
      {source && <Text style={[styles.hint, { color: colors.muted }]}>{t('Available balance')}: {formatRupiah(source.balance)}</Text>}
    </Field>
    <Field label="To wallet">
      <View style={styles.choices}>{wallets.filter((wallet) => wallet.id !== fromWalletId).map((wallet) =>
        <ChoiceChip key={wallet.id} label={wallet.name} translateLabel={false} selected={wallet.id === toWalletId}
          onPress={() => setToWalletId(wallet.id)} />)}</View>
    </Field>
    <Field label="Amount (IDR)">
      <MoneyInput value={amountText} onChangeText={setAmountText} accessibilityLabel="Amount in Rupiah" />
      {amount !== null && amount > 0 && <Text style={[styles.hint, { color: colors.muted }]}>{formatRupiah(amount)}</Text>}
    </Field>
    <Field label="Date"><DateField value={date} onChange={setDate} /></Field>
    <Field label="Description (optional)">
      <Input value={description} onChangeText={setDescription} placeholder="What was this for?" maxLength={160} />
    </Field>
    {error && <InlineMessage message={error} danger />}
    <AppButton title="Transfer money" onPress={save} loading={saving} />
  </View>;
}

const styles = StyleSheet.create({
  form: { gap: spacing.lg },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  hint: { fontSize: typography.label, lineHeight: 19 },
});
