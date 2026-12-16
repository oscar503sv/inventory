import { useTranslation } from 'react-i18next';
import type { UseFormReturn } from 'react-hook-form';

import { FormField, fieldAccessibility } from '@/shared/forms/FormField';
import { CATALOG_FIELD_ERRORS, CATALOG_INPUT_CLASS } from './catalog-form-config';
import type { ProductFormValues } from '../types/catalog-forms';

export function ProductIdentityFields({
  form,
  isEditing,
}: {
  form: UseFormReturn<ProductFormValues>;
  isEditing: boolean;
}) {
  const { t } = useTranslation();
  const { errors } = form.formState;
  const fields = isEditing ? (['name'] as const) : (['sku', 'code', 'name'] as const);
  return (
    <>
      {isEditing && (
        <dl className="grid grid-cols-2 gap-4 text-sm sm:col-span-2">
          {(['sku', 'code'] as const).map((key) => (
            <div key={key} className="min-w-0">
              <dt className="text-text-muted">{t(`catalog.fields.${key}`)}</dt>
              <dd className="font-medium wrap-anywhere">{form.getValues(key)}</dd>
            </div>
          ))}
        </dl>
      )}
      {fields.map((key) => (
        <FormField
          key={key}
          id={'product-' + key}
          label={t(`catalog.fields.${key}`)}
          error={errors[key]?.message}
          errorNamespace="catalog.errors"
          errorKeys={CATALOG_FIELD_ERRORS}
        >
          <input
            {...fieldAccessibility('product-' + key, errors[key]?.message)}
            {...form.register(key)}
            aria-required={key !== 'code'}
            className={CATALOG_INPUT_CLASS}
          />
        </FormField>
      ))}
    </>
  );
}
