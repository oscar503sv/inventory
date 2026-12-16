import { createContext, useContext } from 'react';

import type { Warehouse } from './api';

interface WarehouseScope {
  warehouses: Warehouse[];
  warehouseId: string | null;
  selectWarehouse(id: string | null): void;
  isLoading: boolean;
  error: Error | null;
  retry(): void;
}

export const WarehouseScopeContext = createContext<WarehouseScope | null>(null);

export function useWarehouseScope() {
  const scope = useContext(WarehouseScopeContext);
  if (!scope) throw new Error('WarehouseScopeProvider is missing');
  return scope;
}
