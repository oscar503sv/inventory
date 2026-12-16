import { describe, expect, it } from 'vitest';

import { ApiError } from '@/shared/api/api-error';

import {
  mapWarehouseValidationErrors,
  warehouseDuplicateField,
  warehouseFormSchema,
  warehousePayload,
} from './warehouse-form';

describe('warehouseFormSchema', () => {
  it('trims values and accepts empty optional address', () => {
    expect(
      warehouseFormSchema.parse({ code: '  norte ', name: ' Bodega Norte ', address: '  ' }),
    ).toEqual({ code: 'norte', name: 'Bodega Norte', address: '' });
  });

  it('rejects blank fields and values over backend and column limits', () => {
    const blank = warehouseFormSchema.safeParse({ code: '  ', name: ' ', address: '' });
    expect(blank.success).toBe(false);
    if (!blank.success)
      expect(blank.error.issues.map((issue) => issue.message)).toEqual([
        'codeRequired',
        'nameRequired',
      ]);

    const limits = warehouseFormSchema.safeParse({
      code: 'A'.repeat(33),
      name: 'B'.repeat(257),
      address: 'C'.repeat(513),
    });
    expect(limits.success).toBe(false);
    if (!limits.success)
      expect(limits.error.issues.map((issue) => issue.message)).toEqual([
        'codeTooLong',
        'nameTooLong',
        'addressTooLong',
      ]);
  });
});

describe('warehousePayload', () => {
  const values = { code: 'norte', name: 'Norte', address: 'Calle 1' };

  it('sends code, name and address on create and omits code on edit', () => {
    expect(warehousePayload('create', values)).toEqual(values);
    expect(warehousePayload('edit', values)).toEqual({ name: 'Norte', address: 'Calle 1' });
  });
});

describe('warehouse failure mapping', () => {
  it('identifies editable duplicate fields from details and maps validation keys', () => {
    const duplicate = new ApiError('http', 409, {
      code: 'conflict.duplicate',
      details: { field: 'code' },
    });
    expect(warehouseDuplicateField(duplicate, 'create')).toBe('code');
    expect(warehouseDuplicateField(duplicate, 'edit')).toBeUndefined();
    expect(
      warehouseDuplicateField(
        new ApiError('http', 409, { detail: 'A code already exists.' }),
        'create',
      ),
    ).toBeUndefined();
    expect(mapWarehouseValidationErrors({ Code: ['x'], Name: ['y'], Id: ['z'] })).toEqual({
      fields: ['code', 'name'],
      hasUnmapped: true,
    });
  });
});
