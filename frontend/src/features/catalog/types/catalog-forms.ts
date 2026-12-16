import { z } from 'zod';

import { catalogId } from '../api/catalog';
import type { CatalogKind } from '../api/catalog';

const REQUIRED = 'required';
const TOO_LONG = 'tooLong';

function boundedText(max: number) {
  return z.string().trim().max(max, TOO_LONG);
}

function requiredText(max: number) {
  return z.string().max(max, TOO_LONG).trim().min(1, REQUIRED);
}

const reference = catalogId.refine((id) => id !== '00000000-0000-0000-0000-000000000000');
const referenceField = z.string().refine((value) => reference.safeParse(value).success, REQUIRED);
const decimal = /^\d{1,14}(?:[.,]\d{1,4})?$/;

const productFields = z.object({
  name: requiredText(256),
  description: boundedText(1024),
  categoryId: referenceField,
  brandId: referenceField,
  unitOfMeasureId: referenceField,
  minimumStock: z
    .string()
    .trim()
    .refine((value) => decimal.test(value), 'minimumStock'),
});

export const productFormSchema = productFields.extend({
  sku: requiredText(64),
  code: boundedText(64),
});

export const productEditSchema = productFields.extend({ sku: z.string(), code: z.string() });
export type ProductFormValues = z.infer<typeof productFormSchema>;
export const PRODUCT_DEFAULTS: ProductFormValues = {
  sku: '',
  code: '',
  name: '',
  description: '',
  categoryId: '',
  brandId: '',
  unitOfMeasureId: '',
  minimumStock: '0',
};

export function catalogFormSchema(kind: CatalogKind) {
  return z.object({
    name: requiredText(kind === 'units' ? 64 : 128),
    description: kind === 'units' ? z.string() : boundedText(512),
    code: kind === 'units' ? requiredText(16) : z.string(),
  });
}

export type CatalogFormValues = z.infer<ReturnType<typeof catalogFormSchema>>;
