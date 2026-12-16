import { useEffect, useRef, useState } from 'react';

import { useDebouncedValue } from '@/shared/list/use-debounced-value';
import { useListSearch } from '@/shared/list/use-list-search';

import { warehouseStatusSchema } from './api';

const FILTER_KEYS = ['q', 'status'] as const;

export function useWarehouseFilters() {
  const list = useListSearch(FILTER_KEYS);
  const q = list.search.get('q') ?? '';
  const status = warehouseStatusSchema.safeParse(list.search.get('status')).data;
  const [queryInput, setQueryInput] = useState(q);
  const [syncedQ, setSyncedQ] = useState(q);
  if (q !== syncedQ) {
    setSyncedQ(q);
    setQueryInput(q);
  }
  const debouncedQuery = useDebouncedValue(queryInput);

  const qRef = useRef(q);
  const setFilterRef = useRef(list.setFilter);
  useEffect(() => {
    qRef.current = q;
    setFilterRef.current = list.setFilter;
  });

  useEffect(() => {
    const next = debouncedQuery.trim();
    if (next !== qRef.current) setFilterRef.current('q', next || undefined);
  }, [debouncedQuery]);

  return {
    ...list,
    q,
    status,
    queryInput,
    setQueryInput,
    debouncedQuery: debouncedQuery.trim(),
  };
}
