import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ChoiceChip } from '@/src/components/form-controls';
import { PageHeader, Screen } from '@/src/components/screen';
import { TransactionForm } from '@/src/features/transactions/transaction-form';
import { CreditPurchaseForm } from '@/src/features/transactions/credit-purchase-form';
import { TransferForm } from '@/src/features/transfers/transfer-form';
import { spacing } from '@/src/theme/tokens';

export default function AddScreen() {
  const params = useLocalSearchParams<{ mode?: string; total?: string; description?: string; categoryId?: string; walletId?: string; date?: string }>();
  const [mode, setMode] = useState<'transaction' | 'transfer' | 'credit'>(params.mode === 'credit' ? 'credit' : 'transaction');
  useEffect(() => { if (params.mode === 'credit') setMode('credit'); }, [params.mode]);
  return (
    <Screen>
      <PageHeader eyebrow="NEW ENTRY" title={mode === 'transfer' ? 'Transfer money' : mode === 'credit' ? 'Credit purchase' : 'Add transaction'}
        subtitle={mode === 'transfer' ? 'Move money between your wallets.' : mode === 'credit' ? 'Split a purchase into paid now and debt.' : 'Keep your finances accurate, one entry at a time.'} />
      <View style={styles.modes}>
        <ChoiceChip label="Transaction" selected={mode === 'transaction'} onPress={() => setMode('transaction')} />
        <ChoiceChip label="Transfer" selected={mode === 'transfer'} onPress={() => setMode('transfer')} />
        <ChoiceChip label="Buy on credit" selected={mode === 'credit'} onPress={() => setMode('credit')} />
      </View>
      {mode === 'credit' ? <CreditPurchaseForm initial={params.mode === 'credit' ? params : undefined} onSaved={() => router.push('/debts')} />
        : mode === 'transfer' ? <TransferForm onSaved={(id) => router.push({ pathname: '/transfers/[id]', params: { id: String(id) } })}
        onCreateWallet={() => router.push('/wallets/new')} /> : <TransactionForm
        onSaved={(id) => router.push({ pathname: '/transactions/[id]', params: { id: String(id) } })}
        onCreateWallet={() => router.push('/wallets/new')}
        onCreateCategory={() => router.push('/categories/new')}
      />}
    </Screen>
  );
}

const styles = StyleSheet.create({ modes: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm } });
