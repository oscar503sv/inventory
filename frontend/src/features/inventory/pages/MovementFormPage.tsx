import { useEffect, useRef, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, Check } from 'lucide-react';
import { m, useReducedMotion } from 'motion/react';
import { FormProvider, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { Button } from '@/components/ui/button';
import { useWarehouseScope } from '@/shared/warehouse-scope/warehouse-scope-context';
import { canReadWarehouses, permissionCodes } from '@/shared/auth/permissions';
import { usePermissions } from '@/shared/auth/permissions-provider';
import { useSession } from '@/shared/auth/session-context';
import { FormField, fieldAccessibility } from '@/shared/forms/FormField';
import { FILTER_INPUT_CLASS } from '@/shared/list/FilterBar';

import type { MovementType } from '../api/inventory';
import { MovementConfirmation } from '../components/MovementConfirmation';
import { MovementLines } from '../components/MovementLines';
import { MovementWarehouseField } from '../components/MovementWarehouseField';
import { useInventoryFormat } from '../hooks/use-inventory-format';
import { useMovementStock } from '../hooks/use-movement-stock';
import { useMovementSubmission } from '../hooks/use-movement-submission';
import { DETAIL_PARAM } from '../hooks/useMovementColumns';
import {
  MAX_MOVEMENT_NOTES,
  MOVEMENT_FIELD_ERRORS,
  movementDefaults,
  movementFormSchema,
} from '../types/movement-form';
import type { MovementFormValues } from '../types/movement-form';
import { MOVEMENTS_PATH } from '../types/movement-form-routes';

export default function MovementFormPage({ kind }: { kind: MovementType }) {
  const { t } = useTranslation();
  const { quantity } = useInventoryFormat();
  const reducedMotion = useReducedMotion();
  const permissions = usePermissions();
  const canRead = permissions.includes(permissionCodes.inventoryRead);
  const canListWarehouses = canReadWarehouses(permissions);
  const { session } = useSession();
  const { warehouses, warehouseId } = useWarehouseScope();
  const user = session.status === 'authenticated' ? session.user : null;
  const active = warehouses.filter((warehouse) => warehouse.status === 'Active');
  const defaults = () => movementDefaults(active.find((item) => item.id === warehouseId)?.id);
  const form = useForm({
    defaultValues: defaults(),
    resolver: zodResolver(
      movementFormSchema(kind, (id) =>
        canListWarehouses
          ? active.some((warehouse) => warehouse.id === id)
          : Boolean(user?.hasAllWarehousesAccess || user?.warehouseIds.includes(id)),
      ),
    ),
    shouldFocusError: true,
  });
  const stock = useMovementStock(
    kind,
    canRead,
    useWatch({ control: form.control, name: 'warehouseId' }),
  );
  const {
    submit,
    retry,
    discard,
    feedback,
    clearFeedback,
    success,
    isPending,
    isUnresolved,
    isRateLimited,
  } = useMovementSubmission(kind, user?.id ?? '', form, defaults);
  const [confirmation, setConfirmation] = useState<MovementFormValues | null>(null);
  const [isDiscardOpen, setIsDiscardOpen] = useState(false);
  const [hasWarehouseChanged, setHasWarehouseChanged] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const alertRef = useRef<HTMLParagraphElement>(null);
  const successRef = useRef<HTMLParagraphElement>(null);
  const submitRef = useRef<HTMLButtonElement>(null);
  const discardRef = useRef<HTMLButtonElement>(null);
  const isAdjustment = kind === 'Adjustment';
  const noteError = form.formState.errors.notes?.message;

  useEffect(() => {
    if (isPending) return;
    if (success) successRef.current?.focus();
    else if (feedback?.showAlert) alertRef.current?.focus();
    else if (feedback?.shouldFocusField)
      formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [feedback, isPending, success]);

  function handleWarehouseChange(name: 'warehouseId' | 'destinationWarehouseId', next: string) {
    if (
      form.getValues(name) !== next &&
      form
        .getValues('lines')
        .some(({ productId, quantity, unitCost }) => productId || quantity || unitCost)
    ) {
      setHasWarehouseChanged(true);
    }
  }

  const handleSubmit = form.handleSubmit((values) => {
    if (isPending || isRateLimited || confirmation) return;
    if (isAdjustment) setConfirmation(values);
    else {
      setHasWarehouseChanged(false);
      return submit(values);
    }
  }, clearFeedback);

  return (
    <section className="mx-auto max-w-5xl space-y-5" aria-labelledby="movement-form-title">
      {canRead && (
        <Button asChild variant="ghost">
          <Link to={MOVEMENTS_PATH}>
            <ArrowLeft aria-hidden="true" />
            {t('inventory.movements.title')}
          </Link>
        </Button>
      )}
      <h1 id="movement-form-title" className="text-2xl font-semibold tracking-tight">
        {t(`inventory.write.titles.${kind}`)}
      </h1>
      {isAdjustment && (
        <p className="text-sm text-text-muted">{t('inventory.write.adjustmentHelp')}</p>
      )}
      {success && (
        <m.div
          initial={reducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-surface p-4"
        >
          <Check aria-hidden="true" className="size-4" />
          <p ref={successRef} tabIndex={-1} role="status">
            {t(success.isReplay ? 'inventory.write.replayed' : 'inventory.write.created', {
              number: success.movement.movementNumber,
            })}
          </p>
          {canRead && (
            <Link
              className="font-medium underline"
              to={
                MOVEMENTS_PATH + '?' + new URLSearchParams({ [DETAIL_PARAM]: success.movement.id })
              }
            >
              {t('inventory.write.viewMovement')}
            </Link>
          )}
        </m.div>
      )}
      <FormProvider {...form}>
        <form
          ref={formRef}
          noValidate
          aria-busy={isPending}
          className="space-y-4"
          onSubmit={(event) => {
            if (isUnresolved) {
              event.preventDefault();
              retry();
            } else void handleSubmit(event);
          }}
        >
          {feedback?.showAlert && (
            <p
              ref={alertRef}
              role="alert"
              tabIndex={-1}
              className="rounded-md border border-destructive p-3 text-sm text-destructive"
            >
              {feedback.kind === 'rateLimit' && isRateLimited && feedback.retryAfter
                ? t('inventory.write.retryAfter', { seconds: quantity(feedback.retryAfter) })
                : feedback.kind === 'sessionExpired'
                  ? t('auth.sessionExpired')
                  : feedback.kind === 'warehouseInactive'
                    ? t('inventory.write.errors.warehouseInactive', {
                        warehouse:
                          warehouses.find(
                            ({ id }) => id.toLowerCase() === feedback.warehouseId?.toLowerCase(),
                          )?.name ??
                          feedback.warehouseId ??
                          t('inventory.write.selectedWarehouse'),
                      })
                    : t(`inventory.write.errors.${feedback.kind}`)}
            </p>
          )}
          <fieldset className="min-w-0 space-y-4" disabled={isPending || isUnresolved}>
            <div className="grid gap-3 sm:grid-cols-2">
              <MovementWarehouseField
                name="warehouseId"
                onChange={(id) => handleWarehouseChange('warehouseId', id)}
                canRead={canListWarehouses}
                label={t(
                  kind === 'Transfer'
                    ? 'inventory.write.sourceWarehouse'
                    : 'inventory.fields.warehouse',
                )}
              />
              {kind === 'Transfer' && (
                <MovementWarehouseField
                  name="destinationWarehouseId"
                  onChange={(id) => handleWarehouseChange('destinationWarehouseId', id)}
                  canRead={canListWarehouses}
                  label={t('inventory.write.destinationWarehouse')}
                />
              )}
            </div>
            {hasWarehouseChanged && (
              <p role="status" className="rounded-md border border-border bg-surface p-3 text-sm">
                {t('inventory.write.warehouseChanged')}
              </p>
            )}
            <MovementLines kind={kind} available={stock.available} />
            <FormField
              id="movement-notes"
              error={noteError}
              label={t(isAdjustment ? 'inventory.write.justification' : 'inventory.fields.notes')}
              errorNamespace="inventory.write.errors"
              errorKeys={MOVEMENT_FIELD_ERRORS}
            >
              <textarea
                {...form.register('notes')}
                {...fieldAccessibility('movement-notes', noteError)}
                rows={3}
                maxLength={MAX_MOVEMENT_NOTES}
                required={isAdjustment}
                className={FILTER_INPUT_CLASS + ' h-auto py-2'}
              />
            </FormField>
          </fieldset>
          <div className="flex flex-wrap gap-2">
            <Button ref={submitRef} type="submit" disabled={isPending || isRateLimited}>
              {t(
                isPending
                  ? 'inventory.write.saving'
                  : isUnresolved
                    ? 'inventory.write.retry'
                    : 'inventory.write.submit',
              )}
            </Button>
            {isUnresolved && (
              <Button
                ref={discardRef}
                type="button"
                variant="outline"
                disabled={isPending}
                onClick={() => setIsDiscardOpen(true)}
              >
                {t('inventory.write.discard')}
              </Button>
            )}
          </div>
        </form>
      </FormProvider>
      {isAdjustment && (
        <MovementConfirmation
          isOpen={confirmation !== null}
          title={t('inventory.write.confirmTitle')}
          description={t('inventory.write.adjustmentHelp')}
          confirmLabel={t('inventory.write.confirm')}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            submitRef.current?.focus();
          }}
          onCancel={() => setConfirmation(null)}
          onConfirm={() => {
            if (!confirmation) return;
            setHasWarehouseChanged(false);
            void submit(confirmation);
          }}
        />
      )}
      <MovementConfirmation
        isOpen={isDiscardOpen}
        title={t('inventory.write.discard')}
        description={t('inventory.write.discardWarning')}
        confirmLabel={t('inventory.write.confirmDiscard')}
        onCancel={() => setIsDiscardOpen(false)}
        onConfirm={() => {
          discard();
          setHasWarehouseChanged(false);
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (discardRef.current) discardRef.current.focus();
          else form.setFocus('warehouseId');
        }}
      />
    </section>
  );
}
