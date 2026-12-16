import { apiRequest } from '@/shared/api/client';
import { warehouseSchema } from '@/shared/warehouse-scope/api';

export {
  listWarehouses,
  WAREHOUSE_SCOPE_QUERY_KEY,
  WAREHOUSE_STATUSES,
  warehouseIdSchema,
  warehouseSchema,
  warehouseStatusSchema,
} from '@/shared/warehouse-scope/api';
export type { Warehouse, WarehouseStatus } from '@/shared/warehouse-scope/api';

export interface WarehouseInput {
  name: string;
  address: string;
}

export interface CreateWarehouseInput extends WarehouseInput {
  code: string;
}

export function createWarehouse(input: CreateWarehouseInput) {
  return apiRequest('/api/v1/warehouses', warehouseSchema, { method: 'POST', body: input });
}

function warehousePath(id: string) {
  return '/api/v1/warehouses/' + encodeURIComponent(id);
}

export function getWarehouse(id: string) {
  return apiRequest(warehousePath(id), warehouseSchema);
}

export function updateWarehouse(id: string, input: WarehouseInput & { version: number }) {
  return apiRequest(warehousePath(id), warehouseSchema, {
    method: 'PUT',
    body: input,
  });
}

export type WarehouseStatusAction = 'activate' | 'deactivate';

export function changeWarehouseStatus(id: string, action: WarehouseStatusAction, version: number) {
  return apiRequest(warehousePath(id) + '/' + action, warehouseSchema, {
    method: 'POST',
    body: { version },
  });
}
