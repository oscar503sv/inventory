import type { FieldPath } from 'react-hook-form';

import { ApiError } from '@/shared/api/api-error';

import { inventoryId } from '../api/inventory';
import type { MovementType } from '../api/inventory';
import type { MovementFormValues } from './movement-form';

export function classifyMovementFailure(error: unknown) {
  if (!(error instanceof ApiError) || error.kind !== 'http') return 'uncertain';
  const { status, problem } = error;
  const { code, detail } = problem ?? {};

  // The v1 API uses fixed detail strings for these cases and does not yet send machine-readable codes.
  if (status === 409) {
    return code === 'idempotency_key_reused' ||
      detail === 'This idempotency key was already used with a different request.'
      ? 'keyConflict'
      : 'concurrency';
  }
  if (
    status === 422 &&
    (code === 'insufficient_stock' || detail === 'Insufficient available stock.')
  )
    return 'insufficient';
  if (status === 400 || status === 422) return 'validation';
  if (status === 401) return 'sessionExpired';
  if (status === 403) return 'forbidden';
  if (status === 404)
    return /^Product\b/i.test(detail ?? '')
      ? 'productMissing'
      : /^Warehouse\b/i.test(detail ?? '')
        ? 'warehouseMissing'
        : 'missing';
  if (status === 429) return 'rateLimit';
  return 'uncertain';
}

export type MovementFailure = ReturnType<typeof classifyMovementFailure>;

export function movementErrorField(
  key: string,
  lineCount: number,
  kind: MovementType,
): FieldPath<MovementFormValues> | undefined {
  const path = key
    .toLowerCase()
    .replace(/^\$\.?/, '')
    .replace(/\[(\d+)\]/g, '.$1');
  if (path === 'warehouseid' || path === 'sourcewarehouseid') return 'warehouseId';
  if (path === 'destinationwarehouseid' && kind === 'Transfer') return 'destinationWarehouseId';
  if (path === 'notes' || path === 'justification') return 'notes';
  if (path === 'lines' || /^lines\.\d+$/.test(path)) return 'lines';
  const match = /^lines\.(\d+)\.(productid|quantity|unitcost)$/.exec(path);
  if (!match || Number(match[1]) >= lineCount) return undefined;
  const field =
    match[2] === 'productid' ? 'productId' : match[2] === 'unitcost' ? 'unitCost' : 'quantity';
  if (field === 'unitCost' && kind !== 'Entry') return undefined;
  return `lines.${Number(match[1])}.${field}`;
}

export function problemProductId(error: ApiError) {
  if (error.problem?.productId) return error.problem.productId;
  const id = error.problem?.detail?.match(/[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}/i)?.[0];
  return inventoryId.safeParse(id).data;
}
