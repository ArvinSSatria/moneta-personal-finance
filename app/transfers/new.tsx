import { router } from 'expo-router';

import { BackLink } from '@/src/components/back-link';
import { PageHeader, Screen } from '@/src/components/screen';
import { TransferForm } from '@/src/features/transfers/transfer-form';

export default function NewTransferScreen() {
  return <Screen>
    <BackLink label="Wallets" />
    <PageHeader eyebrow="NEW ENTRY" title="Transfer money" subtitle="Move money between your wallets." />
    <TransferForm onSaved={(id) => router.replace({ pathname: '/transfers/[id]', params: { id: String(id) } })}
      onCreateWallet={() => router.push('/wallets/new')} />
  </Screen>;
}
