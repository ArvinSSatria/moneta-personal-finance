import { format, parseISO } from 'date-fns';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { CalendarClock, ChevronDown, ChevronRight, Trash2 } from 'lucide-react-native';
import { useCallback, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { AppText as Text } from '@/src/components/app-text';
import { BackLink } from '@/src/components/back-link';
import { AppButton, ChoiceChip, Field, InlineMessage, Input, MoneyInput } from '@/src/components/form-controls';
import { PageHeader, Screen, Surface } from '@/src/components/screen';
import { createBill, deleteBill, listBillPayments, listBills, payBill, setBillActive, updateBill,
  type Bill, type BillFrequency, type BillPayment } from '@/src/database/repositories/bills';
import { listCategories } from '@/src/database/repositories/categories';
import { InsufficientWalletBalanceError, listWalletsWithBalances, type WalletWithBalance } from '@/src/database/repositories/wallets';
import { ensureBillReminderPermission, syncBillReminders } from '@/src/features/bills/bill-reminders';
import { useDemoModeStore } from '@/src/features/demo/demo-mode';
import { DateField } from '@/src/features/transactions/date-field';
import { useI18n } from '@/src/i18n';
import { spacing, typography } from '@/src/theme/tokens';
import { useTheme } from '@/src/theme/use-theme';
import type { Category } from '@/src/types/finance';
import { parseRupiahInput } from '@/src/utils/money';
import { usePrivateRupiah } from '@/src/utils/use-private-rupiah';

export default function BillsScreen() {
  const db = useSQLiteContext();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const selectedRef = useRef<number | null>(null);
  const { colors } = useTheme();
  const { t, language, categoryName, date } = useI18n();
  const money = usePrivateRupiah();
  const demoEnabled = useDemoModeStore((state) => state.enabled);
  const [bills, setBills] = useState<Bill[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [wallets, setWallets] = useState<WalletWithBalance[]>([]);
  const [payments, setPayments] = useState<BillPayment[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [categoryId, setCategoryId] = useState(0);
  const [walletId, setWalletId] = useState(0);
  const [frequency, setFrequency] = useState<BillFrequency>('monthly');
  const [dueDate, setDueDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [reminderDays, setReminderDays] = useState<number | null>(null);
  const [payingId, setPayingId] = useState<number | null>(null);
  const [paymentWalletId, setPaymentWalletId] = useState(0);
  const [paymentDate, setPaymentDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const [nextBills, nextCategories, nextWallets] = await Promise.all([
      listBills(db), listCategories(db, 'expense'), listWalletsWithBalances(db),
    ]);
    setBills(nextBills); setCategories(nextCategories); setWallets(nextWallets);
    setCategoryId((current) => nextCategories.some((item) => item.id === current) ? current : nextCategories[0]?.id ?? 0);
    setWalletId((current) => nextWallets.some((item) => item.id === current) ? current : nextWallets[0]?.id ?? 0);
    setPaymentWalletId((current) => nextWallets.some((item) => item.id === current) ? current : nextWallets[0]?.id ?? 0);
    if (selectedRef.current) setPayments(await listBillPayments(db, selectedRef.current));
  }, [db]);
  useFocusEffect(useCallback(() => {
    let active = true;
    setLoading(true);
    reload().then(() => syncBillReminders(db, language)).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : String(cause));
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [reload, db, language]));

  const run = async (task: () => Promise<void>, success?: string) => {
    setBusy(true); setError(null); setNotice(null);
    try {
      await task(); await reload();
      if (success) setNotice(success);
      try { await syncBillReminders(db, language); }
      catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
    } catch (cause) {
      if (cause instanceof InsufficientWalletBalanceError) {
        const wallet = wallets.find((item) => item.id === cause.walletId);
        setError(t('The {wallet} balance is {available}, short by {shortage}. Choose another wallet or reduce the payment amount.', {
          wallet: wallet?.name ?? t('Wallet'), available: money(cause.available), shortage: money(cause.required - cause.available),
        }));
      } else setError(cause instanceof Error ? cause.message : String(cause));
    } finally { setBusy(false); }
  };
  const save = async () => {
    const value = parseRupiahInput(amount);
    if (!value || !name.trim() || !categoryId || !walletId) { setError('Fill in the bill, amount, category, and wallet.'); return; }
    await run(async () => {
      if (reminderDays !== null) await ensureBillReminderPermission(language);
      const input = { name, amount: value, categoryId, walletId, frequency, nextDueDate: dueDate, reminderDays };
      if (editingId) await updateBill(db, editingId, input); else await createBill(db, input);
      setCreating(false); setEditingId(null); setName(''); setAmount(''); setReminderDays(null);
    }, 'Bill saved.');
  };
  const edit = (bill: Bill) => {
    setEditingId(bill.id); setCreating(true); setName(bill.name); setAmount(String(bill.amount));
    setCategoryId(bill.category_id); setWalletId(bill.wallet_id); setFrequency(bill.frequency);
    setDueDate(bill.next_due_date); setReminderDays(bill.reminder_days);
    requestAnimationFrame(() => scrollRef.current?.scrollTo({ y: 0, animated: true }));
  };
  const open = async (bill: Bill) => {
    setError(null);
    if (selected === bill.id) { selectedRef.current = null; setSelected(null); setPayments([]); setPayingId(null); return; }
    selectedRef.current = bill.id;
    setSelected(bill.id); setPayingId(null); setPaymentWalletId(bill.wallet_id);
    setPayments([]);
    try { setPayments(await listBillPayments(db, bill.id)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
  };
  const today = format(new Date(), 'yyyy-MM-dd');
  return <Screen scrollRef={scrollRef}>
    <BackLink />
    <PageHeader eyebrow="PLAN" title="Bills & recurring transactions" subtitle="Track due dates and confirm each payment before it changes your wallet." />
    <AppButton title={creating ? 'Close form' : 'Add bill'} secondary onPress={() => {
      setCreating(!creating); setEditingId(null); setName(''); setAmount('');
      setFrequency('monthly'); setDueDate(format(new Date(), 'yyyy-MM-dd')); setReminderDays(null); setError(null);
    }} />
    {creating && <Surface><View style={styles.stack}>
      <Field label="Bill name"><Input value={name} onChangeText={setName} placeholder="e.g. Internet" maxLength={60} /></Field>
      <Field label="Amount"><MoneyInput value={amount} onChangeText={setAmount} /></Field>
      <Field label="Frequency"><View style={styles.choices}>
        {(['once', 'weekly', 'monthly'] as const).map((item) =>
          <ChoiceChip key={item} label={item === 'once' ? 'One time' : item === 'weekly' ? 'Weekly' : 'Monthly'}
            selected={frequency === item} onPress={() => setFrequency(item)} />)}
      </View></Field>
      <Field label="Next due date"><DateField value={dueDate} onChange={setDueDate} /></Field>
      <Field label="Category"><View style={styles.choices}>{categories.map((category) =>
        <ChoiceChip key={category.id} label={categoryName(category.name, Boolean(category.is_default))} translateLabel={false}
          selected={categoryId === category.id} onPress={() => setCategoryId(category.id)} />)}</View></Field>
      <Field label="Default wallet"><View style={styles.choices}>{wallets.map((wallet) =>
        <ChoiceChip key={wallet.id} label={wallet.name} translateLabel={false} selected={walletId === wallet.id}
          onPress={() => setWalletId(wallet.id)} />)}</View>
        {wallets.length === 0 && <AppButton title="Create a wallet" secondary onPress={() => router.push('/wallets/new')} />}
      </Field>
      <Field label="Local reminder">{demoEnabled ? <Text style={[styles.hint, { color: colors.muted }]}>{t('Bill reminders are unavailable in demo mode.')}</Text> : <><View style={styles.choices}>
        {([null, 0, 1, 3, 7] as const).map((days) =>
          <ChoiceChip key={days ?? 'off'} label={days === null ? 'Off' : days === 0 ? 'On due date' : days === 1 ? '1 day before' : t('{count} days before', { count: days })}
            selected={reminderDays === days} onPress={() => setReminderDays(days)} />)}
      </View><Text style={[styles.hint, { color: colors.muted }]}>{t('Bill reminders appear on this device at 09:00.')}</Text></>}</Field>
      {error && <InlineMessage message={error} danger />}
      <AppButton title={editingId ? 'Save changes' : 'Save bill'} onPress={() => void save()} loading={busy} />
    </View></Surface>}
    {!creating && !payingId && error && <InlineMessage message={error} danger />}
    {notice && <InlineMessage message={notice} />}
    {loading ? <InlineMessage message="Loading bills…" /> : bills.length === 0 ? <InlineMessage message="No bills yet. Add a recurring expense to get started." /> :
      bills.map((bill) => {
        const overdue = Boolean(bill.active && bill.next_due_date < today);
        const dueToday = Boolean(bill.active && bill.next_due_date === today);
        const completed = !bill.active && bill.frequency === 'once' && bill.payment_count > 0;
        return <Surface key={bill.id}><View style={styles.stack}>
          <Pressable onPress={() => void open(bill)} accessibilityRole="button" style={styles.row}>
            <CalendarClock color={colors.primary} size={21} />
            <View style={styles.flex}>
              <Text style={[styles.title, { color: colors.text }]}>{bill.name}</Text>
              <Text style={[styles.hint, { color: colors.muted }]}>{t(bill.frequency === 'once' ? 'One time' : bill.frequency === 'weekly' ? 'Weekly' : 'Monthly')} · {bill.wallet_name}</Text>
            </View>
            {selected === bill.id ? <ChevronDown color={colors.muted} size={18} /> : <ChevronRight color={colors.muted} size={18} />}
          </Pressable>
          <View style={styles.billMeta}>
            <Text style={[styles.amount, { color: colors.text }]}>{money(bill.amount)}</Text>
            <Text style={[styles.status, { color: overdue ? colors.expense : dueToday ? colors.primary : colors.muted }]}>
              {t(completed ? 'Completed' : !bill.active ? 'Paused' : overdue ? 'Overdue' : dueToday ? 'Due today' : 'Due {date}',
                { date: date(parseISO(bill.next_due_date), 'd MMM yyyy') })}
            </Text>
          </View>
          {selected === bill.id && <View style={styles.stack}>
            <Text style={[styles.hint, { color: colors.muted }]}>{categoryName(bill.category_name, Boolean(bill.category_is_default))}</Text>
            {bill.active && <AppButton title="Mark as paid" onPress={() => {
              setPayingId(payingId === bill.id ? null : bill.id);
              setPaymentWalletId(bill.wallet_id); setPaymentDate(today);
            }} secondary />}
            {payingId === bill.id && <View style={[styles.paymentPanel, { borderColor: colors.border }]}>
              <Text style={[styles.title, { color: colors.text }]}>{t('Confirm payment')} · {money(bill.amount)}</Text>
              <Field label="Pay from wallet"><View style={styles.choices}>{wallets.map((wallet) =>
                <ChoiceChip key={wallet.id} label={wallet.name} translateLabel={false} selected={paymentWalletId === wallet.id}
                  onPress={() => setPaymentWalletId(wallet.id)} />)}</View></Field>
              <Text style={[styles.hint, { color: colors.muted }]}>{t('Available: {amount}', {
                amount: money(wallets.find((wallet) => wallet.id === paymentWalletId)?.balance ?? 0),
              })}</Text>
              <Field label="Payment date"><DateField value={paymentDate} onChange={setPaymentDate} /></Field>
              {error && <InlineMessage message={error} danger />}
              <AppButton title="Confirm payment" loading={busy} onPress={() => void run(async () => {
                await payBill(db, bill.id, paymentWalletId, paymentDate); setPayingId(null);
              }, 'Payment recorded.')} />
            </View>}
            <View style={styles.actions}>
              <Pressable onPress={() => edit(bill)} accessibilityRole="button"
                style={[styles.actionButton, { backgroundColor: colors.softPrimary }]}>
                <Text style={[styles.actionText, { color: colors.primary }]}>{t('Edit record')}</Text>
              </Pressable>
              {!completed && <Pressable onPress={() => void run(() => setBillActive(db, bill.id, !bill.active), bill.active ? 'Bill paused.' : 'Bill resumed.')}
                accessibilityRole="button" disabled={busy} style={[styles.actionButton, { backgroundColor: colors.softPrimary }]}>
                <Text style={[styles.actionText, { color: colors.primary }]}>{t(bill.active ? 'Pause' : 'Resume')}</Text>
              </Pressable>
              }
              <Pressable onPress={() => Alert.alert(t('Delete bill?'), `${bill.name}\n${t('Past payments remain in Transactions.')}`, [
                { text: t('Cancel'), style: 'cancel' },
                { text: t('Delete'), style: 'destructive', onPress: () => void run(async () => {
                  await deleteBill(db, bill.id); selectedRef.current = null; setSelected(null); setPayments([]); setPayingId(null);
                }, 'Bill deleted.') },
              ])} accessibilityRole="button" accessibilityLabel={t('Delete bill')}
                style={[styles.actionButton, { backgroundColor: colors.softExpense }]}>
                <Trash2 color={colors.expense} size={15} />
                <Text style={[styles.actionText, { color: colors.expense }]}>{t('Delete')}</Text>
              </Pressable>
            </View>
            {payments.length > 0 && <View style={styles.stack}>
              <Text style={[styles.title, { color: colors.text }]}>{t('Payment history')}</Text>
              {payments.map((payment) => <Pressable key={payment.id} onPress={() => router.push({ pathname: '/transactions/[id]', params: { id: String(payment.transaction_id) } })}
                accessibilityRole="button" style={styles.row}>
                <Text style={[styles.hint, styles.flex, { color: colors.text }]}>{date(parseISO(payment.paid_date), 'd MMM yyyy')} · {payment.wallet_name}</Text>
                <Text style={[styles.hint, { color: colors.primary }]}>{money(payment.amount)}</Text>
                <ChevronRight color={colors.primary} size={16} />
              </Pressable>)}
            </View>}
          </View>}
        </View></Surface>;
      })}
  </Screen>;
}

const styles = StyleSheet.create({
  stack: { gap: spacing.md }, row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }, flex: { flex: 1 },
  title: { fontSize: typography.body, fontWeight: '700' }, hint: { fontSize: typography.label, lineHeight: 18 },
  amount: { fontSize: 20, fontWeight: '700' }, status: { fontSize: typography.label, fontWeight: '600' },
  billMeta: { gap: spacing.xs },
  paymentPanel: { borderWidth: 1, borderRadius: 16, padding: spacing.md, gap: spacing.md },
  actions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
  actionButton: { minHeight: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs,
    borderRadius: 10, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  actionText: { fontSize: typography.label, fontWeight: '700' },
});
