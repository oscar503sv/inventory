import { CircleAlert, LockKeyhole } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { ApiError } from '@/shared/api/api-error';
import { useApiErrorMessage } from '@/shared/api/use-api-error-message';

export function QueryError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const { t } = useTranslation();
  const messageForError = useApiErrorMessage();
  const isForbidden = error instanceof ApiError && error.status === 403;
  const Icon = isForbidden ? LockKeyhole : CircleAlert;
  return (
    <div className="grid min-h-32 place-content-center justify-items-center gap-2 p-4 text-center">
      <Icon className="size-5 text-text-muted" aria-hidden="true" />
      <p role="alert" className="text-sm">
        {messageForError(error)}
      </p>
      {!isForbidden && (
        <Button type="button" variant="outline" size="sm" onClick={onRetry}>
          {t('common.retry')}
        </Button>
      )}
    </div>
  );
}
