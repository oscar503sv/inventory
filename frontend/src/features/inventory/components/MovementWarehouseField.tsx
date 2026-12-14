import { Controller, useFormContext } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { FILTER_INPUT_CLASS } from '@/shared/list/FilterBar';

import type { MovementFormValues } from '../types/movement-form';
import { MovementField, fieldAccessibility, preventImplicitSubmit } from './MovementField';
import { WarehouseFilter } from './WarehouseFilter';

export function MovementWarehouseField({
  name,
  label,
  canRead,
}: {
  name: 'warehouseId' | 'destinationWarehouseId';
  label: string;
  canRead: boolean;
}) {
  const { t } = useTranslation();
  const {
    control,
    register,
    formState: { errors },
  } = useFormContext<MovementFormValues>();
  const error = errors[name];
  const message = error?.type === 'invalid_format' ? 'warehouse' : error?.message;
  const fieldProps = fieldAccessibility(name, message);
  const inputLabel = t('inventory.write.warehouseId', { label });
  return (
    <MovementField id={name} label={canRead ? undefined : inputLabel} error={message}>
      {canRead ? (
        <Controller
          name={name}
          control={control}
          render={({ field }) => (
            <WarehouseFilter
              id={field.value}
              isRequired
              isActive
              label={label}
              controlId={name}
              controlRef={field.ref}
              isInvalid={fieldProps['aria-invalid']}
              describedBy={fieldProps['aria-describedby']}
              onChange={(id) => field.onChange(id ?? '')}
            />
          )}
        />
      ) : (
        <input
          onKeyDown={preventImplicitSubmit}
          {...register(name)}
          {...fieldProps}
          className={FILTER_INPUT_CLASS}
          required
        />
      )}
    </MovementField>
  );
}
