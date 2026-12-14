import { useTranslation } from 'react-i18next';

import { PagePlaceholder } from '@/shared/components/page-placeholder';

export default function ProductsPage() {
  const { t } = useTranslation();

  return (
    <PagePlaceholder
      title={t('catalog.products.title')}
      description={t('catalog.products.description')}
    />
  );
}
