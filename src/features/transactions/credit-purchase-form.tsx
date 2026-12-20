import { format } from 'date-fns';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/src/components/app-text';
import { AppButton, ChoiceChip, Field, InlineMessage, Input, MoneyInput } from '@/src/components/form-controls';
import { listCategories } from '@/src/database/repositories/categories';
import { createCreditPurchase } from '@/src/database/repositories/credit-purchases';
import { InsufficientWalletBalanceError, listWalletsWithBalances, type WalletWithBalance } from '@/src/database/repositories/wallets';
import { DateField } from '@/src/features/transactions/date-field';
import { useI18n } from '@/src/i18n';
import { spacing, typography } from '@/src/theme/tokens';
import { useTheme } from '@/src/theme/use-theme';
import type { Category } from '@/src/types/finance';
import { parseRupiahInput } from '@/src/utils/money';
import { usePrivateRupiah } from '@/src/utils/use-private-rupiah';

export type CreditPurchasePrefill = { total?: string; description?: string; categoryId?: string; walletId?: string; date?: string };

export function CreditPurchaseForm({ initial, onSaved }: { initial?: CreditPurchasePrefill; onSaved: (debtId: number) => void }) {
  const db = useSQLiteContext();
  const { colors } = useTheme();
  const { t, categoryName } = useI18n();
  const money = usePrivateRupiah();
  const [categories, setCategories] = useState<Category[]>([]);
  const [wallets, setWallets] = useState<WalletWithBalance[]>([]);
  const [categoryId, setCategoryId] = useState(Number(initial?.categoryId) || 0);
  const [walletId, setWalletId] = useState(Number(initial?.walletId) || 0);
  const [total, setTotal] = useState(initial?.total ?? '');
  const [paidNow, setPaidNow] = useState('0');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [creditor, setCreditor] = useState('');
  const [date, setDate] = useState(initial?.date ?? format(new Date(), 'yyyy-MM-dd'));
  const [dueDate, setDueDate] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!initial) return;
    setTotal(initial.total ?? '');
    setDescription(initial.description ?? '');
    setCategoryId(Number(initial.categoryId) || 0);
    setWalletId(Number(initial.walletId) || 0);
    if (initial.date) setDate(initial.date);
  }, [initial?.total, initial?.description, initial?.categoryId, initial?.walletId, initial?.date]);

  useFocusEffect(useCallback(() => {
    let active = true;
    setLoading(true);
    Promise.all([listCategories(db), listWalletsWithBalances(db)]).then(([nextCategories, nextWallets]) => {
      if (!active) return;
      setCategories(nextCategories.filter((category) => category.type === 'expense'));
      setWallets(nextWallets);
      setCategoryId((current) => nextCategories.some((category) => category.id === current && category.type === 'expense')
        ? current : nextCategories.find((category) => category.type === 'expense')?.id ?? 0);
      setWalletId((current) => nextWallets.some((wallet) => wallet.id === current) ? current : nextWallets[0]?.id ?? 0);
      setError(null);
    }).catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : String(cause)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [db]));

  const totalAmount = parseRupiahInput(total) ?? 0;
  const paidAmount = parseRupiahInput(paidNow) ?? 0;
  const remainder = totalAmount - paidAmount;
  const selectedWallet = wallets.find((wallet) => wallet.id === walletId);
  const save = async () => {
    setError(null);
    if (totalAmount <= 0 || paidAmount < 0 || remainder <= 0) { setError('Paid now must be less than the total price.'); return; }
    if (!description.trim() || !creditor.trim() || !categoryId || (paidAmount > 0 && !walletId)) {
      setError('Fill in the purchase, creditor, category, and payment wallet.'); return;
    }
    setSaving(true);
    try {
      const result = await createCreditPurchase(db, { total: totalAmount, paidNow: paidAmount, walletId: paidAmount > 0 ? walletId : null,
        categoryId, description, creditor, date, dueDate: dueDate || null });
      setTotal(''); setPaidNow('0'); setDescription(''); setCreditor(''); setDueDate('');
      onSaved(result.debtId);
    } catch (cause) {
      if (cause instanceof InsufficientWalletBalanceError) setError(t('The {wallet} balance is {available}, short by {shortage}. Choose another wallet or reduce the payment amount.', {
        wallet: selectedWallet?.name ?? t('Wallet'), available: money(cause.available), shortage: money(cause.required - cause.available),
      }));
      else setError(cause instanceof Error ? cause.message : String(cause));
    } finally { setSaving(false); }
  };

  if (loading) return <InlineMessage message="Loading transaction form…" />;
  return <View style={styles.form}>
    <InlineMessage message="Only money paid now reduces the wallet. The remainder becomes a debt; each later payment reduces both the debt and the chosen wallet." />
    <Field label="Purchase description"><Input value={description} onChangeText={setDescription} maxLength={60} placeholder="e.g. Laptop" /></Field>
    <Field label="Total price"><MoneyInput value={total} onChangeText={setTotal} /></Field>
    <Field label="Paid now"><MoneyInput value={paidNow} onChangeText={setPaidNow} /></Field>
    {totalAmount > 0 && <Text style={[styles.summary, { color: remainder > 0 ? colors.primary : colors.expense }]}>
      {t('Remaining debt: {amount}', { amount: money(Math.max(0, remainder)) })}
    </Text>}
    {paidAmount > 0 && <Field label="Pay from wallet">
      <View style={styles.choices}>{wallets.map((wallet) => <ChoiceChip key={wallet.id} label={wallet.name} translateLabel={false}
        selected={walletId === wallet.id} onPress={() => setWalletId(wallet.id)} />)}</View>
      {selectedWallet && <Text style={[styles.hint, { color: colors.muted }]}>{t('Available: {amount}', { amount: money(selectedWallet.balance) })}</Text>}
    </Field>}
    <Field label="Category"><View style={styles.choices}>{categories.map((category) =>
      <ChoiceChip key={category.id} label={categoryName(category.name, Boolean(category.is_default))} translateLabel={false}
        selected={categoryId === category.id} onPress={() => setCategoryId(category.id)} />)}</View></Field>
    <Field label="Creditor or store"><Input value={creditor} onChangeText={setCreditor} maxLength={60} placeholder="e.g. Electronics store" /></Field>
    <Field label="Purchase date"><DateField value={date} onChange={setDate} /></Field>
    <Field label="Due date (optional)">{dueDate ? <><DateField value={dueDate} onChange={setDueDate} />
      <Pressable onPress={() => setDueDate('')}><Text style={{ color: colors.primary }}>{t('Clear date')}</Text></Pressable></>
      : <AppButton title="Set date" onPress={() => setDueDate(format(new Date(), 'yyyy-MM-dd'))} secondary />}</Field>
    {error && <InlineMessage message={error} danger />}
    <AppButton title="Save credit purchase" onPress={() => void save()} loading={saving} />
  </View>;
}

const styles = StyleSheet.create({
  form: { gap: spacing.lg },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  summary: { fontSize: typography.body, fontWeight: '700' },
  hint: { fontSize: typography.label },
});
