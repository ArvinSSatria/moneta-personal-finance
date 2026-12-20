import { router } from 'expo-router';

import { BackLink } from '@/src/components/back-link';
import { PageHeader, Screen } from '@/src/components/screen';
import { CategoryForm } from '@/src/features/categories/category-form';

export default function NewCategoryScreen() {
  return (
    <Screen>
      <BackLink label="Categories" />
      <PageHeader eyebrow="ORGANIZE" title="New category" subtitle="Create a category that fits your spending or income." />
      <CategoryForm onSaved={() => router.back()} />
    </Screen>
  );
}
