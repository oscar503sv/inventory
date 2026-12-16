import { z } from 'zod';
import type { ZodType } from 'zod';

import { apiRequest } from './client';
import { pagedResultSchema } from './schemas';

export const PRODUCTS_API_PATH = '/api/v1/products';

export const productSummarySchema = z.object({
  id: z.uuid(),
  name: z.string(),
  sku: z.string(),
  code: z.string(),
  minimumStock: z.number(),
});

export interface ProductListParams {
  page: number;
  pageSize: number;
  search: string;
  isActive?: boolean;
}

export function productPath(id: string) {
  return PRODUCTS_API_PATH + '/' + encodeURIComponent(id);
}

export function readProduct<T>(id: string, schema: ZodType<T>, signal?: AbortSignal) {
  return apiRequest(productPath(id), schema, { signal });
}

export function readProductPage<T>(
  { search, page, pageSize, isActive }: ProductListParams,
  item: ZodType<T>,
  signal: AbortSignal,
) {
  const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  if (search) params.set('search', search);
  if (isActive !== undefined) params.set('isActive', String(isActive));
  const schema = pagedResultSchema(item).extend({ pageSize: z.int().min(1).max(200) });
  return apiRequest(PRODUCTS_API_PATH + '?' + params, schema, { signal });
}
