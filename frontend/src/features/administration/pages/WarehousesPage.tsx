import { useTranslation } from 'react-i18next';

import { PagePlaceholder } from '@/shared/components/page-placeholder';

export default function WarehousesPage() {
  const { t } = useTranslation();

  return (
    <PagePlaceholder
      title={t('administration.warehouses.title')}
      description={t('administration.warehouses.description')}
    />
  );
}
