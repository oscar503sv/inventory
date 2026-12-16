import { useQuery } from '@tanstack/react-query';

import { getStock, inventoryId } from '../api/inventory';
import type { MovementType } from '../api/inventory';

function stockOptions(warehouseId: string) {
  const request = { warehouseId, page: 1, pageSize: 100 as const };
  return {
    queryKey: ['inventory', 'stock', request],
    queryFn: ({ signal }: { signal: AbortSignal }) => getStock(request, signal),
    retry: false,
  };
}

export function useMovementStock(kind: MovementType, canRead: boolean, warehouseId: string) {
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
  };
}
