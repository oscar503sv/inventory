import { useDraftFilter } from '@/shared/list/use-draft-filter';

import { warehouseStatusSchema } from './api';

const FILTER_KEYS = ['q', 'status'] as const;

export function useWarehouseFilters() {
  const list = useDraftFilter({ filterKey: 'q', filterKeys: FILTER_KEYS });
  const status = warehouseStatusSchema.safeParse(list.search.get('status')).data;
  return {
    ...list,
    q: list.value,
    status,
    queryInput: list.input,
    setQueryInput: list.setInput,
    debouncedQuery: list.debouncedValue,
  };
}
