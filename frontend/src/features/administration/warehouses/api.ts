import { z } from 'zod';

import { apiRequest } from '@/shared/api/client';

const warehousesSchema = z.array(
  z.object({ id: z.uuid(), name: z.string(), status: z.string().optional() }),
);

export function listWarehouses(signal?: AbortSignal) {
  return apiRequest('/api/v1/warehouses', warehousesSchema, { signal });
}
