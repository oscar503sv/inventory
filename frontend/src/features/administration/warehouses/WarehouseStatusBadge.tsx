import { CircleCheck, CircleOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import type { WarehouseStatus } from './api';

const ICONS = { Active: CircleCheck, Inactive: CircleOff };
const COLORS = { Active: 'text-success', Inactive: 'text-text-muted' };

export function WarehouseStatusBadge({ status }: { status: WarehouseStatus }) {
  const { t } = useTranslation();
  const Icon = ICONS[status];
  return (
    <span
      className={
        'inline-flex items-center gap-1.5 rounded-md bg-surface-muted px-2 py-1 text-xs font-medium whitespace-nowrap ' +
        COLORS[status]
      }
    >
      <Icon aria-hidden="true" className="size-3.5" />
      {t(`administration.warehouses.status.${status}`)}
    </span>
  );
}
