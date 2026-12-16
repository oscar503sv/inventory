import { describe, expect, it } from 'vitest';

import { ApiError } from './api-error';
import { classifyApiFailure } from './api-failure';
import { problemDetailsSchema } from './problem-details';
import { versionSchema } from './schemas';

describe('API contract', () => {
  it('keeps the stable error code when a detail field is malformed', () => {
    const warehouseId = 'ccb87ee8-e19f-4018-9bc8-6d9317415805';
    const parsed = problemDetailsSchema.parse({
      code: 'warehouse.has_stock',
      detail: 'Private backend text',
      details: { warehouseId, productId: 'malformed', field: false, unrecognized: 1 },
    });
    const error = new ApiError('http', 409, parsed);
    expect(classifyApiFailure(error)).toBe('warehouseHasStock');
    expect(error.details?.warehouseId).toBe(warehouseId);
    expect(error.details?.productId).toBeUndefined();
    expect(error.details?.field).toBeUndefined();
    expect(error.details).not.toHaveProperty('unrecognized');
  });

  it('validates unsigned 32-bit version tokens without coercion', () => {
    expect(versionSchema.parse(0)).toBe(0);
    expect(versionSchema.parse(4_294_967_295)).toBe(4_294_967_295);
    for (const invalid of [undefined, '1', -1, 1.5, 4_294_967_296]) {
      expect(versionSchema.safeParse(invalid).success).toBe(false);
    }
  });
});
