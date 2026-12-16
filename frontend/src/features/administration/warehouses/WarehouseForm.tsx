import { useEffect } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { useApiErrorMessage } from '@/shared/api/use-api-error-message';
import { ReloadConflict } from '@/shared/forms/ReloadConflict';
import { FormField, fieldAccessibility } from '@/shared/forms/FormField';
import { FILTER_INPUT_CLASS } from '@/shared/list/FilterBar';

import type { Warehouse } from './api';
import {
  WAREHOUSE_FIELD_ERRORS,
  warehouseFormDefaults,
  warehouseFormSchema,
} from './warehouse-form';
import type { WarehouseFormMode, WarehouseFormValues, WarehouseSaveAction } from './warehouse-form';
import { useWarehouseSubmission } from './useWarehouseSubmission';
import { WarehouseStatusButton } from './WarehouseStatusButton';
import { WarehouseFormFeedback } from './WarehouseFormFeedback';

interface WarehouseFormProps {
  mode: WarehouseFormMode;
  warehouse?: Warehouse;
  onSaved: (warehouse: Warehouse, action: WarehouseSaveAction) => void;
  onCancel: () => void;
}

export function WarehouseForm({
  mode,
  warehouse: initialWarehouse,
  onSaved,
  onCancel,
}: WarehouseFormProps) {
  const { t } = useTranslation();
  const form = useForm<WarehouseFormValues>({
    defaultValues: warehouseFormDefaults(initialWarehouse),
    resolver: zodResolver(warehouseFormSchema),
    shouldFocusError: true,
  });
  const { warehouse, submit, changeStatus, reload, isPending, feedback, clearFeedback } =
    useWarehouseSubmission(mode, initialWarehouse, form, onSaved);
  const errorMessage = useApiErrorMessage();
  const { errors, isDirty } = form.formState;
  const hasConflict = feedback?.kind === 'concurrency';
  const isBusy = isPending || reload.isPending;

  useEffect(() => {
    if (feedback?.focusField) form.setFocus(feedback.focusField);
    else if (reload.isSuccess && !feedback) form.setFocus('name');
  }, [feedback, form, reload.isSuccess]);

  const handleSubmit = form.handleSubmit(
    (values) => {
      clearFeedback();
      void submit(values);
    },
    () => clearFeedback(),
  );

  return (
    <form noValidate aria-busy={isBusy} className="space-y-4" onSubmit={handleSubmit}>
      {feedback?.showAlert && !hasConflict && <WarehouseFormFeedback feedback={feedback} />}
      {hasConflict && warehouse && (
        <ReloadConflict
          isReloading={reload.isPending}
          reloadError={reload.isError ? errorMessage(reload.error) : undefined}
          onReload={() => reload.mutate(warehouse.id)}
        />
      )}
      <fieldset disabled={isBusy} className="min-w-0 space-y-3">
        {mode === 'edit' && warehouse && (
          <div className="space-y-1">
            <p id="warehouse-code-label" className="text-sm font-medium">
              {t('administration.warehouses.fields.code')}
            </p>
            <p
              aria-labelledby="warehouse-code-label"
              className="rounded-md border border-border bg-surface-muted px-2.5 py-1.5 font-mono text-sm wrap-anywhere"
            >
              {warehouse.code}
            </p>
          </div>
        )}
        {mode === 'create' && (
          <FormField
            id="warehouse-code"
            label={t('administration.warehouses.fields.code')}
            error={errors.code?.message}
            errorNamespace="administration.warehouses.errors"
            errorKeys={WAREHOUSE_FIELD_ERRORS}
          >
            <input
              {...form.register('code')}
              {...fieldAccessibility('warehouse-code', errors.code?.message)}
              autoComplete="off"
              className={FILTER_INPUT_CLASS}
            />
          </FormField>
        )}
        <FormField
          id="warehouse-name"
          label={t('administration.warehouses.fields.name')}
          error={errors.name?.message}
          errorNamespace="administration.warehouses.errors"
          errorKeys={WAREHOUSE_FIELD_ERRORS}
        >
          <input
            {...form.register('name')}
            {...fieldAccessibility('warehouse-name', errors.name?.message)}
            autoComplete="off"
            className={FILTER_INPUT_CLASS}
          />
        </FormField>
        <FormField
          id="warehouse-address"
          label={t('administration.warehouses.fields.address')}
          error={errors.address?.message}
          errorNamespace="administration.warehouses.errors"
          errorKeys={WAREHOUSE_FIELD_ERRORS}
        >
          <textarea
            {...form.register('address')}
            {...fieldAccessibility('warehouse-address', errors.address?.message)}
            rows={2}
            className={FILTER_INPUT_CLASS + ' h-auto py-2'}
          />
        </FormField>
      </fieldset>
      {warehouse && isDirty && !hasConflict && (
        <p className="text-sm text-text-muted">
          {t('administration.warehouses.saveBeforeStatusChange')}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        {warehouse && (
          <WarehouseStatusButton
            warehouse={warehouse}
            isDisabled={isBusy || hasConflict || isDirty}
            onChangeStatus={changeStatus}
          />
        )}
        <Button type="button" variant="outline" disabled={isBusy} onClick={onCancel}>
          {t('administration.warehouses.cancel')}
        </Button>
        <Button type="submit" disabled={isBusy || hasConflict}>
          {t(
            isPending
              ? 'administration.warehouses.submit.saving'
              : mode === 'create'
                ? 'administration.warehouses.submit.create'
                : 'administration.warehouses.submit.edit',
          )}
        </Button>
      </div>
    </form>
  );
}
