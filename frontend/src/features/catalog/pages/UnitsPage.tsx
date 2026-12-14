import { useTranslation } from 'react-i18next';

import { PagePlaceholder } from '@/shared/components/page-placeholder';

export default function UnitsPage() {
  const { t } = useTranslation();

  return (
    <PagePlaceholder
      title={t('catalog.units.title')}
      description={t('catalog.units.description')}
    />
  );
}
