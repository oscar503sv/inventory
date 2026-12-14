import { useEffect, useRef, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, Check } from 'lucide-react';
import { m, useReducedMotion } from 'motion/react';
import { FormProvider, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { Button } from '@/components/ui/button';
import { useWarehouseScope } from '@/features/administration/warehouses/warehouse-scope-context';
import { permissionCodes } from '@/shared/auth/permissions';
import { usePermissions } from '@/shared/auth/permissions-provider';
import { useSession } from '@/shared/auth/session-context';
import { FILTER_INPUT_CLASS } from '@/shared/list/FilterBar';

import type { MovementType } from '../api/inventory';
import { MovementConfirmation } from '../components/MovementConfirmation';
import { MovementField, fieldAccessibility } from '../components/MovementField';
import { MovementLines } from '../components/MovementLines';
import { MovementWarehouseField } from '../components/MovementWarehouseField';
import { useInventoryFormat } from '../hooks/use-inventory-format';
import { useMovementStock } from '../hooks/use-movement-stock';
import { useMovementSubmission } from '../hooks/use-movement-submission';
import { DETAIL_PARAM } from '../hooks/useMovementColumns';
import { MAX_MOVEMENT_NOTES, movementDefaults, movementFormSchema } from '../types/movement-form';
import type { MovementFormValues } from '../types/movement-form';
import { MOVEMENTS_PATH } from '../types/movement-form-routes';

export default function MovementFormPage({ kind }: { kind: MovementType }) {
  const { t } = useTranslation();
  const { quantity } = useInventoryFormat();
  const reducedMotion = useReducedMotion();
  const canRead = usePermissions().includes(permissionCodes.inventoryRead);
  const { session } = useSession();
  const { warehouses, warehouseId } = useWarehouseScope();
  const user = session.status === 'authenticated' ? session.user : null;
  const active = warehouses.filter((warehouse) => warehouse.status === 'Active');
  const defaults = () => movementDefaults(active.find((item) => item.id === warehouseId)?.id);
  const form = useForm({
    defaultValues: defaults(),
    resolver: zodResolver(
      movementFormSchema(kind, (id) =>
        canRead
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
    feedback,
    clearFeedback,
    success,
    isPending,
    isUnresolved,
    isRateLimited,
  } = useMovementSubmission(kind, form, defaults, stock.findShortages);
  const [confirmation, setConfirmation] = useState<MovementFormValues | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const alertRef = useRef<HTMLParagraphElement>(null);
  const successRef = useRef<HTMLParagraphElement>(null);
  const submitRef = useRef<HTMLButtonElement>(null);
  const isAdjustment = kind === 'Adjustment';
  const noteError = form.formState.errors.notes?.message;

  useEffect(() => {
    if (isPending) return;
    if (success) successRef.current?.focus();
    else if (feedback?.showAlert) alertRef.current?.focus();
    else if (feedback?.shouldFocusField)
      formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [feedback, isPending, success]);

  const handleSubmit = form.handleSubmit((values) => {
    if (isPending || isRateLimited || confirmation) return;
    if (isAdjustment) setConfirmation(values);
    else return submit(values);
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
                : t(`inventory.write.errors.${feedback.kind}`)}
            </p>
          )}
          <fieldset className="min-w-0 space-y-4" disabled={isPending || isUnresolved}>
            <div className="grid gap-3 sm:grid-cols-2">
              <MovementWarehouseField
                name="warehouseId"
                canRead={canRead}
                label={t(
                  kind === 'Transfer'
                    ? 'inventory.write.sourceWarehouse'
                    : 'inventory.fields.warehouse',
                )}
              />
              {kind === 'Transfer' && (
                <MovementWarehouseField
                  name="destinationWarehouseId"
                  canRead={canRead}
                  label={t('inventory.write.destinationWarehouse')}
                />
              )}
            </div>
            <MovementLines kind={kind} available={stock.available} />
            <MovementField
              id="movement-notes"
              error={noteError}
              label={t(isAdjustment ? 'inventory.write.justification' : 'inventory.fields.notes')}
            >
              <textarea
                {...form.register('notes')}
                {...fieldAccessibility('movement-notes', noteError)}
                rows={3}
                maxLength={MAX_MOVEMENT_NOTES}
                required={isAdjustment}
                className={FILTER_INPUT_CLASS + ' h-auto py-2'}
              />
            </MovementField>
          </fieldset>
          <Button ref={submitRef} type="submit" disabled={isPending || isRateLimited}>
            {t(
              isPending
                ? 'inventory.write.saving'
                : isUnresolved
                  ? 'inventory.write.retry'
                  : 'inventory.write.submit',
            )}
          </Button>
        </form>
      </FormProvider>
      {isAdjustment && (
        <MovementConfirmation
          isOpen={confirmation !== null}
          onCancel={() => {
            setConfirmation(null);
            requestAnimationFrame(() => submitRef.current?.focus());
          }}
          onConfirm={() => {
            if (confirmation) void submit(confirmation);
          }}
        />
      )}
    </section>
  );
}
