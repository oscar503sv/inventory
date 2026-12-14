import { useTranslation } from 'react-i18next';

import { PagePlaceholder } from '@/shared/components/page-placeholder';

export default function MovementsPage() {
  const { t } = useTranslation();

  return (
    <PagePlaceholder
      title={t('inventory.movements.title')}
      description={t('inventory.movements.description')}
    />
  );
}
