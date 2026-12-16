import { z } from 'zod';

import { ApiError } from '@/shared/api/api-error';
import { classifyApiFailure } from '@/shared/api/api-failure';
import type { ApiFailure } from '@/shared/api/api-failure';

export const WAREHOUSE_CODE_MAX_LENGTH = 32;
export const WAREHOUSE_NAME_MAX_LENGTH = 256;
export const WAREHOUSE_ADDRESS_MAX_LENGTH = 512;

export const warehouseFormSchema = z.object({
  code: z.string().max(WAREHOUSE_CODE_MAX_LENGTH, 'codeTooLong').trim().min(1, 'codeRequired'),
  name: z.string().max(WAREHOUSE_NAME_MAX_LENGTH, 'nameTooLong').trim().min(1, 'nameRequired'),
  address: z.string().trim().max(WAREHOUSE_ADDRESS_MAX_LENGTH, 'addressTooLong'),
});

export type WarehouseFormValues = z.infer<typeof warehouseFormSchema>;
export type WarehouseFormMode = 'create' | 'edit';
export type WarehouseFieldName = 'code' | 'name' | 'address';

export const WAREHOUSE_FIELD_ERRORS = [
  'codeRequired',
  'codeTooLong',
  'nameRequired',
  'nameTooLong',
  'addressTooLong',
  'duplicateCode',
  'serverField',
] as const;

export function warehouseFormDefaults(warehouse?: {
  code: string;
  name: string;
  address: string;
}): WarehouseFormValues {
  return warehouse
    ? { code: warehouse.code, name: warehouse.name, address: warehouse.address }
    : { code: '', name: '', address: '' };
}

export function warehousePayload(
  mode: 'create',
  values: WarehouseFormValues,
): {
  code: string;
  name: string;
  address: string;
};
export function warehousePayload(
  mode: 'edit',
  values: WarehouseFormValues,
): { name: string; address: string };
export function warehousePayload(mode: WarehouseFormMode, values: WarehouseFormValues) {
  const { code, name, address } = values;
  return mode === 'create' ? { code, name, address } : { name, address };
}

export function mapWarehouseValidationErrors(errors: Record<string, string[]>) {
  const fields = new Set<WarehouseFieldName>();
  let hasUnmapped = false;
  for (const key of Object.keys(errors)) {
    const normalized = key.toLowerCase().replace(/^\$\.?/, '');
    if (normalized === 'code') fields.add('code');
    else if (normalized === 'name') fields.add('name');
    else if (normalized === 'address') fields.add('address');
    else hasUnmapped = true;
  }
  return { fields: [...fields], hasUnmapped };
}

function isDuplicateWarehouseCode(error: ApiError) {
  const detail = error.problem?.detail ?? '';
  return /already exists/i.test(detail) && /\bcode\b/i.test(detail);
}

export type WarehouseFailure = ApiFailure | 'duplicate';

export function classifyWarehouseFailure(error: unknown): WarehouseFailure {
  const failure = classifyApiFailure(error);
  if (failure === 'conflict' && error instanceof ApiError && isDuplicateWarehouseCode(error))
    return 'duplicate';
  return failure;
}

export function warehouseDuplicateField(error: unknown): 'code' | null {
  return error instanceof ApiError && isDuplicateWarehouseCode(error) ? 'code' : null;
}
