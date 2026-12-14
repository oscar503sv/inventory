import { useTranslation } from 'react-i18next';

import { PagePlaceholder } from '@/shared/components/page-placeholder';

export default function CategoriesPage() {
  const { t } = useTranslation();

  return (
    <PagePlaceholder
      title={t('catalog.categories.title')}
      description={t('catalog.categories.description')}
    />
  );
}
