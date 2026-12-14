import { useTranslation } from 'react-i18next';

import { PagePlaceholder } from '@/shared/components/page-placeholder';

export default function KardexPage() {
  const { t } = useTranslation();

  return (
    <PagePlaceholder
      title={t('inventory.kardex.title')}
      description={t('inventory.kardex.description')}
    />
  );
}
