import { router, useLocalSearchParams } from 'expo-router';

import { BackLink } from '@/src/components/back-link';
import { InlineMessage } from '@/src/components/form-controls';
import { PageHeader, Screen } from '@/src/components/screen';
import { TransactionForm } from '@/src/features/transactions/transaction-form';

export default function EditTransactionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const transactionId = Number(id);
  return (
    <Screen>
      <BackLink label="Transaction" />
      <PageHeader eyebrow="EDIT ENTRY" title="Edit transaction" subtitle="Update the details of this entry." />
      {Number.isSafeInteger(transactionId) && transactionId > 0 ? (
        <TransactionForm transactionId={transactionId} onSaved={() => router.back()} onCreateWallet={() => router.push('/wallets/new')}
          onCreateCategory={() => router.push('/categories/new')} />
      ) : <InlineMessage message="Invalid transaction ID." danger />}
    </Screen>
  );
}
