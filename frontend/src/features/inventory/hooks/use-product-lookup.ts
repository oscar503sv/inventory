import { useQueries, useQuery } from '@tanstack/react-query';

import { permissionCodes } from '@/shared/auth/permissions';
import { usePermissions } from '@/shared/auth/permissions-provider';
import { productKeys } from '@/shared/query/product-keys';

import { getProduct, getProducts } from '../api/inventory';

export function useCanReadProducts() {
  return usePermissions().includes(permissionCodes.productsRead);
}

export function productQuery(id: string) {
  return {
    queryKey: [...productKeys.detail, id],
    queryFn: ({ signal }: { signal: AbortSignal }) => getProduct(id, signal),
    staleTime: 60_000,
    retry: false,
  };
}

export function useProductLookup(ids: string[]) {
  const canRead = useCanReadProducts();
  // One catalog page covers small installations and avoids making one request per stock row.
  const catalog = useQuery({
    queryKey: productKeys.lookup,
    queryFn: ({ signal }) => getProducts('', 1, 200, signal),
    enabled: canRead && ids.length > 0,
    staleTime: 60_000,
    retry: false,
  });
  const products = new Map(catalog.data?.items.map((item) => [item.id, item]));
  const missing = [...new Set(ids)].filter((id) => !products.has(id));
  const results = useQueries({
    queries: missing.map((id) => ({
      ...productQuery(id),
      enabled: canRead && catalog.isSuccess,
    })),
  });
  for (const { data } of results) {
    if (data) products.set(data.id, data);
  }

  return {
    products,
    isLoading:
      canRead && ids.length > 0 && (catalog.isPending || results.some((item) => item.isLoading)),
    error: catalog.error ?? results.find((item) => item.error)?.error ?? null,
    retry: () => {
      if (catalog.isError) void catalog.refetch();
      else for (const result of results) if (result.isError) void result.refetch();
    },
  };
}
