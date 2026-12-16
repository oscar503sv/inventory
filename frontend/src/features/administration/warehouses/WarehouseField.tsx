import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { WAREHOUSE_FIELD_ERRORS } from './warehouse-form';

interface WarehouseFieldProps {
  id: string;
  label: string;
  error?: string;
  children: ReactNode;
}

export function WarehouseField({ id, label, error, children }: WarehouseFieldProps) {
  const { t } = useTranslation();
  const key = WAREHOUSE_FIELD_ERRORS.find((item) => item === error) ?? 'serverField';
  return (
    <div className="min-w-0 space-y-1">
      <label className="block text-sm font-medium" htmlFor={id}>
        {label}
      </label>
      {children}
      {error && (
        <p id={id + '-error'} role="alert" className="text-sm text-destructive">
          {t(`administration.warehouses.errors.${key}`)}
        </p>
      )}
    </div>
  );
}

export function warehouseFieldAccessibility(id: string, error?: string) {
  return {
    id,
    'aria-invalid': Boolean(error),
    'aria-describedby': error ? id + '-error' : undefined,
  };
}
