import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

export function usePageTitle(title?: string) {
  const { t } = useTranslation();
  const appName = t('common.appName');
  const documentTitle = title ? `${title} · ${appName}` : appName;

  useEffect(() => {
    document.title = documentTitle;
    return () => {
      document.title = appName;
    };
  }, [appName, documentTitle]);
}
