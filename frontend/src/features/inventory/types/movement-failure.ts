import type { FieldPath } from 'react-hook-form';

import { ApiError } from '@/shared/api/api-error';

import { inventoryId } from '../api/inventory';
import type { MovementType } from '../api/inventory';
import type { MovementFormValues } from './movement-form';

export function classifyMovementFailure(error: unknown) {
  if (!(error instanceof ApiError) || error.kind !== 'http') return 'uncertain';
  const { status, code, problem } = error;
  switch (code) {
    case 'idempotency.key_conflict':
      return 'keyConflict';
    case 'idempotency.in_progress':
      return 'inProgress';
    case 'concurrency.conflict':
      return 'concurrency';
    case 'stock.insufficient':
      return 'insufficient';
    case 'warehouse.inactive':
      return 'warehouseInactive';
  }
  if (status === 400 || status === 422) return 'validation';
  if (status === 401) return 'sessionExpired';
  if (status === 403) return 'forbidden';
  // not_found has no resource discriminator. Keep this fallback for existing v1 responses.
  const detail = problem?.detail;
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

export function missingProductId(error: ApiError) {
  // The v1 not_found response includes the missing resource ID only in its detail.
  const id = error.problem?.detail?.match(/^Product '([^']+)' was not found\.$/i)?.[1];
  return inventoryId.safeParse(id).data;
}
