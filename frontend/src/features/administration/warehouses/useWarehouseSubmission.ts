import { useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { UseFormReturn } from 'react-hook-form';

import { ApiError } from '@/shared/api/api-error';
import { classifyApiFailure } from '@/shared/api/api-failure';
import type { ApiFailure } from '@/shared/api/api-failure';

import {
  changeWarehouseStatus,
  createWarehouse,
  getWarehouse,
  updateWarehouse,
  WAREHOUSE_SCOPE_QUERY_KEY,
} from './api';
import type { Warehouse, WarehouseStatusAction } from './api';
import {
  mapWarehouseValidationErrors,
  warehouseDuplicateField,
  warehouseFormDefaults,
  warehousePayload,
} from './warehouse-form';
import type {
  WarehouseFieldName,
  WarehouseFormMode,
  WarehouseFormValues,
  WarehouseSaveAction,
} from './warehouse-form';

export interface WarehouseFeedback {
  kind: ApiFailure;
  focusField?: WarehouseFieldName;
  showAlert: boolean;
  retryAfter?: number;
  warehouseId?: string;
}

export function useWarehouseSubmission(
  mode: WarehouseFormMode,
  initialWarehouse: Warehouse | undefined,
  form: UseFormReturn<WarehouseFormValues>,
  onSaved: (warehouse: Warehouse, action: WarehouseSaveAction) => void,
) {
  const client = useQueryClient();
  const [warehouse, setWarehouse] = useState(initialWarehouse);
  const [isPending, setIsPending] = useState(false);
  const [feedback, setFeedback] = useState<WarehouseFeedback | null>(null);
  const pending = useRef(false);

  const reload = useMutation({
    mutationFn: getWarehouse,
    onSuccess: (latest) => {
      setWarehouse(latest);
      form.reset(warehouseFormDefaults(latest));
      setFeedback(null);
      void client.invalidateQueries({ queryKey: WAREHOUSE_SCOPE_QUERY_KEY });
    },
  });

  async function save(action: WarehouseSaveAction, request: () => Promise<Warehouse>) {
    if (pending.current || feedback?.kind === 'concurrency') return;
    pending.current = true;
    setIsPending(true);
    setFeedback(null);
    form.clearErrors();

    try {
      const saved = await request();
      await Promise.all([
        client.invalidateQueries({ queryKey: WAREHOUSE_SCOPE_QUERY_KEY }),
        client.invalidateQueries({ queryKey: ['inventory'] }),
      ]);
      onSaved(saved, action);
    } catch (error) {
      const kind = classifyApiFailure(error);
      const apiError = error instanceof ApiError ? error : undefined;
      let focusField: WarehouseFieldName | undefined;
      let showAlert = true;
      if (kind === 'validation' && (action === 'edit' || action === 'create')) {
        const mapped = mapWarehouseValidationErrors(apiError?.problem?.errors ?? {});
        for (const field of mapped.fields)
          form.setError(field, { type: 'server', message: 'serverField' });
        focusField = mapped.fields[0];
        showAlert = mapped.fields.length === 0 || mapped.hasUnmapped;
      } else if (kind === 'duplicate') {
        focusField = warehouseDuplicateField(error, mode);
        if (focusField) {
          form.setError(focusField, { type: 'server', message: 'duplicate' });
          showAlert = false;
        }
      }
      setFeedback({
        kind,
        focusField,
        showAlert,
        retryAfter: apiError?.retryAfterSeconds ?? undefined,
        warehouseId: apiError?.details?.warehouseId ?? warehouse?.id,
      });
    } finally {
      pending.current = false;
      setIsPending(false);
    }
  }

  return {
    warehouse,
    submit: (values: WarehouseFormValues) => {
      if (mode === 'create')
        return save(mode, () => createWarehouse(warehousePayload(mode, values)));
      if (warehouse) {
        return save(mode, () =>
          updateWarehouse(warehouse.id, {
            ...warehousePayload(mode, values),
            version: warehouse.version,
          }),
        );
      }
    },
    changeStatus: (action: WarehouseStatusAction) => {
      if (warehouse)
        return save(action, () => changeWarehouseStatus(warehouse.id, action, warehouse.version));
    },
    reload,
    isPending,
    feedback,
    clearFeedback: () => {
      if (feedback?.kind !== 'concurrency') setFeedback(null);
    },
  };
}
