import { router } from 'expo-router';

import { BackLink } from '@/src/components/back-link';
import { PageHeader, Screen } from '@/src/components/screen';
import { WalletForm } from '@/src/features/wallets/wallet-form';

export default function NewWalletScreen() {
  return (
    <Screen>
      <BackLink label="Back" />
      <PageHeader eyebrow="YOUR MONEY" title="New wallet" subtitle="Set up a place to track your balance." />
      <WalletForm onSaved={() => router.back()} />
    </Screen>
  );
}
