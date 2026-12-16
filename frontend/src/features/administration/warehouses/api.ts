import { z } from 'zod';

import { apiRequest } from '@/shared/api/client';

export const WAREHOUSE_SCOPE_QUERY_KEY = ['warehouse-scope'] as const;
export const WAREHOUSE_STATUSES = ['Active', 'Inactive'] as const;

export const warehouseIdSchema = z.uuid();
export const warehouseStatusSchema = z.enum(WAREHOUSE_STATUSES);
export const warehouseSchema = z.object({
  id: warehouseIdSchema,
  code: z.string(),
  name: z.string(),
  address: z.string(),
  status: warehouseStatusSchema,
});
const warehouseListSchema = z.array(warehouseSchema);

export type Warehouse = z.infer<typeof warehouseSchema>;
export type WarehouseStatus = z.infer<typeof warehouseStatusSchema>;

export interface WarehouseInput {
  name: string;
  address: string;
}

export interface CreateWarehouseInput extends WarehouseInput {
  code: string;
}

export function listWarehouses(signal?: AbortSignal) {
  return apiRequest('/api/v1/warehouses', warehouseListSchema, { signal });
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
