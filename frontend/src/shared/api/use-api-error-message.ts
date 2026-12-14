import { useTranslation } from 'react-i18next';

import { ApiError } from './api-error';
import { resolveApiErrorMessageKey } from './error-messages';

export function useApiErrorMessage(): (error: unknown) => string {
  const { t } = useTranslation();
  return (error) => {
    if (error instanceof ApiError && error.status === 429 && error.retryAfterSeconds !== null) {
      return t('errors.status.retryAfter', { count: error.retryAfterSeconds });
    }
    return t(resolveApiErrorMessageKey(error));
  };
}
