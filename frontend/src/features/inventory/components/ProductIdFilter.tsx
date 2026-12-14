import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { FILTER_INPUT_CLASS } from '@/shared/list/FilterBar';

import { inventoryId } from '../api/inventory';

export function ProductIdFilter({
  id,
  onChange,
}: {
  id?: string;
  onChange: (id?: string) => void;
}) {
  const { t } = useTranslation();
  const inputId = useId();
  const [draft, setDraft] = useState(id ?? '');
  const value = draft.trim();
  const hasError = Boolean(value && !inventoryId.safeParse(value).success);

  return (
    <div className="min-w-0 space-y-1">
      <label htmlFor={inputId} className="block text-sm font-medium">
        {t('inventory.fields.productId')}
      </label>
      <div className="flex gap-1">
        <input
          id={inputId}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !hasError) onChange(value || undefined);
          }}
          className={FILTER_INPUT_CLASS}
          aria-invalid={hasError}
          aria-describedby={hasError ? inputId + '-error' : undefined}
        />
        <Button
          type="button"
          variant="outline"
          disabled={hasError}
          onClick={() => onChange(value || undefined)}
        >
          {t('inventory.filters.apply')}
        </Button>
      </div>
      {hasError && (
        <p role="alert" id={inputId + '-error'} className="text-xs text-destructive">
          {t('inventory.filters.invalidProductId')}
        </p>
      )}
    </div>
  );
}
