import { router } from 'expo-router';

import { BackLink } from '@/src/components/back-link';
import { PageHeader, Screen } from '@/src/components/screen';
import { AssetForm } from '@/src/features/assets/asset-form';

export default function NewAssetScreen() {
  return <Screen>
    <BackLink label="Assets" />
    <PageHeader eyebrow="YOUR MONEY" title="Add asset" subtitle="Record its current value and any remaining loan." />
    <AssetForm onSaved={() => router.replace('/holdings')} />
  </Screen>;
}
