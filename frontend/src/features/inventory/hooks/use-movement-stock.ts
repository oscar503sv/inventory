import { useQuery, useQueryClient } from '@tanstack/react-query';

import { getStock, inventoryId } from '../api/inventory';
import type { MovementType } from '../api/inventory';
import type { MovementFormValues } from '../types/movement-form';

function stockOptions(warehouseId: string) {
  const request = { warehouseId, page: 1, pageSize: 100 as const };
  return {
    queryKey: ['inventory', 'stock', request],
    queryFn: ({ signal }: { signal: AbortSignal }) => getStock(request, signal),
    retry: false,
  };
}

export function useMovementStock(kind: MovementType, canRead: boolean, warehouseId: string) {
  const client = useQueryClient();
  const canShow = canRead && (kind === 'Exit' || kind === 'Transfer');
  const { data } = useQuery({
    ...stockOptions(warehouseId),
    enabled: canShow && inventoryId.safeParse(warehouseId).success,
  });
  const byProduct = new Map(data?.items.map((row) => [row.productId, row.availableQuantity]));
  const isComplete = Boolean(data && data.totalPages <= 1);

  return {
    available: (productId: string) =>
      canShow ? (byProduct.get(productId) ?? (isComplete ? 0 : undefined)) : undefined,
    findShortages: async (values: MovementFormValues) => {
      if (!canShow) return [];
      const fresh = await client
        .fetchQuery({ ...stockOptions(values.warehouseId), staleTime: 0 })
        .catch(() => null);
      if (!fresh) return [];
      const balances = new Map(fresh.items.map((row) => [row.productId, row.availableQuantity]));
      return values.lines.flatMap(({ productId, quantity }, index) => {
        const available = balances.get(productId) ?? (fresh.totalPages <= 1 ? 0 : undefined);
        return available !== undefined && Number(quantity) > available ? [index] : [];
      });
    },
  };
}
