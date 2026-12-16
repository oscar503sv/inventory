import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { UseFormReturn } from 'react-hook-form';

import { ApiError } from '@/shared/api/api-error';

import { createWarehouse, updateWarehouse, WAREHOUSE_SCOPE_QUERY_KEY } from './api';
import type { Warehouse } from './api';
import {
  classifyWarehouseFailure,
  mapWarehouseValidationErrors,
  warehouseDuplicateField,
  warehousePayload,
} from './warehouse-form';
import type {
  WarehouseFailure,
  WarehouseFieldName,
  WarehouseFormMode,
  WarehouseFormValues,
} from './warehouse-form';

export interface WarehouseFeedback {
  kind: WarehouseFailure;
  focusField?: WarehouseFieldName;
  showAlert: boolean;
  retryAfter?: number;
}

export function useWarehouseSubmission(
  mode: WarehouseFormMode,
  warehouse: Warehouse | undefined,
  form: UseFormReturn<WarehouseFormValues>,
  onSaved: (warehouse: Warehouse, mode: WarehouseFormMode) => void,
) {
  const client = useQueryClient();
  const [isPending, setIsPending] = useState(false);
  const [feedback, setFeedback] = useState<WarehouseFeedback | null>(null);
  const pending = useRef(false);

  async function submit(values: WarehouseFormValues) {
    if (pending.current) return;
    if (mode === 'edit' && !warehouse) return;
    pending.current = true;
    setIsPending(true);
    setFeedback(null);
    form.clearErrors();

    try {
      const saved =
        mode === 'create'
          ? await createWarehouse(warehousePayload('create', values))
          : await updateWarehouse(warehouse!.id, warehousePayload('edit', values));
      await Promise.all([
        client.invalidateQueries({ queryKey: WAREHOUSE_SCOPE_QUERY_KEY }),
        client.invalidateQueries({ queryKey: ['inventory'] }),
      ]);
      onSaved(saved, mode);
    } catch (error) {
      const kind = classifyWarehouseFailure(error);
      const apiError = error instanceof ApiError ? error : undefined;
      let focusField: WarehouseFieldName | undefined;
      let showAlert = true;
      if (kind === 'validation') {
        const mapped = mapWarehouseValidationErrors(apiError?.problem?.errors ?? {});
        for (const field of mapped.fields)
          form.setError(field, { type: 'server', message: 'serverField' });
        focusField = mapped.fields[0];
        showAlert = mapped.fields.length === 0 || mapped.hasUnmapped;
      } else if (kind === 'duplicate') {
        const duplicateField = warehouseDuplicateField(error);
        const target = duplicateField === 'name' ? 'name' : mode === 'create' ? 'code' : undefined;
        if (target) {
          form.setError(target, {
            type: 'server',
            message: target === 'name' ? 'duplicateName' : 'duplicateCode',
          });
          focusField = target;
        }
      }
      setFeedback({
        kind,
        focusField,
        showAlert,
        retryAfter: apiError?.retryAfterSeconds ?? undefined,
      });
    } finally {
      pending.current = false;
      setIsPending(false);
    }
  }

  return {
    submit,
    isPending,
    feedback,
    clearFeedback: () => setFeedback(null),
  };
}
