import { useEffect, useRef } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router-dom';

import { Button } from '@/components/ui/button';
import { useApiErrorMessage } from '@/shared/api/use-api-error-message';
import { ReloadConflict } from '@/shared/forms/ReloadConflict';
import { FormField, fieldAccessibility } from '@/shared/forms/FormField';

import type { Product } from '../api/catalog';
import { useCatalogFormErrors } from '../hooks/use-catalog-form-errors';
import type { useProductReferences } from '../hooks/use-catalog-queries';
import { useProductSubmission } from '../hooks/use-product-submission';
import { PRODUCT_DEFAULTS, productEditSchema, productFormSchema } from '../types/catalog-forms';
import type { ProductFormValues } from '../types/catalog-forms';
import { PRODUCTS_ROUTE } from '../types/catalog-routes';
import { CATALOG_FIELD_ERRORS, CATALOG_INPUT_CLASS } from './catalog-form-config';
import { ProductIdentityFields } from './ProductIdentityFields';
import { ProductReferenceFields } from './ProductReferenceFields';

const EDIT_FIELDS = [
  'name',
  'categoryId',
  'brandId',
  'unitOfMeasureId',
  'minimumStock',
  'description',
] as const;
const CREATE_FIELDS = ['sku', 'code', ...EDIT_FIELDS] as const;

export function ProductForm({
  product,
  references,
}: {
  product?: Product;
  references: ReturnType<typeof useProductReferences>;
}) {
  const { t } = useTranslation();
  const { search } = useLocation();
  const navigate = useNavigate();
  const errorMessage = useApiErrorMessage();
  const form = useForm<ProductFormValues>({
    resolver: zodResolver(product ? productEditSchema : productFormSchema),
    defaultValues: product
      ? { ...product, minimumStock: String(product.minimumStock) }
      : PRODUCT_DEFAULTS,
    shouldFocusError: false,
  });
  const { errors, isSubmitting } = form.formState;
  const { focusFirst, handleError } = useCatalogFormErrors(
    form,
    product ? EDIT_FIELDS : CREATE_FIELDS,
  );
  const rootError = useRef<HTMLParagraphElement>(null);
  const shouldFocus = useRef(false);
  const back = { pathname: PRODUCTS_ROUTE, search };
  const { save, reload, hasConflict } = useProductSubmission(
    product,
    form,
    () =>
      void navigate(back, {
        replace: true,
        state: { catalogNotice: product ? 'updated' : 'created' },
      }),
    handleError,
  );

  useEffect(() => {
    if (!isSubmitting && shouldFocus.current) {
      shouldFocus.current = false;
      if (errors.root) rootError.current?.focus();
      else focusFirst();
    }
  });

  const needsReferences = Object.values(references).some(
    (reference) => reference.data?.length === 0,
  );
  return (
    <form
      noValidate
      aria-busy={isSubmitting || reload.isPending}
      onSubmit={(event) => {
        shouldFocus.current = true;
        void form.handleSubmit(save)(event);
      }}
      className="max-w-3xl space-y-4 rounded-lg border border-border bg-surface p-4 sm:p-5"
    >
      <fieldset
        disabled={isSubmitting || reload.isPending}
        className="grid min-w-0 gap-4 sm:grid-cols-2"
      >
        <legend className="sr-only">{t('catalog.products.title')}</legend>
        <ProductIdentityFields form={form} isEditing={Boolean(product)} />
        <ProductReferenceFields control={form.control} references={references} />
        <FormField
          id="product-minimum"
          label={t('catalog.fields.minimumStock')}
          error={errors.minimumStock?.message}
          errorNamespace="catalog.errors"
          errorKeys={CATALOG_FIELD_ERRORS}
        >
          <input
            inputMode="decimal"
            aria-required="true"
            className={CATALOG_INPUT_CLASS}
            {...fieldAccessibility('product-minimum', errors.minimumStock?.message)}
            {...form.register('minimumStock')}
          />
        </FormField>
        <div className="sm:col-span-2">
          <FormField
            id="product-description"
            label={t('catalog.fields.description')}
            error={errors.description?.message}
            errorNamespace="catalog.errors"
            errorKeys={CATALOG_FIELD_ERRORS}
          >
            <textarea
              rows={3}
              className={CATALOG_INPUT_CLASS + ' h-auto py-2'}
              {...fieldAccessibility('product-description', errors.description?.message)}
              {...form.register('description')}
            />
          </FormField>
        </div>
      </fieldset>
      {needsReferences && (
        <p role="status" className="text-sm text-text-muted">
          {t('catalog.products.needsReferences')}
        </p>
      )}
      {hasConflict && product && (
        <ReloadConflict
          isReloading={reload.isPending}
          reloadError={reload.isError ? errorMessage(reload.error) : undefined}
          onReload={() => reload.mutate(product.id)}
        />
      )}
      {errors.root?.message && (
        <p ref={rootError} tabIndex={-1} role="alert" className="text-sm text-destructive">
          {errors.root.message}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={isSubmitting || needsReferences || hasConflict}>
          {t(isSubmitting ? 'catalog.actions.saving' : 'catalog.actions.save')}
        </Button>
        <Button variant="outline" asChild>
          <Link to={back}>{t('catalog.actions.cancel')}</Link>
        </Button>
      </div>
    </form>
  );
}
