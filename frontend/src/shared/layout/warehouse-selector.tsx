import { Building2, ChevronDown } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { useWarehouseScope } from '@/features/administration/warehouses/warehouse-scope-context';
import { useApiErrorMessage } from '@/shared/api/use-api-error-message';

export function WarehouseSelector() {
  const { t } = useTranslation();
  const messageForError = useApiErrorMessage();
  const { warehouses, warehouseId, selectWarehouse, isLoading, error } = useWarehouseScope();
  const isDisabled = isLoading || Boolean(error) || warehouses.length === 0;
  const label = isLoading
    ? 'warehouse.loading'
    : error
      ? 'warehouse.unavailable'
      : warehouses.length === 0
        ? 'warehouse.empty'
        : 'warehouse.placeholder';

  return (
    <div className="relative flex min-w-0 items-center">
      <Building2
        aria-hidden="true"
        className="pointer-events-none absolute left-2 hidden size-4 text-text-muted sm:block"
      />
      <label htmlFor="app-warehouse" className="sr-only">
        {t('warehouse.label')}
      </label>
      <select
        id="app-warehouse"
        value={error ? '' : (warehouseId ?? '')}
        disabled={isDisabled}
        aria-describedby={error ? 'warehouse-error' : undefined}
        onChange={(event) => selectWarehouse(event.target.value || null)}
        className="h-8 w-full max-w-36 cursor-pointer appearance-none truncate rounded-md border border-input bg-surface pr-6 pl-2 text-sm text-text hover:bg-surface-muted disabled:cursor-default sm:max-w-48 sm:pl-8"
      >
        <option value="">{t(label)}</option>
        {!error &&
          warehouses.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute right-1.5 size-3.5 text-text-muted"
      />
      {error && (
        <span id="warehouse-error" role="status" className="sr-only">
          {messageForError(error)}
        </span>
      )}
    </div>
  );
}
