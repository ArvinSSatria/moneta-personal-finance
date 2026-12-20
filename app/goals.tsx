import { format, parseISO } from 'date-fns';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { ChevronDown, ChevronRight, ShieldPlus, Target, Trash2 } from 'lucide-react-native';
import { useCallback, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { AppText as Text } from '@/src/components/app-text';
import { BackLink } from '@/src/components/back-link';
import { AppButton, ChoiceChip, Field, InlineMessage, Input, MoneyInput } from '@/src/components/form-controls';
import { PageHeader, Screen, Surface } from '@/src/components/screen';
import { addContribution, createGoal, deleteContribution, deleteGoal, listContributions, listGoals, updateGoal, type PlanEvent, type SavingsGoal } from '@/src/database/repositories/planning';
import { ensureEmergencyReminderPermission, getEmergencyFundSettings, saveEmergencyFundSettings, syncEmergencyFundReminder } from '@/src/features/goals/emergency-fund';
import { DateField } from '@/src/features/transactions/date-field';
import { useI18n } from '@/src/i18n';
import { spacing, typography } from '@/src/theme/tokens';
import { useTheme } from '@/src/theme/use-theme';
import { parseRupiahInput } from '@/src/utils/money';
import { usePrivateRupiah } from '@/src/utils/use-private-rupiah';

export default function GoalsScreen() {
  const db = useSQLiteContext();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const { colors } = useTheme();
  const { t, date, language } = useI18n();
  const money = usePrivateRupiah();
  const [goals, setGoals] = useState<SavingsGoal[]>([]);
  const [events, setEvents] = useState<PlanEvent[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [target, setTarget] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [contribution, setContribution] = useState('');
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [emergencyGoalId, setEmergencyGoalId] = useState<number | null>(null);
  const [activeReminderDay, setActiveReminderDay] = useState<number | null>(null);
  const [emergencyCreating, setEmergencyCreating] = useState(false);
  const [reminderDay, setReminderDay] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(async () => {
    const [nextGoals, emergency] = await Promise.all([listGoals(db), getEmergencyFundSettings(db)]);
    setGoals(nextGoals);
    setEmergencyGoalId(nextGoals.some((goal) => goal.id === emergency.goalId) ? emergency.goalId : null);
    setActiveReminderDay(emergency.reminderDay);
    if (selected) setEvents(await listContributions(db, selected));
  }, [db, selected]);
  useFocusEffect(useCallback(() => {
    void reload().then(() => syncEmergencyFundReminder(db, language)).catch((cause: unknown) => setError(String(cause)));
  }, [reload, db, language]));
  const run = async (task: () => Promise<void>) => {
    setBusy(true); setError(null);
    try { await task(); await reload(); } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
    finally { setBusy(false); }
  };
  const open = async (id: number) => {
    if (selected === id) { setSelected(null); setEvents([]); return; }
    setSelected(id); setContribution('');
    try { setEvents(await listContributions(db, id)); } catch (cause) { setError(String(cause)); }
  };
  return <Screen scrollRef={scrollRef}>
    <BackLink label="Profile" />
    <PageHeader eyebrow="PLAN" title="Savings goals" subtitle="Set a target and track your progress." />
    <InlineMessage message="Goal progress is a planning record. Add a transfer separately when you move money between wallets." />
    {!emergencyGoalId && !emergencyCreating && <Surface><View style={styles.stack}>
      <View style={styles.row}><ShieldPlus size={23} color={colors.primary} />
        <Text style={[styles.title, styles.flex, { color: colors.text }]}>{t('Emergency fund')}</Text></View>
      <Text style={[styles.muted, { color: colors.muted }]}>{t('Set aside money for unexpected needs and get a monthly saving reminder.')}</Text>
      <AppButton title="Create emergency fund" secondary onPress={() => {
        setEditingId(null); setEmergencyCreating(true); setCreating(true);
        setName(language === 'id' ? 'Dana darurat' : 'Emergency fund'); setTarget(''); setTargetDate(''); setReminderDay(null);
        requestAnimationFrame(() => scrollRef.current?.scrollTo({ y: 0, animated: true }));
      }} />
    </View></Surface>}
    <AppButton title={creating ? 'Close form' : 'Add goal'} onPress={() => {
      setEditingId(null); setCreating(!creating); setEmergencyCreating(false);
    }} secondary />
    {creating && <Surface><View style={styles.stack}>
      {emergencyCreating && <Text style={[styles.title, { color: colors.text }]}>{t('Emergency fund')}</Text>}
      <Field label="Goal name"><Input value={name} onChangeText={setName} placeholder="e.g. Emergency fund" maxLength={60} /></Field>
      <Field label="Target amount"><MoneyInput value={target} onChangeText={setTarget} /></Field>
      <Field label="Target date (optional)">{targetDate ? <><DateField value={targetDate} onChange={setTargetDate} />
        <Pressable onPress={() => setTargetDate('')}><Text style={{ color: colors.primary }}>{t('Clear date')}</Text></Pressable></>
        : <AppButton title="Set date" onPress={() => setTargetDate(format(new Date(), 'yyyy-MM-dd'))} secondary />}</Field>
      {emergencyCreating && <Field label="Monthly saving reminder"><View style={styles.reminderChoices}>
        {([null, 1, 5, 10, 15, 20, 25] as const).map((day) => <ChoiceChip key={day ?? 'off'}
          label={day === null ? 'Off' : t('Day {day}', { day })} selected={reminderDay === day} onPress={() => setReminderDay(day)} />)}
      </View><Text style={[styles.muted, { color: colors.muted }]}>{t('Reminder appears at 09:00 on this device. Saving progress does not change wallet balances.')}</Text></Field>}
      <AppButton title={editingId ? 'Save changes' : 'Save goal'} loading={busy} onPress={() => void run(async () => {
        const amount = parseRupiahInput(target);
        if (!amount) throw new Error('Enter a positive target amount.');
        if (emergencyCreating && reminderDay) await ensureEmergencyReminderPermission(language);
        const input = { name, targetAmount: amount, targetDate: targetDate.trim() || null };
        const id = editingId ?? await createGoal(db, input);
        if (!editingId) setEditingId(id);
        if (editingId) await updateGoal(db, editingId, input);
        if (emergencyCreating) await saveEmergencyFundSettings(db, { goalId: id, reminderDay }, language);
        setName(''); setTarget(''); setTargetDate(''); setEditingId(null); setCreating(false); setEmergencyCreating(false);
      })} />
    </View></Surface>}
    {error && <InlineMessage message={error} danger />}
    {goals.length === 0 ? <InlineMessage message="No savings goals yet." /> : [...goals].sort((a, b) =>
      Number(b.id === emergencyGoalId) - Number(a.id === emergencyGoalId)).map((goal) => {
      const progress = Math.min(goal.saved / goal.target_amount, 1);
      return <Surface key={goal.id}><View style={styles.stack}>
        <Pressable style={styles.row} onPress={() => void open(goal.id)} accessibilityRole="button">
          {goal.id === emergencyGoalId ? <ShieldPlus size={21} color={colors.primary} /> : <Target size={21} color={colors.primary} />}
          <View style={styles.flex}><Text style={[styles.title, { color: colors.text }]}>{goal.name}</Text>
            <Text style={[styles.muted, { color: colors.muted }]}>{money(goal.saved)} / {money(goal.target_amount)}</Text></View>
          {selected === goal.id ? <ChevronDown size={19} color={colors.muted} /> : <ChevronRight size={19} color={colors.muted} />}
        </Pressable>
        <View style={[styles.track, { backgroundColor: colors.softPrimary }]}><View style={[styles.fill, { width: `${progress * 100}%`, backgroundColor: colors.primary }]} /></View>
        <Text style={[styles.muted, { color: colors.muted }]}>{Math.round(progress * 100)}%{goal.target_date ? ` · ${t('Target date')}: ${date(parseISO(goal.target_date), 'd MMM yyyy')}` : ''}</Text>
        {goal.id === emergencyGoalId && <Text style={[styles.muted, { color: colors.muted }]}>{t('Monthly saving reminder')}: {activeReminderDay && progress < 1
          ? t('Day {day}', { day: activeReminderDay }) : t('Off')}{progress >= 1 ? ` · ${t('Target reached')}` : ''}</Text>}
        {selected === goal.id && <View style={styles.stack}>
          <Pressable onPress={() => { setEditingId(goal.id); setName(goal.name); setTarget(String(goal.target_amount)); setTargetDate(goal.target_date ?? '');
            setEmergencyCreating(goal.id === emergencyGoalId);
            void getEmergencyFundSettings(db).then((settings) => setReminderDay(settings.reminderDay));
            setCreating(true); requestAnimationFrame(() => scrollRef.current?.scrollTo({ y: 0, animated: true })); }}>
            <Text style={{ color: colors.primary }}>{t('Edit goal')}</Text>
          </Pressable>
          {!emergencyGoalId && <Pressable onPress={() => void run(() => saveEmergencyFundSettings(db, { goalId: goal.id, reminderDay: null }, language))}
            accessibilityRole="button"><Text style={{ color: colors.primary }}>{t('Use as emergency fund')}</Text></Pressable>}
          <Field label="Add saved amount"><MoneyInput value={contribution} onChangeText={setContribution} /></Field>
          <AppButton title="Record saving" loading={busy} onPress={() => void run(async () => {
            const amount = parseRupiahInput(contribution);
            if (!amount) throw new Error('Enter a positive amount.');
            await addContribution(db, goal.id, amount, format(new Date(), 'yyyy-MM-dd'));
            if (goal.id === emergencyGoalId) await syncEmergencyFundReminder(db, language).catch(() => undefined);
            setContribution('');
          })} />
          {events.map((event) => <View key={event.id} style={styles.row}>
            <Text style={[styles.flex, styles.muted, { color: colors.text }]}>{date(parseISO(event.date), 'd MMM yyyy')} · {money(event.amount)}</Text>
            <Pressable onPress={() => void run(async () => {
              await deleteContribution(db, event.id);
              if (goal.id === emergencyGoalId) await syncEmergencyFundReminder(db, language).catch(() => undefined);
            })} accessibilityRole="button" accessibilityLabel={t('Delete saving record')}><Trash2 size={18} color={colors.expense} /></Pressable>
          </View>)}
          <Pressable onPress={() => Alert.alert(t('Delete goal?'), goal.name, [{ text: t('Cancel'), style: 'cancel' }, { text: t('Delete'), style: 'destructive', onPress: () => void run(async () => {
            await deleteGoal(db, goal.id);
            if (goal.id === emergencyGoalId) await saveEmergencyFundSettings(db, { goalId: null, reminderDay: null }, language);
            setSelected(null); setEvents([]);
          }) }])}>
            <Text style={{ color: colors.expense }}>{t('Delete goal')}</Text>
          </Pressable>
        </View>}
      </View></Surface>;
    })}
  </Screen>;
}
const styles = StyleSheet.create({ stack: { gap: spacing.md }, row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md }, flex: { flex: 1 }, title: { fontSize: typography.body, fontWeight: '600' }, muted: { fontSize: typography.label, lineHeight: 19 }, reminderChoices: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }, track: { height: 8, borderRadius: 8, overflow: 'hidden' }, fill: { height: '100%' } });
