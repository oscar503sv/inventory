import { useEffect, useRef } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { FormField, fieldAccessibility } from '@/shared/forms/FormField';
import { FILTER_INPUT_CLASS } from '@/shared/list/FilterBar';

import type { Warehouse } from './api';
import {
  WAREHOUSE_FIELD_ERRORS,
  warehouseFormDefaults,
  warehouseFormSchema,
} from './warehouse-form';
import type { WarehouseFormMode, WarehouseFormValues } from './warehouse-form';
import { useWarehouseSubmission } from './useWarehouseSubmission';
import type { WarehouseFeedback } from './useWarehouseSubmission';

interface WarehouseFormProps {
  mode: WarehouseFormMode;
  warehouse?: Warehouse;
  onSaved: (warehouse: Warehouse, mode: WarehouseFormMode) => void;
  onCancel: () => void;
}

export function WarehouseForm({ mode, warehouse, onSaved, onCancel }: WarehouseFormProps) {
  const { t } = useTranslation();
  const form = useForm<WarehouseFormValues>({
    defaultValues: warehouseFormDefaults(mode === 'edit' ? warehouse : undefined),
    resolver: zodResolver(warehouseFormSchema),
    shouldFocusError: true,
  });
  const { submit, isPending, feedback, clearFeedback } = useWarehouseSubmission(
    mode,
    warehouse,
    form,
    onSaved,
  );
  const alertRef = useRef<HTMLParagraphElement>(null);
  const { errors } = form.formState;

  useEffect(() => {
    if (isPending) return;
    if (feedback?.focusField) form.setFocus(feedback.focusField);
    else if (feedback?.showAlert) alertRef.current?.focus();
  }, [feedback, form, isPending]);

  function failureMessage(feedback: WarehouseFeedback): string {
    switch (feedback.kind) {
      case 'validation':
        return t('administration.warehouses.errors.validation');
      case 'duplicate':
        return t('administration.warehouses.errors.duplicate');
      case 'conflict':
        return t('administration.warehouses.errors.conflict');
      case 'forbidden':
        return t('administration.warehouses.errors.forbidden');
      case 'notFound':
        return t('administration.warehouses.errors.notFound');
      case 'rateLimit':
        return t('administration.warehouses.errors.rateLimit', {
          seconds: feedback.retryAfter ?? 0,
        });
      case 'network':
        return t('errors.network');
      case 'invalidResponse':
        return t('errors.invalidResponse');
      case 'unauthorized':
        return t('errors.status.unauthorized');
      case 'serverError':
        return t('errors.status.serverError');
      case 'unknown':
        return t('errors.unknown');
    }
  }

  const handleSubmit = form.handleSubmit(
    (values) => {
      clearFeedback();
      void submit(values);
    },
    () => clearFeedback(),
  );

  return (
    <form noValidate aria-busy={isPending} className="space-y-4" onSubmit={handleSubmit}>
      {feedback?.showAlert && (
        <p
          ref={alertRef}
          role="alert"
          tabIndex={-1}
          className="rounded-md border border-destructive p-3 text-sm text-destructive"
        >
          {failureMessage(feedback)}
        </p>
      )}
      <fieldset disabled={isPending} className="min-w-0 space-y-3">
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
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" disabled={isPending} onClick={onCancel}>
          {t('administration.warehouses.cancel')}
        </Button>
        <Button type="submit" disabled={isPending}>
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
