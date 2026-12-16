import { AnimatePresence, m, useIsPresent, useReducedMotion } from 'motion/react';
import { Plus, Trash2 } from 'lucide-react';
import { Controller, useFieldArray, useFormContext, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { FormField, fieldAccessibility, preventImplicitSubmit } from '@/shared/forms/FormField';
import { FILTER_INPUT_CLASS } from '@/shared/list/FilterBar';

import type { MovementType } from '../api/inventory';
import { useInventoryFormat } from '../hooks/use-inventory-format';
import { useCanReadProducts } from '../hooks/use-product-lookup';
import { EMPTY_LINE, MAX_MOVEMENT_LINES, MOVEMENT_FIELD_ERRORS } from '../types/movement-form';
import type { MovementFormValues } from '../types/movement-form';
import { ProductFilter } from './ProductFilter';

export function MovementLines({
  kind,
  available,
}: {
  kind: MovementType;
  available: (productId: string) => number | undefined;
}) {
  const { t } = useTranslation();
  const reducedMotion = useReducedMotion();
  const {
    control,
    setFocus,
    formState: { errors },
  } = useFormContext<MovementFormValues>();
  const { fields, append, remove } = useFieldArray({ control, name: 'lines' });
  const { quantity } = useInventoryFormat();
  const lineError = errors.lines?.root?.message ?? errors.lines?.message;
  return (
    <fieldset className="min-w-0 space-y-3 rounded-lg border border-border p-3 sm:p-4">
      <legend className="px-1 font-semibold">{t('inventory.write.lines')}</legend>
      {lineError && (
        <FormField
          id="movement-lines"
          error={lineError}
          errorNamespace="inventory.write.errors"
          errorKeys={MOVEMENT_FIELD_ERRORS}
        >
          {null}
        </FormField>
      )}
      <AnimatePresence initial={false}>
        {fields.map((field, index) => (
          <m.div
            key={field.id}
            initial={reducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reducedMotion ? undefined : { opacity: 0 }}
            transition={{ duration: 0.14 }}
            className="rounded-md border border-border p-3"
            role="group"
            aria-label={t('inventory.write.line', { number: quantity(index + 1) })}
          >
            <MovementLine
              kind={kind}
              index={index}
              available={available}
              canRemove={fields.length > 1}
              onRemove={() => {
                const nextIndex = Math.min(index, fields.length - 2);
                remove(index);
                if (nextIndex >= 0)
                  requestAnimationFrame(() => setFocus(`lines.${nextIndex}.productId`));
              }}
            />
          </m.div>
        ))}
      </AnimatePresence>
      <Button
        type="button"
        variant="outline"
        disabled={fields.length >= MAX_MOVEMENT_LINES}
        onClick={() => append({ ...EMPTY_LINE }, { focusName: `lines.${fields.length}.productId` })}
      >
        <Plus aria-hidden="true" />
        {t('inventory.write.addLine')}
      </Button>
    </fieldset>
  );
}

function MovementLine({
  kind,
  index,
  canRemove,
  onRemove,
  available,
}: {
  kind: MovementType;
  index: number;
  canRemove: boolean;
  onRemove: () => void;
  available: (productId: string) => number | undefined;
}) {
  const { t } = useTranslation();
  const canReadProducts = useCanReadProducts();
  const isPresent = useIsPresent();
  const { quantity } = useInventoryFormat();
  const {
    register,
    control,
    formState: { errors },
  } = useFormContext<MovementFormValues>();
  const prefix = `lines.${index}` as const;
  const productId = useWatch({ control, name: `${prefix}.productId` });
  const productError = errors.lines?.[index]?.productId;
  const quantityError = errors.lines?.[index]?.quantity;
  const costError = errors.lines?.[index]?.unitCost;
  if (!isPresent) return null;
  const balance = productId ? available(productId) : undefined;
  const productControl = fieldAccessibility(
    prefix + '-product',
    productError && (productError.type === 'invalid_format' ? 'product' : productError.message),
  );
  const productLabel = t(
    canReadProducts ? 'inventory.fields.product' : 'inventory.fields.productId',
  );
  const quantityLabel = t(
    kind === 'Adjustment' ? 'inventory.write.countedQuantity' : 'inventory.fields.quantity',
  );

  return (
    <div
      className={
        kind === 'Entry'
          ? 'grid gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-start'
          : 'grid gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto] lg:items-start'
      }
    >
      <FormField
        id={productControl.id}
        label={canReadProducts ? undefined : productLabel}
        error={
          productError &&
          (productError.type === 'invalid_format' ? 'product' : productError.message)
        }
        errorNamespace="inventory.write.errors"
        errorKeys={MOVEMENT_FIELD_ERRORS}
      >
        {canReadProducts ? (
          <Controller
            name={`${prefix}.productId`}
            control={control}
            render={({ field }) => (
              <ProductFilter
                id={field.value}
                isActive
                isRequired
                controlId={productControl.id}
                controlRef={field.ref}
                describedBy={productControl['aria-describedby']}
                isInvalid={productControl['aria-invalid']}
                onChange={(value) => field.onChange(value ?? '')}
              />
            )}
          />
        ) : (
          <input
            onKeyDown={preventImplicitSubmit}
            {...register(`${prefix}.productId`)}
            {...productControl}
            className={FILTER_INPUT_CLASS}
            required
          />
        )}
        {balance !== undefined && (
          <p className="text-sm text-text-muted">
            {t('inventory.write.available', { quantity: quantity(balance) })}
          </p>
        )}
      </FormField>
      <FormField
        id={prefix + '-quantity'}
        label={quantityLabel}
        error={quantityError?.message}
        errorNamespace="inventory.write.errors"
        errorKeys={MOVEMENT_FIELD_ERRORS}
      >
        <input
          onKeyDown={preventImplicitSubmit}
          {...register(`${prefix}.quantity`)}
          {...fieldAccessibility(prefix + '-quantity', quantityError?.message)}
          required
          inputMode="decimal"
          className={FILTER_INPUT_CLASS}
        />
      </FormField>
      {kind === 'Entry' && (
        <FormField
          id={prefix + '-unit-cost'}
          label={t('inventory.write.unitCost')}
          error={costError?.message}
          errorNamespace="inventory.write.errors"
          errorKeys={MOVEMENT_FIELD_ERRORS}
        >
          <input
            onKeyDown={preventImplicitSubmit}
            {...register(`${prefix}.unitCost`)}
            {...fieldAccessibility(prefix + '-unit-cost', costError?.message)}
            inputMode="decimal"
            className={FILTER_INPUT_CLASS}
          />
        </FormField>
      )}
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="justify-self-end lg:mt-6"
        disabled={!canRemove}
        onClick={onRemove}
        aria-label={t('inventory.write.removeLine', { number: quantity(index + 1) })}
      >
        <Trash2 aria-hidden="true" />
      </Button>
    </div>
  );
}
