import { useEffect, useRef } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useForm } from 'react-hook-form';

import { Button } from '@/components/ui/button';
import { FormField, fieldAccessibility } from '@/shared/forms/FormField';

import { createCatalogItem } from '../api/catalog';
import type { CatalogKind } from '../api/catalog';
import { useCatalogFormErrors } from '../hooks/use-catalog-form-errors';
import { useInvalidateCatalog } from '../hooks/use-catalog-queries';
import { catalogFormSchema } from '../types/catalog-forms';
import type { CatalogFormValues } from '../types/catalog-forms';
import { CATALOG_FIELD_ERRORS, CATALOG_INPUT_CLASS } from './catalog-form-config';

const UNIT_FIELDS = ['name', 'code'] as const;
const DESCRIBED_FIELDS = ['name', 'description'] as const;
const CONFLICTS = {
  categories: { field: 'name', code: 'duplicate_name', detail: /^A category named /i },
  brands: { field: 'name', code: 'duplicate_name', detail: /^A brand named /i },
  units: { field: 'code', code: 'duplicate_code', detail: /^A unit of measure with code /i },
} as const;

export function CatalogCreateForm({
  kind,
  onCancel,
  onCreated,
}: {
  kind: CatalogKind;
  onCancel: () => void;
  onCreated: () => void;
}) {
  const { t } = useTranslation();
  const invalidate = useInvalidateCatalog();
  const form = useForm<CatalogFormValues>({
    resolver: zodResolver(catalogFormSchema(kind)),
    defaultValues: { name: '', code: '', description: '' },
    shouldFocusError: false,
  });
  const fields = kind === 'units' ? UNIT_FIELDS : DESCRIBED_FIELDS;
  const { errors, isSubmitting } = form.formState;
  const { focusFirst, handleError } = useCatalogFormErrors(form, fields);
  const rootError = useRef<HTMLParagraphElement>(null);
  const shouldFocus = useRef(false);
  const { setFocus } = form;

  useEffect(() => setFocus('name'), [setFocus]);
  useEffect(() => {
    if (!isSubmitting && shouldFocus.current) {
      shouldFocus.current = false;
      if (errors.root) rootError.current?.focus();
      else focusFirst();
    }
  });

  const mutation = useMutation({
    mutationFn: ({ name, code, description }: CatalogFormValues) =>
      createCatalogItem(kind, kind === 'units' ? { name, code } : { name, description }),
    onSuccess: () => invalidate(kind),
  });

  async function handleSave(values: CatalogFormValues) {
    try {
      await mutation.mutateAsync(values);
      onCreated();
    } catch (error) {
      handleError(error, [CONFLICTS[kind]]);
    }
  }

  return (
    <form
      noValidate
      onSubmit={(event) => {
        shouldFocus.current = true;
        void form.handleSubmit(handleSave)(event);
      }}
      className="space-y-4 rounded-lg border border-border bg-surface p-4"
      aria-labelledby="catalog-create-title"
    >
      <h2 id="catalog-create-title" className="font-semibold">
        {t(`catalog.${kind}.create`)}
      </h2>
      <fieldset disabled={isSubmitting} className="grid min-w-0 gap-3 sm:grid-cols-2">
        <legend className="sr-only">{t(`catalog.${kind}.create`)}</legend>
        {fields.map((field) => (
          <FormField
            key={field}
            id={'catalog-' + field}
            label={t(`catalog.fields.${field}`)}
            error={errors[field]?.message}
            errorNamespace="catalog.errors"
            errorKeys={CATALOG_FIELD_ERRORS}
          >
            <input
              className={CATALOG_INPUT_CLASS}
              aria-required={field !== 'description'}
              {...fieldAccessibility('catalog-' + field, errors[field]?.message)}
              {...form.register(field)}
            />
          </FormField>
        ))}
      </fieldset>
      {errors.root?.message && (
        <p ref={rootError} tabIndex={-1} role="alert" className="text-sm text-destructive">
          {errors.root.message}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={isSubmitting}>
          {t(isSubmitting ? 'catalog.actions.saving' : 'catalog.actions.save')}
        </Button>
        <Button type="button" variant="outline" onClick={onCancel} disabled={isSubmitting}>
          {t('catalog.actions.cancel')}
        </Button>
      </div>
    </form>
  );
}
