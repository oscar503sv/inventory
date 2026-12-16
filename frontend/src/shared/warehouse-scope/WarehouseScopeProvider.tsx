import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';

import { permissionCodes } from '@/shared/auth/permissions';
import { useSession } from '@/shared/auth/session-context';
import { readStorage, removeStorage, writeStorage } from '@/shared/lib/storage';

import { listWarehouses, WAREHOUSE_SCOPE_QUERY_KEY } from './api';
import { WarehouseScopeContext } from './warehouse-scope-context';

const STORAGE_KEY = 'inventory.warehouseId';

export function WarehouseScopeProvider({ children }: { children: ReactNode }) {
  const { session } = useSession();
  const user = session.status === 'authenticated' ? session.user : null;
  const canList = user?.permissions.includes(permissionCodes.inventoryRead) ?? false;
  const [storedId, setStoredId] = useState(() => readStorage(STORAGE_KEY) || null);

  const query = useQuery({
    queryKey: [...WAREHOUSE_SCOPE_QUERY_KEY, user?.id],
    // Keep the shared scope request alive across remounts.
    queryFn: () => listWarehouses(),
    enabled: canList,
    retry: false,
  });

  const warehouses = (query.data ?? []).filter(
    ({ id }) => user?.hasAllWarehousesAccess || user?.warehouseIds.includes(id),
  );
  const hasStoredWarehouse = storedId !== null && warehouses.some(({ id }) => id === storedId);
  const warehouseId = hasStoredWarehouse ? storedId : null;

  // Drop a stored warehouse that is no longer in the authorized scope, including the
  // render state so a later refetch cannot silently restore it.
  if (query.isSuccess && storedId !== null && !hasStoredWarehouse) setStoredId(null);

  useEffect(() => {
    if (!query.isSuccess || hasStoredWarehouse) return;
    removeStorage(STORAGE_KEY);
  }, [hasStoredWarehouse, query.isSuccess]);

  function selectWarehouse(id: string | null) {
    if (id !== null && !warehouses.some((warehouse) => warehouse.id === id)) return;
    setStoredId(id);
    writeStorage(STORAGE_KEY, id ?? '');
  }

  return (
    <WarehouseScopeContext.Provider
      value={{
        warehouses,
        warehouseId,
        selectWarehouse,
        isLoading: canList && query.isPending,
        error: query.error,
        retry: () => void query.refetch(),
      }}
    >
      {children}
    </WarehouseScopeContext.Provider>
  );
}
