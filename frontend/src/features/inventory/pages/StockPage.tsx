import { useTranslation } from 'react-i18next';

import { PagePlaceholder } from '@/shared/components/page-placeholder';

export default function StockPage() {
  const { t } = useTranslation();

  return (
    <PagePlaceholder
      title={t('inventory.stock.title')}
      description={t('inventory.stock.description')}
    />
  );
}
