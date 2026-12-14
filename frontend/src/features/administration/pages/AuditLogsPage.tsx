import { useTranslation } from 'react-i18next';

import { PagePlaceholder } from '@/shared/components/page-placeholder';

export default function AuditLogsPage() {
  const { t } = useTranslation();

  return (
    <PagePlaceholder
      title={t('administration.audit.title')}
      description={t('administration.audit.description')}
    />
  );
}
