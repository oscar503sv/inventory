import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { FILTER_INPUT_CLASS } from '@/shared/list/FilterBar';

export const CATALOG_INPUT_CLASS = FILTER_INPUT_CLASS + ' min-h-10';

const FIELD_ERRORS = ['required', 'tooLong', 'minimumStock', 'duplicate', 'serverField'] as const;

export function fieldProps(id: string, error?: string) {
  return {
    id,
    'aria-invalid': Boolean(error),
    'aria-describedby': error ? id + '-error' : undefined,
  };
}

export function CatalogField({
  id,
  label,
  error,
  children,
}: {
  id: string;
  label?: string;
  error?: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const key = FIELD_ERRORS.find((item) => item === error) ?? 'serverField';
  return (
    <div className="min-w-0 space-y-1">
      {label && (
        <label htmlFor={id} className="block text-sm font-medium">
          {label}
        </label>
      )}
      {children}
      {error && (
        <p id={id + '-error'} role="alert" className="text-sm text-destructive">
          {t(`catalog.errors.${key}`)}
        </p>
      )}
    </div>
  );
}
