import type { KeyboardEvent, ReactNode } from 'react';
import type { ParseKeys } from 'i18next';
import { useTranslation } from 'react-i18next';

export interface FormFieldProps {
  id: string;
  label?: string;
  error?: string;
  errorNamespace: string;
  errorKeys: readonly string[];
  children: ReactNode;
}

export function FormField({
  id,
  label,
  error,
  errorNamespace,
  errorKeys,
  children,
}: FormFieldProps) {
  const { t } = useTranslation();
  const key = errorKeys.find((item) => item === error) ?? 'serverField';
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
          {t(`${errorNamespace}.${key}` as ParseKeys)}
        </p>
      )}
    </div>
  );
}

export function fieldAccessibility(id: string, error?: string) {
  return {
    id,
    'aria-invalid': Boolean(error),
    'aria-describedby': error ? id + '-error' : undefined,
  };
}

export function preventImplicitSubmit(event: KeyboardEvent<HTMLInputElement>) {
  if (event.key === 'Enter') event.preventDefault();
}
