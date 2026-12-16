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

export function updateWarehouse(id: string, input: WarehouseInput) {
  return apiRequest('/api/v1/warehouses/' + encodeURIComponent(id), warehouseSchema, {
    method: 'PUT',
    body: input,
  });
}
