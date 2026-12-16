import { z } from 'zod';

import { apiRequest, apiRequestEmpty } from '@/shared/api/client';
import { versionSchema } from '@/shared/api/schemas';
import {
  PRODUCTS_API_PATH,
  productPath,
  productSummarySchema,
  readProduct,
  readProductPage,
} from '@/shared/api/products';
import type { ProductListParams } from '@/shared/api/products';

export const catalogId = z.uuid();

const namedItem = z.object({ id: catalogId, name: z.string() });
const describedItem = namedItem.extend({ description: z.string() });
const unitItem = namedItem.extend({ code: z.string() });
const productSchema = productSummarySchema.extend({
  description: z.string(),
  categoryId: catalogId,
  brandId: catalogId,
  unitOfMeasureId: catalogId,
  isActive: z.boolean(),
  version: versionSchema,
});

export type Product = z.infer<typeof productSchema>;
export type CatalogItem = z.infer<typeof describedItem> | z.infer<typeof unitItem>;
export type ProductUpdate = Pick<
  Product,
  'name' | 'description' | 'categoryId' | 'brandId' | 'unitOfMeasureId' | 'minimumStock'
>;

export const CATALOGS = {
  categories: { path: '/api/v1/categories', schema: describedItem },
  brands: { path: '/api/v1/brands', schema: describedItem },
  units: { path: '/api/v1/units-of-measure', schema: unitItem },
} as const;

export type CatalogKind = keyof typeof CATALOGS;
export type CatalogCreate = { name: string; description: string } | { name: string; code: string };

export function getCatalog(kind: CatalogKind, signal: AbortSignal) {
  const { path, schema } = CATALOGS[kind];
  return apiRequest(path, z.array(schema), { signal });
}

export function createCatalogItem(kind: CatalogKind, body: CatalogCreate) {
  const { path, schema } = CATALOGS[kind];
  return apiRequest<CatalogItem>(path, schema, { method: 'POST', body });
}

export function listProducts(params: ProductListParams, signal: AbortSignal) {
  return readProductPage(params, productSchema, signal);
}

export function getProduct(id: string, signal?: AbortSignal) {
  return readProduct(id, productSchema, signal);
}

export function createProduct(body: ProductUpdate & Pick<Product, 'sku' | 'code'>) {
  return apiRequest(PRODUCTS_API_PATH, productSchema, { method: 'POST', body });
}

export function updateProduct(id: string, body: ProductUpdate & Pick<Product, 'version'>) {
  return apiRequest(productPath(id), productSchema, {
    method: 'PUT',
    body,
  });
}

export function deactivateProduct(id: string) {
  return apiRequestEmpty(productPath(id), { method: 'DELETE' });
}
