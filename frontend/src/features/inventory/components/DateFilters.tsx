import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import { FILTER_INPUT_CLASS } from '@/shared/list/FilterBar';

import type { getDateRange } from '../hooks/date-range';

export function DateFilters({
  from,
  to,
  dates,
  onChange,
}: {
  from: string;
  to: string;
  dates: ReturnType<typeof getDateRange>;
  onChange: (key: 'from' | 'to', value: string) => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  return (
    <>
      {(['from', 'to'] as const).map((key) => (
        <label key={key} className="block min-w-0 space-y-1 text-sm font-medium">
          <span className="block">
            {t(key === 'from' ? 'inventory.dates.from' : 'inventory.dates.to')}
          </span>
          <input
            type="date"
            min="0001-01-01"
            max="9999-12-31"
            value={key === 'from' ? from : to}
            onChange={(event) => onChange(key, event.target.value)}
            aria-invalid={Boolean(dates.error)}
            aria-describedby={dates.error ? id : undefined}
            className={FILTER_INPUT_CLASS}
          />
        </label>
      ))}
      {dates.error && (
        <p id={id} className="text-sm text-destructive sm:col-span-full" role="alert">
          {t(dates.error)}
        </p>
      )}
    </>
  );
}
