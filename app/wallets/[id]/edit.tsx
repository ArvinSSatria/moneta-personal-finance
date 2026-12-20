import { router, useLocalSearchParams } from 'expo-router';

import { BackLink } from '@/src/components/back-link';
import { InlineMessage } from '@/src/components/form-controls';
import { PageHeader, Screen } from '@/src/components/screen';
import { WalletForm } from '@/src/features/wallets/wallet-form';

export default function EditWalletScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const walletId = Number(id);
  return (
    <Screen>
      <BackLink label="Wallets" />
      <PageHeader eyebrow="YOUR MONEY" title="Edit wallet" subtitle="Keep your wallet details up to date." />
      {Number.isSafeInteger(walletId) && walletId > 0 ? <WalletForm walletId={walletId} onSaved={() => router.back()} />
        : <InlineMessage message="Invalid wallet ID." danger />}
    </Screen>
  );
}
