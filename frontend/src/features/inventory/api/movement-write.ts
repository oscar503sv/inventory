import { ApiError } from '@/shared/api/api-error';
import { apiRequestWithStatus } from '@/shared/api/client';

import { MOVEMENT_FORMS } from '../types/movement-form-routes';
import type { MovementFormValues } from '../types/movement-form';
import { movementDetailSchema } from './inventory';
import type { MovementType } from './inventory';

export function movementPayload(kind: MovementType, values: MovementFormValues) {
  const { warehouseId, destinationWarehouseId, notes } = values;
  // ASP.NET accepts decimal strings, preserving numeric(18,4) values beyond JS number precision.
  const lines = values.lines.map(({ productId, quantity, unitCost }) =>
    kind === 'Entry' ? { productId, quantity, unitCost } : { productId, quantity },
  );
  if (kind === 'Transfer') {
    return { sourceWarehouseId: warehouseId, destinationWarehouseId, notes, lines };
  }
  if (kind === 'Adjustment') return { warehouseId, justification: notes, lines };
  return { warehouseId, notes, lines };
}

export async function createMovement(
  kind: MovementType,
  payload: ReturnType<typeof movementPayload>,
  idempotencyKey: string,
) {
  const { data, status } = await apiRequestWithStatus(
    '/api/v1/inventory/' + MOVEMENT_FORMS[kind].endpoint,
    movementDetailSchema,
    { method: 'POST', body: { ...payload, idempotencyKey } },
  );
  if ((status !== 200 && status !== 201) || data.movementType !== kind) {
    throw new ApiError('invalid-response', status, null);
  }
  return { movement: data, isReplay: status === 200 };
}
