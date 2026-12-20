import { router, useLocalSearchParams } from 'expo-router';

import { BackLink } from '@/src/components/back-link';
import { InlineMessage } from '@/src/components/form-controls';
import { PageHeader, Screen } from '@/src/components/screen';
import { AssetForm } from '@/src/features/assets/asset-form';

export default function EditAssetScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const assetId = Number(id);
  return <Screen>
    <BackLink label="Assets" />
    <PageHeader eyebrow="YOUR MONEY" title="Edit asset" subtitle="Update the asset details." />
    {Number.isSafeInteger(assetId) && assetId > 0
      ? <AssetForm assetId={assetId} onSaved={() => router.replace({ pathname: '/holdings/[id]', params: { id: String(assetId) } })} />
      : <InlineMessage message="Invalid asset ID." danger />}
  </Screen>;
}
