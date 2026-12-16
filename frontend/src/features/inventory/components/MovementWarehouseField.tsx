import { Controller, useFormContext } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { FormField, fieldAccessibility, preventImplicitSubmit } from '@/shared/forms/FormField';
import { FILTER_INPUT_CLASS } from '@/shared/list/FilterBar';

import { MOVEMENT_FIELD_ERRORS } from '../types/movement-form';
import type { MovementFormValues } from '../types/movement-form';
import { WarehouseFilter } from './WarehouseFilter';

export function MovementWarehouseField({
  name,
  label,
  canRead,
  onChange,
}: {
  name: 'warehouseId' | 'destinationWarehouseId';
  label: string;
  canRead: boolean;
  onChange: (next: string) => void;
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
  const input = canRead ? undefined : register(name);
  const inputLabel = t('inventory.write.warehouseId', { label });
  return (
    <FormField
      id={name}
      label={canRead ? undefined : inputLabel}
      error={message}
      errorNamespace="inventory.write.errors"
      errorKeys={MOVEMENT_FIELD_ERRORS}
    >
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
              onChange={(id) => {
                onChange(id ?? '');
                field.onChange(id ?? '');
              }}
            />
          )}
        />
      ) : (
        <input
          onKeyDown={preventImplicitSubmit}
          {...input}
          onChange={(event) => {
            onChange(event.currentTarget.value);
            void input?.onChange(event);
          }}
          {...fieldProps}
          className={FILTER_INPUT_CLASS}
          required
        />
      )}
    </FormField>
  );
}
