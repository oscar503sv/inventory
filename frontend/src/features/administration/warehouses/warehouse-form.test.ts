import { describe, expect, it } from 'vitest';

import { ApiError } from '@/shared/api/api-error';

import {
  classifyWarehouseFailure,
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
  const apiError = (status: number, detail?: string) =>
    new ApiError('http', status, detail ? { detail } : null);

  it('classifies validation, duplicate, conflict and transport failures', () => {
    expect(classifyWarehouseFailure(apiError(400))).toBe('validation');
    expect(classifyWarehouseFailure(apiError(422))).toBe('validation');
    expect(
      classifyWarehouseFailure(apiError(409, "A warehouse with code 'X' already exists.")),
    ).toBe('duplicate');
    expect(classifyWarehouseFailure(apiError(409, "A warehouse named 'X' already exists."))).toBe(
      'duplicate',
    );
    expect(classifyWarehouseFailure(apiError(409, 'Concurrency conflict.'))).toBe('conflict');
    expect(classifyWarehouseFailure(apiError(403))).toBe('forbidden');
    expect(classifyWarehouseFailure(apiError(404))).toBe('notFound');
    expect(classifyWarehouseFailure(apiError(429))).toBe('rateLimit');
    expect(classifyWarehouseFailure(apiError(503))).toBe('serverError');
    expect(classifyWarehouseFailure(new ApiError('network', null, null))).toBe('network');
    expect(classifyWarehouseFailure(new ApiError('invalid-response', 200, null))).toBe(
      'invalidResponse',
    );
    expect(classifyWarehouseFailure(new Error('boom'))).toBe('unknown');
  });

  it('identifies duplicate code and name fields and maps validation keys', () => {
    expect(
      warehouseDuplicateField(apiError(409, "A warehouse with code 'X' already exists.")),
    ).toBe('code');
    expect(warehouseDuplicateField(apiError(409, "A warehouse named 'X' already exists."))).toBe(
      'name',
    );
    expect(warehouseDuplicateField(apiError(409, 'Concurrency conflict.'))).toBeNull();
    expect(mapWarehouseValidationErrors({ Code: ['x'], Name: ['y'], Id: ['z'] })).toEqual({
      fields: ['code', 'name'],
      hasUnmapped: true,
    });
  });
});
