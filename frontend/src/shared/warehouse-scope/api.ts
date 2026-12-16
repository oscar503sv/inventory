import { z } from 'zod';

import { apiRequest } from '@/shared/api/client';
import { versionSchema } from '@/shared/api/schemas';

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
  version: versionSchema,
});
const warehouseListSchema = z.array(warehouseSchema);

export type Warehouse = z.infer<typeof warehouseSchema>;
export type WarehouseStatus = z.infer<typeof warehouseStatusSchema>;

export function listWarehouses(signal?: AbortSignal) {
  return apiRequest('/api/v1/warehouses', warehouseListSchema, { signal });
}
