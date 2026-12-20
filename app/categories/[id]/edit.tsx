import { router, useLocalSearchParams } from 'expo-router';

import { BackLink } from '@/src/components/back-link';
import { InlineMessage } from '@/src/components/form-controls';
import { PageHeader, Screen } from '@/src/components/screen';
import { CategoryForm } from '@/src/features/categories/category-form';

export default function EditCategoryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const categoryId = Number(id);
  return (
    <Screen>
      <BackLink label="Categories" />
      <PageHeader eyebrow="ORGANIZE" title="Edit category" subtitle="Update your custom category." />
      {Number.isSafeInteger(categoryId) && categoryId > 0 ? <CategoryForm categoryId={categoryId} onSaved={() => router.back()} />
        : <InlineMessage message="Invalid category ID." danger />}
    </Screen>
  );
}
