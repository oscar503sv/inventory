import { useTranslation } from 'react-i18next';

import { Skeleton } from '@/components/ui/skeleton';

export function PageFallback() {
  const { t } = useTranslation();

  return (
    <div role="status" aria-live="polite" className="mx-auto w-full max-w-5xl space-y-4">
      <span className="sr-only">{t('common.loading')}</span>
      <Skeleton className="h-7 w-48" />
      <Skeleton className="h-4 w-full max-w-xl" />
      <Skeleton className="h-40 w-full rounded-lg" />
    </div>
  );
}
