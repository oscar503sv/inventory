import { useTranslation } from 'react-i18next';
import { Controller } from 'react-hook-form';
import type { Control } from 'react-hook-form';

import type { useProductReferences } from '../hooks/use-catalog-queries';
import type { ProductFormValues } from '../types/catalog-forms';
import { PRODUCT_REFERENCES } from '../types/product-references';
import { CatalogField } from './CatalogField';
import { ReferencePicker } from './ReferencePicker';

export function ProductReferenceFields({
  control,
  references,
}: {
  control: Control<ProductFormValues>;
  references: ReturnType<typeof useProductReferences>;
}) {
  const { t } = useTranslation();
  return (
    <>
      {PRODUCT_REFERENCES.map(([name, label, kind]) => (
        <Controller
          key={name}
          control={control}
          name={name}
          render={({ field, fieldState }) => {
            const id = 'product-' + name;
            const error = fieldState.error?.message;
            const reference = references[kind];
            return (
              <CatalogField id={id} error={error}>
                <ReferencePicker
                  controlId={id}
                  controlRef={field.ref}
                  label={t(`catalog.fields.${label}`)}
                  isInvalid={Boolean(error)}
                  describedBy={error ? id + '-error' : undefined}
                  items={reference.data ?? []}
                  value={field.value}
                  onChange={field.onChange}
                  onRetry={() => void reference.refetch()}
                />
              </CatalogField>
            );
          }}
        />
      ))}
    </>
  );
}
