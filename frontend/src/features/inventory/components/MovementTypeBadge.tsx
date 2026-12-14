import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, SlidersHorizontal } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import type { MovementType } from '../api/inventory';

const ICONS = {
  Entry: ArrowDownLeft,
  Exit: ArrowUpRight,
  Transfer: ArrowLeftRight,
  Adjustment: SlidersHorizontal,
};
const COLORS = {
  Entry: 'text-success',
  Exit: 'text-text',
  Transfer: 'text-info',
  Adjustment: 'text-warning',
};

export function MovementTypeBadge({ type }: { type: MovementType }) {
  const { t } = useTranslation();
  const Icon = ICONS[type];
  return (
    <span
      className={
        'inline-flex items-center gap-1.5 rounded-md bg-surface-muted px-2 py-1 text-xs font-medium whitespace-nowrap ' +
        COLORS[type]
      }
    >
      <Icon aria-hidden="true" className="size-3.5" />
      {t(`inventory.types.${type}`)}
    </span>
  );
}
