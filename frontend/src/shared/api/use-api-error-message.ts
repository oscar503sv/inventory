import { useTranslation } from 'react-i18next';

import { resolveApiErrorMessageKey } from './error-messages';

export function useApiErrorMessage(): (error: unknown) => string {
  const { t } = useTranslation();
  return (error) => t(resolveApiErrorMessageKey(error));
}
