import { format, parseISO } from 'date-fns';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { ArrowLeftRight, ChevronDown, ChevronRight, Eye, EyeOff, Gem, Plus, Settings2, Wallet, X } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText as Text } from '@/src/components/app-text';

import { BackLink } from '@/src/components/back-link';
import { AppButton, ChoiceChip, InlineMessage } from '@/src/components/form-controls';
import { Screen, Surface } from '@/src/components/screen';
import { listAssets } from '@/src/database/repositories/assets';
import { getExcludedWalletIds, setExcludedWalletIds } from '@/src/database/repositories/balance-settings';
import { listWalletsWithBalances, type WalletWithBalance } from '@/src/database/repositories/wallets';
import { getMonthlyWealthHistory, type MonthlyWealth } from '@/src/database/repositories/wealth-history';
import { useBalanceVisibility } from '@/src/features/dashboard/balance-visibility';
import { assetTypes } from '@/src/features/assets/asset-types';
import { useI18n } from '@/src/i18n';
import { radius, spacing, typography } from '@/src/theme/tokens';
import { useTheme } from '@/src/theme/use-theme';
import type { Asset } from '@/src/types/finance';
import { usePrivateRupiah } from '@/src/utils/use-private-rupiah';

type Filter = 'all' | 'wallets' | 'assets';

