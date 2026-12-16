import { z } from 'zod';

import { inventoryId } from '../api/inventory';
import type { MovementType } from '../api/inventory';

export const MAX_MOVEMENT_LINES = 500;
export const MAX_MOVEMENT_NOTES = 1024;

export const MOVEMENT_FIELD_ERRORS = [
  'warehouse',
  'product',
  'quantity',
  'adjustmentQuantity',
  'unitCost',
  'lines',
  'notes',
  'justification',
  'sameWarehouse',
  'duplicate',
  'serverField',
  'insufficient',
  'productMissing',
] as const;

export const EMPTY_LINE = { productId: '', quantity: '', unitCost: '' };

export function movementDefaults(warehouseId = '') {
  return { warehouseId, destinationWarehouseId: '', notes: '', lines: [{ ...EMPTY_LINE }] };
}

function normalizeDecimal(value: string) {
  const match = /^(\d*)(?:[.,](\d*))?$/.exec(value.trim());
  if (!match || !(match[1] || match[2])) return null;
  const whole = (match[1] ?? '').replace(/^0+/, '') || '0';
  const fraction = (match[2] ?? '').replace(/0+$/, '');
  if (whole.length > 14 || fraction.length > 4) return null;
  return fraction ? whole + '.' + fraction : whole;
}

export function movementFormSchema(kind: MovementType, canOperate: (id: string) => boolean) {
  const warehouse = inventoryId
    .refine((id) => id !== '00000000-0000-0000-0000-000000000000', 'warehouse')
    .refine(canOperate, 'warehouse');
  const quantity = z.string().transform((value, ctx) => {
    const normalized = normalizeDecimal(value);
    if (normalized && normalized !== '0') return normalized;
    ctx.addIssue({
      code: 'custom',
      message: kind === 'Adjustment' ? 'adjustmentQuantity' : 'quantity',
    });
    return z.NEVER;
  });
  const unitCost = z.string().transform((value, ctx) => {
    if (kind !== 'Entry' || !value.trim()) return '0';
    const normalized = normalizeDecimal(value);
    if (normalized !== null) return normalized;
    ctx.addIssue({ code: 'custom', message: 'unitCost' });
    return z.NEVER;
  });

  return z
    .object({
      warehouseId: z.string().trim().toLowerCase().pipe(warehouse),
      destinationWarehouseId:
        kind === 'Transfer' ? z.string().trim().toLowerCase().pipe(warehouse) : z.string(),
      notes: z
        .string()
        .max(MAX_MOVEMENT_NOTES, 'notes')
        .refine((value) => kind !== 'Adjustment' || value.trim().length >= 10, 'justification'),
      lines: z
        .array(
          z.object({
            productId: z
              .string()
              .trim()
              .toLowerCase()
              .pipe(
                inventoryId.refine(
                  (id) => id !== '00000000-0000-0000-0000-000000000000',
                  'product',
                ),
              ),
            quantity,
            unitCost,
          }),
        )
        .min(1, 'lines')
        .max(MAX_MOVEMENT_LINES, 'lines'),
    })
    .superRefine((values, ctx) => {
      if (kind === 'Transfer' && values.warehouseId === values.destinationWarehouseId) {
        ctx.addIssue({
          code: 'custom',
          path: ['destinationWarehouseId'],
          message: 'sameWarehouse',
        });
      }
      const seen = new Set<string>();
      values.lines.forEach(({ productId }, index) => {
        if (seen.has(productId)) {
          ctx.addIssue({
            code: 'custom',
            path: ['lines', index, 'productId'],
            message: 'duplicate',
          });
        }
        seen.add(productId);
      });
    });
}

export type MovementFormValues = z.input<ReturnType<typeof movementFormSchema>>;
