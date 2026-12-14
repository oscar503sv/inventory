import type { ReactNode } from 'react';
import { RotateCcw } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';

export const FILTER_INPUT_CLASS =
  'h-9 w-full min-w-0 rounded-md border border-input bg-surface px-2.5 text-sm text-text';

export function FilterBar({
  children,
  appliedCount,
  onReset,
}: {
  children: ReactNode;
  appliedCount: number;
  onReset: () => void;
}) {
  const { t } = useTranslation();
  return (
    <fieldset className="min-w-0 rounded-lg border border-border bg-surface px-3 pb-3">
      <legend className="px-1 text-sm font-medium">{t('list.filters')}</legend>
      <div className="grid gap-3 pt-1 sm:grid-cols-2 xl:grid-cols-5">{children}</div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <span role="status" className="text-sm text-text-muted">
          {t('list.applied', { count: appliedCount })}
        </span>
        <Button type="button" variant="outline" size="sm" onClick={onReset}>
          <RotateCcw aria-hidden="true" />
          {t('list.reset')}
        </Button>
      </div>
    </fieldset>
  );
}
