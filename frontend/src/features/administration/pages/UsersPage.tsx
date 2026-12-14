import { useTranslation } from 'react-i18next';

import { PagePlaceholder } from '@/shared/components/page-placeholder';

export default function UsersPage() {
  const { t } = useTranslation();

  return (
    <PagePlaceholder
      title={t('administration.users.title')}
      description={t('administration.users.description')}
    />
  );
}
