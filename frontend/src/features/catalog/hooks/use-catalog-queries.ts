import { queryOptions, useQueries, useQueryClient } from '@tanstack/react-query';

import { productKeys } from '@/shared/query/product-keys';

import { getCatalog } from '../api/catalog';
import type { CatalogKind } from '../api/catalog';

const REFERENCES_KEY = ['catalog', 'references'] as const;

export function catalogQuery(kind: CatalogKind) {
  return queryOptions({
    queryKey: [...REFERENCES_KEY, kind],
    queryFn: ({ signal }) => getCatalog(kind, signal),
    staleTime: 60_000,
    retry: false,
  });
}

export function useProductReferences() {
  const [categories, brands, units] = useQueries({
    queries: [catalogQuery('categories'), catalogQuery('brands'), catalogQuery('units')],
  });
  return { categories, brands, units };
}

export function useInvalidateCatalog() {
  const client = useQueryClient();

  return async function invalidateCatalog(kind?: CatalogKind) {
    const keys = [
      productKeys.lists,
      kind ? [...REFERENCES_KEY, kind] : REFERENCES_KEY,
      productKeys.lookup,
      productKeys.search,
      productKeys.detail,
      productKeys.editor,
    ];
    await Promise.all(keys.map((queryKey) => client.invalidateQueries({ queryKey })));
  };
}
