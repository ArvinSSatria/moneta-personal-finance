import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { WalletCards } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/src/components/app-text';

import { BackLink } from '@/src/components/back-link';
import { AppButton, InlineMessage } from '@/src/components/form-controls';
import { PageHeader, Screen, Surface } from '@/src/components/screen';
import { deleteWallet, listWalletsWithBalances, type WalletWithBalance } from '@/src/database/repositories/wallets';
import { useI18n } from '@/src/i18n';
import { spacing, typography } from '@/src/theme/tokens';
import { useTheme } from '@/src/theme/use-theme';
import type { Wallet } from '@/src/types/finance';
import { usePrivateRupiah } from '@/src/utils/use-private-rupiah';

export default function WalletsScreen() {
  const formatRupiah = usePrivateRupiah();
  const db = useSQLiteContext();
  const { colors } = useTheme();
  const { t } = useI18n();
  const [wallets, setWallets] = useState<WalletWithBalance[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);

  useFocusEffect(useCallback(() => {
    let active = true;
    setLoading(true);
    listWalletsWithBalances(db).then((rows) => {
      if (active) { setWallets(rows); setError(null); }
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : 'Could not load wallets.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [db, refresh]));

  const confirmDelete = (wallet: Wallet) => Alert.alert(t('Delete wallet?'), t('Delete {name}? This is only possible when it has no transactions, transfers, asset sales, or bills.', { name: wallet.name }), [
    { text: t('Cancel'), style: 'cancel' },
    { text: t('Delete'), style: 'destructive', onPress: async () => {
      try { await deleteWallet(db, wallet.id); setRefresh((value) => value + 1); }
      catch { Alert.alert(t('Cannot delete wallet'), t('Remove its transactions, transfers, asset sales, or bills first.')); }
    } },
  ]);

  return (
    <Screen>
      <BackLink />
      <PageHeader eyebrow="YOUR MONEY" title="Wallets" subtitle="Balances include your opening amount, transactions, and transfers." />
      <AppButton title="Add wallet" onPress={() => router.push('/wallets/new')} />
      <AppButton title="Transfer money" onPress={() => router.push('/transfers/new')} secondary />
      {loading ? <InlineMessage message="Loading wallets…" /> : error ? <InlineMessage message={error} danger /> : wallets.length === 0 ? (
        <Surface><View style={styles.empty}><WalletCards color={colors.primary} size={28} /><Text style={[styles.emptyText, { color: colors.muted }]}>{t('No wallets yet. Create one to start recording transactions.')}</Text></View></Surface>
      ) : wallets.map((wallet) => (
        <Surface key={wallet.id}>
          <View style={styles.row}>
            <View style={styles.walletInfo}>
              <Text style={[styles.walletName, { color: colors.text }]}>{wallet.name}</Text>
              <Text style={[styles.walletType, { color: colors.muted }]}>{t(wallet.type === 'ewallet' ? 'E-wallet' : wallet.type === 'bank' ? 'Bank' : 'Cash')}</Text>
              <Text style={[styles.balance, { color: colors.text }]}>{formatRupiah(wallet.balance)}</Text>
            </View>
            <View style={styles.actions}>
              <Pressable onPress={() => router.push({ pathname: '/wallets/[id]/edit', params: { id: String(wallet.id) } })} accessibilityRole="button"><Text style={[styles.action, { color: colors.primary }]}>{t('Edit')}</Text></Pressable>
              <Pressable onPress={() => confirmDelete(wallet)} accessibilityRole="button"><Text style={[styles.action, { color: colors.expense }]}>{t('Delete')}</Text></Pressable>
            </View>
          </View>
        </Surface>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  empty: { alignItems: 'center', gap: spacing.md },
  emptyText: { fontSize: typography.body, lineHeight: 22, textAlign: 'center' },
  row: { flexDirection: 'row', gap: spacing.md, justifyContent: 'space-between' },
  walletInfo: { flex: 1, gap: spacing.xs },
  walletName: { fontSize: 17, fontWeight: '700' },
  walletType: { fontSize: typography.label, textTransform: 'capitalize' },
  balance: { fontSize: 19, fontWeight: '600', fontVariant: ['tabular-nums'], marginTop: spacing.sm },
  actions: { alignItems: 'flex-end', gap: spacing.lg },
  action: { fontSize: typography.label, fontWeight: '700', padding: spacing.xs },
});
