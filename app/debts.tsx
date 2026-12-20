import { format, parseISO } from 'date-fns';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { ChevronDown, ChevronRight, HandCoins, Trash2 } from 'lucide-react-native';
import { useCallback, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { AppText as Text } from '@/src/components/app-text';
import { BackLink } from '@/src/components/back-link';
import { AppButton, ChoiceChip, Field, InlineMessage, Input, MoneyInput } from '@/src/components/form-controls';
import { PageHeader, Screen, Surface } from '@/src/components/screen';
import { addDebtPayment, createDebt, deleteDebt, deleteDebtPayment, listDebtPayments, listDebts, payCreditPurchase, updateDebt, type Debt, type PlanEvent } from '@/src/database/repositories/planning';
import { InsufficientWalletBalanceError, listWalletsWithBalances, type WalletWithBalance } from '@/src/database/repositories/wallets';
import { DateField } from '@/src/features/transactions/date-field';
import { useI18n } from '@/src/i18n';
import { spacing, typography } from '@/src/theme/tokens';
import { useTheme } from '@/src/theme/use-theme';
import { parseRupiahInput } from '@/src/utils/money';
import { usePrivateRupiah } from '@/src/utils/use-private-rupiah';

export default function DebtsScreen() {
  const db = useSQLiteContext();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const { colors } = useTheme();
  const { t, date } = useI18n();
  const money = usePrivateRupiah();
  const [debts, setDebts] = useState<Debt[]>([]);
  const [events, setEvents] = useState<PlanEvent[]>([]);
  const [wallets, setWallets] = useState<WalletWithBalance[]>([]);
  const [paymentWalletId, setPaymentWalletId] = useState<number | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [kind, setKind] = useState<'payable' | 'receivable'>('payable');
  const [name, setName] = useState('');
  const [party, setParty] = useState('');
  const [amount, setAmount] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [payment, setPayment] = useState('');
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(async () => {
    const [nextDebts, nextWallets] = await Promise.all([listDebts(db), listWalletsWithBalances(db)]);
    setDebts(nextDebts); setWallets(nextWallets);
    setPaymentWalletId((current) => nextWallets.some((wallet) => wallet.id === current) ? current : nextWallets[0]?.id ?? null);
    if (selected) setEvents(await listDebtPayments(db, selected));
  }, [db, selected]);
  useFocusEffect(useCallback(() => { void reload().catch((cause: unknown) => setError(String(cause))); }, [reload]));
  const run = async (task: () => Promise<void>) => {
    setBusy(true); setError(null);
    try { await task(); await reload(); } catch (cause) {
      if (cause instanceof InsufficientWalletBalanceError) {
        const wallet = wallets.find((item) => item.id === cause.walletId);
        setError(t('The {wallet} balance is {available}, short by {shortage}. Choose another wallet or reduce the payment amount.', {
          wallet: wallet?.name ?? t('Wallet'), available: money(cause.available), shortage: money(cause.required - cause.available),
        }));
      } else setError(cause instanceof Error ? cause.message : String(cause));
    }
    finally { setBusy(false); }
  };
  const open = async (id: number) => {
    if (selected === id) { setSelected(null); setEvents([]); return; }
    setSelected(id); setPayment('');
    try { setEvents(await listDebtPayments(db, id)); } catch (cause) { setError(String(cause)); }
  };
  return <Screen scrollRef={scrollRef}>
    <BackLink fallback="/profile" />
    <PageHeader eyebrow="PLAN" title="Debts and receivables" subtitle="Track what you owe and what others owe you." />
    <InlineMessage message="Credit purchase installments also reduce the chosen wallet. Other debt records track the amount only." />
    <AppButton title={creating ? 'Close form' : 'Add debt or receivable'} onPress={() => { setEditingId(null); setCreating(!creating); }} secondary />
    {creating && <Surface><View style={styles.stack}>
      <Field label="Type"><View style={styles.row}><ChoiceChip label="I owe" selected={kind === 'payable'} onPress={() => setKind('payable')} /><ChoiceChip label="Owed to me" selected={kind === 'receivable'} onPress={() => setKind('receivable')} /></View></Field>
      <Field label="Description"><Input value={name} onChangeText={setName} placeholder="e.g. Laptop installment" maxLength={60} /></Field>
      <Field label="Person or institution"><Input value={party} onChangeText={setParty} placeholder="Name" maxLength={60} /></Field>
      <Field label="Original amount"><MoneyInput value={amount} onChangeText={setAmount} /></Field>
      <Field label="Due date (optional)">{dueDate ? <><DateField value={dueDate} onChange={setDueDate} />
        <Pressable onPress={() => setDueDate('')}><Text style={{ color: colors.primary }}>{t('Clear date')}</Text></Pressable></>
        : <AppButton title="Set date" onPress={() => setDueDate(format(new Date(), 'yyyy-MM-dd'))} secondary />}</Field>
      <AppButton title={editingId ? 'Save changes' : 'Save record'} loading={busy} onPress={() => void run(async () => {
        const parsed = parseRupiahInput(amount);
        if (!parsed) throw new Error('Enter a positive amount.');
        const input = { kind, name, party, amount: parsed, dueDate: dueDate.trim() || null };
        if (editingId) await updateDebt(db, editingId, input); else await createDebt(db, input);
        setName(''); setParty(''); setAmount(''); setDueDate(''); setEditingId(null); setCreating(false);
      })} />
    </View></Surface>}
    {error && <InlineMessage message={error} danger />}
    {debts.length === 0 ? <InlineMessage message="No debts or receivables yet." /> : debts.map((debt) => {
      const remaining = debt.amount - debt.paid;
      return <Surface key={debt.id}><View style={styles.stack}>
        <Pressable style={styles.row} onPress={() => void open(debt.id)} accessibilityRole="button">
          <HandCoins size={21} color={colors.primary} />
          <View style={styles.flex}><Text style={[styles.title, { color: colors.text }]}>{debt.name}</Text>
            <Text style={[styles.muted, { color: colors.muted }]}>{t(debt.kind === 'payable' ? 'I owe' : 'Owed to me')} · {debt.party}</Text></View>
          {selected === debt.id ? <ChevronDown size={19} color={colors.muted} /> : <ChevronRight size={19} color={colors.muted} />}
        </Pressable>
        <Text style={[styles.amount, { color: remaining ? colors.text : colors.income }]}>{money(remaining)}</Text>
        <Text style={[styles.muted, { color: colors.muted }]}>{remaining ? t('Remaining') : t('Paid off')} · {t('Original amount')}: {money(debt.amount)}{debt.due_date ? ` · ${t('Due')}: ${date(parseISO(debt.due_date), 'd MMM yyyy')}` : ''}</Text>
        {selected === debt.id && <View style={styles.stack}>
          <Pressable onPress={() => { setEditingId(debt.id); setKind(debt.kind); setName(debt.name); setParty(debt.party); setAmount(String(debt.amount)); setDueDate(debt.due_date ?? ''); setCreating(true); requestAnimationFrame(() => scrollRef.current?.scrollTo({ y: 0, animated: true })); }}>
            <Text style={{ color: colors.primary }}>{t('Edit record')}</Text>
          </Pressable>
          {remaining > 0 && <><Field label="Record payment"><MoneyInput value={payment} onChangeText={setPayment} /></Field>
            {debt.purchase_category_id && <Field label="Pay from wallet"><View style={styles.row}>{wallets.map((wallet) =>
              <ChoiceChip key={wallet.id} label={wallet.name} translateLabel={false} selected={paymentWalletId === wallet.id}
                onPress={() => setPaymentWalletId(wallet.id)} />)}</View>
              {paymentWalletId && <Text style={[styles.muted, { color: colors.muted }]}>{t('Available: {amount}', { amount: money(wallets.find((wallet) => wallet.id === paymentWalletId)?.balance ?? 0) })}</Text>}
            </Field>}
            <AppButton title="Save payment" loading={busy} onPress={() => void run(async () => {
              const parsed = parseRupiahInput(payment);
              if (!parsed) throw new Error('Enter a positive amount.');
              if (debt.purchase_category_id) {
                if (!paymentWalletId) throw new Error('Choose a wallet to pay this credit purchase.');
                await payCreditPurchase(db, debt.id, paymentWalletId, parsed, format(new Date(), 'yyyy-MM-dd'));
              } else await addDebtPayment(db, debt.id, parsed, format(new Date(), 'yyyy-MM-dd'));
              setPayment('');
            })} /></>}
          {events.map((event) => <View key={event.id} style={styles.row}>
            <Text style={[styles.flex, styles.muted, { color: colors.text }]}>{date(parseISO(event.date), 'd MMM yyyy')} · {money(event.amount)}</Text>
            <Pressable onPress={() => Alert.alert(t('Delete payment?'), event.transaction_id
              ? t('This also removes the wallet expense.') : t('This removes the recorded payment.'), [
              { text: t('Cancel'), style: 'cancel' },
              { text: t('Delete'), style: 'destructive', onPress: () => void run(() => deleteDebtPayment(db, event.id)) },
            ])} accessibilityRole="button" accessibilityLabel={t('Delete payment')}><Trash2 size={18} color={colors.expense} /></Pressable>
          </View>)}
          <Pressable onPress={() => Alert.alert(t('Delete record?'), debt.purchase_category_id
            ? `${debt.name}\n${t('Past installment transactions remain in Activity.')}` : debt.name,
          [{ text: t('Cancel'), style: 'cancel' }, { text: t('Delete'), style: 'destructive', onPress: () => void run(async () => { await deleteDebt(db, debt.id); setSelected(null); setEvents([]); }) }])}>
            <Text style={{ color: colors.expense }}>{t('Delete record')}</Text>
          </Pressable>
        </View>}
      </View></Surface>;
    })}
  </Screen>;
}
const styles = StyleSheet.create({ stack: { gap: spacing.md }, row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.md }, flex: { flex: 1 }, title: { fontSize: typography.body, fontWeight: '600' }, muted: { fontSize: typography.label }, amount: { fontSize: 22, fontWeight: '600' } });
