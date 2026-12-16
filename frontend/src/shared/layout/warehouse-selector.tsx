import { useId } from 'react';
import { Building2, ChevronDown } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { useWarehouseScope } from '@/features/administration/warehouses/warehouse-scope-context';
import { useApiErrorMessage } from '@/shared/api/use-api-error-message';

export function WarehouseSelector() {
  const id = useId();
  const errorId = id + '-error';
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

  const optionLabel = ({ name, status }: (typeof warehouses)[number]) =>
    status === 'Inactive' ? t('warehouse.inactiveOption', { name }) : name;
  const selected = warehouses.find(({ id }) => id === warehouseId);
  const selectedName = selected ? optionLabel(selected) : undefined;

  return (
    <div className="relative flex min-h-9 min-w-0 items-center rounded-md border border-input bg-surface focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring hover:bg-surface-muted md:max-w-xs">
      <Building2
        aria-hidden="true"
        className="pointer-events-none absolute left-2 size-4 text-text-muted"
      />
      <label htmlFor={id} className="sr-only">
        {t('warehouse.label')}
      </label>
      <select
        id={id}
        value={error ? '' : (warehouseId ?? '')}
        disabled={isDisabled}
        aria-describedby={error ? errorId : undefined}
        onChange={(event) => selectWarehouse(event.target.value || null)}
        className="absolute inset-0 z-10 size-full cursor-pointer opacity-0 disabled:cursor-default forced-colors:opacity-100"
      >
        <option value="">{t(label)}</option>
        {!error &&
          warehouses.map((warehouse) => (
            <option key={warehouse.id} value={warehouse.id}>
              {optionLabel(warehouse)}
            </option>
          ))}
      </select>
      <span aria-hidden="true" className="px-2 py-1 pr-7 pl-8 text-sm leading-tight wrap-anywhere">
        {error ? t(label) : (selectedName ?? t(label))}
      </span>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute right-1.5 size-3.5 text-text-muted"
      />
      {error && (
        <span id={errorId} role="status" className="sr-only">
          {messageForError(error)}
        </span>
      )}
    </div>
  );
}