export default function BalancesScreen() {
  const { section } = useLocalSearchParams<{ section?: string }>();
  const initialSection: Filter = section === 'wallets' || section === 'assets' ? section : 'all';
  const db = useSQLiteContext();
  const { colors } = useTheme();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const formatRupiah = usePrivateRupiah();
  const visible = useBalanceVisibility((state) => state.visible);
  const toggleVisible = useBalanceVisibility((state) => state.toggle);
  const [wallets, setWallets] = useState<WalletWithBalance[]>([]);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [growth, setGrowth] = useState<MonthlyWealth[]>([]);
  const [growthOpen, setGrowthOpen] = useState(false);
  const [walletsOpen, setWalletsOpen] = useState(initialSection === 'wallets');
  const [assetsOpen, setAssetsOpen] = useState(initialSection === 'assets');
  const [excluded, setExcluded] = useState<Set<number>>(new Set());
  const [draftExcluded, setDraftExcluded] = useState<Set<number>>(new Set());
  const [filter, setFilter] = useState<Filter>(initialSection);
  const [soldOpen, setSoldOpen] = useState(false);
  const [excludedOpen, setExcludedOpen] = useState(false);
  const [sheetMode, setSheetMode] = useState<'add' | 'settings' | null>(null);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);
  const sheetOffset = useRef(new Animated.Value(540)).current;

  useFocusEffect(useCallback(() => {
    let active = true;
    setLoading(true);
    Promise.all([listWalletsWithBalances(db), listAssets(db), getExcludedWalletIds(db)])
      .then(async ([nextWallets, nextAssets, nextExcluded]) => {
        const nextGrowth = await getMonthlyWealthHistory(db, format(new Date(), 'yyyy-MM'), nextExcluded);
        if (active) { setWallets(nextWallets); setAssets(nextAssets); setExcluded(nextExcluded); setGrowth(nextGrowth); setError(null); }
      }).catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Could not load balances.');
      }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [db, refresh]));

  useEffect(() => {
    if (sheetMode) Animated.timing(sheetOffset, { toValue: 0, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [sheetMode, sheetOffset]);

  const openSheet = (mode: 'add' | 'settings') => {
    if (mode === 'settings') setDraftExcluded(new Set(excluded));
    setSaveError(null);
    sheetOffset.setValue(540);
    setSheetMode(mode);
  };
  const closeSheet = () => {
    if (saving) return;
    Animated.timing(sheetOffset, { toValue: 540, duration: 190, easing: Easing.in(Easing.cubic), useNativeDriver: true })
      .start(() => setSheetMode(null));
  };
  const chooseAdd = (destination: '/wallets/new' | '/holdings/new') => {
    Animated.timing(sheetOffset, { toValue: 540, duration: 190, easing: Easing.in(Easing.cubic), useNativeDriver: true })
      .start(() => { setSheetMode(null); router.push(destination); });
  };
  const changeWallet = (id: number, included: boolean) => {
    setDraftExcluded((current) => {
      const next = new Set(current);
      if (included) next.delete(id); else next.add(id);
      return next;
    });
  };
  const saveSettings = async () => {
    if (saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      await setExcludedWalletIds(db, [...draftExcluded]);
      setExcluded(new Set(draftExcluded));
      setRefresh((value) => value + 1);
      Animated.timing(sheetOffset, { toValue: 540, duration: 190, useNativeDriver: true })
        .start(() => setSheetMode(null));
    } catch (cause) {
      setSaveError(cause instanceof Error ? cause.message : 'Could not save balance settings.');
    } finally { setSaving(false); }
  };

  const countedWallets = wallets.filter((wallet) => !excluded.has(wallet.id));
  const ignoredWallets = wallets.filter((wallet) => excluded.has(wallet.id));
  const activeAssets = assets.filter((asset) => !asset.sold_at);
  const soldAssets = assets.filter((asset) => Boolean(asset.sold_at));
  const walletTotal = countedWallets.reduce((sum, wallet) => sum + wallet.balance, 0);
  const assetTotal = activeAssets.reduce((sum, asset) => sum + asset.current_value, 0);
  const debtTotal = assets.reduce((sum, asset) => sum + asset.outstanding_debt, 0);
  const netWorth = walletTotal + assetTotal - debtTotal;
  const draftTotal = wallets.filter((wallet) => !draftExcluded.has(wallet.id)).reduce((sum, wallet) => sum + wallet.balance, 0);
  const digitalWallets = countedWallets.filter((wallet) => wallet.type === 'ewallet').reduce((sum, wallet) => sum + wallet.balance, 0);
  const bankAndCash = countedWallets.filter((wallet) => wallet.type !== 'ewallet').reduce((sum, wallet) => sum + wallet.balance, 0);
  const investments = activeAssets.filter((asset) => asset.type === 'investment').reduce((sum, asset) => sum + asset.current_value, 0);
  const otherAssets = activeAssets.filter((asset) => asset.type !== 'investment').reduce((sum, asset) => sum + asset.current_value, 0);
  const chartValues = growth.map((item, index) => index === growth.length - 1
    ? { ...item, digitalWallets, bankAndCash, investments, otherAssets } : item);

  return <>
    <Screen>
      <View style={styles.intro}>
        <View style={styles.topRow}>
          <BackLink label="Balances" />
          <View style={styles.actions}>
            <Pressable accessibilityRole="button" accessibilityLabel={t('Add')} onPress={() => openSheet('add')} style={[styles.action, { backgroundColor: colors.softPrimary }]}>
              <Plus color={colors.primary} size={17} /><Text style={[styles.actionText, { color: colors.primary }]}>{t('Add')}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={t('Transfer money')} onPress={() => router.push('/transfers/new')}
              style={[styles.action, { backgroundColor: colors.softPrimary }]}><ArrowLeftRight color={colors.primary} size={18} /></Pressable>
            <Pressable accessibilityRole="button" onPress={() => openSheet('settings')} style={[styles.action, { backgroundColor: colors.softPrimary }]}>
              <Settings2 color={colors.primary} size={17} /><Text style={[styles.actionText, { color: colors.primary }]}>{t('Manage')}</Text>
            </Pressable>
          </View>
        </View>
        {loading ? <InlineMessage message="Loading balances…" /> : error ? <InlineMessage message={error} danger /> : <>
          <View style={styles.totalBlock}>
            <View style={styles.totalHeader}>
              <Text style={[styles.totalLabel, { color: colors.muted }]}>{t('Net worth')}</Text>
              <Pressable onPress={toggleVisible} accessibilityRole="button" accessibilityLabel={t(visible ? 'Hide balance' : 'Show balance')}
                style={styles.eyeButton}>{visible ? <Eye color={colors.muted} size={19} /> : <EyeOff color={colors.muted} size={19} />}</Pressable>
            </View>
            <Text style={[styles.netWorth, { color: colors.text }]} adjustsFontSizeToFit minimumFontScale={0.6} numberOfLines={1}>{formatRupiah(netWorth)}</Text>
          </View>
          <AssetGrowthCard values={chartValues} debt={debtTotal} hasData={wallets.length + assets.length > 0}
            expanded={growthOpen} onToggle={() => setGrowthOpen(!growthOpen)} />
        </>}
      </View>

      {!loading && !error && <>
        <View style={styles.filters}>
          <ChoiceChip label="All" selected={filter === 'all'} onPress={() => setFilter('all')} />
          <ChoiceChip label="Wallets" selected={filter === 'wallets'} onPress={() => { setFilter('wallets'); setWalletsOpen(true); }} />
          <ChoiceChip label="Assets" selected={filter === 'assets'} onPress={() => { setFilter('assets'); setAssetsOpen(true); }} />
        </View>

        {(filter === 'all' || filter === 'wallets') && <>
          <GroupHeader title={t('Wallets')} amount={formatRupiah(walletTotal)} expanded={walletsOpen} onToggle={() => setWalletsOpen(!walletsOpen)} />
          {walletsOpen && (countedWallets.length === 0 ? <InlineMessage message="No wallets included in the home balance." />
            : countedWallets.map((wallet) => <Pressable key={wallet.id} accessibilityRole="button" onPress={() => router.push('/wallets')}>
              <Surface compact><View style={styles.row}>
                <View style={[styles.icon, { backgroundColor: colors.softPrimary }]}><Wallet color={colors.primary} size={19} /></View>
                <View style={styles.rowCopy}><Text style={[styles.rowTitle, { color: colors.text }]}>{wallet.name}</Text>
                  <Text style={[styles.rowSubtitle, { color: colors.muted }]}>{t(wallet.type === 'ewallet' ? 'E-wallet' : wallet.type === 'bank' ? 'Bank' : 'Cash')}</Text></View>
                <Text style={[styles.rowAmount, { color: colors.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{formatRupiah(wallet.balance)}</Text>
              </View></Surface>
            </Pressable>))}
          {walletsOpen && ignoredWallets.length > 0 && <>
            <Pressable accessibilityRole="button" onPress={() => setExcludedOpen(!excludedOpen)} style={styles.collapsed}>
              {excludedOpen ? <ChevronDown color={colors.muted} size={18} /> : <ChevronRight color={colors.muted} size={18} />}
              <Text style={[styles.collapsedText, { color: colors.muted }]}>{t('Not counted')} ({ignoredWallets.length})</Text>
            </Pressable>
            {excludedOpen && ignoredWallets.map((wallet) => <View key={wallet.id} style={styles.ignoredRow}>
              <Text style={[styles.rowSubtitle, { color: colors.muted }]}>{wallet.name}</Text>
              <Text style={[styles.rowSubtitle, { color: colors.muted }]}>{formatRupiah(wallet.balance)}</Text>
            </View>)}
          </>}
        </>}

        {(filter === 'all' || filter === 'assets') && <>
          <GroupHeader title={t('Assets')} amount={formatRupiah(assetTotal)} expanded={assetsOpen} onToggle={() => setAssetsOpen(!assetsOpen)} />
          {assetsOpen && (activeAssets.length === 0 ? <InlineMessage message="No active assets yet." />
            : activeAssets.map((asset) => {
              const option = assetTypes.find((item) => item.type === asset.type) ?? assetTypes[3];
              const Icon = option.Icon;
              return <Pressable key={asset.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/holdings/[id]', params: { id: String(asset.id) } })}>
                <Surface compact><View style={styles.row}>
                  <View style={[styles.icon, { backgroundColor: colors.softPrimary }]}><Icon color={colors.primary} size={19} /></View>
                  <View style={styles.rowCopy}><Text style={[styles.rowTitle, { color: colors.text }]}>{asset.name}</Text>
                    <Text style={[styles.rowSubtitle, { color: colors.muted }]}>{t(option.label)}</Text></View>
                  <Text style={[styles.rowAmount, { color: colors.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{formatRupiah(asset.current_value)}</Text>
                </View></Surface>
              </Pressable>;
            }))}
          {assetsOpen && debtTotal > 0 && <View style={styles.debtRow}>
            <Text style={[styles.rowSubtitle, { color: colors.muted }]}>{t('Remaining loans')}</Text>
            <Text style={[styles.rowAmount, { color: colors.expense }]}>{formatRupiah(debtTotal, '−')}</Text>
          </View>}
          {assetsOpen && soldAssets.length > 0 && <>
            <Pressable accessibilityRole="button" onPress={() => setSoldOpen(!soldOpen)} style={styles.collapsed}>
              {soldOpen ? <ChevronDown color={colors.muted} size={18} /> : <ChevronRight color={colors.muted} size={18} />}
              <Text style={[styles.collapsedText, { color: colors.muted }]}>{t('Sold assets')} ({soldAssets.length})</Text>
            </Pressable>
            {soldOpen && soldAssets.map((asset) => <Pressable key={asset.id} accessibilityRole="button"
              onPress={() => router.push({ pathname: '/holdings/[id]', params: { id: String(asset.id) } })} style={styles.ignoredRow}>
              <Text style={[styles.rowSubtitle, { color: colors.muted }]}>{asset.name}</Text>
              <Text style={[styles.rowSubtitle, { color: colors.muted }]}>{formatRupiah(asset.current_value)}</Text>
            </Pressable>)}
          </>}
        </>}
      </>}
    </Screen>

    <Modal visible={sheetMode !== null} transparent animationType="none" onRequestClose={closeSheet}>
      <View style={styles.modal}>
        <Pressable style={styles.backdrop} onPress={closeSheet} accessibilityLabel={t('Close')} />
        <Animated.View style={[styles.sheet, { backgroundColor: colors.surface, paddingBottom: Math.max(insets.bottom, spacing.lg), transform: [{ translateY: sheetOffset }] }]}>
          <View style={styles.sheetTop}>
            <Text style={[styles.sheetTitle, { color: colors.text }]}>{t(sheetMode === 'add' ? 'Add' : 'Manage total balance')}</Text>
            <Pressable onPress={closeSheet} accessibilityRole="button" accessibilityLabel={t('Close')} style={styles.closeButton}><X color={colors.text} size={20} /></Pressable>
          </View>
          {sheetMode === 'add' ? <View>
            <Pressable onPress={() => chooseAdd('/wallets/new')} accessibilityRole="button" style={[styles.addOption, { borderTopColor: colors.border }]}>
              <Wallet color={colors.primary} size={21} />
              <Text style={[styles.addOptionLabel, { color: colors.text }]}>{t('Add wallet')}</Text>
              <ChevronRight color={colors.muted} size={18} />
            </Pressable>
            <Pressable onPress={() => chooseAdd('/holdings/new')} accessibilityRole="button" style={[styles.addOption, { borderTopColor: colors.border }]}>
              <Gem color={colors.primary} size={21} />
              <Text style={[styles.addOptionLabel, { color: colors.text }]}>{t('Add asset')}</Text>
              <ChevronRight color={colors.muted} size={18} />
            </Pressable>
          </View> : <>
          <Text style={[styles.sheetDescription, { color: colors.muted }]}>{t('Choose which wallets count toward the home balance. Excluded wallets remain available below.')}</Text>
          <View style={[styles.preview, { backgroundColor: colors.softPrimary }]}>
            <Text style={[styles.previewLabel, { color: colors.text }]}>{t('Home balance after changes')}</Text>
            <Text style={[styles.previewAmount, { color: colors.text }]}>{formatRupiah(draftTotal)}</Text>
          </View>
          <ScrollView style={styles.walletList}>
            {wallets.map((wallet) => <View key={wallet.id} style={[styles.switchRow, { borderBottomColor: colors.border }]}>
              <View style={styles.rowCopy}><Text style={[styles.rowTitle, { color: colors.text }]}>{wallet.name}</Text>
                <Text style={[styles.rowSubtitle, { color: colors.muted }]}>{formatRupiah(wallet.balance)}</Text></View>
              <Switch value={!draftExcluded.has(wallet.id)} onValueChange={(value) => changeWallet(wallet.id, value)}
                trackColor={{ false: colors.border, true: colors.primary }} thumbColor={colors.surface} accessibilityLabel={wallet.name} />
            </View>)}
          </ScrollView>
          {saveError && <InlineMessage message={saveError} danger />}
          <AppButton title="Save" onPress={saveSettings} loading={saving} />
          </>}
        </Animated.View>
      </View>
    </Modal>
  </>;
}

function GroupHeader({ title, amount, expanded, onToggle }: { title: string; amount: string; expanded: boolean; onToggle: () => void }) {
  const { colors } = useTheme();
  return <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={onToggle}
    style={[styles.groupHeader, { backgroundColor: colors.softPrimary }]}>
    {expanded ? <ChevronDown color={colors.primary} size={18} /> : <ChevronRight color={colors.primary} size={18} />}
    <Text style={[styles.groupTitle, { color: colors.text }]}>{title}</Text>
    <Text style={[styles.groupAmount, { color: colors.text }]}>{amount}</Text>
  </Pressable>;
}

const growthColors = { digitalWallets: '#2766B6', bankAndCash: '#1FAE83', investments: '#8056C9', otherAssets: '#DD5C95', debt: '#E5A000' };

function grossValue(item: MonthlyWealth): number {
  return item.digitalWallets + item.bankAndCash + item.investments + item.otherAssets;
}

function AssetGrowthCard({ values, debt, hasData, expanded, onToggle }: {
  values: MonthlyWealth[]; debt: number; hasData: boolean; expanded: boolean; onToggle: () => void;
}) {
  const { colors } = useTheme();
  const { t, date } = useI18n();
  const formatRupiah = usePrivateRupiah();
  const current = values.at(-1) ? grossValue(values.at(-1)!) : 0;
  const previous = values.at(-2) ? grossValue(values.at(-2)!) : 0;
  const change = current - previous;
  const month = values.at(-1)?.month;
  const monthLabel = month ? date(parseISO(`${month}-01`), 'MMMM') : '';
  const subtitle = !hasData ? t('No assets yet') : change === 0
    ? t('Unchanged in {month}', { month: monthLabel })
    : change > 0 ? t('Up {amount} in {month}', { amount: formatRupiah(change), month: monthLabel })
      : t('Down {amount} in {month}', { amount: formatRupiah(Math.abs(change)), month: monthLabel });
  const maximum = Math.max(1, ...values.map((item) => Math.max(0, grossValue(item))));
  const latest = values.at(-1);
  const firstActiveMonth = values.findIndex((item) => grossValue(item) > 0);
  const displayedMonths = firstActiveMonth >= 0 ? values.slice(firstActiveMonth) : values.slice(-1);
  return <Surface compact>
    <Pressable onPress={onToggle} accessibilityRole="button" accessibilityState={{ expanded }} style={styles.growthHeader}>
      <View style={styles.growthCopy}>
        <Text style={[styles.growthTitle, { color: colors.text }]}>{t('Asset growth')}</Text>
        <Text style={[styles.growthSubtitle, { color: colors.muted }]}>{subtitle}</Text>
      </View>
      {expanded ? <ChevronDown color={colors.muted} size={19} style={{ transform: [{ rotate: '180deg' }] }} /> : <ChevronDown color={colors.muted} size={19} />}
    </Pressable>
    {expanded && (hasData ? <>
      <View style={styles.growthChart}>
        <View style={[styles.growthBaseline, { borderBottomColor: colors.border }]} />
        {displayedMonths.map((item, index) => <View key={item.month} style={styles.growthColumn}>
          <View style={styles.growthBarArea}>
            <View style={styles.growthStack}>
              {(['bankAndCash', 'digitalWallets', 'investments', 'otherAssets'] as const).map((key) =>
                <View key={key} style={[styles.growthSegment, { height: Math.max(0, item[key]) / maximum * 92,
                  backgroundColor: growthColors[key], opacity: index === displayedMonths.length - 1 ? 1 : 0.75 }]} />)}
            </View>
          </View>
          <Text style={[styles.growthMonth, { color: colors.muted }]}>{date(parseISO(`${item.month}-01`), 'MMM')}</Text>
        </View>)}
      </View>
      <View style={styles.growthLegend}>
        <LegendItem label={t('E-wallet & others')} color={growthColors.digitalWallets} amount={formatRupiah(latest?.digitalWallets ?? 0)} />
        <LegendItem label={t('Bank & cash')} color={growthColors.bankAndCash} amount={formatRupiah(latest?.bankAndCash ?? 0)} />
        <LegendItem label={t('Investments')} color={growthColors.investments} amount={formatRupiah(latest?.investments ?? 0)} />
        <LegendItem label={t('Loans & bills')} color={growthColors.debt} amount={formatRupiah(debt, debt > 0 ? '−' : '')} />
        <LegendItem label={t('Assets')} color={growthColors.otherAssets} amount={formatRupiah(latest?.otherAssets ?? 0)} />
      </View>
      <Text style={[styles.growthNote, { color: colors.muted }]}>{t('Chart combines wallet balances and asset values. Loans are shown separately.')}</Text>
    </> : <Text style={[styles.growthSubtitle, { color: colors.muted }]}>{t('Add a wallet or asset to see growth over time.')}</Text>)}
  </Surface>;
}

function LegendItem({ label, color, amount }: { label: string; color: string; amount: string }) {
  const { colors } = useTheme();
  return <View style={[styles.legendItem, { borderBottomColor: colors.border }]}>
    <View style={styles.legendLabel}><View style={[styles.legendDot, { backgroundColor: color }]} />
      <Text style={[styles.legendName, { color: colors.muted }]} numberOfLines={1}>{label}</Text></View>
    <Text style={[styles.legendAmount, { color: colors.text }]} numberOfLines={1}>{amount}</Text>
  </View>;
}

const styles = StyleSheet.create({
  intro: { gap: spacing.md },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.xs },
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  action: { minHeight: 36, borderRadius: radius.pill, paddingHorizontal: spacing.sm, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs },
  actionText: { fontSize: typography.caption, fontWeight: '600' },
  totalBlock: { gap: 0, marginTop: spacing.xs },
  totalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  totalLabel: { fontSize: typography.label, fontWeight: '600' },
  eyeButton: { width: 32, height: 28, alignItems: 'center', justifyContent: 'center' },
  netWorth: { fontSize: 32, fontWeight: '600', fontVariant: ['tabular-nums'] },
  growthHeader: { minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  growthCopy: { flex: 1, gap: spacing.xs },
  growthTitle: { fontSize: typography.body, fontWeight: '600' },
  growthSubtitle: { fontSize: typography.caption },
  growthChart: { height: 130, flexDirection: 'row', alignItems: 'flex-end', marginTop: spacing.md },
  growthBaseline: { position: 'absolute', left: 0, right: 0, bottom: 20, borderBottomWidth: 1 },
  growthColumn: { width: '16.66%', alignItems: 'center', gap: spacing.xs },
  growthBarArea: { height: 94, justifyContent: 'flex-end' },
  growthStack: { width: 20, flexDirection: 'column-reverse', overflow: 'hidden', borderTopLeftRadius: 5, borderTopRightRadius: 5 },
  growthSegment: { width: 20 },
  growthMonth: { fontSize: typography.caption, textAlign: 'center' },
  growthLegend: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginTop: spacing.md },
  legendItem: { width: '48%', gap: spacing.xs, paddingVertical: spacing.sm, borderBottomWidth: 1 },
  legendLabel: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  legendDot: { width: 9, height: 9, borderRadius: 3 },
  legendName: { flex: 1, fontSize: typography.caption },
  legendAmount: { fontSize: typography.label, fontWeight: '600', fontVariant: ['tabular-nums'] },
  growthNote: { fontSize: typography.caption, lineHeight: 18, marginTop: spacing.md, marginBottom: spacing.sm },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  groupHeader: { minHeight: 48, borderRadius: radius.md, paddingHorizontal: spacing.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  groupTitle: { flex: 1, fontSize: typography.body, fontWeight: '600' },
  groupAmount: { fontSize: typography.label, fontWeight: '600', fontVariant: ['tabular-nums'] },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 54 },
  icon: { width: 38, height: 38, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  rowCopy: { flex: 1, gap: spacing.xs },
  rowTitle: { fontSize: typography.body, fontWeight: '600' },
  rowSubtitle: { fontSize: typography.label },
  rowAmount: { maxWidth: '43%', fontSize: typography.label, fontWeight: '600', fontVariant: ['tabular-nums'], textAlign: 'right' },
  collapsed: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.md },
  collapsedText: { fontSize: typography.label, fontWeight: '600' },
  ignoredRow: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md, paddingHorizontal: spacing.md, paddingBottom: spacing.md },
  debtRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.md },
  modal: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(12, 24, 40, 0.42)' },
  sheet: { maxHeight: '85%', borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, paddingHorizontal: spacing.xl, paddingTop: spacing.lg, gap: spacing.lg },
  sheetTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sheetTitle: { flex: 1, fontSize: 20, fontWeight: '600' },
  closeButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  addOption: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderTopWidth: 1 },
  addOptionLabel: { flex: 1, fontSize: typography.body, fontWeight: '600' },
  sheetDescription: { fontSize: typography.body, lineHeight: 21 },
  preview: { borderRadius: radius.md, minHeight: 52, paddingHorizontal: spacing.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  previewLabel: { flex: 1, fontSize: typography.label },
  previewAmount: { fontSize: typography.label, fontWeight: '600', fontVariant: ['tabular-nums'] },
  walletList: { flexGrow: 0 },
  switchRow: { flexDirection: 'row', alignItems: 'center', minHeight: 56, borderBottomWidth: 1, gap: spacing.md },
});
