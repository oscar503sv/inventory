import { useListSearch } from '@/shared/list/use-list-search';

import { inventoryId, movementTypeSchema } from '../api/inventory';
import { getDateRange } from './date-range';

export const ALL_WAREHOUSES = 'all';
const FILTER_KEYS = ['productId', 'warehouseId', 'type', 'from', 'to'];

export function useInventoryFilters() {
  const list = useListSearch(FILTER_KEYS);
  const productId = inventoryId.safeParse(list.search.get('productId')).data?.toLowerCase();
  const warehouseId = inventoryId.safeParse(list.search.get('warehouseId')).data?.toLowerCase();
  const type = movementTypeSchema.safeParse(list.search.get('type')).data;
  const from = list.search.get('from') ?? '';
  const to = list.search.get('to') ?? '';
  return { ...list, productId, warehouseId, type, from, to, dates: getDateRange(from, to) };
}
