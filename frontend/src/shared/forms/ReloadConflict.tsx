import { useEffect, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';

export function ReloadConflict({
  isReloading,
  reloadError,
  onReload,
}: {
  isReloading: boolean;
  reloadError?: string;
  onReload: () => void;
}) {
  const { t } = useTranslation();
  const warningId = useId();
  const alert = useRef<HTMLParagraphElement>(null);

  useEffect(() => alert.current?.focus(), []);

  return (
    <div className="space-y-2 rounded-md border border-destructive p-3 text-sm">
      <p ref={alert} role="alert" tabIndex={-1} className="text-destructive">
        {t('editConflict.message')}
      </p>
      <p id={warningId}>{t('editConflict.warning')}</p>
      {reloadError && (
        <p role="alert" className="text-destructive">
          {reloadError}
        </p>
      )}
      <Button
        type="button"
        variant="outline"
        aria-describedby={warningId}
        disabled={isReloading}
        onClick={onReload}
      >
        {t(isReloading ? 'common.loading' : 'editConflict.reload')}
      </Button>
    </div>
  );
}
