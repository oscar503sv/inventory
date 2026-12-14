import type { KeyboardEvent, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

const FIELD_ERRORS = [
  'warehouse',
  'product',
  'quantity',
  'adjustmentQuantity',
  'unitCost',
  'lines',
  'notes',
  'justification',
  'sameWarehouse',
  'duplicate',
  'serverField',
  'insufficient',
  'productMissing',
] as const;

interface MovementFieldProps {
  id: string;
  label?: string;
  error?: string;
  children: ReactNode;
}

export function MovementField({ id, label, error, children }: MovementFieldProps) {
  const { t } = useTranslation();
  const key = FIELD_ERRORS.find((item) => item === error) ?? 'serverField';
  return (
    <div className="min-w-0 space-y-1">
      {label && (
        <label className="block text-sm font-medium" htmlFor={id}>
          {label}
        </label>
      )}
      {children}
      {error && (
        <p id={id + '-error'} role="alert" className="text-sm text-destructive">
          {t(`inventory.write.errors.${key}`)}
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
