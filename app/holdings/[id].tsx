import { parseISO } from 'date-fns';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { CarFront, ChartNoAxesCombined, Ellipsis, House, Package, Pencil, Tag, Trash2, TrendingUp, Undo2, X } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Animated, Easing, Modal, Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/src/components/app-text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BackLink } from '@/src/components/back-link';
import { AppButton, InlineMessage } from '@/src/components/form-controls';
import { Screen, Surface } from '@/src/components/screen';
import { deleteAsset, getAsset, getAssetSale, listAssetValueEvents, undoAssetSale,
  type AssetSale, type AssetValueEvent } from '@/src/database/repositories/assets';
import { assetTypes } from '@/src/features/assets/asset-types';
import { useI18n } from '@/src/i18n';
import { radius, spacing, typography } from '@/src/theme/tokens';
import { useTheme } from '@/src/theme/use-theme';
import type { Asset } from '@/src/types/finance';
import { usePrivateRupiah } from '@/src/utils/use-private-rupiah';

const fallbackIcons = { property: House, vehicle: CarFront, investment: ChartNoAxesCombined, other: Package };

export default function AssetDetailScreen() {
  const formatRupiah = usePrivateRupiah();
  const { id } = useLocalSearchParams<{ id: string }>();
  const assetId = Number(id);
  const db = useSQLiteContext();
  const { colors } = useTheme();
  const { t, date } = useI18n();
  const insets = useSafeAreaInsets();
  const [asset, setAsset] = useState<Asset | null>(null);
  const [sale, setSale] = useState<AssetSale | null>(null);
  const [events, setEvents] = useState<AssetValueEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const sheetOffset = useRef(new Animated.Value(420)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    if (!menuOpen) return;
    Animated.parallel([
      Animated.timing(sheetOffset, { toValue: 0, duration: 400, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }),
      Animated.timing(backdropOpacity, { toValue: 1, duration: 240, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]).start();
  }, [menuOpen, sheetOffset, backdropOpacity]);

  const openMenu = () => {
    sheetOffset.setValue(420);
    backdropOpacity.setValue(0);
    setMenuOpen(true);
  };
  const dismissMenu = (onClosed?: () => void) => {
    Animated.parallel([
      Animated.timing(sheetOffset, { toValue: 420, duration: 400, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }),
      Animated.timing(backdropOpacity, { toValue: 0, duration: 240, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]).start(({ finished }) => {
      if (finished) { setMenuOpen(false); onClosed?.(); }
    });
  };
  const closeMenu = () => dismissMenu();

  useFocusEffect(useCallback(() => {
    if (!Number.isSafeInteger(assetId) || assetId <= 0) { setError('Invalid asset ID.'); setLoading(false); return; }
    let active = true;
    setLoading(true);
    Promise.all([getAsset(db, assetId), getAssetSale(db, assetId), listAssetValueEvents(db, assetId)])
      .then(([nextAsset, nextSale, nextEvents]) => {
        if (active) { setAsset(nextAsset); setSale(nextSale); setEvents(nextEvents); setError(nextAsset ? null : 'Asset not found.'); }
      }).catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Could not load asset.');
      }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [db, assetId, refresh]));

  const closeAndNavigate = (route: 'edit' | 'sell' | 'value') => {
    const navigate = () => router.push({ pathname: `/holdings/[id]/${route}`, params: { id: String(assetId) } });
    if (menuOpen) dismissMenu(navigate);
    else navigate();
  };
  const confirmDelete = () => {
    dismissMenu(() => Alert.alert(t('Delete asset?'), t('This asset and its value history will be removed.'), [
      { text: t('Cancel'), style: 'cancel' },
      { text: t('Delete'), style: 'destructive', onPress: async () => {
        try { await deleteAsset(db, assetId); router.replace('/holdings'); }
        catch (cause) { Alert.alert(t('Could not delete asset.'), cause instanceof Error ? t(cause.message) : t('Please try again.')); }
      } },
    ]));
  };
  const confirmUndoSale = () => {
    dismissMenu(() => Alert.alert(t('Undo sale?'), t('The sale proceeds will be removed from the wallet and the asset value restored.'), [
      { text: t('Cancel'), style: 'cancel' },
      { text: t('Undo sale'), onPress: async () => {
        try { await undoAssetSale(db, assetId); setRefresh((current) => current + 1); }
        catch (cause) { Alert.alert(t('Could not undo sale.'), cause instanceof Error ? t(cause.message) : t('Please try again.')); }
      } },
    ]));
  };

  const option = assetTypes.find((item) => item.type === asset?.type);
  const Icon = option?.Icon ?? (asset ? fallbackIcons[asset.type] : Package);
  const purchaseEvent = asset?.purchase_price !== null && asset?.purchase_price !== undefined;
  const detailRows = asset ? [
    { label: t('Owned since'), value: asset.owned_since ? date(parseISO(asset.owned_since), 'MMM yyyy') : t('Not set') },
    { label: t('Purchase price'), value: asset.purchase_price !== null ? formatRupiah(asset.purchase_price) : t('Not set') },
    { label: t('Total balance'), value: t('Not included') },
    ...(asset.outstanding_debt > 0 ? [{ label: t('Remaining loan'), value: formatRupiah(asset.outstanding_debt) }] : []),
    ...(sale ? [
      { label: t('Sale price'), value: formatRupiah(sale.sale_price) },
      { label: t('Received in wallet'), value: sale.wallet_name },
      { label: t('Sale date'), value: date(parseISO(sale.date), 'd MMM yyyy') },
    ] : []),
    ...(asset.note ? [{ label: t('Note'), value: asset.note }] : []),
  ] : [];
  return <>
    <Screen>
      <View style={styles.topRow}>
        <BackLink label={asset?.name ?? 'Assets'} translateLabel={!asset} />
        {asset && <Pressable accessibilityRole="button" accessibilityLabel={t('Asset actions')} onPress={openMenu} style={styles.menuButton}>
          <Ellipsis color={colors.text} size={24} />
        </Pressable>}
      </View>
      {loading ? <InlineMessage message="Loading asset…" /> : error ? <InlineMessage message={error} danger /> : asset ? <>
        <View style={[styles.hero, { backgroundColor: colors.softPrimary }]}>
          <View style={styles.typeRow}>
            <View style={[styles.icon, { backgroundColor: colors.surface }]}><Icon color={colors.primary} size={22} /></View>
            <Text style={[styles.typeText, { color: colors.muted }]}>{t('Asset')} · {t(option?.label ?? 'Other asset')}</Text>
          </View>
          <Text style={[styles.valueLabel, { color: colors.muted }]}>{t('Asset value')}</Text>
          <Text adjustsFontSizeToFit minimumFontScale={0.6} numberOfLines={1} style={[styles.value, { color: colors.text }]}>
            {formatRupiah(asset.current_value)}
          </Text>
          <Text style={[styles.updated, { color: colors.muted }]}>{t('Updated {date}', { date: date(parseISO(asset.updated_at), 'd MMM yyyy') })}</Text>
        </View>
        {!asset.sold_at && <AppButton title="Update value" onPress={() => closeAndNavigate('value')} secondary />}
        <Surface><View style={styles.details}>
          {detailRows.map((row, index) => <DetailLine key={row.label} {...row} last={index === detailRows.length - 1} />)}
        </View></Surface>
        <InlineMessage message="Asset values count toward net worth. Value updates do not create income or expense." />
        <View style={styles.historyHeader}>
          <Text style={[styles.historyTitle, { color: colors.text }]}>{t('Value history')}</Text>
          <Text style={[styles.historyCount, { color: colors.muted }]}>{t('{count} records', { count: events.length + (purchaseEvent ? 1 : 0) })}</Text>
        </View>
        <Surface><View style={styles.history}>
          {events.map((event) => <ValueHistoryRow key={event.id} event={event} />)}
          {purchaseEvent && <View style={styles.historyRow}>
            <View style={styles.historyInfo}>
              <Text style={[styles.historyValue, { color: colors.text }]}>{formatRupiah(asset.purchase_price!)}</Text>
              <Text style={[styles.historyMeta, { color: colors.muted }]}>
                {asset.owned_since ? `${date(parseISO(asset.owned_since), 'd MMM yyyy')} · ` : ''}{t('Purchase price')}
              </Text>
            </View>
            <Text style={[styles.historyDelta, { color: colors.muted }]}>{t('Initial')}</Text>
          </View>}
        </View></Surface>
      </> : null}
    </Screen>
    <Modal visible={menuOpen} transparent animationType="none" onRequestClose={closeMenu}>
      <View style={styles.modal}>
        <Animated.View style={[styles.backdrop, { opacity: backdropOpacity }]} />
        <Pressable style={styles.backdropTap} onPress={closeMenu} accessibilityLabel={t('Close')} />
        <Animated.View style={[styles.sheet, { backgroundColor: colors.surface, paddingBottom: Math.max(insets.bottom, spacing.lg), transform: [{ translateY: sheetOffset }] }]}>
          <View style={styles.sheetTop}>
            <Text style={[styles.sheetTitle, { color: colors.text }]} numberOfLines={1}>{asset?.name}</Text>
            <Pressable onPress={closeMenu} accessibilityRole="button" accessibilityLabel={t('Close')} style={styles.closeButton}>
              <X color={colors.text} size={20} />
            </Pressable>
          </View>
          {!asset?.sold_at && <MenuAction label={t('Update value')} Icon={TrendingUp} onPress={() => closeAndNavigate('value')} />}
          <MenuAction label={t('Edit asset')} Icon={Pencil} onPress={() => closeAndNavigate('edit')} />
          {!asset?.sold_at ? <>
            <MenuAction label={t('Sell asset')} Icon={Tag} onPress={() => closeAndNavigate('sell')} />
            <MenuAction label={t('Delete asset')} Icon={Trash2} danger onPress={confirmDelete} />
          </> : <MenuAction label={t('Undo sale')} Icon={Undo2} onPress={confirmUndoSale} />}
        </Animated.View>
      </View>
    </Modal>
  </>;
}

function DetailLine({ label, value, last }: { label: string; value: string; last: boolean }) {
  const { colors } = useTheme();
  return <View style={[styles.detailLine, !last && { borderBottomWidth: 1, borderBottomColor: colors.border }]}>
    <Text style={[styles.detailLabel, { color: colors.muted }]}>{label}</Text>
    <Text style={[styles.detailValue, { color: colors.text }]}>{value}</Text>
  </View>;
}

function ValueHistoryRow({ event }: { event: AssetValueEvent }) {
  const formatRupiah = usePrivateRupiah();
  const { colors } = useTheme();
  const { t, date } = useI18n();
  const delta = event.old_value === null ? null : event.new_value - event.old_value;
  const label = event.kind === 'initial' ? 'Initial value' : event.kind === 'sale' ? 'Sold' : 'Value update';
  return <View style={[styles.historyRow, { borderBottomWidth: 1, borderBottomColor: colors.border }]}>
    <View style={styles.historyInfo}>
      <Text style={[styles.historyValue, { color: colors.text }]}>{formatRupiah(event.new_value)}</Text>
      <Text style={[styles.historyMeta, { color: colors.muted }]}>{date(parseISO(event.date), 'd MMM yyyy')} · {t(label)}</Text>
    </View>
    <Text style={[styles.historyDelta, { color: delta !== null && delta < 0 ? colors.expense : colors.muted }]}>
      {delta === null ? t('Initial') : formatRupiah(Math.abs(delta), delta > 0 ? '+' : delta < 0 ? '−' : '')}
    </Text>
  </View>;
}

function MenuAction({ label, Icon, onPress, danger = false }: { label: string; Icon: typeof Pencil; onPress: () => void; danger?: boolean }) {
  const { colors } = useTheme();
  const color = danger ? colors.expense : colors.text;
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
    style={[styles.menuAction, { borderTopColor: colors.border }]}>
    <Icon color={color} size={20} />
    <Text style={[styles.menuLabel, { color }]}>{label}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  menuButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  hero: { borderRadius: radius.lg, padding: spacing.xl, gap: spacing.sm },
  typeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm },
  icon: { width: 34, height: 34, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  typeText: { fontSize: typography.label },
  valueLabel: { fontSize: typography.label },
  value: { fontSize: 32, fontWeight: '600', fontVariant: ['tabular-nums'] },
  updated: { fontSize: typography.label },
  details: { gap: 0 },
  detailLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, minHeight: 48, paddingVertical: spacing.sm },
  detailLabel: { flex: 1, fontSize: typography.body },
  detailValue: { flex: 1, fontSize: typography.body, fontWeight: '600', textAlign: 'right' },
  historyHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  historyTitle: { fontSize: 19, fontWeight: '600' },
  historyCount: { fontSize: typography.label },
  history: { gap: 0 },
  historyRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, paddingVertical: spacing.md },
  historyInfo: { flex: 1, gap: spacing.xs },
  historyValue: { fontSize: typography.body, fontWeight: '600', fontVariant: ['tabular-nums'] },
  historyMeta: { fontSize: typography.label },
  historyDelta: { fontSize: typography.label, fontWeight: '600', fontVariant: ['tabular-nums'] },
  modal: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(12, 24, 40, 0.42)' },
  backdropTap: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  sheet: { borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, paddingHorizontal: spacing.xl, paddingTop: spacing.lg },
  sheetTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.sm },
  sheetTitle: { flex: 1, fontSize: 20, fontWeight: '600' },
  closeButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  menuAction: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: spacing.lg, borderTopWidth: 1 },
  menuLabel: { fontSize: typography.body, fontWeight: '600' },
});
