import { Building2, ChevronDown } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';

export function WarehouseSelector() {
  const { t } = useTranslation();
  const label = t('warehouse.placeholder');

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled
      title={t('warehouse.pending')}
      className="hidden max-w-44 gap-1.5 sm:inline-flex"
    >
      <Building2 aria-hidden="true" className="size-4 text-text-muted" />
      <span className="truncate">{label}</span>
      <ChevronDown aria-hidden="true" className="size-3.5 text-text-muted" />
    </Button>
  );
}
