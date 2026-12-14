import { z } from 'zod';

import { apiRequest } from '@/shared/api/client';
import type { Paging } from '@/shared/list/paging';

export const inventoryId = z.uuid();
const utcDate = z.iso.datetime();
export const MOVEMENT_TYPES = ['Entry', 'Exit', 'Transfer', 'Adjustment'] as const;
export const movementTypeSchema = z.enum(MOVEMENT_TYPES);
export type MovementType = z.infer<typeof movementTypeSchema>;

const stockSchema = z.object({
  productId: inventoryId,
  warehouseId: inventoryId,
  quantity: z.number(),
  reservedQuantity: z.number(),
  availableQuantity: z.number(),
});

const movementSchema = z.object({
  id: inventoryId,
  movementNumber: z.string(),
  movementType: movementTypeSchema,
  warehouseId: inventoryId,
  destinationWarehouseId: inventoryId.nullable(),
  status: z.string(),
  createdBy: inventoryId,
  createdAtUtc: utcDate,
  notes: z.string(),
});

const movementSummarySchema = movementSchema.extend({ lineCount: z.int().nonnegative() });
export const movementDetailSchema = movementSchema.extend({
  lines: z.array(z.object({ productId: inventoryId, quantity: z.number(), unitCost: z.number() })),
});
const kardexSchema = z.object({
  timestampUtc: utcDate,
  movementNumber: z.string(),
  movementType: movementTypeSchema,
  warehouseId: inventoryId,
  quantity: z.number(),
  runningBalance: z.number(),
});
const productSchema = z.object({
  id: inventoryId,
  name: z.string(),
  sku: z.string(),
  code: z.string(),
  minimumStock: z.number(),
});

export type StockRow = z.infer<typeof stockSchema>;
export type MovementSummary = z.infer<typeof movementSummarySchema>;
export type KardexRow = z.infer<typeof kardexSchema>;
export type MovementDetail = z.infer<typeof movementDetailSchema>;
export type Product = z.infer<typeof productSchema>;

function paged<T extends z.ZodType>(item: T) {
  return z.object({
    items: z.array(item),
    page: z.int().positive(),
    pageSize: z.int().min(1).max(200),
    totalCount: z.int().nonnegative(),
    totalPages: z.int().nonnegative(),
  });
}

function queryString(params: Record<string, string | number | boolean | undefined>) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) search.set(key, String(value));
  }
  return search.toString();
}

export interface StockFilters {
  productId?: string;
  warehouseId?: string;
}

export interface DateFilters {
  fromUtc?: string;
  toUtc?: string;
}

export function getStock(filters: StockFilters & Paging, signal: AbortSignal) {
  return apiRequest('/api/v2/inventory/stock?' + queryString({ ...filters }), paged(stockSchema), {
    signal,
  });
}

export function getMovements(
  filters: StockFilters & DateFilters & Paging & { type?: MovementType },
  signal: AbortSignal,
) {
  return apiRequest(
    '/api/v1/inventory/movements?' + queryString({ ...filters }),
    paged(movementSummarySchema),
    { signal },
  );
}

export function getMovement(id: string, signal: AbortSignal) {
  return apiRequest('/api/v1/inventory/movements/' + encodeURIComponent(id), movementDetailSchema, {
    signal,
  });
}

export function getKardex(filters: StockFilters & DateFilters & Paging, signal: AbortSignal) {
  return apiRequest(
    '/api/v2/inventory/kardex?' + queryString({ ...filters }),
    paged(kardexSchema),
    { signal },
  );
}

export function getProduct(id: string, signal: AbortSignal) {
  return apiRequest('/api/v1/products/' + encodeURIComponent(id), productSchema, { signal });
}

export function getProducts(
  search: string,
  page: number,
  pageSize: number,
  signal: AbortSignal,
  isActive?: boolean,
) {
  return apiRequest(
    '/api/v1/products?' + queryString({ search: search || undefined, page, pageSize, isActive }),
    paged(productSchema),
    { signal },
  );
}
