import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useWarehouseScope } from '@/shared/warehouse-scope/warehouse-scope-context';
import { SearchPicker } from '@/shared/list/SearchPicker';
import type { PickerFieldProps } from '@/shared/list/SearchPicker';
import { useDebouncedValue } from '@/shared/list/use-debounced-value';

export function WarehouseFilter({
  id,
  isRequired,
  onChange,
  label,
  isActive,
  ...pickerField
}: PickerFieldProps & {
  label?: string;
  isActive?: boolean;
  id?: string;
  isRequired?: boolean;
  onChange: (id?: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const [query, setQuery] = useState('');
  const search = query.trim().toLocaleLowerCase(i18n.resolvedLanguage);
  const term = useDebouncedValue(search);
  const { warehouses, isLoading, error, retry } = useWarehouseScope();
  const selected = warehouses.find((warehouse) => warehouse.id === id);
  const options = warehouses
    .filter(
      ({ name, status }) =>
        (!isActive || status === 'Active') &&
        name.toLocaleLowerCase(i18n.resolvedLanguage).includes(term),
    )
    .map(({ id, name }) => ({ id, label: name }));

  const selectedLabel =
    isActive && selected?.status === 'Inactive'
      ? t('warehouse.inactiveOption', { name: selected.name })
      : (selected?.name ?? id);

  return (
    <SearchPicker
      {...pickerField}
      label={label ?? t('inventory.fields.warehouse')}
      placeholder={t(
        isRequired ? 'inventory.filters.chooseWarehouse' : 'inventory.filters.allWarehouses',
      )}
      value={id ? { id, label: selectedLabel ?? id } : undefined}
      options={search === term ? options : []}
      query={query}
      onQuery={setQuery}
      onChange={(item) => onChange(item?.id)}
      isLoading={isLoading || search !== term}
      error={error}
      onRetry={retry}
    />
  );
}
