import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useWarehouseScope } from '@/features/administration/warehouses/warehouse-scope-context';
import { SearchPicker } from '@/shared/list/SearchPicker';
import { useDebouncedValue } from '@/shared/list/use-debounced-value';

export function WarehouseFilter({
  id,
  isRequired,
  onChange,
}: {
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
    .filter(({ name }) => name.toLocaleLowerCase(i18n.resolvedLanguage).includes(term))
    .map(({ id, name }) => ({ id, label: name }));

  return (
    <SearchPicker
      label={t('inventory.fields.warehouse')}
      placeholder={t(
        isRequired ? 'inventory.filters.chooseWarehouse' : 'inventory.filters.allWarehouses',
      )}
      value={id ? { id, label: selected?.name ?? id } : undefined}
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
