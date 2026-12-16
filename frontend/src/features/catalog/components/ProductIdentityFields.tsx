import { useTranslation } from 'react-i18next';
import type { UseFormReturn } from 'react-hook-form';

import { CATALOG_INPUT_CLASS, CatalogField, fieldProps } from './CatalogField';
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
        <CatalogField
          key={key}
          id={'product-' + key}
          label={t(`catalog.fields.${key}`)}
          error={errors[key]?.message}
        >
          <input
            {...fieldProps('product-' + key, errors[key]?.message)}
            {...form.register(key)}
            aria-required={key !== 'code'}
            className={CATALOG_INPUT_CLASS}
          />
        </CatalogField>
      ))}
    </>
  );
}
